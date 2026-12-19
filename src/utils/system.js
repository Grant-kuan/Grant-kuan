/**
 * 系统信息与安全区 / 微信胶囊按钮适配
 * 统一在一处获取，避免各页面重复调用 uni.getSystemInfoSync。
 */

let systemInfo = {}
try {
  systemInfo = uni.getSystemInfoSync() || {}
} catch (error) {
  systemInfo = {}
}

export const statusBarHeight = systemInfo.statusBarHeight || 20
export const windowWidth = systemInfo.windowWidth || 375
export const windowHeight = systemInfo.windowHeight || 667
export const platform = systemInfo.platform || ''

export const safeAreaBottom = (() => {
  const insets = systemInfo.safeAreaInsets
  if (insets && typeof insets.bottom === 'number') return insets.bottom
  // 兜底：iPhone 全面屏约 34px
  return platform === 'ios' ? 0 : 0
})()

// 微信小程序右上角胶囊按钮位置（非微信端为 null）
let menuButton = null
try {
  if (typeof uni.getMenuButtonBoundingClientRect === 'function') {
    const rect = uni.getMenuButtonBoundingClientRect()
    if (rect && rect.width && rect.height) menuButton = rect
  }
} catch (error) {
  menuButton = null
}

export { menuButton }

/**
 * 自定义导航栏内容区高度（与微信胶囊垂直居中对齐）。
 * 非微信端使用固定 44px。
 */
export const navBarContentHeight = menuButton
  ? (menuButton.top - statusBarHeight) * 2 + menuButton.height
  : 44

/** 导航栏整体高度 = 状态栏 + 内容区 */
export const navBarTotalHeight = statusBarHeight + navBarContentHeight

/** 右侧需要为胶囊预留的宽度（胶囊右缘到屏幕右边距 + 额外间距） */
export const menuRightSpace = menuButton
  ? windowWidth - menuButton.left + 10
  : 16

/**
 * 解析 query 字符串为对象（不依赖 URLSearchParams，兼容 App 低版本运行环境）。
 * 输入形如 `a=1&b=2`，自动 decodeURIComponent，解码失败时保留原值。
 * @param {string} query `?` 之后的查询串（不含前导问号）
 * @returns {Record<string, string>}
 */
export function parseQueryString(query = '') {
  const result = {}
  String(query || '')
    .split('&')
    .forEach((pair) => {
      if (!pair) return
      const eq = pair.indexOf('=')
      const rawKey = eq === -1 ? pair : pair.slice(0, eq)
      const rawValue = eq === -1 ? '' : pair.slice(eq + 1)
      let key = rawKey
      let value = rawValue
      try {
        key = decodeURIComponent(rawKey)
        value = decodeURIComponent(rawValue)
      } catch (error) {
        // 解码失败时保留原始字符串
      }
      result[key] = value
    })
  return result
}

const CAMERA_PERMISSION = 'android.permission.CAMERA'

/**
 * App 端申请相机（扫码）权限。
 * 已授权或非 App 端直接 resolve(true)；未授权则弹系统授权框，按授权结果 resolve 布尔值。
 * @returns {Promise<boolean>} 最终是否已获得相机权限
 */
export function requestCameraPermission() {
  // #ifndef APP-PLUS
  return Promise.resolve(true)
  // #endif
  // #ifdef APP-PLUS
  return new Promise((resolve) => {
    if (typeof plus === 'undefined' || !plus.android) {
      resolve(true)
      return
    }
    try {
      // 已授权的权限会直接进入 granted，未授权才弹系统授权框
      plus.android.requestPermissions(
        [CAMERA_PERMISSION],
        (res) => {
          const list = (res && res.granted) || []
          resolve(list.indexOf(CAMERA_PERMISSION) >= 0)
        },
        () => resolve(false),
      )
    } catch (error) {
      // 权限检测异常时不阻塞，交给扫码 API 自身的授权/报错流程
      resolve(true)
    }
  })
  // #endif
}

