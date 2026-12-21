<template>
  <view
    class="bill-page"
    :style="{ paddingBottom: 20 + safeAreaBottom + 'px' }"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
    @swipe="onSwipe"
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
          <view
            v-for="account in store.accounts"
            :key="account.id"
            class="account-card"
            @click="onAccountTap(account)"
          >
            <text class="account-card__icon">{{ account.icon }}</text>
            <text class="account-card__name">{{ account.name }}</text>
            <text class="account-card__sub">本月支出</text>
            <text class="account-card__balance">¥{{ money(accountExpenseOf(account.id)) }}</text>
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
                  {{ record.accountName }}<text v-if="record.note"> · {{ record.note }}</text><text v-if="record.barcode"> · 商品单号:{{ record.barcode }}</text>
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

    <!-- 明细弹窗 -->
    <view v-if="detailRecord" class="detail-mask" @click="closeDetail">
      <view class="detail-modal" @click.stop>
        <view class="detail-modal__head">
          <text class="detail-modal__type">{{ detailRecord.type === 'income' ? '收入' : '支出' }}</text>
          <view class="detail-modal__head-right">
            <text :class="['detail-modal__amount', detailRecord.type]">
              {{ detailRecord.type === 'income' ? '+' : '-' }}¥{{ money(detailRecord.amount) }}
            </text>
            <text class="detail-modal__close" @click="closeDetail">✕</text>
          </view>
        </view>

        <view class="detail-rows">
          <!-- 分类：下拉选择 -->
          <view class="detail-row">
            <text class="detail-row__label">分类</text>
            <view class="detail-select" @click.stop="toggleDropdown('category')">
              <view class="detail-row__value">
                <text class="detail-row__icon">{{ editForm.categoryIcon }}</text>
                <text class="detail-row__text">{{ editForm.categoryName }}</text>
              </view>
              <text class="detail-select__arrow" :class="{ 'is-open': activeDropdown === 'category' }">⌄</text>
            </view>
          </view>
          <view v-if="activeDropdown === 'category'" class="detail-options" @click.stop>
            <view
              v-for="category in detailCategories"
              :key="category.id"
              class="detail-option"
              :class="{ 'is-active': editForm.categoryId === category.id }"
              @click="pickCategory(category.id)"
            >
              <text class="detail-option__icon">{{ category.icon }}</text>
              <text class="detail-option__name">{{ category.name }}</text>
              <text v-if="editForm.categoryId === category.id" class="detail-option__check">✓</text>
            </view>
          </view>

          <!-- 账户：下拉选择 -->
          <view class="detail-row">
            <text class="detail-row__label">账户</text>
            <view class="detail-select" @click.stop="toggleDropdown('account')">
              <view class="detail-row__value">
                <text class="detail-row__text">{{ editForm.accountName }}</text>
              </view>
              <text class="detail-select__arrow" :class="{ 'is-open': activeDropdown === 'account' }">⌄</text>
            </view>
          </view>
          <view v-if="activeDropdown === 'account'" class="detail-options" @click.stop>
            <view
              v-for="account in store.accounts"
              :key="account.id"
              class="detail-option"
              :class="{ 'is-active': editForm.accountId === account.id }"
              @click="pickAccount(account.id)"
            >
              <text class="detail-option__icon">{{ account.icon }}</text>
              <text class="detail-option__name">{{ account.name }}</text>
              <text v-if="editForm.accountId === account.id" class="detail-option__check">✓</text>
            </view>
          </view>

          <view class="detail-row">
            <text class="detail-row__label">日期</text>
            <text class="detail-row__text">{{ dateLabelWithWeek(detailRecord.date) }}</text>
          </view>
          <view v-if="detailRecord.barcode" class="detail-row">
            <text class="detail-row__label">商品单号</text>
            <text class="detail-row__text">{{ detailRecord.barcode }}</text>
          </view>
          <!-- 备注：可编辑输入 -->
          <view class="detail-row">
            <text class="detail-row__label">备注</text>
            <input
              v-model="editForm.note"
              class="detail-note-input"
              maxlength="60"
              placeholder="添加备注（选填）"
              placeholder-class="detail-note-placeholder"
            />
          </view>
          <view v-if="detailRecord.createdAt" class="detail-row">
            <text class="detail-row__label">记录时间</text>
            <text class="detail-row__text">{{ noteTime(detailRecord.createdAt) }}</text>
          </view>
        </view>

        <view class="detail-modal__actions">
          <view class="detail-modal__btn detail-modal__btn--danger" @click="onDeleteRecord">
            <text>删除</text>
          </view>
          <view class="detail-modal__btn detail-modal__btn--primary" @click="onSaveRecord">
            <text>保存</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 账户本月流水弹窗（只读） -->
    <view v-if="activeAccount" class="account-mask" @click="closeAccountModal">
      <view class="account-modal" @click.stop>
        <view class="account-modal__head">
          <view class="account-modal__title">
            <text class="account-modal__icon">{{ activeAccount.icon }}</text>
            <text class="account-modal__name">{{ activeAccount.name }}</text>
          </view>
          <view class="account-modal__sum">
            <text class="account-modal__sum-label">本月支出</text>
            <text class="account-modal__sum-value">¥{{ money(accountMonthExpense) }}</text>
          </view>
        </view>

        <scroll-view v-if="accountMonthRecords.length" class="account-modal__list" scroll-y>
          <view v-for="record in accountMonthRecords" :key="record.id" class="account-record">
            <view class="record-icon" :class="record.type">
              <text>{{ record.categoryIcon }}</text>
            </view>
            <view class="record-main">
              <text class="record-title">{{ record.categoryName }}</text>
              <text class="record-sub">
                {{ dateLabelWithWeek(record.date) }}<text v-if="record.note"> · {{ record.note }}</text>
              </text>
            </view>
            <text class="record-amount" :class="record.type">
              {{ record.type === 'income' ? '+' : '-' }}¥{{ money(record.amount) }}
            </text>
          </view>
        </scroll-view>
        <view v-else class="account-modal__empty">
          <text>本月该账户暂无流水</text>
        </view>

        <view class="detail-modal__actions">
          <view class="detail-modal__btn detail-modal__btn--ghost" @click="closeAccountModal">
            <text>关闭</text>
          </view>
        </view>
      </view>
    </view>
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
  updateRecord,
  importBills,
  refreshFromCloud,
} from '@/utils/store.js'
import { money, monthLabel, dateLabelWithWeek, currentMonth, noteTime, round2 } from '@/utils/format.js'
import { safeAreaBottom } from '@/utils/system.js'
// CSV 纯解析（不含 xlsx），App / H5 共用静态引入；xlsx 解析仍由 H5 动态懒加载
import { parseCsvText } from '@/utils/importBillRows.js'
// App(Android) 原生文件选择（uni.chooseFile 在 App 端不兼容）；H5 编译期掏空
import { pickTextFileText } from '@/utils/appFilePicker.js'
import { useSwipeTabs } from '@/utils/swipeTabs.js'

