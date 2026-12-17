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

