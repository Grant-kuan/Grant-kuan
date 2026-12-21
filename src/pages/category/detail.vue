<template>
  <view class="detail-page">
    <nav-bar title="分类明细" :show-back="true" />

    <view class="detail-body">
      <!-- 分类汇总卡 -->
      <view class="hero-card">
        <view class="hero-icon"><text>{{ category ? category.icon : '📦' }}</text></view>
        <view class="hero-info">
          <text class="hero-name">{{ category ? category.name : (name || '分类') }}</text>
          <text class="hero-meta">{{ monthText }} · 共 {{ records.length }} 笔</text>
        </view>
        <view class="hero-amount">
          <text class="hero-amount__label">{{ categoryType === 'income' ? '收入' : '支出' }}</text>
          <text class="hero-amount__value" :class="categoryType">¥{{ money(total) }}</text>
        </view>
      </view>

      <!-- 月份切换 -->
      <view class="month-bar">
        <picker mode="date" fields="month" :value="pickerMonth" @change="changeMonth">
          <view class="month-picker">
            <text>{{ monthText }}</text>
            <text class="month-picker__arrow">▾</text>
          </view>
        </picker>
        <view class="month-now" @click="backThisMonth">本月</view>
      </view>

      <!-- 明细列表 -->
      <view v-if="records.length" class="record-card">
        <view v-for="record in records" :key="record.id" class="record-row" @click="onRecordTap(record)">
          <view class="record-main">
            <text class="record-date">{{ dateLabelWithWeek(record.date) }}</text>
            <text v-if="record.note" class="record-note">{{ record.note }}</text>
            <text class="record-account">{{ record.accountName }}</text>
          </view>
          <text class="record-amount" :class="record.type">
            {{ record.type === 'income' ? '+' : '-' }}¥{{ money(record.amount) }}
          </text>
        </view>
      </view>

      <empty
        v-else
        icon="🗂️"
        title="该分类本月暂无记录"
        desc="换个月份看看，或去记一笔"
        action-text="去记账"
        @action="goAdd"
      />
    </view>

    <!-- 记录详情弹窗 -->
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
            <text>关闭</text>
          </view>
          <view class="detail-modal__btn detail-modal__btn--danger" @click="onDeleteRecord">
            <text>删除</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import {
  store,
  getCategory,
  recordsOfMonth,
  selectMonth,
  deleteRecord,
} from '@/utils/store.js'
import { money, monthLabel, dateLabelWithWeek, currentMonth, noteTime } from '@/utils/format.js'

const categoryId = ref('')
const name = ref('')
const detailRecord = ref(null)

onLoad((options) => {
  categoryId.value = options?.id || ''
  name.value = options?.name ? decodeURIComponent(options.name) : ''
})

const category = computed(() => getCategory(categoryId.value))
const categoryType = computed(() => category.value?.type || 'expense')

const monthText = computed(() => monthLabel(store.selectedMonth))
const pickerMonth = computed(() => `${store.selectedMonth}-01`)

const records = computed(() =>
  recordsOfMonth(store.selectedMonth)
    .filter((record) => record.categoryId === categoryId.value || record.categoryName === name.value)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
)

const total = computed(() =>
  records.value.reduce((sum, record) => sum + Number(record.amount || 0), 0),
)

function changeMonth(event) {
  selectMonth(event.detail.value.slice(0, 7))
}

function backThisMonth() {
  selectMonth(currentMonth())
}

function goAdd() {
  uni.navigateTo({ url: '/pages/add/add' })
}

function onRecordTap(record) {
  detailRecord.value = record
}

function closeDetail() {
  detailRecord.value = null
}

function onDeleteRecord() {
  const record = detailRecord.value
  if (!record) return
  uni.showModal({
    title: '删除确认',
    content: `确定删除「${record.categoryName} ¥${money(record.amount)}」吗？删除后账户余额会同步回滚。`,
    confirmText: '删除',
    confirmColor: '#f5483b',
    success: (modal) => {
      if (!modal.confirm) return
      const result = deleteRecord(record.id)
      detailRecord.value = null
      uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
    },
  })
}
</script>

<style src="./detail.css"></style>
