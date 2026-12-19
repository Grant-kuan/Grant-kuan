import { reactive } from 'vue'
import { currentMonth, round2, toDateStr, toMonth } from './format.js'
import { getCurrentUserId, getUserStorageKey } from './auth.js'
import { fetchSnapshot, syncSnapshot } from './api.js'

/**
 * 全局记账 + 记事本数据仓库（单例 reactive）。
 * - 本地优先：所有数据通过 uni.storage 持久化，离线可用。
 * - 预留后端：后续可在 persist() 后调用 api.syncSnapshot 做云端同步。
 * - 页面直接 import { store, xxxSelectors } 使用，computed 中读取即建立响应式依赖。
 */

export const DEFAULT_CATEGORIES = [
  { id: 'food', name: '餐饮', icon: '🍜', type: 'expense' },
  { id: 'shopping', name: '购物', icon: '🛍️', type: 'expense' },
  { id: 'transport', name: '交通', icon: '🚌', type: 'expense' },
  { id: 'rent', name: '居住', icon: '🏠', type: 'expense' },
  { id: 'entertainment', name: '娱乐', icon: '🎮', type: 'expense' },
  { id: 'medical', name: '医疗', icon: '💊', type: 'expense' },
  { id: 'education', name: '教育', icon: '📚', type: 'expense' },
  { id: 'travel', name: '旅行', icon: '✈️', type: 'expense' },
  { id: 'communication', name: '通讯', icon: '📱', type: 'expense' },
  { id: 'gift', name: '人情', icon: '🎁', type: 'expense' },
  { id: 'other_expense', name: '其他支出', icon: '📦', type: 'expense' },
  { id: 'salary', name: '工资', icon: '💼', type: 'income' },
  { id: 'bonus', name: '奖金', icon: '🎉', type: 'income' },
  { id: 'invest', name: '理财', icon: '📈', type: 'income' },
  { id: 'parttime', name: '兼职', icon: '💻', type: 'income' },
  { id: 'redpacket', name: '红包', icon: '🧧', type: 'income' },
  { id: 'other_income', name: '其他收入', icon: '💰', type: 'income' },
]

export const DEFAULT_ACCOUNTS = [
  { id: 'cash', name: '现金', icon: '💵', balance: 320 },
  { id: 'bank', name: '银行卡', icon: '💳', balance: 12800 },
  { id: 'wechat', name: '微信', icon: '💬', balance: 1560 },
  { id: 'alipay', name: '支付宝', icon: '🔵', balance: 860 },
]

/* ===================== 记事本：分类与卡片颜色 ===================== */

export const DEFAULT_NOTE_CATEGORIES = [
  { id: 'note_work', name: '工作', icon: '💼' },
  { id: 'note_life', name: '生活', icon: '🏠' },
  { id: 'note_study', name: '学习', icon: '📚' },
  { id: 'note_idea', name: '灵感', icon: '💡' },
  { id: 'note_other', name: '其他', icon: '📝' },
]

export const NOTE_COLORS = [
  { key: 'default', label: '默认', bg: '#ffffff', dot: '#ffffff', border: '#e8ebf0' },
  { key: 'yellow', label: '暖黄', bg: '#fff7e0', dot: '#ffd666', border: '#ffe7a8' },
  { key: 'green', label: '薄荷', bg: '#eafaf0', dot: '#7ed9a3', border: '#c6efd6' },
  { key: 'blue', label: '晴空', bg: '#eaf2ff', dot: '#8ab4ff', border: '#cdddff' },
  { key: 'pink', label: '樱粉', bg: '#fff0f5', dot: '#ff9ebb', border: '#ffd0de' },
]

export const NOTE_COLOR_KEYS = NOTE_COLORS.map((item) => item.key)

export function noteColorBg(key) {
  return (NOTE_COLORS.find((item) => item.key === key) || NOTE_COLORS[0]).bg
}

export function noteColorBorder(key) {
  return (NOTE_COLORS.find((item) => item.key === key) || NOTE_COLORS[0]).border
}

