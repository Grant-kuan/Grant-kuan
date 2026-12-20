/**
 * 首页 / 主 Tab 路由目标。
 * 主 Tab 由 swiper 容器页 `pages/tabs/tabs` 承载四个主 Tab：
 * App 端解析 `tabs.nvue`，H5 / 小程序解析 `tabs.vue`。
 * 二级页返回、登录成功、会话恢复等回到首页的入口统一调用 homeUrl()。
 */
export function homeUrl() {
  return '/pages/tabs/tabs'
}
