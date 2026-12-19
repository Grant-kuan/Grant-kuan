/**
 * 账单导入的纯函数层：表头定位、规整、分类/账户匹配与 CSV 解析。
 *
 * 本文件不依赖 xlsx，App 端（CSV 导入）与 H5（Excel/CSV 导入）共用，
 * 确保 xlsx 大依赖只被 H5 懒加载、不进入 App / 小程序安装包。
 */
import { round2, toDateStr } from './format.js'

/** 表头别名 -> 标准列名（归一化小写去空格后匹配） */
const COLUMN_ALIASES = {
  date: ['交易时间', '交易创建时间', '付款时间', '日期', '时间', '记账日期', 'date', 'day'],
  type: ['收/支', '收支', '类型', '方向', 'type', 'direction'],
  category: ['交易分类', '分类', '类别', '类目', 'category', 'class'],
  account: ['支付方式', '交易渠道', '账户', '账号', '钱包', 'account', 'wallet'],
  amount: ['金额(元)', '金额（元）', '金额', '收支金额', 'amount', 'money', '金额元'],
  barcode: ['商品号', '条码', '条码号', '商品编码', '商品条码', 'barcode', 'barCode', 'code'],
  note: ['备注', '交易对方', '商品说明', '商品', '摘要', '说明', '交易类型', 'note', 'memo', 'remark', 'comment'],
}

/** 汇总 / 合计行关键词，导入时跳过 */
const SUMMARY_KEYWORDS = ['合计', '总计', '结余', '收入小计', '支出小计']

function normalizeHeader(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '')
}

/** 建立表头列索引：返回 { date, type, category, account, amount, barcode, note, noteExtra }（缺项为 -1） */
function mapColumns(headerRow) {
  const columns = { date: -1, type: -1, category: -1, account: -1, amount: -1, barcode: -1, note: -1, noteExtra: [] }
  headerRow.forEach((cell, index) => {
    const key = normalizeHeader(cell)
    if (!key) return
    Object.entries(COLUMN_ALIASES).forEach(([standard, aliases]) => {
      const hit = aliases.some((alias) => normalizeHeader(alias) === key)
      if (!hit) return
      if (standard === 'note') {
        // 交易对方 / 商品说明 / 备注等多列都归备注：第一列为主备注，其余进 noteExtra 拼接
        if (columns.note === -1) columns.note = index
        else columns.noteExtra.push(index)
        return
      }
      if (columns[standard] === -1) columns[standard] = index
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

/** 清洗金额：去货币符号、千分位逗号、括号负号，返回数值；无法解析为 NaN */
function normalizeAmount(raw) {
  const text = String(raw || '').trim().replace(/[¥￥$,\s]/g, '')
  if (!text) return NaN
  const negative = /^\(.*\)$/.test(text) || text.startsWith('-')
  const value = Number(text.replace(/[()]/g, ''))
  return Number.isFinite(value) && negative ? -Math.abs(value) : value
}

function isSummaryRow(cells) {
  return cells.some((cell) => SUMMARY_KEYWORDS.some((kw) => String(cell || '').includes(kw)))
}

/** 按分类名匹配现有分类：同名同类型优先，其次同名任意类型；找不到返回兜底分类。 */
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
 * 把二维表格数组规整为账单明细（纯函数，Excel 与 CSV 共用）。
 *
 * @param {Array<Array>} rows 二维数组（第一行起为表格内容，可能含说明行）
 * @param {Object} context
 * @param {Array}  context.categories 现有分类（store.categories）
 * @param {Array}  context.accounts   现有账户（store.accounts）
 * @returns {{ ok: boolean, message: string, rows: Array, skipped: number }}
 */
export function parseRows(rows, { categories = [], accounts = [] } = {}) {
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

    const noteParts = [columns.note, ...columns.noteExtra, columns.category]
      .filter((col) => col >= 0)
      .map((col) => String(cells[col] || '').trim())
      .filter(Boolean)
    // 多列内容去重后拼接，避免交易对方与商品说明重复出现
    const noteText = [...new Set(noteParts)].join(' · ')

    const amount = round2(Math.abs(amountValue))
    rowsOut.push({
      type,
      amount,
      categoryId: category.id,
      categoryName: category.name,
      categoryIcon: category.icon,
      accountId: account.id,
      accountName: account.name,
      note: noteText,
      barcode: String(columns.barcode >= 0 ? cells[columns.barcode] : '').trim(),
      date: normalizeDate(columns.date >= 0 ? cells[columns.date] : ''),
    })
  }

  if (!rowsOut.length) {
    return { ok: false, message: '未解析到有效账单明细，请检查表头与金额', rows: [], skipped }
  }
  return { ok: true, message: `已解析 ${rowsOut.length} 笔明细`, rows: rowsOut, skipped }
}

/**
 * 解析 CSV 文本为二维数组：支持逗号分隔、双引号包裹、引号内换行与 `""` 转义、
 * 剥离 UTF-8 BOM，兼容 CRLF / LF。
 */
export function csvToArray(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch !== '\r') {
      field += ch
    }
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

/**
 * 解析 CSV 文本为规整账单行（纯手写解析，不依赖 xlsx）。
 *
 * @param {string} text CSV 文件文本内容（UTF-8；含 BOM 自动剥离）
 * @param {Object} context { categories, accounts }
 * @returns {{ ok: boolean, message: string, rows: Array, skipped: number }}
 */
export function parseCsvText(text, context = {}) {
  if (!String(text || '').trim()) {
    return { ok: false, message: '文件内容为空，请选择有效的账单 CSV', rows: [], skipped: 0 }
  }
  const rows = csvToArray(text)
  return parseRows(rows, context)
}
