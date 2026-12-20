/**
 * App 宿主全局容器。
 *
 * 背景：uni-app App 端打包时，普通 vue 页面打进 app-service 包，每个 nvue 页面
 * 独立成包；被两者静态 import 的 ESM 模块会被各自内联一份，模块顶层创建的
 * reactive 单例因此出现「两份独立副本」，vue 页面与 nvue 页面内存数据不互通
 * （表现为：记一笔写入的账单，账单 nvue 页汇总与列表都看不到）。
 *
 * 官方共享状态方案为 vuex / uni.storage / globalData。本工具采用 globalData
 * 同源思路：把状态实例挂到 getApp().globalData 这个 App 宿主对象上，
 * vue 包与 nvue 包经同一宿主取到同一份实例；宿主未就绪时回退 globalThis 兜底。
 */

function getAppInstance() {
  if (typeof getApp === 'function') {
    try {
      return getApp({ allowDefault: true })
    } catch (error) {
      return null
    }
  }
  return null
}

/**
 * 按 key 取宿主全局单例；不存在则用 factory 创建后挂载。
 *
 * 以 globalThis 兜底桶为主桶，App 宿主 globalData 作为镜像：
 *  - 任一桶已存在实例就复用，避免 getApp 就绪前后分支不同、在两个桶各建一份
 *    （H5 容器化后曾出现面板拿到空副本、种子账户/分类读不到）；
 *  - 新建实例同时写入两桶，App 端 vue 包 / nvue 包经 globalData 仍能共享。
 * @param {string} key 全局键名
 * @param {() => any} factory 实例工厂（仅首次调用）
 * @returns {any} 全局唯一实例
 */
export function getGlobal(key, factory) {
  const bucket = (globalThis.__grantGlobal = globalThis.__grantGlobal || {})
  if (bucket[key]) return bucket[key]

  const app = getAppInstance()
  if (app) {
    if (!app.globalData) app.globalData = {}
    if (app.globalData[key]) {
      bucket[key] = app.globalData[key]
      return bucket[key]
    }
  }

  const instance = factory()
  bucket[key] = instance
  if (app) app.globalData[key] = instance
  return instance
}