const { onTouchStart, onTouchMove, onTouchEnd, onSwipe } = useSwipeTabs('bill')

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
const detailRecord = ref(null)
const activeAccount = ref(null)
const activeDropdown = ref('')
// 弹窗编辑表单：分类 / 账户 / 备注，金额日期等保持只读
const editForm = ref({
  categoryId: '',
  categoryName: '',
  categoryIcon: '',
  accountId: '',
  accountName: '',
  note: '',
})

/** 弹窗内按收支类型过滤可选分类（支出 / 收入）。 */
const detailCategories = computed(() =>
  detailRecord.value
    ? store.categories.filter((c) => c.type === detailRecord.value.type)
    : [],
)

const monthText = computed(() => monthLabel(store.selectedMonth))
const pickerMonth = computed(() => `${store.selectedMonth}-01`)

const income = computed(() => monthIncome(store.selectedMonth))
const expense = computed(() => monthExpense(store.selectedMonth))
const balance = computed(() => monthBalance(store.selectedMonth))

const monthRecords = computed(() => recordsOfMonth(store.selectedMonth))

/** 指定账户在当前月份的支出合计（账户卡片金额口径）。 */
function accountExpenseOf(accountId) {
  return round2(
    monthRecords.value
      .filter((r) => r.accountId === accountId && r.type === 'expense')
      .reduce((sum, r) => sum + Number(r.amount || 0), 0),
  )
}

