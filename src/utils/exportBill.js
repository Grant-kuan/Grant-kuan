/**
 * 按年月导出账单明细为 Excel（仅 H5 浏览器环境）。
 *
 * 数据来自当前账号本地快照（store.records 中属于该年月的记录），
 * 由调用方在 #ifdef H5 分支内动态引入本文件，避免小程序 / App 打包拉入 xlsx 依赖。
 *
 * 表结构：
 *   表头：日期 / 类型 / 分类 / 账户 / 金额（元）/ 商品号 / 备注
 *   明细：收入记正数、支出记负数，便于整列求和；
 *   汇总：收入合计、支出合计、结余。
 */
import * as XLSX from 'xlsx'
import { round2 } from './format.js'

/** 明细排序：日期升序，同日按创建时间升序，形成连贯流水。 */
function sortRecords(records) {
  return [...records].sort((a, b) => {
    const dateCompare = String(a.date || '').localeCompare(String(b.date || ''))
    if (dateCompare !== 0) return dateCompare
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
  })
}

/**
 * 生成并下载账单 Excel。
 * @param {Array} records 属于目标年月的账目记录
 * @param {string} month  月份字符串 YYYY-MM
 * @returns {{ ok: boolean, message: string }}
 */
export function exportBillToExcel(records, month) {
  const sorted = sortRecords(records || [])

  const rows = []
  rows.push(['日期', '类型', '分类', '账户', '金额（元）', '商品号', '备注'])

  let income = 0
  let expense = 0
  sorted.forEach((record) => {
    const amount = Number(record.amount) || 0
    if (record.type === 'income') {
      income = round2(income + amount)
    } else {
      expense = round2(expense + amount)
    }
    rows.push([
      record.date || '',
      record.type === 'income' ? '收入' : '支出',
      record.categoryName || '',
      record.accountName || '',
      record.type === 'income' ? round2(amount) : -round2(amount),
      record.barcode || '',
      record.note || '',
    ])
  })

  rows.push([])
  rows.push(['收入合计', '', '', '', round2(income), '', ''])
  rows.push(['支出合计', '', '', '', -round2(expense), '', ''])
  rows.push(['结余', '', '', '', round2(income - expense), '', ''])

  const worksheet = XLSX.utils.aoa_to_sheet(rows)
  worksheet['!cols'] = [
    { wch: 12 }, // 日期
    { wch: 8 }, // 类型
    { wch: 14 }, // 分类
    { wch: 14 }, // 账户
    { wch: 12 }, // 金额
    { wch: 18 }, // 商品号
    { wch: 24 }, // 备注
  ]

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, '账单明细')

  const fileName = `账单明细-${month}.xlsx`
  XLSX.writeFile(workbook, fileName)
  return { ok: true, message: '已导出 Excel' }
}