export const store = reactive({
  ready: false,
  profile: { nickname: '记账人', motto: '记录每一笔，掌控每一天' },
  accounts: [],
  categories: [],
  records: [],
  budgets: {},
  noteCategories: [],
  notes: [],
  selectedMonth: currentMonth(),
})

let initialized = false
// 初始化（云端快照拉取确认）进行中：此阶段只写本地，不把空 / 半成品快照上云，
// 避免覆盖安装、清缓存后本地空数据抢先覆盖云端已有数据。
let bootstraping = true

function genId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function buildSnapshot() {
  return {
    profile: store.profile,
    accounts: store.accounts,
    categories: store.categories,
    records: store.records,
    budgets: store.budgets,
    noteCategories: store.noteCategories,
    notes: store.notes,
    selectedMonth: store.selectedMonth,
  }
}

function persist({ allowEmpty = false } = {}) {
  const userId = getCurrentUserId()
  if (!userId) return
  try {
    const snapshot = buildSnapshot()
    uni.setStorageSync(getUserStorageKey(userId), JSON.stringify(snapshot))
    // 初始化未完成：仅保留本地，不上云，防止空快照覆盖云端已有数据。
    if (bootstraping) return
    const isEmpty = snapshot.records.length === 0 && snapshot.notes.length === 0
    // 被动产生的空快照不覆盖云端；仅用户主动清空 / 导入时允许同步空结构。
    if (isEmpty && !allowEmpty) return
    void syncSnapshot(snapshot, userId).catch((error) => {
      console.warn('[store] 云端同步失败，已保留本地数据', error)
    })
  } catch (error) {
    // 存储已满或被限制时不阻断操作，仅提示
    console.warn('[store] 持久化失败', error)
  }
}

/** 合并本地数据与默认结构，避免旧版本缺字段 */
function normalize(data) {
  const merged = {
    profile: { ...{ nickname: '记账人', motto: '记录每一笔，掌控每一天' }, ...(data.profile || {}) },
    accounts: Array.isArray(data.accounts) && data.accounts.length ? data.accounts : DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
    categories: Array.isArray(data.categories) && data.categories.length ? data.categories : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    records: Array.isArray(data.records) ? data.records : [],
    budgets: data.budgets && typeof data.budgets === 'object' ? data.budgets : {},
    noteCategories:
      Array.isArray(data.noteCategories) && data.noteCategories.length
        ? data.noteCategories
        : DEFAULT_NOTE_CATEGORIES.map((c) => ({ ...c })),
    notes: Array.isArray(data.notes) ? data.notes : [],
    selectedMonth: typeof data.selectedMonth === 'string' && data.selectedMonth ? data.selectedMonth : currentMonth(),
  }
  return merged
}

/* ===================== 示例数据（首次启动注入，可在“我的”清空） ===================== */

function seedDate(monthOffset, day) {
  const now = new Date()
  const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, day)
  return target > now ? toDateStr(now) : toDateStr(target)
}

function seedIso(monthOffset, day, hour, minute) {
  const now = new Date()
  const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, day, hour, minute)
  return (target > now ? now : target).toISOString()
}

