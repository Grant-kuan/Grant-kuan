<template>
  <view class="edit-page">
    <nav-bar :title="isEdit ? '编辑记事' : '写记事'" :show-back="true">
      <template #right>
        <text v-if="isEdit" class="nav-delete" @click="onDelete">删除</text>
      </template>
    </nav-bar>

    <view class="edit-body" :style="{ paddingBottom: 180 + safeAreaBottom + 'px' }">
      <!-- 标题 -->
      <view class="title-card app-card">
        <input
          v-model="form.title"
          class="title-input"
          maxlength="50"
          placeholder="标题"
          placeholder-class="title-placeholder"
        />
      </view>

      <!-- 分类选择 -->
      <view class="block">
        <text class="block-title">选择分类</text>
        <scroll-view class="cat-scroll" scroll-x :show-scrollbar="false">
          <view class="cat-list">
            <view
              v-for="cat in store.noteCategories"
              :key="cat.id"
              class="cat-chip"
              :class="{ 'is-active': form.categoryId === cat.id }"
              @click="form.categoryId = cat.id"
            >
              <text class="cat-chip__icon">{{ cat.icon }}</text>
              <text>{{ cat.name }}</text>
            </view>
          </view>
        </scroll-view>
      </view>

      <!-- 正文 -->
      <view class="content-card app-card">
        <textarea
          v-model="form.content"
          class="content-input"
          maxlength="2000"
          placeholder="开始记录…"
          placeholder-class="content-placeholder"
          :auto-height="true"
          cursor-spacing="24"
        />
        <text class="word-count">{{ form.content.length }}/2000</text>
      </view>

      <!-- 选项：置顶 + 颜色 -->
      <view class="option-card app-card">
        <view class="option-row">
          <view class="option-label">
            <text class="option-icon">📌</text>
            <text class="option-text">置顶此记事</text>
          </view>
          <switch :checked="form.pinned" color="#4b79ff" @change="onPinChange" />
        </view>
        <view class="option-divider"></view>
        <view class="option-row option-row--column">
          <view class="option-label">
            <text class="option-icon">🎨</text>
            <text class="option-text">卡片颜色</text>
          </view>
          <view class="color-list">
            <view
              v-for="color in NOTE_COLORS"
              :key="color.key"
              class="color-dot"
              :class="{ 'is-active': form.color === color.key }"
              :style="{ background: color.dot, borderColor: color.border }"
              @click="form.color = color.key"
            >
              <text v-if="form.color === color.key" class="color-check">✓</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- 底部保存栏 -->
    <view class="save-bar" :style="{ paddingBottom: safeAreaBottom + 'px' }">
      <button class="save-btn" @click="save">{{ isEdit ? '保存修改' : '保存记事' }}</button>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import {
  store,
  addNote,
  updateNote,
  deleteNote,
  NOTE_COLORS,
} from '@/utils/store.js'
import { safeAreaBottom } from '@/utils/system.js'

const noteId = ref('')
const isEdit = ref(false)

const form = reactive({
  title: '',
  content: '',
  categoryId: store.noteCategories[0]?.id || '',
  pinned: false,
  color: 'default',
})

onLoad((options) => {
  if (options && options.id) {
    const note = store.notes.find((item) => item.id === options.id)
    if (note) {
      noteId.value = note.id
      isEdit.value = true
      form.title = note.title || ''
      form.content = note.content || ''
      form.categoryId = note.categoryId || store.noteCategories[0]?.id || ''
      form.pinned = Boolean(note.pinned)
      form.color = note.color || 'default'
    }
  }
})

function onPinChange(event) {
  form.pinned = event.detail.value
}

function save() {
  const title = form.title.trim()
  const content = form.content.trim()
  if (!title && !content) {
    uni.showToast({ title: '请输入标题或内容', icon: 'none' })
    return
  }

  const payload = {
    title,
    content,
    categoryId: form.categoryId,
    pinned: form.pinned,
    color: form.color,
  }

  const result = isEdit.value ? updateNote(noteId.value, payload) : addNote(payload)
  if (!result.ok) {
    uni.showToast({ title: result.message, icon: 'none' })
    return
  }

  uni.showToast({ title: isEdit.value ? '已保存' : '记事已保存', icon: 'success' })
  setTimeout(() => {
    uni.navigateBack({
      delta: 1,
      fail: () => uni.reLaunch({ url: '/pages/notes/notes' }),
    })
  }, 500)
}

function onDelete() {
  uni.showModal({
    title: '删除记事',
    content: '确定删除这条记事吗？删除后不可恢复。',
    confirmText: '删除',
    confirmColor: '#f5483b',
    success: (res) => {
      if (!res.confirm) return
      const result = deleteNote(noteId.value)
      uni.showToast({ title: result.message, icon: 'none' })
      setTimeout(() => {
        uni.navigateBack({
          delta: 1,
          fail: () => uni.reLaunch({ url: '/pages/notes/notes' }),
        })
      }, 400)
    },
  })
}
</script>

<style src="./edit.css"></style>
