/**
 * 主 Tab 页面左右滑动切换（仅 App 端生效）。
 *
 * 顺序：首页 → 账单 → 统计 → 我的（中间「+」为记一笔，不参与滑动）。
 * 左滑（手指由右向左）进入下一页，右滑（手指由左向右）回到上一页。
 *
 * 实现要点：
 * - 在 touchmove 中判定并触发切换，不依赖 touchend 的 changedTouches
 *   （部分机型 touchend 事件对象缺少坐标，会导致手势失效）。
 * - 垂直主导的手势（滚动 / 下拉刷新）不触发切换。
 * - 一次手势只切换一次，切换后加锁，直到手指抬起才解锁。
 * - nvue（weex 原生渲染）触摸坐标字段为 pageX/pageY/screenX/screenY，
 *   不一定有 clientX/clientY；读取时做字段兼容。
 * - 另挂 weex 原生 swipe 手势（@swipe，事件带 direction）作为兜底：
 *   页面被自动嵌套 scroller 包裹、touchmove 被滚动容器消费时，
 *   原生 swipe 识别器仍可触发切换。
 */

const TABS = [
  { key: 'home', url: '/pages/index/index' },
  { key: 'bill', url: '/pages/bill/bill' },
  { key: 'stats', url: '/pages/stats/stats' },
  { key: 'mine', url: '/pages/profile/profile' },
]

/** 水平滑动最小位移（px） */
const SWIPE_THRESHOLD = 50
/** 水平位移需明显大于垂直位移，避免和滚动 / 下拉刷新冲突 */
const HORIZONTAL_RATIO = 1.1

/** 兼容 weex / 小程序 / H5 多套触摸坐标字段 */
function pickPoint(event) {
  const list = event && event.touches && event.touches.length
    ? event.touches
    : event && event.changedTouches && event.changedTouches.length
      ? event.changedTouches
      : null
  const touch = list ? list[0] : event
  const x = touch
    ? touch.clientX ?? touch.pageX ?? touch.screenX ?? touch.x ?? 0
    : 0
  const y = touch
    ? touch.clientY ?? touch.pageY ?? touch.screenY ?? touch.y ?? 0
    : 0
  return { x, y }
}

/** 根据当前页与滑动方向解析相邻 Tab 地址；无相邻页返回 null */
function resolveTarget(currentKey, direction) {
  const index = TABS.findIndex((tab) => tab.key === currentKey)
  if (index < 0) return null
  if (direction === 'left' && index < TABS.length - 1) return TABS[index + 1].url
  if (direction === 'right' && index > 0) return TABS[index - 1].url
  return null
}

export function useSwipeTabs(currentKey) {
  let startX = 0
  let startY = 0
  let tracking = false
  let switched = false

  function onTouchStart(event) {
    const point = pickPoint(event)
    startX = point.x
    startY = point.y
    tracking = true
    switched = false
  }

  function onTouchMove(event) {
    if (!tracking || switched) return
    const point = pickPoint(event)
    const dx = point.x - startX
    const dy = point.y - startY

    if (Math.abs(dx) < SWIPE_THRESHOLD) return
    if (Math.abs(dx) < Math.abs(dy) * HORIZONTAL_RATIO) return

    // #ifdef APP-PLUS
    switched = true
    const direction = dx < 0 ? 'left' : 'right'
    const targetUrl = resolveTarget(currentKey, direction)
    if (targetUrl) uni.reLaunch({ url: targetUrl })
    // #endif
  }

  function onTouchEnd() {
    tracking = false
    switched = false
  }

  /** weex 原生 swipe 手势兜底：事件对象带 direction（left/right/up/down） */
  function onSwipe(event) {
    const direction = event && event.direction
    if (direction !== 'left' && direction !== 'right') return
    // #ifdef APP-PLUS
    const targetUrl = resolveTarget(currentKey, direction)
    if (targetUrl) uni.reLaunch({ url: targetUrl })
    // #endif
  }

  return { onTouchStart, onTouchMove, onTouchEnd, onSwipe }
}
