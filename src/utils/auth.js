import { reactive } from 'vue'
import {
  setAuthExpiredHandler,
  setToken,
  registerAccountApi,
  loginAccountApi,
  wechatAutoAuth,
} from './api.js'

// 旧版本写入过本地的凭据键，仅用于启动 / 退出时清理，代码不再写入这些键。
const LEGACY_AUTH_KEY = 'grant_auth_v1'
const LEGACY_SESSION_KEY = 'grant_session_v1'
const LEGACY_TOKEN_KEY = 'grant_auth_token'

export const auth = reactive({
  ready: false,
  currentUser: null,
  backgroundImage: '',
})

let initialized = false

function genId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** 清理旧版本残留在本地的账号清单、会话与令牌（记账快照不在清理范围）。 */
function clearLegacyCredentials() {
  try {
    uni.removeStorageSync(LEGACY_AUTH_KEY)
    uni.removeStorageSync(LEGACY_SESSION_KEY)
    uni.removeStorageSync(LEGACY_TOKEN_KEY)
  } catch (error) {
    console.warn('[auth] 清理遗留凭据失败', error)
  }
}

export function initAuth(force = false) {
  if (initialized && !force) return
  initialized = true
  // 不恢复任何本地登录态：会话仅存活于内存，刷新 / 重进需重新登录。
  clearLegacyCredentials()
  auth.currentUser = null
  auth.backgroundImage = ''
  auth.ready = true
}

export function getCurrentUserId() {
  return auth.currentUser ? auth.currentUser.id : ''
}

export function applyBackendSession({ token, userId, phone } = {}) {
  if (!token || !userId || !phone) {
    return { ok: false, message: '后端登录参数不完整' }
  }
  const user = {
    id: String(userId),
    phone: String(phone),
    openid: '',
    authType: 'password',
    createdAt: new Date().toISOString(),
  }
  auth.currentUser = user
  setToken(token, user.id)
  return { ok: true, message: '后端登录已接入', user }
}

export function getUserStorageKey(userId) {
  return `grant_finance_v1:${userId}`
}

function buildUserFromResponse(response, fallbackPhone = '') {
  const payload = response && response.user ? response.user : response
  return {
    id: String(payload.id || genId()),
    phone: String(payload.phone || fallbackPhone).trim(),
    openid: String(payload.openid || ''),
    authType: payload.authType === 'wechat' ? 'wechat' : 'password',
    createdAt: payload.createdAt || new Date().toISOString(),
  }
}

export async function registerAccount({ phone, password } = {}) {
  const phoneNumber = String(phone || '').trim()
  const pass = String(password || '')
  if (!/^1[3-9]\d{9}$/.test(phoneNumber)) return { ok: false, message: '请输入正确的手机号' }
  if (pass.length < 4) return { ok: false, message: '密码至少 4 位' }

  try {
    const response = await registerAccountApi(phoneNumber, pass)
    const user = buildUserFromResponse(response, phoneNumber)
    auth.currentUser = user
    setToken(response.token, user.id)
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
    const user = buildUserFromResponse(response, phoneNumber)
    auth.currentUser = user
    setToken(response.token, user.id)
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
  const openid = String(user.openid || '').trim()
  if (!phone && !openid) return null
  return {
    user: {
      id: String(user.id || genId()),
      phone,
      openid,
      authType: 'wechat',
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
  auth.currentUser = normalized.user
  setToken(normalized.token, normalized.user.id)
  return { ok: true, message: '微信登录 / 注册成功', user: normalized.user }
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
  // 退出后清除本地残留的账号清单 / 会话 / 令牌，不自动记住账号。
  clearLegacyCredentials()
  return { ok: true, message: '已退出登录' }
}

setAuthExpiredHandler((userId) => {
  if (!userId || getCurrentUserId() !== userId) return
  logoutAccount()
  uni.showToast({ title: '登录状态已失效，请重新登录', icon: 'none' })
  uni.reLaunch({ url: '/pages/auth/auth' })
})

initAuth()
