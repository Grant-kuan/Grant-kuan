<template>
  <view class="profile-page">
    <nav-bar title="我的" bg="transparent" color="#ffffff" />

    <scroll-view
      class="profile-body"
      scroll-y
      :scroll-into-view="scrollTarget"
      :style="{ paddingBottom: 120 + safeAreaBottom + 'px' }"
    >
      <!-- 用户信息卡 -->
      <view class="user-card">
        <view class="user-avatar">
          <text v-if="avatarText">{{ avatarText }}</text>
          <image v-else class="user-avatar__icon" src="/static/profile-icon.svg" />
        </view>
        <view class="user-info">
           <!-- 账号与上下文 -->
      <view class="section">
        <view class="menu-card app-card account-context-card">
          <view class="menu-row menu-row--vertical">
            <view class="menu-account">
              <text class="menu-label">当前账号</text>
              <text class="menu-count menu-count--account">{{ currentUsername }}</text>
            </view>
          </view>
        </view>
      </view>
          <text class="user-motto">{{ store.profile.motto || '记录每一笔，掌控每一天' }}</text>
        </view>
        <view class="user-edit" @click="openEdit">
          <text>编辑</text>
        </view>
        <view class="menu-row menu-row--danger" @click="logout">
            <text class="menu-label menu-label--danger">退出登录</text>
            <text class="menu-arrow">›</text>
          </view>
      </view>

      <!-- 数据统计 -->
      <view class="stats-grid">
        <view
          v-for="item in statistics"
          :key="item.label"
          class="stat-card"
          @click="openStatistic(item.target)"
        >
          <text
            class="stat-value"
            :class="{
              'stat-value--has-data':
                item.value > 0 && (item.target === 'records' || item.target === 'budget'),
            }"
          >
            {{ item.value }}
          </text>
          <text class="stat-label">{{ item.label }}</text>
        </view>
      </view>

      <!-- 我的账户 -->
      <view id="accounts-section" class="section">
        <view class="section-head">
          <text class="section-title">我的账户</text>
          <view class="section-add" @click="openAddAccount">＋ 新增账户</view>
        </view>
        <view class="account-card app-card">
          <view
            v-for="account in store.accounts"
            :key="account.id"
            class="account-row"
            @click="openAccount(account.id)"
          >
            <view class="account-left">
              <text class="account-icon">{{ account.icon }}</text>
              <text class="account-name">{{ account.name }}</text>
            </view>
            <text class="account-balance">¥{{ money(account.balance) }}</text>
          </view>
        </view>
      </view>

      <!-- 常用功能 -->
      <view class="section">
        <text class="section-title">常用功能</text>
        <view class="menu-card app-card">
          <view class="menu-row" @click="goNotes">
            <text class="menu-icon">📝</text>
            <text class="menu-label">记事本</text>
            <text class="menu-count">{{ notesCount }} 条</text>
            <text class="menu-arrow">›</text>
          </view>
        </view>
      </view>
     <!-- 关于 -->
      <view class="about-card app-card">
        <!-- #ifdef H5 -->
        <a class="about-download" :href="apkUrl" :download="apkFileName">
          <text class="about-download__icon">📱</text>
          <text class="about-download__label">下载安卓版</text>
          <text class="about-download__arrow">›</text>
        </a>
        <!-- #endif -->
        <view class="about-row">
          <text class="about-name">记账备忘录</text>
          <text class="about-version">{{ appVersion }}</text>
        </view>
      </view>
    </scroll-view>

    <tab-bar current="mine" />

    <!-- 账户详情 -->
    <view v-if="selectedAccount" class="modal-mask" @click.self="closeAccountDetail">
      <view class="modal">
        <view class="modal-head">
          <text class="modal-title">账户详情</text>
          <text class="modal-close" @click="closeAccountDetail">×</text>
        </view>
        <view class="account-detail">
          <text class="account-detail__icon">{{ selectedAccount.icon }}</text>
          <text class="account-detail__name">{{ selectedAccount.name }}</text>
          <text class="account-detail__balance">¥{{ money(selectedAccount.balance) }}</text>
          <text class="account-detail__count">关联流水：{{ accountRecordCount }} 笔</text>
        </view>
        <view class="modal-actions">
          <button class="modal-btn modal-btn--ghost" @click="removeAccount">删除</button>
          <button class="modal-btn modal-btn--primary" @click="openEditAccount">编辑</button>
        </view>
      </view>
    </view>

    <!-- 新增/编辑账户 -->
    <view v-if="showAccountForm" class="modal-mask" @click.self="closeAccountForm">
      <view class="modal">
        <view class="modal-head">
          <text class="modal-title">{{ editingAccountId ? '编辑账户' : '新增账户' }}</text>
          <text class="modal-close" @click="closeAccountForm">×</text>
        </view>
        <text class="modal-label">账户名称</text>
        <input
          v-model="accountNameInput"
          class="modal-input"
          maxlength="12"
          placeholder="例如：现金、储蓄卡"
          placeholder-class="modal-placeholder"
        />
        <text class="modal-label">账户余额</text>
        <input
          v-model="accountBalanceInput"
          class="modal-input"
          type="digit"
          placeholder="请输入余额"
          placeholder-class="modal-placeholder"
        />
        <text class="modal-label">账户图标</text>
        <view class="account-icon-grid">
          <view
            v-for="icon in accountIcons"
            :key="icon"
            class="account-icon-item"
            :class="{ 'is-active': accountIconInput === icon }"
            @click="accountIconInput = icon"
          >
            {{ icon }}
          </view>
        </view>
        <view class="modal-actions">
          <button class="modal-btn modal-btn--ghost" @click="closeAccountForm">取消</button>
          <button class="modal-btn modal-btn--primary" @click="saveAccount">保存</button>
        </view>
      </view>
    </view>

    <!-- 编辑昵称弹窗 -->
    <view v-if="showEdit" class="modal-mask" @click.self="showEdit = false">
      <view class="modal">
        <view class="modal-head">
          <text class="modal-title">编辑昵称</text>
          <text class="modal-close" @click="showEdit = false">×</text>
        </view>
        <input
          v-model="nicknameInput"
          class="modal-input"
          maxlength="12"
          placeholder="请输入昵称"
          placeholder-class="modal-placeholder"
        />
        <view class="modal-actions">
          <button class="modal-btn modal-btn--ghost" @click="showEdit = false">取消</button>
          <button class="modal-btn modal-btn--primary" @click="saveNickname">保存</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import {
  store,
  setProfile,
  getAccount,
  addAccount,
  updateAccount,
  deleteAccount,
} from '@/utils/store.js'
import {
  auth,
  logoutAccount,
} from '@/utils/auth.js'
import { money } from '@/utils/format.js'
import { safeAreaBottom } from '@/utils/system.js'
import manifest from '@/manifest.json'

