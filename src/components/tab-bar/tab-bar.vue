<template>
  <view class="tab-bar" :style="{ paddingBottom: safeAreaBottom + 'px' }">
    <view class="tab-bar__inner">
      <view class="tab-item" :class="{ 'is-active': current === 'home' }" @click="go('/pages/index/index')">
        <text class="tab-icon">🏠</text>
        <text class="tab-label">首页</text>
      </view>

      <view class="tab-item" :class="{ 'is-active': current === 'bill' }" @click="go('/pages/bill/bill')">
        <text class="tab-icon">📒</text>
        <text class="tab-label">账单</text>
      </view>

      <view class="tab-add" @click="goAdd">
        <view class="tab-add__btn">
          <text class="tab-add__icon">+</text>
        </view>
      </view>

      <view class="tab-item" :class="{ 'is-active': current === 'stats' }" @click="go('/pages/stats/stats')">
        <text class="tab-icon">📊</text>
        <text class="tab-label">统计</text>
      </view>

      <view class="tab-item" :class="{ 'is-active': current === 'mine' }" @click="go('/pages/profile/profile')">
        <text class="tab-icon">👤</text>
        <text class="tab-label">我的</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { safeAreaBottom } from '@/utils/system.js'

defineProps({
  current: { type: String, default: 'home' },
})

function go(url) {
  // 主 Tab 页之间用 reLaunch，保证页面栈干净、onShow 刷新数据
  uni.reLaunch({ url })
}

function goAdd() {
  uni.navigateTo({ url: '/pages/add/add' })
}
</script>

<style src="./tab-bar.css"></style>
