/**
 * 主 Tab 页面左右滑动切换（仅 App 端生效）。
 *
 * 顺序：首页 → 账单 → 统计 → 我的（中间「+」为记一笔，不参与滑动）。
 * 左滑（手指由右向左）进入下一页，右滑（手指由左向右）回到上一页；
 * 垂直主导的手势（滚动 / 下拉刷新）不触发切换。
 */

const TABS = [
  { key: 'home', url: '/pages/index/index' },
  { key: 'bill', url: '/pages/bill/bill' },
  { key: 'stats', url: '/pages/stats/stats' },
  { key: 'mine', url: '/pages/profile/profile' },
]

/** 水平滑动最小位移（px） */
const SWIPE_THRESHOLD = 60
/** 水平位移需明显大于垂直位移，避免和滚动 / 下拉刷新冲突 */
const HORIZONTAL_RATIO = 1.2

export function useSwipeTabs(currentKey) {
  let startX = 0
  let startY = 0

  function onTouchStart(event) {
    const touch = event.touches ? event.touches[0] : event
    startX = touch.clientX || 0
    startY = touch.clientY || 0
  }

  function onTouchEnd(event) {
    // #ifdef APP-PLUS
    const touch = event.changedTouches ? event.changedTouches[0] : event
    const dx = (touch.clientX || 0) - startX
    const dy = (touch.clientY || 0) - startY

    if (Math.abs(dx) < SWIPE_THRESHOLD) return
    if (Math.abs(dx) < Math.abs(dy) * HORIZONTAL_RATIO) return

    const index = TABS.findIndex((tab) => tab.key === currentKey)
    if (index < 0) return

    let targetUrl = null
    if (dx < 0 && index < TABS.length - 1) {
      // 左滑 → 下一页
      targetUrl = TABS[index + 1].url
    } else if (dx > 0 && index > 0) {
      // 右滑 → 上一页
      targetUrl = TABS[index - 1].url
    }
    if (targetUrl) uni.reLaunch({ url: targetUrl })
    // #endif
  }

  return { onTouchStart, onTouchEnd }
}
