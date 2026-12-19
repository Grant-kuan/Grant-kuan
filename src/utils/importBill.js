/**
 * 账单明细 Excel / CSV 导入解析（仅 H5 浏览器环境）。
 *
 * 与 `exportBill.js` 导出的表结构对称：
 *   表头：日期 / 类型 / 分类 / 账户 / 金额（元）/ 商品号 / 备注
 * 本文件由账单页在 `#ifdef H5` 分支内动态引入，避免小程序 / App 打包拉入 xlsx 依赖。
 *
 * 解析后只做规整与分类、账户匹配，不直接写库；落库由 store.importBills 完成，
 * 便于在纯函数层校验匹配规则与去重口径。
 */
import * as XLSX from 'xlsx'
import { round2, toDateStr } from './format.js'

/** 表头别名 -> 标准列名（归一化小写去空格后匹配） */
const COLUMN_ALIASES = {
  date: ['日期', '时间', '记账日期', 'date', 'day'],
  type: ['类型', '收支', '方向', 'type', 'direction'],
  category: ['分类', '类别', '类目', 'category', 'class'],
  account: ['账户', '账号', '钱包', 'account', 'wallet'],
  amount: ['金额', '金额（元）', '金额(元)', '收支金额', 'amount', 'money', '金额元'],
  barcode: ['商品号', '条码', '条码号', '商品编码', '商品条码', 'barcode', 'barCode', 'code'],
  note: ['备注', '说明', '摘要', 'note', 'memo', 'remark', 'comment'],
}

/** 汇总 / 合计行关键词，导入时跳过 */
const SUMMARY_KEYWORDS = ['合计', '总计', '结余', '收入小计', '支出小计']

function normalizeHeader(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '')
}

/** 建立表头列索引：返回 { date, type, category, account, amount, barcode, note }（缺项为 -1） */
function mapColumns(headerRow) {
  const columns = { date: -1, type: -1, category: -1, account: -1, amount: -1, barcode: -1, note: -1 }
  headerRow.forEach((cell, index) => {
    const key = normalizeHeader(cell)
    if (!key) return
    Object.entries(COLUMN_ALIASES).forEach(([standard, aliases]) => {
      if (columns[standard] !== -1) return
      const hit = aliases.some((alias) => normalizeHeader(alias) === key)
      if (hit) columns[standard] = index
    })
  })
  return columns
}

/** 定位表头行：第一行同时出现“日期”和“金额”类表头即视为表头；否则向下找含金额表头的行 */
function locateHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 10); i += 1) {
    const columns = mapColumns(rows[i] || [])
    if (columns.amount !== -1 && columns.date !== -1) return { rowIndex: i, columns }
  }
  // 兼容只有金额列、无日期列的简表
  for (let i = 0; i < Math.min(rows.length, 10); i += 1) {
    const columns = mapColumns(rows[i] || [])
    if (columns.amount !== -1) return { rowIndex: i, columns }
  }
  return null
}

/** 归一化日期为 YYYY-MM-DD；无法解析时回退今天 */
function normalizeDate(raw) {
  const text = String(raw || '').trim()
  if (!text) return toDateStr()
  // Excel 序列号（纯数字）交给 Date 无法直接还原，这里按字符串规则处理；SheetJS raw:false 通常已转成文本
  const match = text.match(/(\d{4})\s*[年/\-.]\s*(\d{1,2})\s*[月/\-.]\s*(\d{1,2})/)
  if (match) {
    const [, y, m, d] = match
    return `${y}-${String(Number(m)).padStart(2, '0')}-${String(Number(d)).padStart(2, '0')}`
  }
  const parsed = new Date(text)
  if (!Number.isNaN(parsed.getTime())) return toDateStr(parsed)
  return toDateStr()
}

/** 解析收支类型：优先类型列，缺失时按金额正负判定 */
function normalizeType(rawType, amountValue) {
  const text = String(rawType || '').trim()
  if (/收入|收|income|in/i.test(text)) return 'income'
  if (/支出|付|expense|out/i.test(text)) return 'expense'
  return amountValue < 0 ? 'expense' : 'income'
}