function buildSeed() {
  const records = []
  let seq = 0
  const push = (monthOffset, day, type, amount, categoryId, accountId, note = '') => {
    seq += 1
    const category = DEFAULT_CATEGORIES.find((c) => c.id === categoryId)
    const account = DEFAULT_ACCOUNTS.find((a) => a.id === accountId)
    records.push({
      id: `seed-${seq}`,
      type,
      amount: round2(amount),
      categoryId,
      categoryName: category ? category.name : '其他',
      categoryIcon: category ? category.icon : '📦',
      accountId,
      accountName: account ? account.name : '账户',
      note,
      date: seedDate(monthOffset, day),
      createdAt: seedIso(monthOffset, day, 9 + (seq % 10), (seq * 7) % 60),
    })
  }

  // 本月
  push(0, 10, 'income', 12800, 'salary', 'bank', '月度工资')
  push(0, 1, 'expense', 2600, 'rent', 'bank', '房租')
  push(0, 2, 'expense', 128.5, 'food', 'wechat', '周末聚餐')
  push(0, 3, 'expense', 36, 'transport', 'wechat', '地铁通勤')
  push(0, 5, 'expense', 299, 'shopping', 'alipay', '冬季外套')
  push(0, 7, 'expense', 86, 'food', 'wechat', '工作日午餐')
  push(0, 8, 'expense', 159, 'entertainment', 'alipay', '电影与零食')
  push(0, 9, 'expense', 45, 'transport', 'wechat', '打车')
  push(0, 11, 'expense', 210, 'food', 'wechat', '超市采购')
  push(0, 12, 'expense', 68, 'medical', 'alipay', '常备药品')

  // 上月
  push(-1, 10, 'income', 12800, 'salary', 'bank', '月度工资')
  push(-1, 1, 'expense', 2600, 'rent', 'bank', '房租')
  push(-1, 4, 'expense', 156, 'food', 'wechat', '朋友聚餐')
  push(-1, 6, 'expense', 420, 'shopping', 'alipay', '运动鞋')
  push(-1, 9, 'expense', 58, 'transport', 'wechat', '打车')
  push(-1, 12, 'expense', 230, 'entertainment', 'alipay', '周末聚会')
  push(-1, 15, 'expense', 99, 'education', 'wechat', '在线课程')
  push(-1, 18, 'expense', 188, 'food', 'wechat', '家庭聚餐')
  push(-1, 22, 'expense', 76, 'communication', 'alipay', '话费充值')
  push(-1, 25, 'income', 800, 'bonus', 'alipay', '项目奖金')

  // 上上月
  push(-2, 10, 'income', 12800, 'salary', 'bank', '月度工资')
  push(-2, 1, 'expense', 2600, 'rent', 'bank', '房租')
  push(-2, 5, 'expense', 320, 'travel', 'alipay', '周边短途游')
  push(-2, 8, 'expense', 145, 'food', 'wechat', '餐饮')
  push(-2, 14, 'expense', 260, 'shopping', 'alipay', '家居日用品')
  push(-2, 20, 'expense', 88, 'transport', 'wechat', '加油')

  // 更早月份，保证近 6 月趋势图完整
  push(-3, 10, 'income', 12800, 'salary', 'bank', '月度工资')
  push(-3, 1, 'expense', 2600, 'rent', 'bank', '房租')
  push(-3, 6, 'expense', 178, 'food', 'wechat', '餐饮')
  push(-3, 11, 'expense', 359, 'shopping', 'alipay', '数码配件')
  push(-3, 19, 'expense', 120, 'entertainment', 'alipay', '演出门票')

  push(-4, 10, 'income', 12800, 'salary', 'bank', '月度工资')
  push(-4, 1, 'expense', 2600, 'rent', 'bank', '房租')
  push(-4, 7, 'expense', 96, 'food', 'wechat', '餐饮')
  push(-4, 16, 'expense', 240, 'transport', 'wechat', '通勤与打车')
  push(-4, 23, 'expense', 150, 'gift', 'alipay', '生日礼物')

  push(-5, 10, 'income', 12800, 'salary', 'bank', '月度工资')
  push(-5, 1, 'expense', 2600, 'rent', 'bank', '房租')
  push(-5, 9, 'expense', 132, 'food', 'wechat', '餐饮')
  push(-5, 18, 'expense', 480, 'travel', 'alipay', '周末旅行')

  // 记事本示例
  const nowMs = Date.now()
  const seedNotes = [
    {
      id: 'seed-note-1',
      title: '本周工作计划',
      content: '1. 完成记账小程序「记事本」模块\n2. 整理本月收支与预算执行情况\n3. 周五前提交项目周报',
      categoryId: 'note_work',
      categoryName: '工作',
      categoryIcon: '💼',
      pinned: true,
      color: 'blue',
      createdAt: new Date(nowMs - 1000 * 60 * 60 * 26).toISOString(),
      updatedAt: new Date(nowMs - 1000 * 60 * 60 * 2).toISOString(),
    },
    {
      id: 'seed-note-2',
      title: '产品灵感：记账 + 备忘',
      content: '把每笔消费和当时的想法关联起来，月底回顾时，能看到消费背后的故事，而不只是一串数字。',
      categoryId: 'note_idea',
      categoryName: '灵感',
      categoryIcon: '💡',
      pinned: false,
      color: 'yellow',
      createdAt: new Date(nowMs - 1000 * 60 * 60 * 50).toISOString(),
      updatedAt: new Date(nowMs - 1000 * 60 * 60 * 20).toISOString(),
    },
    {
      id: 'seed-note-3',
      title: '周末采购清单',
      content: '牛奶、鸡蛋、全麦面包、咖啡豆、洗衣液，顺便给绿植浇水。',
      categoryId: 'note_life',
      categoryName: '生活',
      categoryIcon: '🏠',
      pinned: false,
      color: 'green',
      createdAt: new Date(nowMs - 1000 * 60 * 60 * 72).toISOString(),
      updatedAt: new Date(nowMs - 1000 * 60 * 60 * 72).toISOString(),
    },
  ]

  return {
    profile: { nickname: '记账人', motto: '记录每一笔，掌控每一天' },
    accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    records,
    budgets: { [currentMonth()]: 6000, [toMonth(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1))]: 5500 },
    noteCategories: DEFAULT_NOTE_CATEGORIES.map((c) => ({ ...c })),
    notes: seedNotes,
    selectedMonth: currentMonth(),
  }
}