/** 弹窗当前账户的本月全部流水（只读，含收入与支出），按日期倒序。 */
const accountMonthRecords = computed(() => {
  if (!activeAccount.value) return []
  return monthRecords.value
    .filter((r) => r.accountId === activeAccount.value.id)
    .slice()
    .sort(
      (a, b) =>
        String(b.date || '').localeCompare(String(a.date || '')) ||
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    )
})

/** 弹窗当前账户本月支出合计。 */
const accountMonthExpense = computed(() =>
  round2(
    accountMonthRecords.value
      .filter((r) => r.type === 'expense')
      .reduce((sum, r) => sum + Number(r.amount || 0), 0),
  ),
)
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
/**
 * H5 动态创建原生 file input。
 * 模板内的 <input> 会被 uni-app 编译成 uni-input 组件，不渲染 file 原生控件，
 * 其 ref.click() 无法弹出系统文件选择器，因此直接在 DOM 层创建并挂载。
 */
function onImportBill() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.xlsx,.xls,.csv'
  input.style.display = 'none'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    try {
      uni.showLoading({ title: '读取账单…', mask: true })
      const buffer = await file.arrayBuffer()
      const ext = String(file.name || '').split('.').pop().toLowerCase()
      const context = {
        categories: store.categories,
        accounts: store.accounts,
      }
      // CSV 走纯手写解析（UTF-8/GBK 解码），避免 xlsx 按拉丁字节解码导致中文表头乱码；
      // 仅 .xlsx/.xls 走 xlsx 解析。
      const parsed = ext === 'csv'
        ? (await import('@/utils/importBill.js')).parseCsvBuffer(buffer, context)
        : (await import('@/utils/importBill.js')).parseBillFile(buffer, context)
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
      input.value = ''
      input.remove()
      uni.hideLoading()
    }
  }
  document.body.appendChild(input)
  input.click()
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
/** App 端选择手机里的微信 / 支付宝账单 CSV 并导入（纯 CSV 解析，不带 xlsx 依赖）。 */
async function onAppImportBill() {
  try {
    uni.showLoading({ title: '读取账单…', mask: true })
    const text = await pickTextFileText()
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
    const msg = String((error && error.message) || '')
    // 用户在系统选择器里取消，不做提示
    if (/取消/.test(msg)) return
    console.warn('[bill] App 导入账单失败', error)
    uni.showToast({ title: msg || '导入失败，请重试', icon: 'none' })
  } finally {
    uni.hideLoading()
  }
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
  detailRecord.value = record
  activeDropdown.value = ''
  editForm.value = {
    categoryId: record.categoryId,
    categoryName: record.categoryName,
    categoryIcon: record.categoryIcon,
    accountId: record.accountId,
    accountName: record.accountName,
    note: record.note,
  }
}

function closeDetail() {
  detailRecord.value = null
  activeDropdown.value = ''
}

function toggleDropdown(target) {
  const hasOptions = target === 'category'
    ? detailCategories.value.length > 0
    : store.accounts.length > 0
  if (!hasOptions) return
  activeDropdown.value = activeDropdown.value === target ? '' : target
}

function closeDropdown() {
  activeDropdown.value = ''
}

function pickCategory(id) {
  const category = detailCategories.value.find((c) => c.id === id)
  if (!category) return
  editForm.value.categoryId = category.id
  editForm.value.categoryName = category.name
  editForm.value.categoryIcon = category.icon
  closeDropdown()
}

function pickAccount(id) {
  const account = store.accounts.find((a) => a.id === id)
  if (!account) return
  editForm.value.accountId = account.id
  editForm.value.accountName = account.name
  closeDropdown()
}

function onSaveRecord() {
  const record = detailRecord.value
  if (!record) return
  const result = updateRecord(record.id, { ...editForm.value })
  if (!result.ok) {
    uni.showToast({ title: result.message, icon: 'none' })
    return
  }
  detailRecord.value = null
  activeDropdown.value = ''
  uni.showToast({ title: result.message, icon: 'success' })
}

function onAccountTap(account) {
  activeAccount.value = account
}

function closeAccountModal() {
  activeAccount.value = null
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

<style src="./bill.css"></style>
