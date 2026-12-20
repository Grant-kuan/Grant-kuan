<template>
  <view class="nav-bar-wrap">
    <!-- 文档流占位，避免 fixed 导航遮挡页面内容 -->
    <view class="nav-bar-placeholder" :style="{ height: totalHeight + 'px' }"></view>

    <view
      class="nav-bar"
      :style="{ paddingTop: statusBarHeight + 'px', background: bg }"
    >
      <view class="nav-bar__inner" :style="{ height: contentHeight + 'px' }">
        <view class="nav-bar__side nav-bar__left" :style="{ paddingLeft: '24rpx' }" @click="onBack">
          <text v-if="showBack" class="nav-bar__back" :style="{ color: color }">‹</text>
          <slot name="left"></slot>
        </view>

        <text class="nav-bar__title" :style="{ color: color }">{{ title }}</text>

        <view
          class="nav-bar__side nav-bar__right"
          :style="{ paddingRight: menuRightSpace + 'px' }"
        >
          <slot name="right"></slot>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import {
  statusBarHeight,
  navBarContentHeight,
  navBarTotalHeight,
  menuRightSpace,
} from '@/utils/system.js'
import { homeUrl } from '@/utils/route.js'

const props = defineProps({
  title: { type: String, default: '' },
  showBack: { type: Boolean, default: false },
  bg: { type: String, default: '#e8f0ff' },
  color: { type: String, default: '#1d2b40' },
})

const contentHeight = navBarContentHeight
const totalHeight = navBarTotalHeight

function onBack() {
  if (!props.showBack) return
  const pages = getCurrentPages()
  if (pages.length > 1) {
    uni.navigateBack({ delta: 1 })
  } else {
    uni.reLaunch({ url: homeUrl() })
  }
}
</script>

<style src="./nav-bar.css"></style>