function buildEmpty() {
  return {
    profile: { nickname: '记账人', motto: '记录每一笔，掌控每一天' },
    accounts: DEFAULT_ACCOUNTS.map((account) => ({ ...account, balance: 0 })),
    categories: DEFAULT_CATEGORIES.map((category) => ({ ...category })),
    records: [],
    budgets: {},
    noteCategories: DEFAULT_NOTE_CATEGORIES.map((category) => ({ ...category })),
    notes: [],
    selectedMonth: currentMonth(),
  }
}

/* ===================== 初始化 / 持久化 ===================== */

export async function initStore(force = false) {
  if (initialized && !force) return { ok: true, cloud: true }
  const userId = getCurrentUserId()
  if (!userId) return
  initialized = true
  bootstraping = true
  try {
    const storageKey = getUserStorageKey(userId)
    const raw = uni.getStorageSync(storageKey)
    if (raw) {
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw
      Object.assign(store, normalize(data))
    } else {
      // 本地无缓存：先写空结构到本地，仅在云端确认无快照后才上云。
      Object.assign(store, buildEmpty())
      uni.setStorageSync(storageKey, JSON.stringify(buildSnapshot()))
    }
  } catch (error) {
    console.warn('[store] 读取本地数据失败，已初始化空账号数据', error)
    Object.assign(store, buildEmpty())
  }
  store.ready = true
  try {
    const response = await fetchSnapshot(userId)
    if (response.snapshot) {
      // 云端已有数据：以云端为准覆盖本地，避免本地空结构覆盖云端。
      Object.assign(store, normalize(response.snapshot))
      uni.setStorageSync(getUserStorageKey(userId), JSON.stringify(response.snapshot))
      return { ok: true, cloud: true }
    }
    // 云端确认无快照（新账号）：把当前本地快照上云。
    await syncSnapshot(buildSnapshot(), userId)
    return { ok: true, cloud: true }
  } catch (error) {
    console.warn('[store] 云端读取失败，已使用本地数据', error)
    return { ok: true, cloud: false, message: error.message || '云端同步失败，已使用本地数据' }
  } finally {
    bootstraping = false
  }
}

export function saveStore() {
  persist()
}

/** 下拉刷新：从云端重新拉取当前账号快照并覆盖本地（云端无数据时保留本地）。 */
export async function refreshFromCloud() {
  const userId = getCurrentUserId()
  if (!userId) return { ok: false, cloud: false }
  try {
    const response = await fetchSnapshot(userId)
    if (response.snapshot) {
      Object.assign(store, normalize(response.snapshot))
      uni.setStorageSync(getUserStorageKey(userId), JSON.stringify(response.snapshot))
      return { ok: true, cloud: true }
    }
    return { ok: true, cloud: false }
  } catch (error) {
    console.warn('[store] 云端刷新失败', error)
    return { ok: false, cloud: false, message: error.message || '云端刷新失败' }
  }
}

