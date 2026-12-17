<template>
  <view class="welcome-page">
    <view class="welcome-overlay"></view>
    <view class="welcome-content">
      <view class="welcome-copy">
        <text class="welcome-kicker">WELCOME</text>
        <text class="welcome-title">欢迎来到记账备忘录</text>
        <text class="welcome-desc">记录每一笔收支，整理生活中的每一个想法。</text>
      </view>

      <view class="welcome-actions">
        <button class="welcome-button" @click="enterAuth">欢迎使用!  !</button>
      </view>
    </view>
  </view>
</template>

<script setup>
function enterAuth() {
  uni.reLaunch({ url: '/pages/auth/auth' })
}
</script>

<style src="./welcome.css"></style>
