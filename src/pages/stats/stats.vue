<template>
  <view
    class="stats-page"
    :style="{ paddingBottom: 120 + safeAreaBottom + 'px' }"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
    @swipe="onSwipe"
  >
    <nav-bar title="统计" />

    <view class="stats-body">
      <!-- 月度总览 -->
      <view class="overview-card">
        <view class="overview-head">
          <picker mode="date" fields="month" :value="pickerMonth" @change="changeMonth">
            <view class="month-picker">
              <text>{{ monthText }}</text>
              <text class="month-picker__arrow">▾</text>
            </view>
          </picker>
          <view class="month-now" @click="backThisMonth">本月</view>
        </view>

        <view class="overview-main">
          <view class="overview-block">
            <text class="overview-block__label">本月支出</text>
            <text class="overview-block__value overview-block__value--expense">
              ¥{{ money(expense) }}
            </text>
          </view>
          <view class="overview-block overview-block--right">
            <text class="overview-block__label">本月收入</text>
            <text class="overview-block__value overview-block__value--income">
              ¥{{ money(income) }}
            </text>
          </view>
        </view>

        <view class="overview-balance">
          <text>本月结余</text>
          <text class="overview-balance__value">¥{{ money(balance) }}</text>
        </view>
      </view>

      <!-- 分类占比 -->
      <view class="panel app-card">
        <view class="panel-head">
          <text class="panel-title">分类占比</text>
          <view class="seg">
            <view
              class="seg-item"
              :class="{ 'is-active': catType === 'expense' }"
              @click="catType = 'expense'"
            >
              支出
            </view>
            <view
              class="seg-item"
              :class="{ 'is-active': catType === 'income' }"
              @click="catType = 'income'"
            >
              收入
            </view>
          </view>
        </view>

        <view v-if="breakdown.list.length" class="cat-list">
          <view v-for="item in breakdown.list" :key="item.categoryId || item.name" class="cat-row">
            <view class="cat-icon" :class="catType">
              <text>{{ item.icon }}</text>
            </view>
            <view class="cat-main">
              <view class="cat-line">
                <text class="cat-name">{{ item.name }}</text>
                <text class="cat-amount">¥{{ money(item.amount) }}</text>
              </view>
              <view class="cat-track">
                <view
                  class="cat-bar"
                  :class="catType"
                  :style="{ width: item.percent + '%' }"
                ></view>
              </view>
            </view>
            <text class="cat-percent">{{ item.percent }}%</text>
          </view>
        </view>
        <view v-else class="panel-empty">
          <text class="panel-empty__icon">📊</text>
          <text class="panel-empty__text">该月暂无{{ catType === 'expense' ? '支出' : '收入' }}账目</text>
        </view>
      </view>

      <!-- 近 6 月趋势 -->
      <view class="panel app-card">
        <view class="panel-head">
          <text class="panel-title">近 6 个月收支趋势</text>
        </view>

        <view class="trend-chart">
          <view
            v-for="monthItem in trend"
            :key="monthItem.month"
            class="trend-col"
            @click="selectMonth(monthItem.month)"
          >
            <view class="trend-bars">
              <view
                class="trend-bar trend-bar--income"
                :style="{ height: barHeight(monthItem.income) }"
              ></view>
              <view
                class="trend-bar trend-bar--expense"
                :style="{ height: barHeight(monthItem.expense) }"
              ></view>
            </view>
            <text
              class="trend-label"
              :class="{ 'is-active': monthItem.month === store.selectedMonth }"
            >
              {{ monthItem.label }}
            </text>
          </view>
        </view>

        <view class="trend-legend">
          <view class="legend-item">
            <view class="legend-dot legend-dot--income"></view>
            <text>收入</text>
          </view>
          <view class="legend-item">
            <view class="legend-dot legend-dot--expense"></view>
            <text>支出</text>
          </view>
          <text class="trend-tip">点击柱体可切换月份</text>
        </view>
      </view>
    </view>

    <tab-bar current="stats" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onPullDownRefresh } from '@dcloudio/uni-app'
import {
  store,
  monthIncome,
  monthExpense,
  monthBalance,
  categoryBreakdown,
  monthlyTrend,
  selectMonth,
  refreshFromCloud,
} from '@/utils/store.js'
import { money, monthLabel, currentMonth } from '@/utils/format.js'
import { safeAreaBottom } from '@/utils/system.js'
import { useSwipeTabs } from '@/utils/swipeTabs.js'

const { onTouchStart, onTouchMove, onTouchEnd, onSwipe } = useSwipeTabs('stats')

onPullDownRefresh(async () => {
  await refreshFromCloud()
  uni.stopPullDownRefresh()
})

const catType = ref('expense')

const monthText = computed(() => monthLabel(store.selectedMonth))
const pickerMonth = computed(() => `${store.selectedMonth}-01`)

const income = computed(() => monthIncome(store.selectedMonth))
const expense = computed(() => monthExpense(store.selectedMonth))
const balance = computed(() => monthBalance(store.selectedMonth))

const breakdown = computed(() => categoryBreakdown(store.selectedMonth, catType.value))
const trend = computed(() => monthlyTrend(6))

const trendMax = computed(() =>
  Math.max(
    1,
    ...trend.value.flatMap((item) => [item.income, item.expense]),
  ),
)

function barHeight(value) {
  if (!value) return '2%'
  return `${Math.max(4, Math.round((value / trendMax.value) * 100))}%`
}

function changeMonth(event) {
  selectMonth(event.detail.value.slice(0, 7))
}

function backThisMonth() {
  selectMonth(currentMonth())
}
</script>

<style src="./stats.css"></style>
