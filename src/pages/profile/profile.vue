<template>
  <view
    class="profile-page"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
  >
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
        <!-- #ifdef APP-PLUS -->
        <view v-if="updateAvailable" class="about-download" @click="promptUpdate">
          <text class="about-download__icon">⬆️</text>
          <text class="about-download__label">新版本 v{{ latestVersion.versionName }}</text>
          <text class="about-download__arrow">›</text>
        </view>
        <!-- #endif -->
        <view class="about-row">
          <text class="about-name">记账本</text>
          <text class="about-version">{{ displayVersion }}</text>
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
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import {
  store,
  setProfile,
  getAccount,
  addAccount,
  updateAccount,
  deleteAccount,
  refreshFromCloud,
} from '@/utils/store.js'
import {
  auth,
  logoutAccount,
} from '@/utils/auth.js'
import { money } from '@/utils/format.js'
import { safeAreaBottom } from '@/utils/system.js'
import { useSwipeTabs } from '@/utils/swipeTabs.js'
import {
  getCurrentVersion,
  fetchLatestVersion,
  hasUpdate,
  downloadAndInstallApk,
} from '@/utils/version.js'

const showEdit = ref(false)
const { onTouchStart, onTouchMove, onTouchEnd } = useSwipeTabs('mine')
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
// 当前已安装版本（打包时写入 manifest）；最新版本以后端返回为准，三端一致展示
const currentVersion = getCurrentVersion()
const latestVersion = ref(null)
const updateAvailable = ref(false)
const installing = ref(false)
let updatePrompted = false

const apkFileName = computed(
  () => `grant-jizhang-${currentVersion.versionName}.apk`
)
// APK 由 Nginx 同域 /apk/ 目录直出（与 H5 同域），出包就位后此链接即可下载
const apkUrl = computed(() => `/apk/${apkFileName.value}`)

// 关于页展示本机已安装的真实版本；最新版本号仅在更新入口/弹窗提示，避免安装失败后误导为「已是最新」
const displayVersion = computed(() => `v${currentVersion.versionName}`)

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
        // 强更：兜底弹窗也不允许跳过，重新提示浏览器下载
        offerBrowserDownload(apkUrl, message)
      }
    },
  })
}

onShow(() => {
  refreshVersion()
})

onPullDownRefresh(async () => {
  await refreshFromCloud()
  await refreshVersion()
  uni.stopPullDownRefresh()
})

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
  // 强更且有新版本时，不允许退出登录跳过更新，必须先完成升级
  if (latestVersion.value?.forceUpdate && updateAvailable.value) {
    uni.showToast({ title: '请先更新到最新版本', icon: 'none' })
    return
  }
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
