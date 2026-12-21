<template>
  <view class="add-page">
    <nav-bar title="记一笔" :show-back="true" />

    <view
      class="add-body"
      :style="{ paddingBottom: 180 + safeAreaBottom + 'px' }"
      @click="closeDropdown"
    >
      <!-- 收支类型切换 -->
      <view class="type-tabs">
        <view
          class="type-tab"
          :class="{ 'is-active': form.type === 'expense' }"
          @click="switchType('expense')"
        >
          <text>支出</text>
        </view>
        <view
          class="type-tab"
          :class="{ 'is-active': form.type === 'income' }"
          @click="switchType('income')"
        >
          <text>收入</text>
        </view>
      </view>

      <!-- 金额输入 -->
      <view class="amount-card app-card">
        <text class="amount-symbol">¥</text>
        <input
          class="amount-input"
          type="digit"
          :value="form.amount"
          placeholder="0.00"
          placeholder-class="amount-placeholder"
          focus
          @input="onAmountInput"
        />
      </view>

      <!-- 分类网格 -->
      <view class="block">
        <text class="block-title">分类<text class="required-mark">*</text></text>
        <view class="select-group">
          <view class="select-control app-card" @click.stop="toggleDropdown('category')">
            <view class="select-value">
              <text class="select-icon">{{ selectedCategory?.icon || '📦' }}</text>
              <text class="select-name">{{ selectedCategory?.name || '请选择分类' }}</text>
            </view>
            <text class="select-arrow" :class="{ 'is-open': activeDropdown === 'category' }">
              ⌄
            </text>
          </view>
          <view
            v-if="activeDropdown === 'category'"
            class="select-options app-card"
            @click.stop
          >
            <view
              v-for="category in currentCategories"
              :key="category.id"
              class="select-option"
              :class="{ 'is-active': form.categoryId === category.id }"
              @click="selectCategory(category.id)"
            >
              <text class="select-icon">{{ category.icon }}</text>
              <text class="select-name">{{ category.name }}</text>
              <text v-if="form.categoryId === category.id" class="select-check">✓</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 账户选择 -->
      <view class="block">
        <text class="block-title">账户<text class="required-mark">*</text></text>
        <view class="select-group">
          <view class="select-control app-card" @click.stop="toggleDropdown('account')">
            <view class="select-value">
              <text class="select-icon">{{ selectedAccount?.icon || '💰' }}</text>
              <text class="select-name">{{ selectedAccount?.name || '请选择账户' }}</text>
            </view>
            <text class="select-arrow" :class="{ 'is-open': activeDropdown === 'account' }">
              ⌄
            </text>
          </view>
          <view
            v-if="activeDropdown === 'account'"
            class="select-options app-card"
            @click.stop
          >
            <view
              v-for="account in store.accounts"
              :key="account.id"
              class="select-option"
              :class="{ 'is-active': form.accountId === account.id }"
              @click="selectAccount(account.id)"
            >
              <text class="select-icon">{{ account.icon }}</text>
              <text class="select-name">{{ account.name }}</text>
              <text v-if="form.accountId === account.id" class="select-check">✓</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 日期 + 备注 -->
      <view class="form-card app-card">
        <picker mode="date" :value="form.date" :end="today" @change="onDateChange">
          <view class="form-row">
            <text class="form-row__label">日期</text>
            <view class="form-row__value">
              <text>{{ form.date }}</text>
              <text class="form-row__arrow">›</text>
            </view>
          </view>
        </picker>
        <view class="form-row form-row--barcode">
          <text class="form-row__label">商品号</text>
          <input
            v-model="form.barcode"
            class="form-row__input form-row__input--barcode"
            maxlength="32"
            placeholder="扫码或输入条码"
            placeholder-class="note-placeholder"
            @input="onBarcodeInput"
          />
          <!-- #ifndef H5 -->
          <view class="scan-btn" @click="scanBarcode">
            <view class="scan-corner scan-corner--tl"></view>
            <view class="scan-corner scan-corner--tr"></view>
            <view class="scan-corner scan-corner--bl"></view>
            <view class="scan-corner scan-corner--br"></view>
            <view class="scan-line"></view>
          </view>
          <!-- #endif -->
        </view>
        <view class="form-row form-row--note">
          <text class="form-row__label">备注</text>
          <input
            v-model="form.note"
            class="form-row__input form-row__input--note"
            maxlength="60"
            placeholder="添加备注（选填）"
            placeholder-class="note-placeholder"
          />
        </view>
      </view>
    </view>

    <!-- 底部保存栏 -->
    <view class="save-bar" :style="{ paddingBottom: safeAreaBottom + 'px' }">
      <button class="save-btn" @click="save">保存账单</button>
    </view>
  </view>
