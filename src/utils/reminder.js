import { checkNoteReminders, dismissNoteReminder } from './store.js'
import { remindLabel } from './format.js'

/** 提醒振动 + 响铃持续时长：30 秒（点弹窗或到时自动停）。 */
const ALERT_DURATION = 30 * 1000

let alertTimer = null   // 30 秒超时
let vibTimer = null    // 振动循环
let ringTimer = null   // 响铃循环
let ringtoneRef = null // App 端 Ringtone 对象引用，便于停止

/* ---------------- App（5+）通道 ---------------- */

function appVibrateOnce() {
  // #ifdef APP-PLUS
  try {
    if (typeof plus === 'undefined' || !plus.device) return
    if (typeof plus.device.vibrate === 'function') plus.device.vibrate(400)
    else if (typeof plus.vibrate === 'function') plus.vibrate(400)
  } catch (e) {
    console.error('[reminder] vibrate failed', e)
  }
  // #endif
}

function appRingOnce() {
  // #ifdef APP-PLUS
  try {
    if (typeof plus === 'undefined') return
    // 优先 5+ 原生蜂鸣（标准基座支持最稳）
    if (plus.device && typeof plus.device.beep === 'function') {
      plus.device.beep(1)
      return
    }
    // 兜底：RingtoneManager 播系统通知音，缓存引用便于 stop
    if (!plus.android) return
    const main = plus.android.runtimeMainActivity()
    const RingtoneManager = plus.android.importClass('android.media.RingtoneManager')
    // 通知音=2，回退铃声=1，再回退闹钟=4
    let uri = RingtoneManager.getDefaultUri(2)
    if (!uri) uri = RingtoneManager.getDefaultUri(1)
    if (!uri) uri = RingtoneManager.getDefaultUri(4)
    if (!uri) { console.warn('[reminder] no system ringtone uri'); return }
    const ringtone = RingtoneManager.getRingtone(main, uri)
    if (!ringtone) return
    plus.android.importClass(ringtone)
    ringtoneRef = ringtone
    ringtone.play()
  } catch (e) {
    console.error('[reminder] ring failed', e)
  }
  // #endif
}

/* ---------------- H5 通道 ---------------- */

/** H5 端用 Web Audio 播一声短提示音。 */
function playBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.18, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
    osc.start()
    osc.stop(ctx.currentTime + 0.6)
    osc.onended = () => { ctx.close() }
  } catch (e) {}
}

function h5VibrateOnce() {
  try {
    if (window.navigator && typeof navigator.vibrate === 'function') navigator.vibrate([400, 500])
  } catch (e) {}
}

/* ---------------- 振动 + 响铃循环控制 ---------------- */

/** 启动持续 30 秒的振动与响铃循环（幂等：先清旧循环）。 */
function startAlert() {
  stopAlert()
  // #ifdef APP-PLUS
  appVibrateOnce()
  appRingOnce()
  vibTimer = setInterval(appVibrateOnce, 900)
  ringTimer = setInterval(appRingOnce, 1200)
  // #endif
  // #ifdef H5
  h5VibrateOnce()
  playBeep()
  vibTimer = setInterval(h5VibrateOnce, 900)
  ringTimer = setInterval(playBeep, 1200)
  // #endif
  alertTimer = setTimeout(stopAlert, ALERT_DURATION)
}

/** 停止振动与响铃循环。 */
function stopAlert() {
  if (vibTimer) { clearInterval(vibTimer); vibTimer = null }
  if (ringTimer) { clearInterval(ringTimer); ringTimer = null }
  if (alertTimer) { clearTimeout(alertTimer); alertTimer = null }
  // #ifdef APP-PLUS
  try {
    if (ringtoneRef && typeof ringtoneRef.stop === 'function') ringtoneRef.stop()
  } catch (e) {}
  ringtoneRef = null
  // #endif
}

/**
 * 弹出一条记事提醒。
 * - 振动 + 响铃持续 30 秒，或点弹窗后立即停止；
 * - 点击「知道了」→ 确认消除，不再重复提醒；
 * - 点击「稍后提醒」/ 关闭弹窗 → 不消除，5 分钟后由巡检再次弹出。
 */
function showOne(note, idx) {
  const title = note.title || '未命名记事'
  const content = [note.content, remindLabel(note.remindAt)].filter(Boolean).join('\n')
  setTimeout(() => {
    startAlert()
    uni.showModal({
      title: '🔔 记事提醒',
      content: `${title}${content ? `\n${content}` : ''}`,
      showCancel: true,
      confirmText: '知道了',
      cancelText: '稍后提醒',
      success: (res) => {
        if (res.confirm) {
          dismissNoteReminder(note.id)
        }
        // 取消 / 稍后 / 关闭：保持未消除，等待下一轮 5 分钟重试
      },
      complete: () => stopAlert(),
    })
  }, idx * 300)
}

/** 扫描到点提醒并弹出；返回本轮弹出的条数。 */
export function fireNoteReminders() {
  let due = []
  try {
    due = checkNoteReminders()
  } catch (e) {
    console.warn('[reminder] check failed', e)
    return
  }
  if (!due.length) return
  due.forEach((note, idx) => showOne(note, idx))
}

let pollingTimer = null

/** 进入前台 / 页面时启动巡检：立即检查一次，之后每 1 分钟巡检。 */
export function startReminderPolling() {
  if (pollingTimer) return
  fireNoteReminders()
  pollingTimer = setInterval(() => fireNoteReminders(), 60 * 1000)
}

/** 离开前台 / 页面时停止巡检与提醒音，避免后台空转。 */
export function stopReminderPolling() {
  stopAlert()
  if (pollingTimer) {
    clearInterval(pollingTimer)
    pollingTimer = null
  }
}
