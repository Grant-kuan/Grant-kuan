<template>
  <view
    class="home"
    :style="{ paddingBottom: 100 + safeAreaBottom + 'px' }"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
    @swipe="onSwipe"
  >
    <!-- 顶部问候（状态栏占位 + 右侧避让微信胶囊） -->
    <view class="home-header" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="home-header__inner" :style="{ paddingRight: menuRightSpace + 'px' }">
        <view class="home-greeting">
          <text class="home-greeting__hello" :style="{ color: greetingColor() }">
            {{ greetingText }}，{{ nickname }}
          </text>
          <text class="home-greeting__date">{{ todayLabel }}</text>
        </view>
        <view class="home-avatar" @click="goMine">
          <text class="home-avatar__text">{{ avatarText }}</text>
        </view>
      </view>
    </view>

    <view class="home-body">
      <!-- 资产概览卡 -->
      <view class="asset-card" @click="goBill">
        <view class="asset-card__top">
          <view class="asset-card__label-wrap">
            <text class="asset-card__label">总资产（元）</text>
            <text class="asset-card__month">{{ monthText }}</text>
          </view>
          <text class="asset-card__link">账单明细 ›</text>
        </view>
        <text class="asset-card__total">¥ {{ money(total) }}</text>
        <view class="asset-card__stats">
          <view class="asset-stat">
            <text class="asset-stat__label">本月收入</text>
            <text class="asset-stat__value">¥ {{ money(income) }}</text>
          </view>
          <view class="asset-stat">
            <text class="asset-stat__label">本月支出</text>
            <text class="asset-stat__value">¥ {{ money(expense) }}</text>
          </view>
          <view class="asset-stat">
            <text class="asset-stat__label">本月结余</text>
            <text class="asset-stat__value">¥ {{ money(balance) }}</text>
          </view>
        </view>
      </view>

      <!-- 快捷入口 -->
      <view class="quick-grid">
        <view class="quick-item" @click="goAdd">
          <view class="quick-icon quick-icon--add"><text>✏️</text></view>
          <text class="quick-name">记一笔</text>
          <text class="quick-desc">快速记账</text>
        </view>
        <view class="quick-item" @click="goBill">
          <view class="quick-icon quick-icon--bill"><text>📒</text></view>
          <text class="quick-name">账单</text>
          <text class="quick-desc">收支明细</text>
        </view>
        <view class="quick-item" @click="goStats">
          <view class="quick-icon quick-icon--stats"><text>📊</text></view>
          <text class="quick-name">统计</text>
          <text class="quick-desc">分类趋势</text>
        </view>
        <view class="quick-item" @click="goBudget">
          <view class="quick-icon quick-icon--budget"><text>🎯</text></view>
          <text class="quick-name">预算</text>
          <text class="quick-desc">月度预算</text>
        </view>
      </view>

      <!-- 记事本入口 -->
      <view class="notes-entry" @click="goNotes">
        <view class="notes-entry__icon"><text>📝</text></view>
        <view class="notes-entry__main">
          <text class="notes-entry__title">记事本</text>
          <text class="notes-entry__desc">{{ notesCount ? `已记录 ${notesCount} 条 · 灵感、待办与备忘` : '记录灵感、待办与生活点滴' }}</text>
        </view>
        <text class="notes-entry__arrow">›</text>
      </view>

      <!-- 最近记事明细 -->
      <view v-if="recentNotes.length" class="note-mini app-card">
        <view
          v-for="note in recentNotes"
          :key="note.id"
          class="note-mini__row"
          @click="goNotes"
        >
          <view class="note-mini__tag">
            <text class="note-mini__icon">{{ note.categoryIcon }}</text>
            <text class="note-mini__cat">{{ note.categoryName }}</text>
          </view>
          <view class="note-mini__main">
            <text class="note-mini__title">{{ note.title || '未命名记事' }}</text>
            <text class="note-mini__content" lines="1">{{ note.content }}</text>
          </view>
        </view>
      </view>

      <!-- 本月预算迷你进度 -->
      <view v-if="budget > 0" class="budget-mini app-card" @click="goBudget">
        <view class="budget-mini__head">
          <text class="budget-mini__title">本月预算</text>
          <text class="budget-mini__more">
            {{ budgetStatus === 'over' ? '已超支' : '剩余 ¥' + money(budgetRemaining) }} ›
          </text>
        </view>
        <view class="budget-mini__track">
          <view
            class="budget-mini__bar"
            :class="budgetStatus"
            :style="{ width: budgetPercent + '%' }"
          ></view>
        </view>
        <view class="budget-mini__foot">
          <text>已支出 ¥{{ money(expense) }}</text>
          <text>预算 ¥{{ money(budget) }}</text>
        </view>
      </view>

      <!-- 最近账单 -->
      <view class="section-head">
        <text class="section-head__title">最近账单</text>
        <text class="section-head__more" @click="goBill">查看全部 ›</text>
      </view>

      <view v-if="recentRecords.length" class="record-card">
        <view
          v-for="record in recentRecords"
          :key="record.id"
          class="record-row"
          @click="goBill"
        >
          <view class="record-icon" :class="record.type">
            <text>{{ record.categoryIcon }}</text>
          </view>
          <view class="record-main">
            <text class="record-title">{{ record.categoryName }}</text>
            <text class="record-sub">{{ record.accountName }} · {{ dateLabel(record.date) }}</text>
          </view>
          <text class="record-amount" :class="record.type">
            {{ record.type === 'income' ? '+' : '-' }}¥{{ money(record.amount) }}
          </text>
        </view>
      </view>

      <empty
        v-else
        icon="🧾"
        title="还没有账单"
        @action="goAdd"
      />
    </view>

    <tab-bar current="home" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow, onHide, onUnload, onPullDownRefresh } from '@dcloudio/uni-app'
