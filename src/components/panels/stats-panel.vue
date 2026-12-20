<template>
  <view class="stats-panel stats-page panel-scroll">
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

      <!-- 每日汇总日历 -->
      <view class="panel app-card">
        <view class="panel-head">
          <text class="panel-title">每日汇总</text>
        </view>

        <view class="cal-grid">
          <view
            v-for="(cell, i) in calendarCells"
            :key="i"
            class="cal-cell"
            :class="{ 'is-today': cell && cell.date === todayStr, 'is-active': cell && cell.date === selectedDate }"
            @click="openDay(cell)"
          >
            <text v-if="cell" class="cal-day" :class="{ 'is-today-text': cell.date === todayStr }">{{ cell.day }}</text>
            <text v-if="cell && cell.expense" class="cal-amount cal-amount--exp">{{ money(cell.expense) }}</text>
          </view>
        </view>

        <view class="cal-foot">
          <view class="cal-foot-block">
            <text class="cal-foot-label">所选日支出</text>
            <text class="cal-foot-value cal-foot-value--exp">¥{{ money(selectedDay.expense) }}</text>
          </view>
          <view class="cal-foot-block cal-foot-block--right">
            <text class="cal-foot-label">当日笔数</text>
            <text class="cal-foot-value cal-foot-value--count">{{ selectedDay.expenseCount }} 笔</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 当日明细弹窗 -->
    <view v-if="dayModalVisible" class="day-mask" @click="closeDay">
      <view class="day-modal" @click.stop>
        <view class="day-modal__head">
          <text class="day-modal__title">{{ dateLabelWithWeek(selectedDate) }}</text>
          <view class="day-modal__sum">
            <text class="day-modal__sum-label">当日支出</text>
            <text class="day-modal__sum-value">¥{{ money(selectedDay.expense) }}</text>
          </view>
        </view>

        <scroll-view v-if="dayRecords.length" class="day-modal__list" scroll-y>
          <view v-for="record in dayRecords" :key="record.id" class="day-record" @click="openDetail(record)">
            <view :class="['day-record__icon', record.type]">
              <text class="day-record__icon-text">{{ record.categoryIcon }}</text>
            </view>
            <view class="day-record__main">
              <text class="day-record__title">{{ record.categoryName }}</text>
              <text class="day-record__sub">
                {{ record.accountName }}<text v-if="record.note"> · {{ record.note }}</text>
              </text>
            </view>
            <text :class="['day-record__amount', record.type]">
              {{ record.type === 'income' ? '+' : '-' }}¥{{ money(record.amount) }}
            </text>
          </view>
        </scroll-view>
        <view v-else class="day-modal__empty">
          <text class="day-modal__empty-text">当日暂无流水</text>
        </view>

        <view class="day-modal__actions">
          <view class="day-modal__btn" @click="closeDay">
            <text class="day-modal__btn-text">关闭</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 单条详情弹窗（只读） -->
    <view v-if="detailRecord" class="detail-mask" @click="closeDetail">
      <view class="detail-modal" @click.stop>
        <view class="detail-modal__head">
          <text class="detail-modal__type">{{ detailRecord.type === 'income' ? '收入' : '支出' }}</text>
          <text :class="['detail-modal__amount', detailRecord.type]">
            {{ detailRecord.type === 'income' ? '+' : '-' }}¥{{ money(detailRecord.amount) }}
          </text>
        </view>

        <view class="detail-rows">
          <view class="detail-row">
            <text class="detail-row__label">分类</text>
            <view class="detail-row__value">
              <text class="detail-row__icon">{{ detailRecord.categoryIcon }}</text>
              <text class="detail-row__text">{{ detailRecord.categoryName }}</text>
            </view>
          </view>
          <view class="detail-row">
            <text class="detail-row__label">账户</text>
            <text class="detail-row__text">{{ detailRecord.accountName }}</text>
          </view>
          <view class="detail-row">
            <text class="detail-row__label">日期</text>
            <text class="detail-row__text">{{ dateLabelWithWeek(detailRecord.date) }}</text>
          </view>
          <view v-if="detailRecord.barcode" class="detail-row">
            <text class="detail-row__label">商品单号</text>
            <text class="detail-row__text">{{ detailRecord.barcode }}</text>
          </view>
          <view v-if="detailRecord.note" class="detail-row">
            <text class="detail-row__label">备注</text>
            <text class="detail-row__text">{{ detailRecord.note }}</text>
          </view>
          <view v-if="detailRecord.createdAt" class="detail-row">
            <text class="detail-row__label">记录时间</text>
            <text class="detail-row__text">{{ noteTime(detailRecord.createdAt) }}</text>
          </view>
        </view>

        <view class="detail-modal__actions">
          <view class="detail-modal__btn detail-modal__btn--ghost" @click="closeDetail">
            <text class="detail-modal__btn-text detail-modal__btn-text--ghost">关闭</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import {
  store,
  monthIncome,
  monthExpense,
  monthBalance,
  categoryBreakdown,
  monthlyTrend,
  dailySummary,
  selectMonth,
} from '@/utils/store.js'
import { money, monthLabel, currentMonth, dateLabelWithWeek, noteTime } from '@/utils/format.js'

