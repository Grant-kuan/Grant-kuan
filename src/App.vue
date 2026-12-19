<script>
import { getCurrentUserId, initAuth } from './utils/auth.js'
import { fetchSnapshot } from './utils/api.js'
import { initStore } from './utils/store.js'
import { checkHotUpdate } from './utils/version.js'

let hasShown = false
let sessionCheckTimer = null

function checkSession() {
  const userId = getCurrentUserId()
  if (!userId) return
  fetchSnapshot(userId).catch((error) => {
    if (error.statusCode !== 401) {
      console.warn('[auth] 检查登录状态失败', error)
    }
  })
}

export default {
  onLaunch() {
    initAuth()
    // 模块加载时已初始化一次，这里保证 App 启动时数据就绪（幂等）
    initStore()
    // App 端静默检查 wgt 热更新：有新资源包则下载安装并重启；失败不阻塞使用
    void checkHotUpdate()
  },
  onShow() {
    if (sessionCheckTimer) clearInterval(sessionCheckTimer)
    if (hasShown) checkSession()
    hasShown = true
    if (getCurrentUserId()) {
      sessionCheckTimer = setInterval(checkSession, 30000)
    }
  },
  onHide() {
    if (sessionCheckTimer) {
      clearInterval(sessionCheckTimer)
      sessionCheckTimer = null
    }
  },
}
</script>
