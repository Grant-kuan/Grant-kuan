/**
 * 账单 Excel(.xlsx/.xls) 导入解析（仅 H5 浏览器环境使用）。
 *
 * 本文件由账单页在 `#ifdef H5` 分支内动态引入，xlsx 库作为独立懒加载 chunk，
 * 不进入 App / 小程序安装包；CSV 纯解析与规整纯函数在 `importBillRows.js`，
 * App 端只引用那份、不带 xlsx。
 *
 * 解析后只做规整与分类、账户匹配，不直接写库；落库由 store.importBills 完成。
 */
import * as XLSX from 'xlsx'
import { parseRows, parseCsvText, csvToArray } from './importBillRows.js'

/**
 * 解析 Excel / CSV 二进制内容为规整账单行（H5，xlsx 懒加载）。
 *
 * @param {ArrayBuffer|Uint8Array} data 文件内容
 * @param {Object} context { categories, accounts }
 * @returns {{ ok: boolean, message: string, rows: Array, skipped: number }}
 */
export function parseBillFile(data, context = {}) {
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
  return parseRows(rows, context)
}

// 向下兼容：CSV 解析能力从纯函数层再导出，H5 选择 CSV 时也可复用
export { parseCsvText, csvToArray } from './importBillRows.js'
