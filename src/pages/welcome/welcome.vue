<template>
  <view class="welcome-page">
    <view class="welcome-overlay"></view>
    <view class="welcome-content">
      <view class="welcome-copy">
        <text class="welcome-kicker">WELCOME</text>
        <text class="welcome-title">欢迎来到记账本</text>
        <text class="welcome-desc">记录每一笔收支，整理生活中的每一个想法。</text>
      </view>

      <view class="welcome-actions">
        <button class="welcome-button" @click="enterAuth">欢迎使用!  !</button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { onMounted } from 'vue'
import { auth } from '@/utils/auth.js'
import { homeUrl } from '@/utils/route.js'

// 已保持登录（刷新 / 重进恢复了会话）时，直接进入应用，不再停留欢迎页。
onMounted(() => {
  if (auth.currentUser) {
    uni.reLaunch({ url: homeUrl() })
  }
})

function enterAuth() {
  uni.reLaunch({ url: '/pages/auth/auth' })
}
</script>

<style src="./welcome.css"></style>