import {
  store,
  monthIncome,
  monthExpense,
  monthBalance,
  totalAssets,
  recordsOfMonth,
  refreshFromCloud,
} from '@/utils/store.js'
import {
  money,
  greeting,
  greetingColor,
  monthLabel,
  dateLabel,
  dateLabelWithWeek,
  toDateStr,
} from '@/utils/format.js'
import { statusBarHeight, menuRightSpace, safeAreaBottom } from '@/utils/system.js'
import { useSwipeTabs } from '@/utils/swipeTabs.js'
import { startReminderPolling, stopReminderPolling } from '@/utils/reminder.js'
import { auth } from '@/utils/auth.js'
import {
  getCurrentVersion,
  fetchLatestVersion,
  hasUpdate,
  downloadAndInstallApk,
} from '@/utils/version.js'

const { onTouchStart, onTouchMove, onTouchEnd, onSwipe } = useSwipeTabs('home')

/* ===================== 版本更新检测（首页弹窗提示） ===================== */
const currentVersion = getCurrentVersion()
const latestVersion = ref(null)
const updateAvailable = ref(false)
const installing = ref(false)
let updatePrompted = false

async function refreshVersion() {
  try {
    const latest = await fetchLatestVersion()
    latestVersion.value = latest
    updateAvailable.value = hasUpdate(latest, currentVersion)
    // #ifdef APP-PLUS
    if (updateAvailable.value && !updatePrompted) {
      updatePrompted = true
      promptUpdate()
    }
    // #endif
  } catch (error) {
    // 版本检测失败不阻塞使用，静默保持本地版本展示
    console.warn('[version] 检测新版本失败', error)
  }
}

function promptUpdate() {
  const latest = latestVersion.value
  if (!latest || !updateAvailable.value || installing.value) return
  const notes = latest.releaseNotes || '发现新版本，建议更新后使用。'
  const force = !!latest.forceUpdate
  uni.showModal({
    title: `发现新版本 v${latest.versionName}`,
    content: force ? `${notes}\n（当前版本必须更新后才能继续使用）` : notes,
    confirmText: '立即更新',
    cancelText: force ? '' : '稍后',
    showCancel: !force,
    // 强更：点击遮罩 / 返回键关闭弹窗不生效，必须走更新流程
    maskClose: false,
    success: (res) => {
      if (res.confirm) {
        startUpdate()
      } else if (force) {
        // 强更状态下尝试取消：重新弹出更新框，不允许跳过
        promptUpdate()
      }
    },
  })
}

