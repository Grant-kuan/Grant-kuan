// 数据层冒烟测试：用 esbuild 打包后由 Node 运行
// 运行：node node_modules/esbuild/bin/esbuild scripts/smoke-test.mjs --bundle --platform=node --format=esm --outfile=scripts/.smoke-bundle.mjs && node scripts/.smoke-bundle.mjs
import './uni-mock.mjs'
import { auth, getUserStorageKey, registerAccount } from '../src/utils/auth.js'
import { apiRequest, getToken, setToken } from '../src/utils/api.js'

auth.currentUser = { id: 'smoke-user', phone: '13800000000' }

const {
  store,
  initStore,
  addRecord,
  deleteRecord,
  addMonthlyBudget,
  addCategory,
  categoryBreakdown,
  monthlyTrend,
  totalAssets,
  groupRecordsByDay,
  exportData,
  importData,
  clearAllData,
  getAccount,
  addAccount,
  updateAccount,
  deleteAccount,
  addNote,
  updateNote,
  deleteNote,
  toggleNotePin,
  addNoteCategory,
  deleteNoteCategory,
  queryNotes,
  NOTE_COLORS,
  resetToSeed,
  saveStore,
} = await import('../src/utils/store.js')
import { greeting, greetingColor, toDateStr } from '../src/utils/format.js'

await initStore(true)

let pass = 0
let fail = 0
function assert(cond, msg) {
  if (cond) {
    pass += 1
    console.log('  ✓ ' + msg)
  } else {
    fail += 1
    console.error('  ✗ ' + msg)
  }
}

assert(auth.currentUser && auth.currentUser.id === 'smoke-user', '当前会话由 currentUser 表示，不维护本地账号清单')

assert(store.records.length === 0 && store.notes.length === 0, '新账号使用独立空数据，不复制示例账目')
assert(store.accounts.every((account) => account.balance === 0), '新账号默认余额不带示例数据')
resetToSeed()

const month = store.selectedMonth
const today = toDateStr()
const greetingHours = [2, 8, 12, 15, 20]
assert(
  greeting(2) === '夜深了' &&
    greeting(6) === '早上好' &&
    new Set(greetingHours.map(greetingColor)).size === greetingHours.length,
  '问候语及颜色随时间段变化',
)

assert(store.records.length > 0, `首次启动注入示例账目（${store.records.length} 笔）`)
assert(store.accounts.length === 4, '默认 4 个资金账户')
assert(store.categories.length >= 17, `默认收支分类 ${store.categories.length} 个`)
assert(store.notes.length === 3, `首次启动注入示例记事（${store.notes.length} 条）`)
assert(store.noteCategories.length === 5, `默认笔记分类 ${store.noteCategories.length} 个`)

const assets = totalAssets()
const expectAssets = Math.round(store.accounts.reduce((s, a) => s + Number(a.balance || 0), 0) * 100) / 100
assert(Math.abs(assets - expectAssets) < 0.01, `总资产汇总正确：${assets}`)

const wechatBefore = store.accounts.find((a) => a.id === 'wechat').balance
const r = addRecord({ type: 'expense', amount: 50, categoryId: 'food', accountId: 'wechat', date: today, note: '冒烟测试午餐' })
assert(r.ok, '新增支出成功')
assert(
  Math.abs(wechatBefore - 50 - store.accounts.find((a) => a.id === 'wechat').balance) < 0.01,
  '支出后微信余额减少 50',
)
assert(store.records[0].amount === 50, '新记录插入列表头部')

const bankBefore = store.accounts.find((a) => a.id === 'bank').balance
const r2 = addRecord({ type: 'income', amount: 1000, categoryId: 'salary', accountId: 'bank', date: today })
assert(r2.ok, '新增收入成功')
assert(
  Math.abs(bankBefore + 1000 - store.accounts.find((a) => a.id === 'bank').balance) < 0.01,
  '收入后银行卡余额增加 1000',
)

assert(!addRecord({ type: 'expense', amount: -1, categoryId: 'food', accountId: 'wechat' }).ok, '负数金额被拒绝')
assert(!addRecord({ type: 'expense', amount: 10, categoryId: 'no-such-cat', accountId: 'wechat' }).ok, '不存在分类被拒绝')
assert(!addRecord({ type: 'expense', amount: 10, categoryId: 'food', accountId: 'no-such-account' }).ok, '不存在账户被拒绝')

const beforeDel = store.accounts.find((a) => a.id === 'wechat').balance
const del = deleteRecord(r.record.id)
assert(del.ok, '删除记录成功')
const afterDel = store.accounts.find((a) => a.id === 'wechat').balance
assert(
  Math.abs(beforeDel + 50 - afterDel) < 0.01,
  '删除支出后账户余额回滚 +50',
)

const previousBudget = Number(store.budgets[month] || 0)
const budget = addMonthlyBudget(month, 5000)
assert(
  budget.ok && store.budgets[month] === previousBudget + 5000,
  '月度预算首次增加成功',
)
const budgetIncrease = addMonthlyBudget(month, 250)
assert(
  budgetIncrease.ok && store.budgets[month] === previousBudget + 5250,
  '后续增加预算会累加到已有金额',
)
assert(!addMonthlyBudget(month, 0).ok, '零预算增加被拒绝')

