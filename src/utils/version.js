/**
 * 客户端版本检测与应用内更新。
 *
 * 单一事实源在后端：GET /api/v1/app-version/ 返回当前发布的最新版本
 * （versionName / versionCode / apkUrl / releaseNotes / forceUpdate）。
 * 本地 manifest.json 只代表「当前已安装版本」，用于和后端版本号比对；
 * App / H5 / 小程序展示的最新版本号都以后端返回为准，保证三端一致。
 *
 * - App（APP-PLUS）：检测到新版本时下载 APK 并调起系统安装，无需卸载旧版。
 * - H5：无安装能力，仅展示后端最新版本号（下载入口仍走 /apk/ 链接）。
 * - 小程序：无 APK 安装能力，仅做版本信息读取，不触发安装。
 */

import manifest from '@/manifest.json'
import { apiRequest } from './api.js'

/** 当前已安装版本：App 端取系统安装包版本（plus.runtime），H5/小程序回退打包 manifest。 */
export function getCurrentVersion() {
  let versionName = String(manifest.versionName || '1.0.0')
  let versionCode = Number(manifest.versionCode || 0) || 0
  // #ifdef APP-PLUS
  try {
    if (typeof plus !== 'undefined' && plus.runtime) {
      const runtimeName = String(plus.runtime.version || '')
      const runtimeCode = Number(plus.runtime.versionCode) || 0
      if (runtimeName) versionName = runtimeName
      if (runtimeCode > 0) versionCode = runtimeCode
    }
  } catch (error) {
    // 读取失败时回退 manifest 打包版本
  }
  // #endif
  return { versionName, versionCode }
}

/** 拉取后端发布的最新版本信息；失败时抛错，由调用方兜底为静默忽略。 */
export function fetchLatestVersion() {
  return apiRequest('/app-version/', { method: 'GET' })
}

/** 按 versionCode（整数）判断是否有更新；后端缺 versionCode 时回退语义化版本比较。 */
export function hasUpdate(latest, current) {
  if (!latest) return false
  const latestCode = Number(latest.versionCode)
  const currentCode = Number(current.versionCode)
  if (latestCode > 0 && currentCode > 0) {
    return latestCode > currentCode
  }
  return compareVersionName(latest.versionName, current.versionName) > 0
}

/** 语义化版本号比较：a > b 返回 1，相等 0，a < b 返回 -1。 */
export function compareVersionName(a, b) {
  const parse = (v) =>
    String(v || '')
      .replace(/^v/, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0)
  const pa = parse(a)
  const pb = parse(b)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1
    if ((pa[i] || 0) < (pb[i] || 0)) return -1
  }
  return 0
}

/**
 * App 端下载最新 APK 并调起安装（仅 APP-PLUS 环境）。
 * @param {string} apkUrl APK 下载地址
 * @param {(ratio:number)=>void} [onProgress] 下载进度回调（0~1）
 * @returns {Promise<boolean>} 安装流程已触发
 */
export function downloadAndInstallApk(apkUrl, onProgress) {
  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    if (typeof plus === 'undefined' || !plus.downloader) {
      reject(new Error('当前运行环境不支持应用内更新'))
      return
    }
    const task = plus.downloader.createDownload(
      apkUrl,
      { filename: '_grant_update.apk', timeout: 60000 },
      (download, status) => {
        if (status !== 200 || !download || !download.filename) {
          reject(new Error('新版本下载失败，请稍后重试'))
          return
        }
        plus.runtime.install(
          download.filename,
          { force: false },
          () => resolve(true),
          (error) => reject(new Error('安装失败，请手动安装新版'))
        )
      }
    )
    task.addEventListener('statechanged', (state) => {
      if (onProgress && state.totalSize > 0) {
        onProgress(Math.min(1, state.downloadedSize / state.totalSize))
      }
    })
    task.start()
    // #endif

    // #ifndef APP-PLUS
    reject(new Error('当前环境不支持应用内安装'))
    // #endif
  })
}