/* ===================== 基础查询 ===================== */

export function getAccount(id) {
  return store.accounts.find((a) => a.id === id) || null
}

export function addAccount({ name, icon, balance } = {}) {
  const trimmedName = String(name || '').trim()
  const value = round2(balance)
  if (!trimmedName) return { ok: false, message: '请输入账户名称' }
  if (!Number.isFinite(value) || value < 0) return { ok: false, message: '请输入有效的账户余额' }
  if (store.accounts.some((a) => a.name === trimmedName)) {
    return { ok: false, message: '该账户已存在' }
  }
  const account = {
    id: genId(),
    name: trimmedName,
    icon: String(icon || '💰').trim() || '💰',
    balance: value,
  }
  store.accounts.push(account)
  persist()
  return { ok: true, message: '账户已添加', account }
}

export function updateAccount(id, { name, icon, balance } = {}) {
  const account = getAccount(id)
  const trimmedName = String(name || '').trim()
  const value = round2(balance)
  if (!account) return { ok: false, message: '账户不存在' }
  if (!trimmedName) return { ok: false, message: '请输入账户名称' }
  if (!Number.isFinite(value) || value < 0) return { ok: false, message: '请输入有效的账户余额' }
  if (store.accounts.some((a) => a.id !== id && a.name === trimmedName)) {
    return { ok: false, message: '该账户已存在' }
  }
  account.name = trimmedName
  account.icon = String(icon || '💰').trim() || '💰'
  account.balance = value
  persist()
  return { ok: true, message: '账户已更新', account }
}

export function deleteAccount(id) {
  const index = store.accounts.findIndex((a) => a.id === id)
  if (index < 0) return { ok: false, message: '账户不存在' }
  store.accounts.splice(index, 1)
  persist()
  return { ok: true, message: '账户已删除' }
}

export function getCategory(id) {
  return store.categories.find((c) => c.id === id) || null
}

export function categoryIconOf(id, fallback = '📦') {
  const category = getCategory(id)
  return category ? category.icon : fallback
}

/* ===================== 记账 CRUD ===================== */

export function addRecord(payload = {}) {
  const type = payload.type
  const amount = round2(payload.amount)
  const account = getAccount(payload.accountId)
  const category = getCategory(payload.categoryId)

  if (!['expense', 'income'].includes(type)) return { ok: false, message: '请选择收支类型' }
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, message: '请输入正确的金额' }
  if (!account) return { ok: false, message: '请选择账户' }
  if (!category) return { ok: false, message: '请选择分类' }

  const date = payload.date || toDateStr()
  const record = {
    id: genId(),
    type,
    amount,
    categoryId: category.id,
    categoryName: category.name,
    categoryIcon: category.icon,
    accountId: account.id,
    accountName: account.name,
    note: String(payload.note || '').trim(),
    barcode: String(payload.barcode || '').trim(),
    date,
    createdAt: new Date().toISOString(),
  }

  store.records.unshift(record)
  account.balance = round2(Number(account.balance || 0) + (type === 'income' ? amount : -amount))
  store.selectedMonth = date.slice(0, 7)
  persist()
  return { ok: true, message: '记账成功', record }
}

export function deleteRecord(id) {
  const index = store.records.findIndex((r) => r.id === id)
  if (index < 0) return { ok: false, message: '记录不存在' }
  const record = store.records[index]
  const account = getAccount(record.accountId)
  if (account) {
    // 回滚账户余额
    account.balance = round2(Number(account.balance || 0) + (record.type === 'income' ? -record.amount : record.amount))
  }
  store.records.splice(index, 1)
  persist()
  return { ok: true, message: '已删除该笔账目' }
}

export function addMonthlyBudget(month, amount) {
  const value = round2(amount)
  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, message: '请输入大于 0 的预算金额' }
  }
  const current = Number(store.budgets[month] || 0)
  if (!Number.isFinite(current) || current < 0) {
    return { ok: false, message: '当前预算数据无效' }
  }
  store.budgets[month] = round2(current + value)
  persist()
  return { ok: true, message: '预算已增加' }
}

