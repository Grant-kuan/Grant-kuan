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

      <!-- 分类选择（自定义下拉，对齐记一笔） -->
      <view class="block">
        <text class="block-title">选择分类</text>
        <view class="select-group">
          <view class="select-control app-card" @click="toggleCategory">
            <view class="select-value">
              <text class="select-icon">{{ currentCat.icon }}</text>
              <text class="select-name">{{ currentCat.name }}</text>
            </view>
            <text class="select-arrow" :class="{ 'is-open': categoryOpen }">⌄</text>
          </view>
          <view v-if="categoryOpen" class="select-options app-card" @click.stop>
            <view
              v-for="cat in store.noteCategories"
              :key="cat.id"
              class="select-option"
              :class="{ 'is-active': form.categoryId === cat.id }"
              @click="selectCategory(cat.id)"
            >
              <text class="select-icon">{{ cat.icon }}</text>
              <text class="select-name">{{ cat.name }}</text>
              <text v-if="form.categoryId === cat.id" class="select-check">✓</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 提醒时间 -->
      <view class="block">
        <text class="block-title">提醒</text>
        <view class="remind-group">
          <picker mode="date" :value="remindDate" :start="today" @change="onRemindDateChange">
            <view class="select-control app-card remind-date">
              <view class="select-value">
                <text class="select-icon">🔔</text>
                <text class="select-name">{{ remindAt ? remindLabel(remindAt) : '设置提醒时间' }}</text>
              </view>
              <text class="select-arrow">⌄</text>
            </view>
          </picker>
          <picker v-if="remindDate" mode="time" :value="remindTime" @change="onRemindTimeChange">
            <view class="select-control app-card remind-time">
              <text class="select-name">{{ remindTime }}</text>
            </view>
          </picker>
        </view>
        <view v-if="remindAt" class="remind-clear" @click="clearRemind">
          <text class="remind-clear__text">清除提醒</text>
        </view>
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
import { reactive, ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import {
  store,
  addNote,
  updateNote,
  deleteNote,
  NOTE_COLORS,
} from '@/utils/store.js'
import { safeAreaBottom } from '@/utils/system.js'
import { remindLabel, toDateStr } from '@/utils/format.js'

const noteId = ref('')
const isEdit = ref(false)

const form = reactive({
  title: '',
  content: '',
  categoryId: store.noteCategories[0]?.id || '',
  pinned: false,
  color: 'default',
})

const categoryOpen = ref(false)

const today = toDateStr(new Date())
const remindDate = ref('')
const remindTime = ref('09:00')

const remindAt = computed(() =>
  remindDate.value ? `${remindDate.value}T${remindTime.value || '09:00'}:00` : '',
)

function onRemindDateChange(e) {
  remindDate.value = e.detail.value
}

function onRemindTimeChange(e) {
  remindTime.value = e.detail.value
}

function clearRemind() {
  remindDate.value = ''
  remindTime.value = '09:00'
}

const currentCat = computed(
  () =>
    store.noteCategories.find((c) => c.id === form.categoryId) ||
    store.noteCategories[0] || { id: '', name: '未分类', icon: '📝' },
)

function toggleCategory() {
  if (store.noteCategories.length === 0) return
  categoryOpen.value = !categoryOpen.value
}

function selectCategory(id) {
  form.categoryId = id
  categoryOpen.value = false
}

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
      if (note.remindAt) {
        const rd = new Date(note.remindAt)
        if (!Number.isNaN(rd.getTime())) {
          remindDate.value = toDateStr(rd)
          remindTime.value = `${String(rd.getHours()).padStart(2, '0')}:${String(rd.getMinutes()).padStart(2, '0')}`
        }
      }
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
    remindAt: remindAt.value,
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
