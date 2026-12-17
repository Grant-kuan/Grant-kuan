import { reactive } from 'vue'
import {
  setAuthExpiredHandler,
  setToken,
  registerAccountApi,
  loginAccountApi,
  wechatAutoAuth,
  wechatScanAuth,
} from './api.js'

const AUTH_STORAGE_KEY = 'grant_auth_v1'
const SESSION_STORAGE_KEY = 'grant_session_v1'
const LEGACY_STORAGE_KEY = 'grant_finance_v1'
const LEGACY_DEFAULT_USER_ID = 'legacy-default'

export const auth = reactive({
  ready: false,
  users: [],
  currentUser: null,
  backgroundImage: '',
})

let initialized = false

function genId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function persist() {
  try {
    uni.setStorageSync(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        users: auth.users,
        backgroundImage: auth.backgroundImage,
      }),
    )
  } catch (error) {
    console.warn('[auth] 保存账号信息失败', error)
  }
}

function persistSession() {
  try {
    if (auth.currentUser) {
      uni.setStorageSync(SESSION_STORAGE_KEY, auth.currentUser.id)
    } else {
      uni.removeStorageSync(SESSION_STORAGE_KEY)
    }
  } catch (error) {
    console.warn('[auth] 保存登录状态失败', error)
  }
}

function removeUserLocalData(userId) {
  try {
    uni.removeStorageSync(getUserStorageKey(userId))
    setToken('', userId)
  } catch (error) {
    console.warn('[auth] 清理旧账号数据失败', error)
  }
}

function normalizeUsers(users) {
  if (!Array.isArray(users)) return []
  return users
    .filter(
      (user) =>
        user &&
        user.id !== LEGACY_DEFAULT_USER_ID &&
        (typeof user.phone === 'string' || typeof user.username === 'string') &&
        (typeof user.passwordHash === 'string' || user.authType === 'wechat'),
    )
    .map((user) => ({
      id: String(user.id || genId()),
      phone: String(user.phone || user.username || '').trim(),
      passwordHash: user.passwordHash,
      salt: String(user.salt || ''),
      authType: user.authType === 'wechat' ? 'wechat' : 'password',
      createdAt: user.createdAt || new Date().toISOString(),
    }))
    .filter((user) => user.phone)
}

function preserveLegacyDefaultData() {
  try {
    const defaultData = uni.getStorageSync(getUserStorageKey(LEGACY_DEFAULT_USER_ID))
    if (defaultData && !uni.getStorageSync(LEGACY_STORAGE_KEY)) {
      uni.setStorageSync(LEGACY_STORAGE_KEY, defaultData)
    }
    uni.removeStorageSync(getUserStorageKey(LEGACY_DEFAULT_USER_ID))
  } catch (error) {
    console.warn('[auth] 清理默认账号数据失败', error)
  }
}

export function initAuth(force = false) {
  if (initialized && !force) return
  initialized = true
  try {
    const raw = uni.getStorageSync(AUTH_STORAGE_KEY)
    const data = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {}
    auth.users = normalizeUsers(data.users)
    auth.backgroundImage = typeof data.backgroundImage === 'string' ? data.backgroundImage : ''

    preserveLegacyDefaultData()
    const sessionId = uni.getStorageSync(SESSION_STORAGE_KEY)
    auth.currentUser =
      sessionId === LEGACY_DEFAULT_USER_ID
        ? null
        : auth.users.find((user) => user.id === sessionId) || null
    if (!auth.currentUser) uni.removeStorageSync(SESSION_STORAGE_KEY)
    persist()
  } catch (error) {
    console.warn('[auth] 读取账号信息失败', error)
    auth.users = []
    auth.currentUser = null
    auth.backgroundImage = ''
  }
  auth.ready = true
}

export function getCurrentUserId() {
  return auth.currentUser ? auth.currentUser.id : ''
}

export function applyBackendSession({ token, userId, phone } = {}) {
  if (!token || !userId || !phone) {
    return { ok: false, message: '后端登录参数不完整' }
  }
  const existing = auth.users.find((item) => item.id === userId || item.phone === phone)
  const user = {
    id: String(userId),
    phone: String(phone),
    passwordHash: existing?.passwordHash || '',
    salt: existing?.salt || '',
    authType: 'password',
    createdAt: existing?.createdAt || new Date().toISOString(),
  }
  if (existing) {
    const index = auth.users.findIndex((item) => item.id === existing.id)
    auth.users.splice(index, 1, user)
  } else {
    auth.users.push(user)
  }
  auth.currentUser = user
  setToken(token, user.id)
  persist()
  persistSession()
  return { ok: true, message: '后端登录已接入', user }
}

export function getUserStorageKey(userId) {
  return `grant_finance_v1:${userId}`
}

export async function registerAccount({ phone, password } = {}) {
  const phoneNumber = String(phone || '').trim()
  const pass = String(password || '')
  if (!/^1[3-9]\d{9}$/.test(phoneNumber)) return { ok: false, message: '请输入正确的手机号' }
  if (pass.length < 4) return { ok: false, message: '密码至少 4 位' }

  try {
    const response = await registerAccountApi(phoneNumber, pass)
    const user = {
      id: String(response.user.id),
      phone: String(response.user.phone || phoneNumber),
      passwordHash: '',
      salt: '',
      authType: 'password',
      createdAt: response.user.createdAt || new Date().toISOString(),
    }
    const matchingUsers = auth.users.filter(
      (item) => item.phone === phoneNumber || item.id === user.id,
    )
    for (const existing of matchingUsers) {
      if (existing.id !== user.id) removeUserLocalData(existing.id)
    }
    const retainedUsers = auth.users.filter(
      (item) => item.phone !== phoneNumber && item.id !== user.id,
    )
    auth.users.splice(0, auth.users.length, ...retainedUsers, user)
    auth.currentUser = user
    setToken(response.token, user.id)
    persist()
    persistSession()
    return { ok: true, message: '注册成功', user }
  } catch (error) {
    return { ok: false, message: error.message || '注册失败' }
  }
}