export function addCategory({ name, icon, type } = {}) {
  const trimmed = String(name || '').trim()
  if (!trimmed) return { ok: false, message: '请输入分类名称' }
  if (!['expense', 'income'].includes(type)) return { ok: false, message: '分类类型不正确' }
  if (store.categories.some((c) => c.name === trimmed && c.type === type)) {
    return { ok: false, message: '该分类已存在' }
  }
  const category = {
    id: genId(),
    name: trimmed,
    icon: icon || (type === 'income' ? '💰' : '📦'),
    type,
  }
  store.categories.push(category)
  persist()
  return { ok: true, message: '分类已添加', category }
}

export function deleteCategory(id) {
  const index = store.categories.findIndex((c) => c.id === id)
  if (index < 0) return { ok: false, message: '分类不存在' }
  store.categories.splice(index, 1)
  persist()
  return { ok: true, message: '分类已删除，历史账目仍保留' }
}

export function setProfile(patch = {}) {
  store.profile = { ...store.profile, ...patch }
  persist()
  return { ok: true, message: '资料已保存' }
}

export function selectMonth(month) {
  if (month) {
    store.selectedMonth = month
    persist()
  }
}

/* ===================== 记事本 CRUD ===================== */

function resolveNoteCategory(id) {
  return store.noteCategories.find((c) => c.id === id) || store.noteCategories[0] || null
}

export function addNote(payload = {}) {
  const title = String(payload.title || '').trim()
  const content = String(payload.content || '').trim()
  if (!title && !content) return { ok: false, message: '请输入标题或内容' }

  const category = resolveNoteCategory(payload.categoryId)
  const now = new Date().toISOString()
  const note = {
    id: genId(),
    title,
    content,
    categoryId: category ? category.id : '',
    categoryName: category ? category.name : '未分类',
    categoryIcon: category ? category.icon : '📝',
    pinned: !!payload.pinned,
    color: NOTE_COLOR_KEYS.includes(payload.color) ? payload.color : 'default',
    createdAt: now,
    updatedAt: now,
  }
  store.notes.unshift(note)
  persist()
  return { ok: true, message: '记事已保存', note }
}

export function updateNote(id, patch = {}) {
  const note = store.notes.find((n) => n.id === id)
  if (!note) return { ok: false, message: '记事不存在' }

  if (Object.prototype.hasOwnProperty.call(patch, 'title')) {
    note.title = String(patch.title || '').trim()
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'content')) {
    note.content = String(patch.content || '').trim()
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'pinned')) {
    note.pinned = !!patch.pinned
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'color')) {
    note.color = NOTE_COLOR_KEYS.includes(patch.color) ? patch.color : 'default'
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'categoryId')) {
    const category = resolveNoteCategory(patch.categoryId)
    if (category) {
      note.categoryId = category.id
      note.categoryName = category.name
      note.categoryIcon = category.icon
    }
  }
  note.updatedAt = new Date().toISOString()
  persist()
  return { ok: true, message: '记事已更新', note }
}

export function deleteNote(id) {
  const index = store.notes.findIndex((n) => n.id === id)
  if (index < 0) return { ok: false, message: '记事不存在' }
  store.notes.splice(index, 1)
  persist()
  return { ok: true, message: '记事已删除' }
}

export function toggleNotePin(id) {
  const note = store.notes.find((n) => n.id === id)
  if (!note) return { ok: false, message: '记事不存在' }
  note.pinned = !note.pinned
  persist()
  return { ok: true, message: note.pinned ? '已置顶' : '已取消置顶', pinned: note.pinned }
}

export function addNoteCategory({ name, icon } = {}) {
  const trimmed = String(name || '').trim()
  if (!trimmed) return { ok: false, message: '请输入分类名称' }
  if (store.noteCategories.some((c) => c.name === trimmed)) {
    return { ok: false, message: '该分类已存在' }
  }
  const category = { id: genId(), name: trimmed, icon: icon || '📝' }
  store.noteCategories.push(category)
  persist()
  return { ok: true, message: '分类已添加', category }
}

