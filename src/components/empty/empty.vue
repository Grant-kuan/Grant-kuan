<template>
  <view class="empty" :style="{ paddingTop: paddingTop }">
    <text class="empty__icon">{{ icon }}</text>
    <text class="empty__title">{{ title }}</text>
    <text v-if="desc" class="empty__desc">{{ desc }}</text>
    <button v-if="actionText" class="empty__btn" @click="$emit('action')">{{ actionText }}</button>
  </view>
</template>

<script setup>
defineProps({
  icon: { type: String, default: '📭' },
  title: { type: String, default: '暂无数据' },
  desc: { type: String, default: '' },
  actionText: { type: String, default: '' },
  paddingTop: { type: String, default: '90rpx' },
})

defineEmits(['action'])
</script>

<style src="./empty.css"></style>