async function startUpdate() {
  const latest = latestVersion.value
  if (!latest?.apkUrl) return
  installing.value = true
  let waitingBox = null
  // #ifdef APP-PLUS
  if (plus.nativeUI) waitingBox = plus.nativeUI.showWaiting('准备下载…')
  // #endif
  let lastPercent = -1
  try {
    await downloadAndInstallApk(latest.apkUrl, (ratio) => {
      // 仅在整数百分比变化时更新标题，避免高频刷新造成闪烁
      const percent = Math.round(ratio * 100)
      if (percent === lastPercent) return
      lastPercent = percent
      // #ifdef APP-PLUS
      if (waitingBox) waitingBox.setTitle(`下载中 ${percent}%`)
      // #endif
    })
  } catch (error) {
    // #ifdef APP-PLUS
    offerBrowserDownload(latest.apkUrl, error.message)
    // #endif
    // #ifndef APP-PLUS
    uni.showToast({ title: error.message || '更新失败，请稍后重试', icon: 'none' })
    // #endif
  } finally {
    // #ifdef APP-PLUS
    if (waitingBox) {
      waitingBox.close()
      waitingBox = null
    }
    // #endif
    installing.value = false
  }
}

// App 内下载器失效时的兜底：用系统浏览器打开 APK 链接，走浏览器下载与安装
function offerBrowserDownload(apkUrl, message) {
  if (!apkUrl || typeof plus === 'undefined' || !plus.runtime) return
  const latest = latestVersion.value
  const force = !!latest?.forceUpdate
  uni.showModal({
    title: '应用内下载未能完成',
    content: `${message || '更新包下载失败'}。是否改用手机浏览器下载安装？`,
    confirmText: '浏览器下载',
    cancelText: force ? '' : '取消',
    showCancel: !force,
    maskClose: false,
    success: (res) => {
      if (res.confirm) {
        plus.runtime.openURL(apkUrl)
      } else if (force) {
        offerBrowserDownload(apkUrl, message)
      }
    },
  })
}

onShow(() => {
  refreshVersion()
  startReminderPolling()
})

onHide(() => {
  stopReminderPolling()
})

onUnload(() => {
  stopReminderPolling()
})

onPullDownRefresh(async () => {
  await refreshFromCloud()
  await refreshVersion()
  uni.stopPullDownRefresh()
})

const nickname = computed(() => {
  const user = auth.currentUser
  if (!user) return '记账人'
  return (user.nickname || '').trim() || user.phone || '微信用户'
})
const avatarText = computed(() => (nickname.value || '记').slice(0, 1))
const greetingText = computed(() => greeting())
const todayLabel = computed(() => dateLabelWithWeek(toDateStr()))
const monthText = computed(() => monthLabel(store.selectedMonth))

const income = computed(() => monthIncome(store.selectedMonth))
const expense = computed(() => monthExpense(store.selectedMonth))
const balance = computed(() => monthBalance(store.selectedMonth))
const total = computed(() => totalAssets())

const budget = computed(() => Number(store.budgets[store.selectedMonth] || 0))
const budgetRemaining = computed(() => budget.value - expense.value)
const budgetPercent = computed(() => {
  if (!budget.value) return 0
  return Math.min(100, Math.max(0, (expense.value / budget.value) * 100))
})
const budgetStatus = computed(() => {
  if (!budget.value) return 'normal'
  const ratio = expense.value / budget.value
  if (ratio >= 1) return 'over'
  if (ratio >= 0.7) return 'warning'
  return 'normal'
})

const recentRecords = computed(() =>
  recordsOfMonth(store.selectedMonth)
    .filter((r) => r.type === 'expense')
    .slice()
    .sort((a, b) => {
      const dateCompare = String(b.date || '').localeCompare(String(a.date || ''))
      if (dateCompare !== 0) return dateCompare
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    })
    .slice(0, 3),
)

const notesCount = computed(() => store.notes.length)

const recentNotes = computed(() =>
  store.notes
    .slice()
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .slice(0, 3),
)

function goBill() {
  uni.reLaunch({ url: '/pages/bill/bill' })
}
function goStats() {
  uni.reLaunch({ url: '/pages/stats/stats' })
}
function goMine() {
  uni.reLaunch({ url: '/pages/profile/profile' })
}
function goAdd() {
  uni.navigateTo({ url: '/pages/add/add' })
}
function goBudget() {
  uni.navigateTo({ url: '/pages/budget/budget' })
}
function goNotes() {
  uni.navigateTo({ url: '/pages/notes/notes' })
}
</script>

<style src="./index.css"></style>