export function deleteNoteCategory(id) {
  const index = store.noteCategories.findIndex((c) => c.id === id)
  if (index < 0) return { ok: false, message: '分类不存在' }
  store.noteCategories.splice(index, 1)
  persist()
  return { ok: true, message: '分类已删除，相关记事仍保留' }
}

/* ===================== 统计选择器（纯函数，读 reactive store） ===================== */

export function recordsOfMonth(month = store.selectedMonth) {
  return store.records.filter((r) => String(r.date || '').slice(0, 7) === month)
}

export function sumAmount(records, type) {
  return round2(records.filter((r) => r.type === type).reduce((sum, r) => sum + Number(r.amount || 0), 0))
}

export function monthIncome(month = store.selectedMonth) {
  return sumAmount(recordsOfMonth(month), 'income')
}

export function monthExpense(month = store.selectedMonth) {
  return sumAmount(recordsOfMonth(month), 'expense')
}

export function monthBalance(month = store.selectedMonth) {
  return round2(monthIncome(month) - monthExpense(month))
}

export function totalAssets() {
  return round2(store.accounts.reduce((sum, a) => sum + Number(a.balance || 0), 0))
}

/** 某月份某类型（支出/收入）按分类汇总 */
export function categoryBreakdown(month = store.selectedMonth, type = 'expense') {
  const map = new Map()
  recordsOfMonth(month)
    .filter((r) => r.type === type)
    .forEach((r) => {
      const key = r.categoryId || r.categoryName
      const current = map.get(key) || {
        categoryId: r.categoryId,
        name: r.categoryName || '未分类',
        icon: r.categoryIcon || categoryIconOf(r.categoryId),
        amount: 0,
        count: 0,
      }
      current.amount = round2(current.amount + Number(r.amount || 0))
      current.count += 1
      map.set(key, current)
    })

  const list = [...map.values()].sort((a, b) => b.amount - a.amount)
  const total = round2(list.reduce((sum, item) => sum + item.amount, 0))
  list.forEach((item) => {
    item.percent = total > 0 ? Math.round((item.amount / total) * 100) : 0
  })
  return { list, total }
}

/** 近 N 个月收支趋势（含当月，按时间正序） */
export function monthlyTrend(count = 6) {
  const now = new Date()
  const months = []
  for (let i = count - 1; i >= 0; i -= 1) {
    months.push(toMonth(new Date(now.getFullYear(), now.getMonth() - i, 1)))
  }
  return months.map((month) => {
    const records = recordsOfMonth(month)
    return {
      month,
      label: `${Number(month.slice(5, 7))}月`,
      income: sumAmount(records, 'income'),
      expense: sumAmount(records, 'expense'),
    }
  })
}

/** 账单页：按日期分组（日期倒序，组内按创建时间倒序） */
export function groupRecordsByDay(records) {
  const sorted = [...records].sort((a, b) => {
    const dateCompare = String(b.date || '').localeCompare(String(a.date || ''))
    if (dateCompare !== 0) return dateCompare
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  })

  const map = new Map()
  sorted.forEach((record) => {
    const key = record.date || String(record.createdAt || '').slice(0, 10)
    if (!map.has(key)) {
      map.set(key, { date: key, items: [], income: 0, expense: 0 })
    }
    const group = map.get(key)
    group.items.push(record)
    if (record.type === 'income') group.income = round2(group.income + record.amount)
    else group.expense = round2(group.expense + record.amount)
  })
  return [...map.values()]
}

/**
 * 记事本查询：关键词（标题+正文）+ 分类筛选，置顶优先、组内按更新时间倒序。
 * 返回新数组，不修改 store.notes。
 */
export function queryNotes({ keyword = '', categoryId = 'all' } = {}) {
  const kw = String(keyword || '').trim().toLowerCase()
  const list = store.notes.filter((note) => {
    if (categoryId && categoryId !== 'all' && note.categoryId !== categoryId) return false
    if (kw) {
      const haystack = `${note.title || ''}\n${note.content || ''}`.toLowerCase()
      if (!haystack.includes(kw)) return false
    }
    return true
  })
  return list.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  })
}

/* ===================== 数据管理：导出 / 导入 / 重置 ===================== */

