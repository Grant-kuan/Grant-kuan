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

/* ===================== 热更新（wgt 资源包） ===================== */

// 本地已安装的 wgt 资源版本号（记录在存储里，用于和后端 wgtVersion 比对）。
const WGT_VERSION_KEY = 'grant_wgt_version_v1'

/** 读取本地已安装的 wgt 资源版本号（未安装过返回空串）。 */
export function getLocalWgtVersion() {
  try {
    return String(uni.getStorageSync(WGT_VERSION_KEY) || '')
  } catch (error) {
    return ''
  }
}

function setLocalWgtVersion(version) {
  try {
    uni.setStorageSync(WGT_VERSION_KEY, String(version || ''))
  } catch (error) {
    console.warn('[wgt] 保存资源版本失败', error)
  }
}

/**
 * 判断是否有可下发的热更新包：后端 wgtUrl 与 wgtVersion 均非空，且 wgtVersion
 * 与本地已安装版本不一致。wgtVersion 为空表示当前没有热更新包，走 APK 全量更新。
 */
export function hasWgtUpdate(latest) {
  if (!latest || !latest.wgtUrl || !latest.wgtVersion) return false
  return String(latest.wgtVersion) !== getLocalWgtVersion()
}

/**
 * 下载 wgt 资源包并安装，安装成功后重启 App 生效（仅 APP-PLUS）。
 *
 * wgt 只含 JS/UI 资源，不能更新原生层、权限与 SDK；这类变更仍需 APK 全量安装。
 * 安装成功回调后写入本地 wgtVersion 并重启，避免下次启动重复安装。
 *
 * @param {string} wgtUrl wgt 包下载地址
 * @param {string} wgtVersion 后端资源版本号（安装成功后记录）
 * @param {(ratio:number)=>void} [onProgress] 下载进度回调（0~1）
 * @returns {Promise<boolean>} 安装流程已触发
 */
export function downloadAndInstallWgt(wgtUrl, wgtVersion, onProgress) {
  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    if (typeof plus === 'undefined' || !plus.downloader) {
      reject(new Error('当前运行环境不支持热更新'))
      return
    }

    const filename = `_doc/update/_grant_wgt_${Date.now()}.wgt`
    const task = plus.downloader.createDownload(
      wgtUrl,
      { filename, timeout: 60000, retry: 2 },
      (download, status) => {
        if (status !== 200 || !download || !download.filename) {
          reject(new Error('热更新包下载失败，请检查网络后重试'))
          return
        }
        plus.runtime.install(
          download.filename,
          { force: true },
          () => {
            setLocalWgtVersion(wgtVersion)
            // 资源包安装完成后重启，使新资源生效
            plus.runtime.restart()
            resolve(true)
          },
          (error) => reject(new Error((error && error.message) || '热更新包安装失败')),
        )
      },
    )
    task.addEventListener('statechanged', (state) => {
      if (state.totalSize > 0 && onProgress) {
        onProgress(Math.min(1, state.downloadedSize / state.totalSize))
      }
    })
    task.start()
    // #endif

    // #ifndef APP-PLUS
    reject(new Error('当前环境不支持热更新'))
    // #endif
  })
}

/**
 * 启动时静默检查热更新：有新 wgt 则下载安装并重启；无更新或失败均不阻塞使用。
 * @returns {Promise<{updated:boolean, error?:any}>}
 */
export async function checkHotUpdate() {
  // #ifndef APP-PLUS
  return { updated: false }
  // #endif
  // #ifdef APP-PLUS
  try {
    const latest = await fetchLatestVersion()
    if (!hasWgtUpdate(latest)) return { updated: false }
    await downloadAndInstallWgt(latest.wgtUrl, latest.wgtVersion)
    return { updated: true }
  } catch (error) {
    console.warn('[wgt] 热更新检查失败，已跳过', error)
    return { updated: false, error }
  }
  // #endif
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
 * App 端下载最新 APK 并调起系统安装（仅 APP-PLUS 环境）。
 *
 * - 文件名带时间戳，避免复用上次残留/损坏的安装包。
 * - 下载完成后校验本地文件大小，拒绝不完整的包进入安装。
 * - 注意：Android 安装 APK 成功后系统不会回调 5+ 的 success，因此这里
 *   以「安装器已调起」作为 resolve；安装失败由 error 回调 reject。
 *
 * @param {string} apkUrl APK 下载地址
 * @param {(ratio:number)=>void} [onProgress] 下载进度回调（0~1）
 * @returns {Promise<boolean>} 安装器已被调起
 */
export function downloadAndInstallApk(apkUrl, onProgress) {
  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    if (typeof plus === 'undefined' || !plus.downloader) {
      reject(new Error('当前运行环境不支持应用内更新'))
      return
    }

    const filename = `_doc/update/_grant_update_${Date.now()}.apk`
    const fail = (message) => reject(new Error(message))

    const installApk = (filePath) => {
      plus.runtime.install(
        filePath,
        { force: false },
        () => resolve(true),
        (error) => {
          const reason = error && error.message ? error.message : ''
          fail(`安装未完成${reason ? `：${reason}` : ''}，可手动下载安装；若被系统拦截，请卸载旧版后重试`)
        }
      )
      // Android 安装 APK 成功后不回调 success；安装器一旦调起立即收尾，
      // 避免等待遮罩与系统安装界面叠加造成卡死观感
      setTimeout(() => resolve(true), 100)
    }

    const task = plus.downloader.createDownload(
      apkUrl,
      // downloader 保存路径必须以 _doc/、_downloads/ 等约定前缀开头；
      // 只给裸文件名会落到默认目录，回调路径与读取路径不一致，导致本地文件解析失败。
      { filename, timeout: 60000, retry: 2 },
      (download, status) => {
        if (status !== 200 || !download || !download.filename) {
          fail('新版本下载失败，请检查网络后重试')
          return
        }
        const localPath = download.filename

        // 把相对路径转成安装器可识别的真实路径（file:// 绝对路径）
        const resolveRealPath = (path) =>
          plus.io && typeof plus.io.convertLocalFileSystemURL === 'function'
            ? plus.io.convertLocalFileSystemURL(path) || path
            : path

        plus.io.resolveLocalFileSystemURL(
          localPath,
          (entry) => {
            entry.getMetadata(
              (meta) => {
                // 安卓安装包正常在数 MB 以上，小于 100KB 视为残缺
                if (!meta.size || meta.size < 100 * 1024) {
                  fail('安装包不完整，请重新下载')
                  return
                }
                installApk(resolveRealPath(localPath))
              },
              // 元信息读取失败不直接判死，回退用原路径尝试安装
              () => installApk(resolveRealPath(localPath))
            )
          },
          // 本地条目解析失败也回退原路径安装，避免误报「读取失败」
          () => installApk(resolveRealPath(localPath))
        )
      }
    )
    task.addEventListener('statechanged', (state) => {
      if (state.totalSize > 0 && onProgress) {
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