const bd = categoryBreakdown(month, 'expense')
assert(bd.list.length > 0 && bd.total > 0, `支出分类汇总：${bd.list.length} 类 / 合计 ${bd.total}`)
const pctSum = bd.list.reduce((s, i) => s + i.percent, 0)
assert(Math.abs(pctSum - 100) <= bd.list.length, `分类百分比合计合理（${pctSum}%）`)

const trend = monthlyTrend(6)
assert(trend.length === 6, `近 6 月趋势返回 6 个月（实际 ${trend.length}）`)
assert(
  trend.every((t) => typeof t.income === 'number' && typeof t.expense === 'number'),
  '趋势含收入/支出数值',
)

const groups = groupRecordsByDay(store.records)
assert(groups.length > 0, `按日分组生成 ${groups.length} 组`)

const cat = addCategory({ name: '冒烟分类', icon: '🧪', type: 'expense' })
assert(cat.ok, '新增收支分类成功')
assert(!addCategory({ name: '冒烟分类', icon: '🧪', type: 'expense' }).ok, '重名收支分类被拒绝')

const account = addAccount({ name: '冒烟账户', icon: '🧪', balance: 100 })
assert(account.ok, '新增账户成功')
assert(getAccount(account.account.id)?.balance === 100, '账户查询成功')
const accountUpdate = updateAccount(account.account.id, {
  name: '冒烟账户-改',
  icon: '💳',
  balance: 250,
})
assert(accountUpdate.ok && getAccount(account.account.id)?.balance === 250, '账户修改成功')
assert(deleteAccount(account.account.id).ok, '账户删除成功')

/* ===================== 记事本 ===================== */

assert(NOTE_COLORS.length === 5, '记事本提供 5 种卡片颜色')

const noteEmpty = addNote({ title: '', content: '' })
assert(!noteEmpty.ok, '空标题且空内容的记事被拒绝')

const noteOnlyTitle = addNote({ title: '只有标题', content: '' })
assert(noteOnlyTitle.ok, '仅标题也可保存记事')
assert(
  noteOnlyTitle.note.categoryId === store.noteCategories[0].id,
  '未指定分类时默认选中第一个笔记分类',
)

const note = addNote({
  title: '冒烟测试记事',
  content: '这是一条用于测试搜索的正文，包含关键词“番茄炒蛋”。',
  categoryId: 'note_life',
  pinned: false,
  color: 'green',
})
assert(note.ok, '新增记事成功')
assert(store.notes[0].id === note.note.id, '新记事插入列表头部')
assert(note.note.categoryName === '生活', '记事分类名称快照正确')
assert(note.note.categoryIcon === '🏠', '记事分类图标快照正确')
assert(note.note.color === 'green', '记事卡片颜色保存正确')

const upd = updateNote(note.note.id, { title: '冒烟测试记事-改', pinned: true, color: 'pink' })
assert(
  upd.ok && upd.note.title === '冒烟测试记事-改' && upd.note.pinned === true && upd.note.color === 'pink',
  '编辑记事（标题/置顶/颜色）成功',
)

const pinOff = toggleNotePin(note.note.id)
assert(pinOff.ok && pinOff.pinned === false, '切换置顶为取消')
toggleNotePin(note.note.id) // 恢复置顶，用于验证排序

const byTitle = queryNotes({ keyword: '冒烟测试记事-改' })
assert(byTitle.some((n) => n.id === note.note.id), '关键词可命中标题')
const byContent = queryNotes({ keyword: '番茄炒蛋' })
assert(byContent.some((n) => n.id === note.note.id), '关键词可命中正文')
const byNone = queryNotes({ keyword: '不存在的关键词xyz' })
assert(!byNone.some((n) => n.id === note.note.id), '无关关键词不命中')

const byCat = queryNotes({ categoryId: 'note_life' })
assert(byCat.length > 0 && byCat.every((n) => n.categoryId === 'note_life'), '分类筛选只返回该分类记事')
const byAll = queryNotes({ categoryId: 'all' })
assert(byAll.length === store.notes.length, '“全部”筛选返回所有记事')

const sorted = queryNotes({})
assert(sorted[0].pinned === true, '置顶记事排在列表最前')

const nc = addNoteCategory({ name: '冒烟笔记分类', icon: '🧪' })
assert(nc.ok, '新增笔记分类成功')
assert(!addNoteCategory({ name: '冒烟笔记分类', icon: '🧪' }).ok, '重名笔记分类被拒绝')
const ncDel = deleteNoteCategory(nc.category.id)
assert(ncDel.ok, '删除笔记分类成功')

const noteDel = deleteNote(note.note.id)
assert(noteDel.ok, '删除记事成功')
assert(!store.notes.some((n) => n.id === note.note.id), '记事已从列表移除')
deleteNote(noteOnlyTitle.note.id)