const showEdit = ref(false)
const scrollTarget = ref('')
const nicknameInput = ref('')
const selectedAccount = ref(null)
const showAccountForm = ref(false)
const editingAccountId = ref('')
const accountNameInput = ref('')
const accountBalanceInput = ref('')
const accountIconInput = ref('💰')
const accountIcons = ['💵', '💳', '💬', '🔵', '🏦', '💰', '🪙']

const currentUsername = computed(() => {
  const user = auth.currentUser
  if (!user) return '未登录'
  return user.phone || store.profile.nickname || '微信用户'
})
const avatarText = computed(() => currentUsername.value)
const appVersion = computed(() => `v${manifest.versionName || '1.0.0'}`)
const apkFileName = computed(() => `grant-jizhang-${manifest.versionName || '1.0.0'}.apk`)
// APK 由 Nginx 同域 /apk/ 目录直出（与 H5 同域），出包就位后此链接即可下载
const apkUrl = computed(() => `/apk/${apkFileName.value}`)

const statistics = computed(() => [
  { value: store.records.length, label: '流水笔数', target: 'records' },
  { value: store.accounts.length, label: '资金账户', target: 'accounts' },
  { value: store.categories.length, label: '收支分类', target: 'categories' },
  { value: Object.keys(store.budgets).length, label: '月度预算', target: 'budget' },
])

const notesCount = computed(() => store.notes.length)
const accountRecordCount = computed(() =>
  selectedAccount.value
    ? store.records.filter((record) => record.accountId === selectedAccount.value.id).length
    : 0,
)

function openStatistic(target) {
  const pageByTarget = {
    records: '/pages/bill/bill',
    categories: '/pages/category/category',
    budget: '/pages/budget/budget',
  }
  const page = pageByTarget[target]
  if (page) {
    uni.navigateTo({ url: page })
    return
  }

  if (target === 'accounts') {
    scrollTarget.value = ''
    nextTick(() => {
      scrollTarget.value = 'accounts-section'
    })
  }
}

function openEdit() {
  nicknameInput.value = store.profile.nickname || ''
  showEdit.value = true
}

function saveNickname() {
  const name = nicknameInput.value.trim()
  if (!name) {
    uni.showToast({ title: '昵称不能为空', icon: 'none' })
    return
  }
  setProfile({ nickname: name })
  showEdit.value = false
  uni.showToast({ title: '已保存', icon: 'success' })
}

function openAccount(id) {
  selectedAccount.value = getAccount(id)
}

function closeAccountDetail() {
  selectedAccount.value = null
}

function openAddAccount() {
  editingAccountId.value = ''
  accountNameInput.value = ''
  accountBalanceInput.value = ''
  accountIconInput.value = '💰'
  showAccountForm.value = true
}

function openEditAccount() {
  const account = selectedAccount.value
  if (!account) return
  editingAccountId.value = account.id
  accountNameInput.value = account.name
  accountBalanceInput.value = String(account.balance)
  accountIconInput.value = account.icon
  selectedAccount.value = null
  showAccountForm.value = true
}

function closeAccountForm() {
  showAccountForm.value = false
}

function saveAccount() {
  if (!accountBalanceInput.value.trim()) {
    uni.showToast({ title: '请输入账户余额', icon: 'none' })
    return
  }
  const payload = {
    name: accountNameInput.value,
    balance: Number(accountBalanceInput.value),
    icon: accountIconInput.value,
  }
  const result = editingAccountId.value
    ? updateAccount(editingAccountId.value, payload)
    : addAccount(payload)
  uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
  if (result.ok) closeAccountForm()
}

function removeAccount() {
  const account = selectedAccount.value
  if (!account) return
  uni.showModal({
    title: '删除账户',
    content: `确定删除「${account.name}」吗？已有流水仍会保留。`,
    confirmText: '删除',
    confirmColor: '#f5483b',
    success: (res) => {
      if (!res.confirm) return
      const result = deleteAccount(account.id)
      uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
      if (result.ok) closeAccountDetail()
    },
  })
}

function goNotes() {
  uni.navigateTo({ url: '/pages/notes/notes' })
}

function logout() {
  uni.showModal({
    title: '退出登录',
    content: '退出后可登录其他账号；当前账号数据会保留。',
    confirmText: '退出',
    success: (res) => {
      if (!res.confirm) return
      logoutAccount()
      uni.reLaunch({ url: '/pages/auth/auth' })
    },
  })
}
</script>

<style src="./profile.css"></style>
