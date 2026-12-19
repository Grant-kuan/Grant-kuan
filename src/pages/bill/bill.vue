<template>
  <view
    class="bill-page"
    :style="{ paddingBottom: 20 + safeAreaBottom + 'px' }"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
  >
    <nav-bar title="账单" />

    <view class="bill-body">
      <!-- 月度汇总卡 -->
      <view class="summary-card">
        <view class="summary-head">
          <picker mode="date" fields="month" :value="pickerMonth" @change="changeMonth">
            <view class="month-picker">
              <text>{{ monthText }}</text>
              <text class="month-picker__arrow">▾</text>
            </view>
          </picker>
          <view class="head-actions">
            <!-- #ifdef APP-PLUS -->
            <view class="head-action" @click="onAppImportBill">导入账单</view>
            <!-- #endif -->
            <!-- #ifdef H5 -->
            <view class="head-action" @click="onImportBill">导入 Excel</view>
            <view class="head-action" @click="onExportBill">导出 Excel</view>
            <input
              ref="importFile"
              class="import-file"
              type="file"
              accept=".xlsx,.xls,.csv"
              @change="onFilePicked"
            />
            <!-- #endif -->
            <view class="month-now" @click="backThisMonth">本月</view>
          </view>
        </view>
        <view class="summary-grid">
          <view class="summary-item">
            <text class="summary-item__label">月度收入</text>
            <text class="summary-item__value">¥{{ money(income) }}</text>
          </view>
          <view class="summary-item">
            <text class="summary-item__label">月度支出</text>
            <text class="summary-item__value">¥{{ money(expense) }}</text>
          </view>
          <view class="summary-item">
            <text class="summary-item__label">月度结余</text>
            <text class="summary-item__value">¥{{ money(balance) }}</text>
          </view>
        </view>
      </view>

      <!-- 账户资产 -->
      <scroll-view class="account-scroll" scroll-x :show-scrollbar="false">
        <view class="account-row">
          <view v-for="account in store.accounts" :key="account.id" class="account-card">
            <text class="account-card__icon">{{ account.icon }}</text>
            <text class="account-card__name">{{ account.name }}</text>
            <text class="account-card__balance">¥{{ money(account.balance) }}</text>
          </view>
        </view>
      </scroll-view>

      <!-- 收支筛选 -->
      <view class="filter-tabs">
        <view
          v-for="tab in filters"
          :key="tab.value"
          class="filter-tab"
          :class="{ 'is-active': filterType === tab.value }"
          @click="filterType = tab.value"
        >
          {{ tab.label }}
        </view>
      </view>

      <!-- 按日分组流水 -->
      <view v-if="groups.length" class="day-groups">
        <view v-for="group in groups" :key="group.date" class="day-group">
          <view class="day-head">
            <text class="day-head__date">{{ dateLabelWithWeek(group.date) }}</text>
            <view class="day-head__sum">
              <text v-if="group.income" class="day-sum day-sum--income">收 ¥{{ money(group.income) }}</text>
              <text v-if="group.expense" class="day-sum day-sum--expense">支 ¥{{ money(group.expense) }}</text>
            </view>
          </view>

          <view class="day-card">
            <view
              v-for="record in group.items"
              :key="record.id"
              class="record-row"
              @click="onRecordTap(record)"
            >
              <view class="record-icon" :class="record.type">
                <text>{{ record.categoryIcon }}</text>
              </view>
              <view class="record-main">
                <text class="record-title">{{ record.categoryName }}</text>
                <text class="record-sub">
                  {{ record.accountName }}<text v-if="record.note"> · {{ record.note }}</text><text v-if="record.barcode"> · □{{ record.barcode }}</text>
                </text>
              </view>
              <text class="record-amount" :class="record.type">
                {{ record.type === 'income' ? '+' : '-' }}¥{{ money(record.amount) }}
              </text>
            </view>
          </view>
        </view>
      </view>

      <empty
        v-else
        icon="🗒️"
        title="本月暂无账目"
        desc="点击底部中间的 ＋ 按钮，记一笔吧"
        action-text="记一笔"
        @action="goAdd"
      />

      <view v-if="totalPages > 1" class="pagination">
        <view
          class="pagination__btn"
          :class="{ 'is-disabled': currentPage === 1 }"
          @click="goPreviousPage"
        >
          上一页
        </view>
        <text class="pagination__page">{{ currentPage }} / {{ totalPages }}</text>
        <view
          class="pagination__btn"
          :class="{ 'is-disabled': currentPage === totalPages }"
          @click="goNextPage"
        >
          下一页
        </view>
      </view>
    </view>

    <tab-bar current="bill" />
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { onPullDownRefresh } from '@dcloudio/uni-app'
import {
  store,
  recordsOfMonth,
  groupRecordsByDay,
  monthIncome,
  monthExpense,
  monthBalance,
  selectMonth,
  deleteRecord,
  importBills,
  refreshFromCloud,
} from '@/utils/store.js'
import { money, monthLabel, dateLabelWithWeek, currentMonth } from '@/utils/format.js'
import { safeAreaBottom } from '@/utils/system.js'
// CSV 纯解析（不含 xlsx），App / H5 共用静态引入；xlsx 解析仍由 H5 动态懒加载
import { parseCsvText } from '@/utils/importBillRows.js'
import { useSwipeTabs } from '@/utils/swipeTabs.js'

const { onTouchStart, onTouchMove, onTouchEnd } = useSwipeTabs('bill')

onPullDownRefresh(async () => {
  await refreshFromCloud()
  uni.stopPullDownRefresh()
})