const json = exportData()
assert(
  json.includes('"records"') && json.includes('"accounts"') && json.includes('"notes"'),
  '导出 JSON 结构完整（含记事与笔记分类）',
)
assert(importData(json).ok, '导入 JSON 成功')
assert(store.notes.length === 3, '导入后记事恢复为示例 3 条')
assert(store.noteCategories.length === 5, '导入后笔记分类恢复为 5 个')

const cleared = clearAllData()
assert(
  cleared.ok && store.records.length === 0 && Object.keys(store.budgets).length === 0,
  '清空后账目与预算归零',
)
assert(store.notes.length === 0, '清空后记事归零')
assert(store.noteCategories.length === 5, '清空后笔记分类恢复为默认 5 个')

store.profile.nickname = '账号 A 私有资料'
saveStore()
setToken('token-a', 'smoke-user')
setToken('token-b', 'smoke-user-b')
assert(getToken('smoke-user-b') === 'token-b', '内存令牌属于当前登录账号')
assert(getToken('smoke-user') === '', '非当前账号不持有内存令牌')

uni.setStorageSync(
  'grant_finance_v1',
  JSON.stringify({ records: [{ id: 'legacy-global-data' }] }),
)
auth.currentUser = { id: 'smoke-user-b', phone: '13800000001' }
await initStore(true)
assert(store.records.length === 0, '新账号不读取未归属账号的旧全局数据')
assert(store.profile.nickname !== '账号 A 私有资料', '账号 B 不会读取账号 A 的资料')

auth.currentUser = { id: 'smoke-user', phone: '13800000000' }
await initStore(true)
assert(store.profile.nickname === '账号 A 私有资料', '切回账号 A 后恢复其独立资料')
setToken('', 'smoke-user')
setToken('', 'smoke-user-b')

// 模拟上一账号退出后残留在本地的快照与令牌；重新注册后新账号不得读取旧号数据
uni.setStorageSync(
  getUserStorageKey('stale-local-user'),
  JSON.stringify({ records: [{ id: 'deleted-account-data' }] }),
)
setToken('old-user-token', 'stale-local-user')
const reRegistered = await registerAccount({ phone: '13800000025', password: '1234' })
assert(reRegistered.ok, '后端已删除账号后可使用原手机号重新注册')
assert(
  reRegistered.user && reRegistered.user.id === 'server-13800000025',
  '重新注册以后端返回的新账号为准，不沿用本地陈旧账号',
)
await initStore(true)
assert(
  !store.records.some((r) => r.id === 'deleted-account-data'),
  '新账号不读取上一账号残留的本地快照',
)
assert(getToken('stale-local-user') === '', '旧账号不再持有内存令牌')

const originalRequest = uni.request
let redirectedTo = ''
uni.showToast = () => {}
uni.reLaunch = ({ url }) => {
  redirectedTo = url
}
auth.currentUser = { id: 'expired-session', phone: '13800000026' }
setToken('expired-session-token', 'expired-session')
uni.request = (options) => {
  options.success({ statusCode: 401, data: { detail: '未登录或 Token 已失效' } })
}
let expiredStatus
try {
  await apiRequest('/finance/sync/', { userId: 'expired-session' })
} catch (error) {
  expiredStatus = error.statusCode
}
assert(
  expiredStatus === 401 &&
    auth.currentUser === null &&
    getToken('expired-session') === '' &&
    redirectedTo === '/pages/auth/auth',
  '后端会话失效后自动清除登录态并返回登录页',
)
uni.request = originalRequest

/* ===================== 账单 CSV 导入解析 ===================== */
const { parseCsvText } = await import('../src/utils/importBillRows.js')

const wxCsv = [
  '微信账单导出说明',
  '交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,备注',
  '2026-12-18 12:30,餐饮,张三,午餐,支出,26.50,微信,支付成功,聚餐',
  '2026-12-19 09:10,转账,红包,红包收入,收入,88.00,微信,已收款,生日红包',
  '合计,114.50',
].join('\n')
const parsed = parseCsvText(wxCsv, { categories: store.categories, accounts: store.accounts })
assert(parsed.ok, '微信账单 CSV 解析成功')
assert(parsed.rows.length === 2, `解析到 2 笔明细（实际 ${parsed.rows.length}）`)
const expenseRow = parsed.rows.find((r) => r.type === 'expense')
assert(expenseRow && expenseRow.amount === 26.5, '支出金额与类型解析正确')
assert(/午餐|张三|聚餐/.test(expenseRow.note || ''), '交易对方 / 商品并入备注')
const incomeRow = parsed.rows.find((r) => r.type === 'income')
assert(incomeRow && incomeRow.amount === 88, '收入金额解析正确')
assert(!parsed.rows.some((r) => r.amount === 114.5), '合计 / 说明行未计入明细')

const quotedCsv = '日期,类型,分类,账户,金额(元),备注\n2026-12-20,支出,购物,支付宝,"199.00","苹果,香蕉"'
const quoted = parseCsvText(quotedCsv, { categories: store.categories, accounts: store.accounts })
assert(quoted.ok && quoted.rows[0].note.includes('苹果,香蕉'), '引号内逗号字段正确解析')

console.log(`\n冒烟测试结果：${pass} 通过 / ${fail} 失败`)
process.exit(fail ? 1 : 0)