export function exportData() {
  return JSON.stringify(
    {
      app: 'grant-jizhang',
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: store.profile,
      accounts: store.accounts,
      categories: store.categories,
      records: store.records,
      budgets: store.budgets,
      noteCategories: store.noteCategories,
      notes: store.notes,
      selectedMonth: store.selectedMonth,
    },
    null,
    2,
  )
}

export function importData(text) {
  let data
  try {
    data = typeof text === 'string' ? JSON.parse(text) : text
  } catch (error) {
    return { ok: false, message: '文件格式不正确，无法解析' }
  }
  if (!data || !Array.isArray(data.records)) {
    return { ok: false, message: '缺少账目数据，导入失败' }
  }
  Object.assign(store, normalize(data))
  persist({ allowEmpty: true })
  return { ok: true, message: '数据导入成功' }
}

/** 账单去重指纹：日期 + 类型 + 金额 + 分类名 + 备注 + 条码，避免重复导入同一文件 */
function recordFingerprint(record) {
  return [
    record.date || '',
    record.type || '',
    round2(record.amount),
    record.categoryName || '',
    record.note || '',
    record.barcode || '',
  ].join('|')
}

/**
 * 批量导入已规整的账单明细（来自 importBill.js 解析结果）。
 * 逐条校验分类 / 账户 / 金额，按指纹去重，并同步调整账户余额后持久化。
 * @param {Array} rows 规整账单行
 * @returns {{ ok: boolean, message: string, imported: number, skipped: number, duplicates: number }}
 */
export function importBills(rows) {
  const list = Array.isArray(rows) ? rows : []
  if (!list.length) {
    return { ok: false, message: '没有可导入的账单', imported: 0, skipped: 0, duplicates: 0 }
  }

  const existing = new Set(store.records.map(recordFingerprint))
  const imported = []
  let duplicates = 0
  let skipped = 0

  list.forEach((row) => {
    const type = row.type
    const amount = round2(row.amount)
    const account = getAccount(row.accountId)
    const category = getCategory(row.categoryId)
    if (
      !['expense', 'income'].includes(type) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !account ||
      !category
    ) {
      skipped += 1
      return
    }
    const fingerprint = recordFingerprint({
      date: row.date,
      type,
      amount,
      categoryName: category.name,
      note: row.note,
      barcode: row.barcode,
    })
    if (existing.has(fingerprint)) {
      duplicates += 1
      return
    }
    existing.add(fingerprint)

    imported.push({
      id: genId(),
      type,
      amount,
      categoryId: category.id,
      categoryName: category.name,
      categoryIcon: category.icon,
      accountId: account.id,
      accountName: account.name,
      note: String(row.note || '').trim(),
      barcode: String(row.barcode || '').trim(),
      date: row.date || toDateStr(),
      createdAt: new Date().toISOString(),
    })
    account.balance = round2(Number(account.balance || 0) + (type === 'income' ? amount : -amount))
  })

  if (imported.length) {
    store.records = [...imported, ...store.records]
    persist({ allowEmpty: true })
  }

  const parts = [`成功导入 ${imported.length} 笔`]
  if (duplicates) parts.push(`重复跳过 ${duplicates} 笔`)
  if (skipped) parts.push(`无效跳过 ${skipped} 笔`)
  return {
    ok: imported.length > 0,
    message: parts.join('，'),
    imported: imported.length,
    skipped,
    duplicates,
  }
}

/** 清空全部数据（保留空的默认账户、分类与笔记分类） */
export function clearAllData() {
  store.records = []
  store.budgets = {}
  store.accounts = DEFAULT_ACCOUNTS.map((a) => ({ ...a }))
  store.categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }))
  store.notes = []
  store.noteCategories = DEFAULT_NOTE_CATEGORIES.map((c) => ({ ...c }))
  store.selectedMonth = currentMonth()
  persist({ allowEmpty: true })
  return { ok: true, message: '已清空全部数据' }
}

/** 恢复为示例数据 */
export function resetToSeed() {
  Object.assign(store, buildSeed())
  persist()
  return { ok: true, message: '已恢复示例数据' }
}

// 模块加载即初始化，保证页面 import 时数据就绪
initStore()