const catType = ref('expense')

const now = new Date()
const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const selectedDate = ref(todayStr)
const dayModalVisible = ref(false)

const summary = computed(() => dailySummary(store.selectedMonth))

const calendarCells = computed(() => {
  const [y, m] = store.selectedMonth.split('-').map(Number)
  const days = new Date(y, m, 0).getDate()
  const cells = []
  for (let d = 1; d <= days; d += 1) {
    const dateStr = `${store.selectedMonth}-${String(d).padStart(2, '0')}`
    const s = summary.value[dateStr]
    cells.push({ day: d, date: dateStr, expense: s ? s.expense : 0, expenseCount: s ? s.expenseCount : 0 })
  }
  return cells
})

const selectedDay = computed(() => summary.value[selectedDate.value] || { expense: 0, expenseCount: 0 })

const dayRecords = computed(() =>
  store.records.filter((r) => String(r.date || '').slice(0, 10) === selectedDate.value),
)

function openDay(cell) {
  if (!cell) return
  selectedDate.value = cell.date
  dayModalVisible.value = true
}

function closeDay() {
  dayModalVisible.value = false
}

const detailRecord = ref(null)

function openDetail(record) {
  detailRecord.value = record
}

function closeDetail() {
  detailRecord.value = null
}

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

<style src="../../pages/stats/stats.css"></style>

<style scoped>
.panel-scroll {
  min-height: 0 !important;
  height: 100%;
  overflow-y: auto;
  box-sizing: border-box;
}

/* ===== 每日汇总日历 ===== */
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 10rpx;
}

.cal-cell {
  min-height: 76rpx;
  border-radius: 16rpx;
  background: #f5f6f8;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 4rpx 14rpx;
  box-sizing: border-box;
}

.cal-cell.is-active {
  background: #e8f0ff;
}

.cal-cell.is-today {
  border: 1rpx solid #4b79ff;
}

.cal-day {
  color: #29394f;
  font-size: 23rpx;
}

.cal-day.is-today-text {
  color: #4b79ff;
  font-weight: 700;
}

.cal-amount {
  font-size: 18rpx;
}

.cal-amount--exp {
  color: #f07850;
}

.cal-foot {
  display: flex;
  margin-top: 18rpx;
  padding-top: 18rpx;
  border-top: 1rpx solid #f0f2f6;
}

.cal-foot-block {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.cal-foot-block--right {
  align-items: flex-end;
}

.cal-foot-label {
  color: #98a1af;
  font-size: 22rpx;
}

.cal-foot-value {
  margin-top: 8rpx;
  font-size: 30rpx;
  font-weight: 700;
}

.cal-foot-value--exp {
  color: #f07850;
}

.cal-foot-value--count {
  color: #5b6678;
}

/* ===== 当日明细弹窗 ===== */
.day-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(20, 29, 45, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 40rpx;
  z-index: 100;
}

.day-modal {
  width: 620rpx;
  max-width: 100%;
  background: #ffffff;
  border-radius: 30rpx;
  padding: 36rpx 32rpx;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}

.day-modal__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 24rpx;
  border-bottom: 1rpx solid #edf0f4;
}

