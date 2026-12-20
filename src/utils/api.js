/**
 * 后端 API 封装（本地优先、云端同步）。
 *
 * 基址优先级：构建期 VITE_API_BASE_URL > H5 同源相对路径 `/api/v1` >
 * App/小程序内置生产地址。H5 与后端 API 同域部署，由 Nginx 把 `/api/`
 * 反代到 Gunicorn，因此相对路径即可，不再回退到本机 `:8000`。
 * 注册 / 登录 / 数据快照会使用云端后端。
 *   1. 需要覆盖基址时在构建环境配置 `VITE_API_BASE_URL=https://<域名>/api/v1`。
 *   2. 登录后按账号保存 token（grant_token_v2:<userId>），刷新 / 重进自动续登。
 * 3. store.js 会在本地保存后异步同步快照，并在登录后拉取云端快照。
 *
 * 微信小程序真机调试时，需在微信开发者工具「详情 -> 本地设置」勾选
 * 「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」。
 */

// 生产后端地址兜底。App（Android/iOS）与微信小程序没有浏览器 location，
// 且云打包/离线打包不一定注入构建期环境变量，因此内置一份生产地址，
// 避免真机回退到 127.0.0.1:8000 而连不上后端。
const PRODUCTION_API_BASE_URL = 'https://api.zxtselect.com/api/v1'

function getDefaultApiBaseUrl() {
  // H5 浏览器：与后端 API 同源部署，用相对路径走 Nginx /api/ 反代，
  // 即使未注入环境变量也不会连到本机 :8000。
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return '/api/v1'
  }
  // App 与小程序：无 location，直接走内置生产地址。
  return PRODUCTION_API_BASE_URL
}

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL || getDefaultApiBaseUrl()
).replace(/\/$/, '')

// 会话令牌：内存为主，同时写入本地存储以支持刷新 / 重进自动续登；
// 手动退出登录或 401 失效时清除本地令牌。
const TOKEN_KEY_PREFIX = 'grant_token_v2:'
let memoryToken = ''
let memoryTokenUserId = ''
let authExpiredHandler = null

function tokenKey(userId) {
  return `${TOKEN_KEY_PREFIX}${userId}`
}

export function setAuthExpiredHandler(handler) {
  authExpiredHandler = handler
}

export function getToken(userId) {
  if (!userId) return ''
  if (String(userId) === memoryTokenUserId) return memoryToken
  // 内存令牌缺失时（如 nvue 包副本尚未执行 restoreToken）回读本地存储兜底，
  // 保证跨包请求仍能带 Token。
  try {
    const saved = uni.getStorageSync(tokenKey(userId))
    if (saved) {
      memoryToken = String(saved)
      memoryTokenUserId = String(userId)
      return memoryToken
    }
  } catch (error) {
    // 存储不可用时回退为空令牌
  }
  return ''
}

export function setToken(token, userId) {
  if (!userId) {
    clearToken()
    return
  }
  memoryTokenUserId = String(userId)
  if (token) {
    memoryToken = token
    try {
      uni.setStorageSync(tokenKey(memoryTokenUserId), token)
    } catch (error) {
      console.warn('[api] 保存令牌失败', error)
    }
  } else {
    clearToken(memoryTokenUserId)
  }
}

/** 启动时从本地存储恢复令牌到内存。 */
export function restoreToken(userId) {
  if (!userId) return ''
  try {
    const saved = uni.getStorageSync(tokenKey(userId))
    if (saved) {
      memoryToken = String(saved)
      memoryTokenUserId = String(userId)
    }
    return saved || ''
  } catch (error) {
    return ''
  }
}

/** 清除内存与本地令牌。 */
export function clearToken(userId) {
  memoryToken = ''
  memoryTokenUserId = ''
  if (userId) {
    try {
      uni.removeStorageSync(tokenKey(userId))
    } catch (error) {
      console.warn('[api] 清除令牌失败', error)
    }
  }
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
export function registerAccountApi(phone, password, nickname = '') {
  return apiRequest('/auth/register/', { method: 'POST', data: { phone, password, nickname } })
}

/** 手机号账号登录。 */
export function loginAccountApi(phone, password) {
  return apiRequest('/auth/login/', { method: 'POST', data: { phone, password } })
}

/** 微信小程序自动识别：后端使用 uni.login 返回的 code 获取账号。 */
export function wechatAutoAuth(code) {
  return apiRequest('/auth/wechat/login/', { method: 'POST', data: { code } })
}