/** 清洗金额：去货币符号、千分位逗号，返回数值；无法解析为 NaN */
function normalizeAmount(raw) {
  const text = String(raw || '').trim().replace(/[¥￥$,\s]/g, '')
  if (!text) return NaN
  return Number(text)
}

function isSummaryRow(cells) {
  return cells.some((cell) => SUMMARY_KEYWORDS.some((kw) => String(cell || '').includes(kw)))
}

/**
 * 按分类名匹配现有分类：同名同类型优先，其次同名任意类型；找不到返回兜底分类。
 */
function matchCategory(name, type, categories) {
  const trimmed = String(name || '').trim()
  const sameType = categories.find((c) => c.type === type && c.name === trimmed)
  if (sameType) return sameType
  const anyType = categories.find((c) => c.name === trimmed)
  if (anyType) return anyType
  const fallbackType = type === 'income' ? 'income' : 'expense'
  return (
    categories.find((c) => c.type === fallbackType && /其他/.test(c.name)) ||
    categories.find((c) => c.type === fallbackType) ||
    null
  )
}

/** 按账户名匹配现有账户；找不到返回第一个账户 */
function matchAccount(name, accounts) {
  const trimmed = String(name || '').trim()
  return accounts.find((a) => a.name === trimmed) || accounts[0] || null
}

/**
 * 解析 Excel / CSV 二进制内容为规整账单行。
 *
 * @param {ArrayBuffer|Uint8Array} data 文件内容
 * @param {Object} context
 * @param {Array}  context.categories 现有分类（store.categories）
 * @param {Array}  context.accounts   现有账户（store.accounts）
 * @returns {{ ok: boolean, message: string, rows: Array, skipped: number }}
 */
export function parseBillFile(data, { categories = [], accounts = [] } = {}) {
  let workbook
  try {
    workbook = XLSX.read(data, { type: 'array' })
  } catch (error) {
    return { ok: false, message: '文件无法解析，请使用导出的 Excel 或 CSV', rows: [], skipped: 0 }
  }

  const sheetName = workbook.SheetNames[0]
  if (!sheetName) {
    return { ok: false, message: '文件中没有可用工作表', rows: [], skipped: 0 }
  }
  const worksheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' })

  const located = locateHeader(rows)
  if (!located) {
    return { ok: false, message: '未识别到账单表头（需含日期、金额等列）', rows: [], skipped: 0 }
  }
  const { rowIndex, columns } = located

  const rowsOut = []
  let skipped = 0
  for (let i = rowIndex + 1; i < rows.length; i += 1) {
    const cells = rows[i] || []
    if (cells.every((cell) => String(cell || '').trim() === '')) continue
    if (isSummaryRow(cells)) continue

    const rawAmount = columns.amount >= 0 ? cells[columns.amount] : ''
    const amountValue = normalizeAmount(rawAmount)
    if (!Number.isFinite(amountValue) || amountValue === 0) {
      skipped += 1
      continue
    }

    const type = normalizeType(columns.type >= 0 ? cells[columns.type] : '', amountValue)
    const category = matchCategory(
      columns.category >= 0 ? cells[columns.category] : '',
      type,
      categories,
    )
    const account = matchAccount(columns.account >= 0 ? cells[columns.account] : '', accounts)
    if (!category || !account) {
      skipped += 1
      continue
    }

    const amount = round2(Math.abs(amountValue))
    rowsOut.push({
      type,
      amount,
      categoryId: category.id,
      categoryName: category.name,
      categoryIcon: category.icon,
      accountId: account.id,
      accountName: account.name,
      note: String(columns.note >= 0 ? cells[columns.note] : '').trim(),
      barcode: String(columns.barcode >= 0 ? cells[columns.barcode] : '').trim(),
      date: normalizeDate(columns.date >= 0 ? cells[columns.date] : ''),
    })
  }

  if (!rowsOut.length) {
    return { ok: false, message: '未解析到有效账单明细，请检查表头与金额', rows: [], skipped }
  }
  return { ok: true, message: `已解析 ${rowsOut.length} 笔明细`, rows: rowsOut, skipped }
}
