<template>
  <view class="budget-page">
    <nav-bar title="预算" :show-back="true" />

    <view class="budget-body">
      <!-- 月份切换 -->
      <view class="month-bar">
        <picker mode="date" fields="month" :value="pickerMonth" @change="changeMonth">
          <view class="month-picker">
            <text>{{ monthText }}</text>
            <text class="month-picker__arrow">▾</text>
          </view>
        </picker>
        <view class="month-now" @click="backThisMonth">回到本月</view>
      </view>

      <!-- 预算执行概览 -->
      <view class="overview-card">
        <view class="overview-main">
          <view class="overview-left">
            <text class="overview-label">已支出（元）</text>
            <text class="overview-amount">¥{{ money(expense) }}</text>
          </view>
          <view class="overview-right">
            <text class="overview-percent">{{ hasBudget ? percentText : '—' }}</text>
            <text class="overview-percent-label">预算使用率</text>
          </view>
        </view>

        <view class="progress-track">
          <view
            class="progress-value"
            :class="status"
            :style="{ width: progressWidth + '%' }"
          ></view>
        </view>

        <view class="overview-stats">
          <view class="overview-stat">
            <text class="overview-stat__label">预算总额</text>
            <text class="overview-stat__value">{{ hasBudget ? '¥' + money(budget) : '未设置' }}</text>
          </view>
          <view class="overview-stat">
            <text class="overview-stat__label">{{ isOver ? '已超支' : hasBudget ? '剩余可用' : '预算状态' }}</text>
            <text class="overview-stat__value" :class="{ 'is-danger': isOver }">
              {{ isOver ? '¥' + money(overAmount) : hasBudget ? '¥' + money(remaining) : '待设置' }}
            </text>
          </view>
        </view>

        <view v-if="isOver" class="overview-alert">
          <text class="overview-alert__icon">!</text>
          <text class="overview-alert__text">支出已超出预算 ¥{{ money(overAmount) }}，请注意控制开销</text>
        </view>
        <view v-else-if="!hasBudget" class="overview-tip">
          <text>尚未设置{{ monthText }}预算，在下方输入金额即可开始规划</text>
        </view>
      </view>

      <!-- 设置预算 -->
      <view class="set-card app-card">
        <text class="set-caption">{{ monthText }}预算（元）</text>
        <view class="set-input-wrap">
          <text class="set-symbol">¥</text>
          <input
            v-model="budgetInput"
            class="set-input"
            type="digit"
            placeholder="请输入增加金额"
            placeholder-class="set-placeholder"
          />
        </view>
        <button class="set-btn" @click="saveBudget">预算</button>
      </view>

      <!-- 历史预算 -->
      <view v-if="budgetList.length" class="history">
        <text class="history-title">各月预算</text>
        <view class="history-card app-card">
          <view
            v-for="item in budgetList"
            :key="item.month"
            class="history-row"
            @click="switchTo(item.month)"
          >
            <view class="history-main">
              <view class="history-line">
                <text class="history-month">{{ monthLabel(item.month) }}</text>
                <text class="history-amount">¥{{ money(item.amount) }}</text>
              </view>
              <view class="history-track">
                <view
                  class="history-bar"
                  :class="item.status"
                  :style="{ width: item.percent + '%' }"
                ></view>
              </view>
            </view>
            <text class="history-percent" :class="item.status">{{ item.percentText }}</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import {
  store,
  monthExpense,
  addMonthlyBudget,
  selectMonth,
} from '@/utils/store.js'
import { money, monthLabel, currentMonth } from '@/utils/format.js'

const budgetInput = ref('')

const monthText = computed(() => monthLabel(store.selectedMonth))
const pickerMonth = computed(() => `${store.selectedMonth}-01`)

const expense = computed(() => monthExpense(store.selectedMonth))
const budget = computed(() => Number(store.budgets[store.selectedMonth] || 0))
const hasBudget = computed(() => budget.value > 0)

const ratio = computed(() => (hasBudget.value ? expense.value / budget.value : 0))
const progressWidth = computed(() => Math.min(100, Math.max(0, ratio.value * 100)))
const percentText = computed(() => `${Math.round(ratio.value * 100)}%`)
const status = computed(() => {
  if (!hasBudget.value) return 'none'
  if (ratio.value >= 1) return 'over'
  if (ratio.value >= 0.7) return 'warning'
  return 'normal'
})
const remaining = computed(() => budget.value - expense.value)
const isOver = computed(() => hasBudget.value && expense.value > budget.value)
const overAmount = computed(() => Math.max(expense.value - budget.value, 0))

const budgetList = computed(() =>
  Object.keys(store.budgets)
    .sort((a, b) => b.localeCompare(a))
    .map((month) => {
      const amount = Number(store.budgets[month] || 0)
      const used = monthExpense(month)
      const r = amount > 0 ? used / amount : 0
      return {
        month,
        amount,
        used,
        percent: Math.min(100, Math.max(0, r * 100)),
        percentText: `${Math.round(r * 100)}%`,
        status: r >= 1 ? 'over' : r >= 0.7 ? 'warning' : 'normal',
      }
    }),
)

watch(
  () => store.selectedMonth,
  () => {
    budgetInput.value = ''
  },
)

function changeMonth(event) {
  selectMonth(event.detail.value.slice(0, 7))
}

function backThisMonth() {
  selectMonth(currentMonth())
}

function switchTo(month) {
  selectMonth(month)
}

function saveBudget() {
  if (!budgetInput.value.trim()) {
    uni.showToast({ title: '请输入增加金额', icon: 'none' })
    return
  }
  const result = addMonthlyBudget(store.selectedMonth, budgetInput.value)
  uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
  if (result.ok) budgetInput.value = ''
}
</script>

<style src="./budget.css"></style>