export async function loginAccount({ phone, password } = {}) {
  const phoneNumber = String(phone || '').trim()
  const pass = String(password || '')
  try {
    const response = await loginAccountApi(phoneNumber, pass)
    const existing = auth.users.find((item) => item.phone === phoneNumber)
    const user = {
      id: String(response.user.id),
      phone: String(response.user.phone || phoneNumber),
      passwordHash: existing?.passwordHash || '',
      salt: existing?.salt || '',
      authType: 'password',
      createdAt: response.user.createdAt || existing?.createdAt || new Date().toISOString(),
    }
    if (existing && existing.id !== user.id) removeUserLocalData(existing.id)
    if (existing) {
      const index = auth.users.findIndex((item) => item.id === existing.id)
      auth.users.splice(index, 1, user)
    } else {
      auth.users.push(user)
    }
    auth.currentUser = user
    setToken(response.token, user.id)
    persist()
    persistSession()
    return { ok: true, message: '登录成功', user }
  } catch (error) {
    return { ok: false, message: error.message || '登录失败' }
  }
}

export function isWeChatEnvironment() {
  try {
    if (typeof process !== 'undefined' && process.env.UNI_PLATFORM === 'mp-weixin') {
      return true
    }
  } catch (error) {
    // 非 Node/Vite 环境不读取编译平台。
  }

  if (typeof navigator !== 'undefined') {
    return /MicroMessenger/i.test(navigator.userAgent || '')
  }
  return false
}

function normalizeWechatResponse(response) {
  const payload = response && response.data ? response.data : response
  const user = payload && payload.user ? payload.user : payload
  if (!user || typeof user !== 'object') return null
  const phone = String(user.phone || user.mobile || '').trim()
  if (!/^1[3-9]\d{9}$/.test(phone)) return null
  return {
    user: {
      id: String(user.id || genId()),
      phone,
      authType: 'wechat',
      passwordHash: '',
      salt: '',
      createdAt: user.createdAt || new Date().toISOString(),
    },
    token: payload.token || '',
  }
}

function applyWechatResponse(response) {
  const normalized = normalizeWechatResponse(response)
  if (!normalized) {
    return { ok: false, message: '微信登录返回数据不完整' }
  }

  const existing = auth.users.find(
    (item) => item.id === normalized.user.id || item.phone === normalized.user.phone,
  )
  const user = existing
    ? {
        ...existing,
        ...normalized.user,
        id: existing.id,
        passwordHash: existing.passwordHash || '',
        salt: existing.salt || '',
        authType: 'wechat',
      }
    : normalized.user

  if (existing) {
    const index = auth.users.findIndex((item) => item.id === existing.id)
    auth.users.splice(index, 1, user)
  } else {
    auth.users.push(user)
  }

  auth.currentUser = user
  setToken(normalized.token, user.id)
  persist()
  persistSession()
  return { ok: true, message: '微信登录 / 注册成功', user }
}

export function scanWechatAuth() {
  return new Promise((resolve) => {
    if (!isWeChatEnvironment()) {
      resolve({ ok: false, message: '请在微信环境中使用扫码' })
      return
    }
    if (typeof uni.scanCode !== 'function') {
      resolve({ ok: false, message: '当前微信环境不支持扫码' })
      return
    }

    uni.scanCode({
      onlyFromCamera: false,
      scanType: ['qrCode'],
      success: async (res) => {
        const ticket = String(res.result || '').trim()
        if (!ticket) {
          resolve({ ok: false, message: '二维码内容为空' })
          return
        }
        try {
          const response = await wechatScanAuth(ticket)
          resolve(applyWechatResponse(response))
        } catch (error) {
          resolve({ ok: false, message: error.message || '微信扫码登录失败' })
        }
      },
      fail: () => resolve({ ok: false, message: '已取消扫码' }),
    })
  })
}

export function autoWechatAuth() {
  return new Promise((resolve) => {
    if (!isWeChatEnvironment()) {
      resolve({ ok: false, message: '当前不是微信环境' })
      return
    }
    if (typeof uni.login !== 'function') {
      resolve({ ok: false, message: '当前微信环境不支持自动识别' })
      return
    }

    uni.login({
      provider: 'weixin',
      success: async (res) => {
        try {
          const response = await wechatAutoAuth(res.code)
          resolve(applyWechatResponse(response))
        } catch (error) {
          resolve({ ok: false, message: error.message || '微信自动识别失败' })
        }
      },
      fail: () => resolve({ ok: false, message: '微信自动识别失败' }),
    })
  })
}

export function logoutAccount() {
  const userId = auth.currentUser ? auth.currentUser.id : ''
  auth.currentUser = null
  if (userId) setToken('', userId)
  persistSession()
  return { ok: true, message: '已退出登录' }
}

setAuthExpiredHandler((userId) => {
  if (!userId || getCurrentUserId() !== userId) return
  logoutAccount()
  uni.showToast({ title: '登录状态已失效，请重新登录', icon: 'none' })
  uni.reLaunch({ url: '/pages/auth/auth' })
})

initAuth()