.day-modal__title {
  color: #1d2b40;
  font-size: 30rpx;
  font-weight: 700;
}

.day-modal__sum {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.day-modal__sum-label {
  color: #98a1af;
  font-size: 22rpx;
}

.day-modal__sum-value {
  margin-top: 4rpx;
  color: #f07850;
  font-size: 32rpx;
  font-weight: 700;
}

.day-modal__list {
  height: 560rpx;
  margin-top: 12rpx;
}

.day-record {
  display: flex;
  flex-direction: row;
  align-items: center;
  padding: 22rpx 0;
  border-bottom: 1rpx solid #f2f4f7;
}

.day-record__icon {
  width: 72rpx;
  height: 72rpx;
  border-radius: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.day-record__icon.expense {
  background: #fff1e9;
}

.day-record__icon.income {
  background: #e8f7ef;
}

.day-record__icon-text {
  font-size: 38rpx;
}

.day-record__main {
  flex: 1;
  margin: 0 18rpx;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.day-record__title {
  color: #29394f;
  font-size: 27rpx;
  font-weight: 600;
}

.day-record__sub {
  margin-top: 6rpx;
  color: #98a1af;
  font-size: 22rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.day-record__amount {
  width: 140rpx;
  text-align: right;
  font-size: 27rpx;
  font-weight: 700;
  flex-shrink: 0;
}

.day-record__amount.expense {
  color: #f07850;
}

.day-record__amount.income {
  color: #26a16d;
}

.day-modal__empty {
  padding: 60rpx 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.day-modal__empty-text {
  color: #98a1af;
  font-size: 26rpx;
}

.day-modal__actions {
  margin-top: 24rpx;
  display: flex;
  flex-direction: row;
  justify-content: center;
}

.day-modal__btn {
  padding: 16rpx 48rpx;
  border-radius: 999rpx;
  background: #eef1f6;
}

.day-modal__btn-text {
  color: #4b79ff;
  font-size: 26rpx;
  font-weight: 600;
}

/* ===== 单条详情弹窗（只读） ===== */
.detail-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(20, 29, 45, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 40rpx;
  z-index: 200;
}

.detail-modal {
  width: 620rpx;
  max-width: 100%;
  background: #ffffff;
  border-radius: 30rpx;
  padding: 36rpx 32rpx;
  box-sizing: border-box;
}

.detail-modal__head {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 24rpx;
  border-bottom: 1rpx solid #edf0f4;
}

.detail-modal__type {
  color: #5b6678;
  font-size: 26rpx;
  font-weight: 600;
}

.detail-modal__amount {
  font-size: 40rpx;
  font-weight: 700;
}

.detail-modal__amount.expense {
  color: #3d4c61;
}

.detail-modal__amount.income {
  color: #26a16d;
}

.detail-rows {
  margin-top: 12rpx;
}

.detail-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 22rpx 0;
  border-bottom: 1rpx solid #f2f4f7;
}

.detail-row__label {
  color: #98a1af;
  font-size: 25rpx;
}

.detail-row__value {
  display: flex;
  flex-direction: row;
  align-items: center;
}

.detail-row__icon {
  font-size: 28rpx;
  margin-right: 10rpx;
}

.detail-row__text {
  color: #1d2b40;
  font-size: 27rpx;
  font-weight: 600;
}

.detail-modal__actions {
  margin-top: 32rpx;
  display: flex;
  flex-direction: row;
}

.detail-modal__btn {
  flex: 1;
  height: 84rpx;
  border-radius: 16rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.detail-modal__btn--ghost {
  background: #f1f3f7;
}

.detail-modal__btn-text {
  font-size: 29rpx;
  font-weight: 600;
}

.detail-modal__btn-text--ghost {
  color: #5b6678;
}
</style>
