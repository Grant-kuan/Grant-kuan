<template>
  <view class="tabs-page">
    <!-- 统一顶部导航：标题随当前底部 Tab 实时切换 -->
    <view class="flow-nav">
      <view class="nav-inner">
        <text class="nav-title">{{ tabTitles[current] }}</text>
      </view>
    </view>

    <!-- 主 Tab 横向滑动容器 -->
    <swiper
      class="tabs-swiper"
      :current="current"
      @change="onChange"
    >
      <swiper-item>
        <home-panel @switch="switchTo" />
      </swiper-item>
      <swiper-item>
        <bill-panel @switch="switchTo" />
      </swiper-item>
      <swiper-item>
        <stats-panel @switch="switchTo" />
      </swiper-item>
      <swiper-item>
        <mine-panel @logout="onLogout" @switch="switchTo" />
      </swiper-item>
    </swiper>

    <!-- 统一底部导航 -->
    <view class="flow-tabbar" :style="{ paddingBottom: safeAreaBottom + 'px' }">
      <view class="flow-tabbar__inner">
        <view class="tab-item" :class="{ 'tab-item--active': current === 0 }" @click="switchTo(0)">
          <text class="tab-icon">🏠</text>
          <text class="tab-label" :class="{ 'tab-label--active': current === 0 }">首页</text>
        </view>
        <view class="tab-item" :class="{ 'tab-item--active': current === 1 }" @click="switchTo(1)">
          <text class="tab-icon">📒</text>
          <text class="tab-label" :class="{ 'tab-label--active': current === 1 }">账单</text>
        </view>
        <view class="tab-add" @click="goAdd">
          <view class="tab-add__btn">
            <text class="tab-add__icon">+</text>
          </view>
        </view>
        <view class="tab-item" :class="{ 'tab-item--active': current === 2 }" @click="switchTo(2)">
          <text class="tab-icon">📊</text>
          <text class="tab-label" :class="{ 'tab-label--active': current === 2 }">统计</text>
        </view>
        <view class="tab-item" :class="{ 'tab-item--active': current === 3 }" @click="switchTo(3)">
          <text class="tab-icon">👤</text>
          <text class="tab-label" :class="{ 'tab-label--active': current === 3 }">我的</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow, onHide, onUnload, onPullDownRefresh } from '@dcloudio/uni-app'
import { refreshFromCloud } from '@/utils/store.js'
import { fetchLatestVersion, hasUpdate, getCurrentVersion } from '@/utils/version.js'
import { safeAreaBottom } from '@/utils/system.js'
import { logoutAccount } from '@/utils/auth.js'
import { startReminderPolling, stopReminderPolling } from '@/utils/reminder.js'
import HomePanel from '@/components/panels/home-panel.vue'
import BillPanel from '@/components/panels/bill-panel.vue'
import StatsPanel from '@/components/panels/stats-panel.vue'
import MinePanel from '@/components/panels/mine-panel.vue'

const current = ref(0)
const tabTitles = ['首页', '账单', '统计', '我的']

function onChange(event) {
  current.value = Number(event.detail.current)
}

function switchTo(idx) {
  current.value = idx
}

function goAdd() {
  uni.navigateTo({ url: '/pages/add/add' })
}

function onLogout() {
  logoutAccount()
  uni.reLaunch({ url: '/pages/auth/auth' })
}

/* ===================== 版本更新检测（容器层，H5 静默） ===================== */
const currentVersion = getCurrentVersion()

async function refreshVersion() {
  try {
    const latest = await fetchLatestVersion()
    hasUpdate(latest, currentVersion)
  } catch (error) {
    console.warn('[version] 检测新版本失败', error)
  }
}

onShow(() => {
  refreshVersion()
  startReminderPolling()
})

onHide(() => {
  stopReminderPolling()
})

onUnload(() => {
  stopReminderPolling()
})

onPullDownRefresh(async () => {
  await refreshFromCloud()
  await refreshVersion()
  uni.stopPullDownRefresh()
})
</script>

<style scoped>
.tabs-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: #f5f6f8;
  box-sizing: border-box;
}

.flow-nav {
  background-color: #e8f0ff;
  flex: none;
}

.nav-inner {
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.nav-title {
  color: #1d2b40;
  font-size: 17px;
  font-weight: 700;
}

.tabs-swiper {
  flex: 1;
  min-height: 0;
}

.flow-tabbar {
  flex: none;
  width: 100%;
  background-color: #e8f0ff;
  border-top: 1px solid #e8ebf0;
}

.flow-tabbar__inner {
  display: flex;
  align-items: center;
}

.tab-item {
  flex: 1;
  height: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.tab-icon {
  font-size: 20px;
}

.tab-label {
  margin-top: 2px;
  color: #98a1af;
  font-size: 11px;
}

.tab-label--active {
  color: #4b79ff;
  font-weight: 600;
}

.tab-add {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tab-add__btn {
  width: 44px;
  height: 44px;
  border-radius: 22px;
  background-color: #4b79ff;
  border: 3px solid #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tab-add__icon {
  color: #ffffff;
  font-size: 28px;
  font-weight: 300;
}

/* 宽屏下流式顶 / 底栏拉通到整个视口宽度，内层在主题样式里限宽 800 居中 */
@media (min-width: 768px) {
  .flow-nav,
  .flow-tabbar {
    width: 100vw;
    margin-left: calc(50% - 50vw);
  }
}
</style>
