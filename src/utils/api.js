/**
 * 后端 API 封装（本地优先、云端同步）。
 *
 * 默认使用 uni.storage 本地存储；未配置 VITE_API_BASE_URL 时，
 * H5 会自动使用当前页面 IP，并在末尾补充 8000端口和 /api/v1 后缀。
 * 注册 / 登录 / 数据快照会使用云端后端。
 *   1. 在项目根目录新建 .env（或在构建环境配置）：
 *        VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
 *   2. 登录后按账号保存 token（grant_auth_token:<userId>）。
 * 3. store.js 会在本地保存后异步同步快照，并在登录后拉取云端快照。
 *
 * 微信小程序真机调试时，需在微信开发者工具「详情 -> 本地设置」勾选
 * 「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」。
 */

function getDefaultApiBaseUrl() {
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : '127.0.0.1'
  const protocol =
    typeof window !== 'undefined' && window.location?.protocol === 'https:'
      ? 'https'
      : 'http'

  return `${protocol}://${hostname}:8000/api/v1`
}

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL || getDefaultApiBaseUrl()
).replace(/\/$/, '')

const TOKEN_KEY = 'grant_auth_token'
const SESSION_USER_KEY = 'grant_session_v1'
let authExpiredHandler = null

export function setAuthExpiredHandler(handler) {
  authExpiredHandler = handler
}

export function getToken(userId) {
  if (!userId) return ''
  const scopedKey = `${TOKEN_KEY}:${userId}`
  const scopedToken = uni.getStorageSync(scopedKey)
  if (scopedToken) return scopedToken

  const legacyToken = uni.getStorageSync(TOKEN_KEY)
  if (legacyToken && uni.getStorageSync(SESSION_USER_KEY) === userId) {
    uni.setStorageSync(scopedKey, legacyToken)
    uni.removeStorageSync(TOKEN_KEY)
    return legacyToken
  }
  return ''
}

export function setToken(token, userId) {
  uni.removeStorageSync(TOKEN_KEY)
  if (!userId) return
  const scopedKey = `${TOKEN_KEY}:${userId}`
  if (token) uni.setStorageSync(scopedKey, token)
  else uni.removeStorageSync(scopedKey)
}

export function apiRequest(path, { method = 'GET', data, header = {}, userId } = {}) {
  return new Promise((resolve, reject) => {
    const token = getToken(userId)
    const finalHeader = { 'Content-Type': 'application/json', ...header }
    if (token) finalHeader.Authorization = `Token ${token}`

    uni.request({
      url: `${API_BASE_URL}${path}`,
      method,
      data,
      header: finalHeader,
      timeout: 15000,
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data)
          return
        }
        const body = response.data || {}
        const detail =
          body.detail ||
          (Array.isArray(body) ? body[0] : Object.values(body).flat().find((v) => typeof v === 'string'))
        const error = new Error(
          typeof detail === 'string' ? detail : `服务器请求失败（${response.statusCode}）`,
        )
        error.statusCode = response.statusCode
        if (response.statusCode === 401 && token && authExpiredHandler) {
          authExpiredHandler(userId)
        }
        reject(error)
      },
      fail(error) {
        reject(new Error(error.errMsg || '无法连接后端服务'))
      },
    })
  })
}

/** 全量同步本地快照到后端（接口可按实际后端调整） */
export function syncSnapshot(snapshot, userId) {
  return apiRequest('/finance/sync/', { method: 'PUT', data: snapshot, userId })
}

/** 读取当前账号的云端快照。 */
export function fetchSnapshot(userId) {
  return apiRequest('/finance/sync/', { method: 'GET', userId })
}

/** 手机号账号注册。 */
export function registerAccountApi(phone, password) {
  return apiRequest('/auth/register/', { method: 'POST', data: { phone, password } })
}

/** 手机号账号登录。 */
export function loginAccountApi(phone, password) {
  return apiRequest('/auth/login/', { method: 'POST', data: { phone, password } })
}

/** 微信扫码登录 / 注册：后端校验二维码票据并返回账号与 token。 */
export function wechatScanAuth(ticket) {
  return apiRequest('/auth/wechat/scan/', { method: 'POST', data: { ticket } })
}

/** 微信小程序自动识别：后端使用 uni.login 返回的 code 获取账号。 */
export function wechatAutoAuth(code) {
  return apiRequest('/auth/wechat/login/', { method: 'POST', data: { code } })
}
