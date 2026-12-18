<template>
  <view
    class="home"
    :style="{ paddingBottom: 100 + safeAreaBottom + 'px' }"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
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
        <text class="asset-card__total">¥ {{ money(totalAssets) }}</text>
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
import { computed } from 'vue'
import { onPullDownRefresh } from '@dcloudio/uni-app'
import {
  store,
  monthIncome,
  monthExpense,
  monthBalance,
  totalAssets,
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

const { onTouchStart, onTouchMove, onTouchEnd } = useSwipeTabs('home')

onPullDownRefresh(async () => {
  await refreshFromCloud()
  uni.stopPullDownRefresh()
})

const nickname = computed(() => store.profile.nickname || '记账人')
const avatarText = computed(() => (nickname.value || '记').slice(0, 1))
const greetingText = computed(() => greeting())
const todayLabel = computed(() => dateLabelWithWeek(toDateStr()))
const monthText = computed(() => monthLabel(store.selectedMonth))

const income = computed(() => monthIncome(store.selectedMonth))
const expense = computed(() => monthExpense(store.selectedMonth))
const balance = computed(() => monthBalance(store.selectedMonth))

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
  [...store.records]
    .sort((a, b) => {
      const dateCompare = String(b.date || '').localeCompare(String(a.date || ''))
      if (dateCompare !== 0) return dateCompare
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    })
    .slice(0, 1),
)

const notesCount = computed(() => store.notes.length)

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
