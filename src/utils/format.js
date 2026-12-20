/**
 * 金额 / 日期 / 月份 格式化工具
 * 所有日期均按本地时区处理，避免 toISOString 在 UTC+8 凌晨产生日期偏移。
 */

export function pad2(value) {
  return String(value).padStart(2, '0')
}

/** 数字保留两位小数（四舍五入，修正浮点误差） */
export function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100
}

/** 本地日期 -> YYYY-MM-DD */
export function toDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** 本地日期 -> YYYY-MM */
export function toMonth(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
}

export function currentMonth() {
  return toMonth(new Date())
}

/** YYYY-MM -> 2026年12月 */
export function monthLabel(month) {
  if (!month) return ''
  const [year, m] = String(month).split('-')
  return year ? `${year}年${Number(m)}月` : ''
}

/** YYYY-MM-DD -> 12月12日 */
export function dateLabel(dateStr) {
  if (!dateStr) return ''
  const [, m, d] = String(dateStr).split('-')
  return `${Number(m)}月${Number(d)}日`
}

const WEEK_NAMES = ['日', '一', '二', '三', '四', '五', '六']

/** YYYY-MM-DD -> 12月12日 星期六 */
export function dateLabelWithWeek(dateStr) {
  if (!dateStr) return ''
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return dateLabel(dateStr)
  return `${d.getMonth() + 1}月${d.getDate()}日 星期${WEEK_NAMES[d.getDay()]}`
}

/** 记事时间：今天显示 HH:mm，昨天显示“昨天 HH:mm”，今年显示 MM-DD，更早显示 YYYY-MM-DD */
export function noteTime(iso) {  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  if (d.toDateString() === now.toDateString()) return hm
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return `昨天 ${hm}`
  if (d.getFullYear() === now.getFullYear()) return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** 提醒时间展示：今天/明天 HH:mm，否则 MM-DD HH:mm。 */
export function remindLabel(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  const md = `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
  if (d.toDateString() === now.toDateString()) return `今天 ${hm}`
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  if (d.toDateString() === tomorrow.toDateString()) return `明天 ${hm}`
  return `${md} ${hm}`
}

/**
 * 金额展示：1234.5 -> "1,234.50"
 * @param {number|string} value
 * @param {boolean} withSymbol 是否带 ¥
 */
export function money(value, withSymbol = false) {
  const num = round2(value)
  const negative = num < 0
  const abs = Math.abs(num)
  const [intPart, decPart] = abs.toFixed(2).split('.')
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const text = `${negative ? '-' : ''}${grouped}.${decPart}`
  return withSymbol ? `¥ ${text}` : text
}

/** 问候语 */
function greetingPeriod(hour) {
  if (hour < 6) return { text: '夜深了', color: '#6674a3' }
  if (hour < 11) return { text: '早上好', color: '#b45309' }
  if (hour < 13) return { text: '中午好', color: '#c05621' }
  if (hour < 18) return { text: '下午好', color: '#2f5fcc' }
  return { text: '晚上好', color: '#6b4e9b' }
}

export function greeting(hour = new Date().getHours()) {
  return greetingPeriod(hour).text
}

export function greetingColor(hour = new Date().getHours()) {
  return greetingPeriod(hour).color
}
