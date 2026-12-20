<template>
  <view class="auth-page" :style="pageStyle">
    <view class="auth-overlay"></view>
    <view class="auth-content">
      <view class="auth-brand">
        <text class="auth-brand__title">记账本</text>
      </view>

      <view class="auth-card">
        <view class="auth-tabs">
          <view
            class="auth-tab"
            :class="{ 'is-active': mode === 'login' }"
            @click="mode = 'login'"
          >
            登录
          </view>
          <view
            class="auth-tab"
            :class="{ 'is-active': mode === 'register' }"
            @click="mode = 'register'"
          >
            注册
          </view>
        </view>

        <view class="auth-field">
          <text class="auth-prefix">手机号：</text>
          <input
            v-model="phone"
            class="auth-input"
            type="number"
            name="grant-phone"
            autocomplete="tel-off"
            maxlength="11"
            placeholder="请输入手机号"
            placeholder-class="auth-placeholder"
          />
        </view>

        <view v-if="mode === 'register'" class="auth-field">
          <text class="auth-prefix">昵称：</text>
          <input
            v-model="nickname"
            class="auth-input"
            name="grant-nickname"
            maxlength="12"
            placeholder="请输入昵称"
            placeholder-class="auth-placeholder"
          />
        </view>

        <view class="auth-field">
          <text class="auth-prefix">密码：</text>
          <input
            v-model="password"
            class="auth-input"
            :password="!passwordVisible"
            name="grant-password"
            autocomplete="new-password"
            maxlength="32"
            placeholder="请输入密码"
            placeholder-class="auth-placeholder"
          />
          <view
            class="auth-eye"
            :class="{ 'is-visible': passwordVisible }"
            @click="passwordVisible = !passwordVisible"
          ></view>
        </view>

        <view v-if="mode === 'register'" class="auth-field">
          <text class="auth-prefix">确认密码：</text>
          <input
            v-model="confirmPassword"
            class="auth-input"
            :password="!confirmPasswordVisible"
            name="grant-password-confirm"
            autocomplete="new-password"
            maxlength="32"
            placeholder="请再次输入密码"
            placeholder-class="auth-placeholder"
          />
          <view
            class="auth-eye"
            :class="{ 'is-visible': confirmPasswordVisible }"
            @click="confirmPasswordVisible = !confirmPasswordVisible"
          ></view>
        </view>

        <button class="auth-submit" @click="submit">
          {{ mode === 'login' ? '登录并进入' : '注册并进入' }}
        </button>

        <button v-if="weChatDetected" class="auth-wechat" @click="wechatAuto">
          微信一键登录
        </button>
        </view>
      </view>
    </view>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import {
  auth,
  loginAccount,
  registerAccount,
  isWeChatEnvironment,
  autoWechatAuth,
  applyBackendSession,
} from '@/utils/auth.js'
import { initStore, setProfile } from '@/utils/store.js'
import { homeUrl } from '@/utils/route.js'
import { parseQueryString } from '@/utils/system.js'

const mode = ref('login')
const phone = ref('')
const nickname = ref('')
const password = ref('')
const confirmPassword = ref('')
const passwordVisible = ref(false)
const confirmPasswordVisible = ref(false)
const weChatDetected = ref(isWeChatEnvironment())

const pageStyle = computed(() => {
  if (!auth.backgroundImage) return {}
  return {
    backgroundImage: `linear-gradient(160deg, rgba(29,43,64,.18), rgba(29,43,64,.72)), url("${auth.backgroundImage}")`,
  }
})

onMounted(async () => {
  const query =
    typeof window !== 'undefined'
      ? window.location.hash.split('?')[1] || ''
      : ''
  const params = parseQueryString(query)
  const backendSession = applyBackendSession({
    token: params.backendToken || '',
    userId: params.backendUserId || '',
    phone: params.backendPhone || '',
  })
  if (backendSession.ok) {
    await enterApp()
    return
  }
  if (auth.currentUser) {
    initStore(true)
    uni.reLaunch({ url: homeUrl() })
  }
})

async function enterApp(registerNickname = '') {
  const result = await initStore(true)
  if (!result.cloud) {
    uni.showToast({ title: result.message, icon: 'none' })
  }
  const name = String(registerNickname || '').trim()
  if (name) setProfile({ nickname: name })
  uni.reLaunch({ url: homeUrl() })
}

async function wechatAuto() {
  uni.showLoading({ title: '正在识别微信...' })
  const result = await autoWechatAuth()
  uni.hideLoading()
  uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
  if (result.ok) enterApp()
}

async function submit() {
  const phoneNumber = phone.value.trim()
  if (!/^1[3-9]\d{9}$/.test(phoneNumber)) {
    uni.showToast({ title: '请输入正确的手机号', icon: 'none' })
    return
  }

  if (!password.value) {
    uni.showToast({ title: '请输入密码', icon: 'none' })
    return
  }

  if (mode.value === 'register' && !nickname.value.trim()) {
    uni.showToast({ title: '请输入昵称', icon: 'none' })
    return
  }

  if (mode.value === 'register' && password.value !== confirmPassword.value) {
    uni.showToast({ title: '两次密码不一致', icon: 'none' })
    return
  }

  const result =
    mode.value === 'login'
      ? await loginAccount({ phone: phoneNumber, password: password.value })
      : await registerAccount({ phone: phoneNumber, password: password.value, nickname: nickname.value })

  uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
  if (result.ok) await enterApp(mode.value === 'register' ? nickname.value : '')
}
</script>

<style src="./auth.css"></style>