const filters = [
  { value: 'all', label: '全部' },
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
]
const filterType = ref('all')
const PAGE_SIZE = 5
const currentPage = ref(1)

const monthText = computed(() => monthLabel(store.selectedMonth))
const pickerMonth = computed(() => `${store.selectedMonth}-01`)

const income = computed(() => monthIncome(store.selectedMonth))
const expense = computed(() => monthExpense(store.selectedMonth))
const balance = computed(() => monthBalance(store.selectedMonth))

const monthRecords = computed(() => recordsOfMonth(store.selectedMonth))
const filteredRecords = computed(() =>
  filterType.value === 'all'
    ? monthRecords.value
    : monthRecords.value.filter((record) => record.type === filterType.value),
)
const totalPages = computed(() => Math.max(1, Math.ceil(filteredRecords.value.length / PAGE_SIZE)))
const pagedRecords = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return filteredRecords.value.slice(start, start + PAGE_SIZE)
})
const groups = computed(() => groupRecordsByDay(pagedRecords.value))

watch([filterType, () => store.selectedMonth], () => {
  currentPage.value = 1
})

watch(totalPages, (pageCount) => {
  if (currentPage.value > pageCount) currentPage.value = pageCount
})

function changeMonth(event) {
  selectMonth(event.detail.value.slice(0, 7))
}

function backThisMonth() {
  selectMonth(currentMonth())
}

// #ifdef H5
const importFile = ref(null)

function onImportBill() {
  importFile.value?.click?.()
}

async function onFilePicked(event) {
  const file = event.target?.files?.[0]
  if (!file) return
  try {
    const buffer = await file.arrayBuffer()
    const { parseBillFile } = await import('@/utils/importBill.js')
    const parsed = parseBillFile(buffer, {
      categories: store.categories,
      accounts: store.accounts,
    })
    if (!parsed.ok) {
      uni.showToast({ title: parsed.message, icon: 'none' })
      return
    }
    const result = importBills(parsed.rows)
    uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
  } catch (error) {
    console.warn('[bill] 导入 Excel 失败', error)
    uni.showToast({ title: '导入失败，请重试', icon: 'none' })
  } finally {
    // 清空选择，允许重复导入同一文件
    if (event.target) event.target.value = ''
  }
}

async function onExportBill() {
  if (!monthRecords.value.length) {
    uni.showToast({ title: '本月暂无账目，无法导出', icon: 'none' })
    return
  }
  try {
    const { exportBillToExcel } = await import('@/utils/exportBill.js')
    const result = exportBillToExcel(monthRecords.value, store.selectedMonth)
    uni.showToast({ title: result.message, icon: 'success' })
  } catch (error) {
    console.warn('[bill] 导出 Excel 失败', error)
    uni.showToast({ title: '导出失败，请重试', icon: 'none' })
  }
}
// #endif

// #ifdef APP-PLUS
/** 用 5+ IO 读取本地文件为文本（UTF-8）。 */
function readLocalText(path) {
  return new Promise((resolve, reject) => {
    plus.io.resolveLocalFileSystemURL(
      path,
      (entry) =>
        entry.file((file) => {
          const reader = new plus.io.FileReader()
          reader.onloadend = (event) => resolve(String(event.target?.result || ''))
          reader.onerror = () => reject(new Error('读取账单文件失败'))
          reader.readAsText(file, 'utf-8')
        }),
      () => reject(new Error('无法访问所选文件')),
    )
  })
}

/** App 端选择手机里的微信 / 支付宝账单 CSV 并导入（纯 CSV 解析，不带 xlsx 依赖）。 */
function onAppImportBill() {
  uni.chooseFile({
    count: 1,
    type: 'file',
    extensions: ['csv'],
    success: async (res) => {
      const path = res.tempFilePaths?.[0] || res.tempFiles?.[0]?.path
      if (!path) return
      try {
        uni.showLoading({ title: '读取账单…', mask: true })
        const text = await readLocalText(path)
        const parsed = parseCsvText(text, {
          categories: store.categories,
          accounts: store.accounts,
        })
        if (!parsed.ok) {
          uni.showToast({ title: parsed.message, icon: 'none' })
          return
        }
        const result = importBills(parsed.rows)
        uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
      } catch (error) {
        console.warn('[bill] App 导入账单失败', error)
        uni.showToast({ title: error.message || '导入失败，请重试', icon: 'none' })
      } finally {
        uni.hideLoading()
      }
    },
    fail: (error) => {
      if (error && /cancel|取消/i.test(error.errMsg || '')) return
      uni.showToast({ title: '未选择账单文件', icon: 'none' })
    },
  })
}
// #endif

function goPreviousPage() {
  if (currentPage.value > 1) currentPage.value -= 1
}

function goNextPage() {
  if (currentPage.value < totalPages.value) currentPage.value += 1
}

function goAdd() {
  uni.navigateTo({ url: '/pages/add/add' })
}

function onRecordTap(record) {
  uni.showActionSheet({
    itemList: ['删除该笔记录'],
    success: (res) => {
      if (res.tapIndex !== 0) return
      uni.showModal({
        title: '删除确认',
        content: `确定删除「${record.categoryName} ¥${money(record.amount)}」吗？删除后账户余额会同步回滚。`,
        confirmText: '删除',
        confirmColor: '#f5483b',
        success: (modal) => {
          if (!modal.confirm) return
          const result = deleteRecord(record.id)
          uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
        },
      })
    },
  })
}
</script>

<style src="./bill.css"></style>