</template>

<script setup>
import { reactive, computed, ref } from 'vue'
import { store, addRecord } from '@/utils/store.js'
import { toDateStr } from '@/utils/format.js'
import { safeAreaBottom, requestCameraPermission } from '@/utils/system.js'
import { homeUrl } from '@/utils/route.js'

const today = toDateStr()

const form = reactive({
  type: 'expense',
  amount: '',
  categoryId: '',
  accountId: '',
  date: today,
  note: '',
  barcode: '',
})

const expenseCategories = computed(() => store.categories.filter((c) => c.type === 'expense'))
const incomeCategories = computed(() => store.categories.filter((c) => c.type === 'income'))
const currentCategories = computed(() =>
  form.type === 'expense' ? expenseCategories.value : incomeCategories.value,
)
const selectedCategory = computed(() =>
  currentCategories.value.find((category) => category.id === form.categoryId),
)
const selectedAccount = computed(() =>
  store.accounts.find((account) => account.id === form.accountId),
)
const activeDropdown = ref('')

function switchType(type) {
  form.type = type
  closeDropdown()
  const list = type === 'expense' ? expenseCategories.value : incomeCategories.value
  if (!list.some((c) => c.id === form.categoryId)) {
    form.categoryId = ''
  }
}

function toggleDropdown(target) {
  const hasOptions = target === 'category'
    ? currentCategories.value.length > 0
    : store.accounts.length > 0
  if (!hasOptions) return
  activeDropdown.value = activeDropdown.value === target ? '' : target
}

function closeDropdown() {
  activeDropdown.value = ''
}

function selectCategory(id) {
  form.categoryId = id
  closeDropdown()
}

function selectAccount(id) {
  form.accountId = id
  closeDropdown()
}

function onAmountInput(event) {
  let value = String(event.detail.value || '')
  value = value.replace(/[^\d.]/g, '')
  const parts = value.split('.')
  if (parts.length > 2) {
    value = `${parts[0]}.${parts.slice(1).join('')}`
  }
  const dotIndex = value.indexOf('.')
  if (dotIndex !== -1 && value.length - dotIndex - 1 > 2) {
    value = value.slice(0, dotIndex + 3)
  }
  form.amount = value
}

function onDateChange(event) {
  form.date = event.detail.value
}

function onBarcodeInput(event) {
  form.barcode = String(event.detail.value || '').replace(/\s+/g, '')
}

function scanBarcode() {
  // #ifndef H5
  requestCameraPermission().then((granted) => {
    if (!granted) {
      uni.showModal({
        title: '未获得相机权限',
        content: '扫码需要使用相机，请在系统设置中允许记账本使用相机后重试。',
        confirmText: '去设置',
        success: (modal) => {
          if (modal.confirm) openAppSettings()
        },
      })
      return
    }
    uni.scanCode({
      onlyFromCamera: false,
      scanType: ['barCode'],
      success: (res) => {
        const code = String(res.result || '').trim()
        if (code) form.barcode = code
      },
      fail: (err) => {
        const msg = String((err && err.errMsg) || '').toLowerCase()
        const noPermission = /authorize|permission|auth|camera|denied/.test(msg)
        uni.showToast({
          title: noPermission ? '未获得相机权限' : '扫码已取消',
          icon: 'none',
        })
      },
    })
  })
  // #endif
}

function openAppSettings() {
  // #ifdef APP-PLUS
  try {
    const main = plus.android.runtimeMainActivity()
    const intent = plus.android.newObject(
      'android.content.Intent',
      main,
      'android.settings.APPLICATION_DETAILS_SETTINGS',
    )
    const Uri = plus.android.importClass('android.net.Uri')
    intent.setData(Uri.fromParts('package', main.getPackageName(), null))
    main.startActivity(intent)
  } catch (error) {
    // 跳转设置失败时忽略，用户可手动到系统设置开启
  }
  // #endif
}

function save() {
  const result = addRecord({ ...form })
  if (!result.ok) {
    uni.showToast({ title: result.message, icon: 'none' })
    return
  }
  uni.showToast({ title: '记账成功', icon: 'success' })
  setTimeout(() => {
    uni.navigateBack({
      delta: 1,
      fail: () => uni.reLaunch({ url: homeUrl() }),
    })
  }, 600)
}
</script>

<style src="./add.css"></style>
