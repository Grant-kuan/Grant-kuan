<template>
  <view class="notes-page">
    <nav-bar title="记事本" :show-back="true" />

    <!-- 搜索 + 分类筛选 -->
    <view class="toolbar">
      <view class="search-box">
        <text class="search-icon">🔍</text>
        <input
          class="search-input"
          v-model="keyword"
          placeholder="搜索标题或正文"
          placeholder-class="search-placeholder"
          confirm-type="search"
        />
        <text v-if="keyword" class="search-clear" @click="keyword = ''">×</text>
      </view>

      <view class="cat-list">
        <view
          class="cat-chip"
          :class="{ 'is-active': activeCategory === 'all' }"
          @click="activeCategory = 'all'"
        >
          <text class="cat-chip__icon">🗂️</text>
          <text>全部</text>
        </view>
        <view
          v-for="cat in store.noteCategories"
          :key="cat.id"
          class="cat-chip"
          :class="{ 'is-active': activeCategory === cat.id }"
          @click="activeCategory = cat.id"
        >
          <text class="cat-chip__icon">{{ cat.icon }}</text>
          <text>{{ cat.name }}</text>
        </view>
        <view class="cat-chip cat-chip--manage" @click="openCategoryDialog">
          <text class="cat-chip__icon">⚙️</text>
          <text>管理</text>
        </view>
      </view>
    </view>

    <!-- 笔记列表 -->
    <view class="notes-body" :style="{ paddingBottom: 180 + safeAreaBottom + 'px' }">
      <empty
        v-if="filteredNotes.length === 0"
        :icon="keyword ? '🔍' : '📝'"
        :title="keyword ? '没有找到相关记事' : '还没有记事'"
        :desc="keyword ? '换个关键词试试，或清除搜索条件' : '记录灵感、待办和生活点滴'"
        :action-text="keyword ? '清除搜索' : '写第一条'"
        @action="onEmptyAction"
      />

      <template v-else>
        <!-- 置顶分组 -->
        <view v-if="pinnedNotes.length" class="group">
          <view class="group-head">
            <text class="group-title">📌 置顶</text>
            <text class="group-count">{{ pinnedNotes.length }}</text>
          </view>
          <view class="note-list">
            <view
              v-for="note in pinnedNotes"
              :key="note.id"
              class="note-card"
              :style="cardStyle(note)"
              @click="goEdit(note.id)"
              @longpress="onLongPress(note)"
            >
              <view class="note-card__top">
                <view class="note-tag">
                  <text class="note-tag__icon">{{ note.categoryIcon }}</text>
                  <text class="note-tag__name">{{ note.categoryName }}</text>
                </view>
                <text class="note-pin is-pinned" @click.stop="onTogglePin(note)">📌</text>
              </view>
              <text v-if="note.title" class="note-title">{{ note.title }}</text>
              <text v-if="note.content" class="note-content">{{ note.content }}</text>
              <view class="note-card__foot">
                <text class="note-time">{{ noteTime(note.updatedAt) }}</text>
                <text v-if="note.remindAt" class="note-remind">🔔 {{ remindLabel(note.remindAt) }}</text>
                <text class="note-edit">编辑 ›</text>
              </view>
            </view>
          </view>
        </view>

        <!-- 普通分组 -->
        <view v-if="normalNotes.length" class="group">
          <view v-if="pinnedNotes.length" class="group-head">
            <text class="group-title">其他记事</text>
            <text class="group-count">{{ normalNotes.length }}</text>
          </view>
          <view class="note-list">
            <view
              v-for="note in normalNotes"
              :key="note.id"
              class="note-card"
              :style="cardStyle(note)"
              @click="goEdit(note.id)"
              @longpress="onLongPress(note)"
            >
              <view class="note-card__top">
                <view class="note-tag">
                  <text class="note-tag__icon">{{ note.categoryIcon }}</text>
                  <text class="note-tag__name">{{ note.categoryName }}</text>
                </view>
                <text class="note-pin" @click.stop="onTogglePin(note)">📌</text>
              </view>
              <text v-if="note.title" class="note-title">{{ note.title }}</text>
              <text v-if="note.content" class="note-content">{{ note.content }}</text>
              <view class="note-card__foot">
                <text class="note-time">{{ noteTime(note.updatedAt) }}</text>
                <text v-if="note.remindAt" class="note-remind">🔔 {{ remindLabel(note.remindAt) }}</text>
                <text class="note-edit">编辑 ›</text>
              </view>
            </view>
          </view>
        </view>
      </template>
    </view>

    <!-- 新建悬浮按钮 -->
    <view class="fab" :style="{ bottom: 40 + safeAreaBottom + 'px' }" @click="goCreate">
      <text class="fab__icon">＋</text>
    </view>

    <!-- 分类管理弹窗 -->
    <view v-if="showCategoryDialog" class="modal-mask" @click="showCategoryDialog = false">
      <view class="modal" @click.stop>
        <view class="modal-head">
          <text class="modal-title">笔记分类管理</text>
          <text class="modal-close" @click="showCategoryDialog = false">×</text>
        </view>

        <scroll-view class="cat-manage-list" scroll-y>
          <view v-for="cat in store.noteCategories" :key="cat.id" class="cat-manage-row">
            <text class="cat-manage-icon">{{ cat.icon }}</text>
            <text class="cat-manage-name">{{ cat.name }}</text>
            <view class="cat-manage-del" @click="removeCategory(cat)">
              <text>🗑</text>
            </view>
          </view>
        </scroll-view>

        <text class="modal-label">新增分类</text>
        <input
          v-model="newCat.name"
          class="modal-input"
          maxlength="8"
          placeholder="例如：旅行、读书、健身"
          placeholder-class="modal-placeholder"
        />

        <text class="modal-label">选择图标</text>
        <view class="emoji-grid">
          <view
            v-for="icon in emojiOptions"
            :key="icon"
            class="emoji-item"
            :class="{ 'is-active': newCat.icon === icon }"
            @click="newCat.icon = icon"
          >
            <text>{{ icon }}</text>
          </view>
        </view>

        <view class="modal-actions">
          <button class="modal-btn modal-btn--ghost" @click="showCategoryDialog = false">关闭</button>
          <button class="modal-btn modal-btn--primary" @click="saveCategory">添加</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { onPullDownRefresh } from '@dcloudio/uni-app'
import {
  store,
  queryNotes,
  toggleNotePin,
  deleteNote,
  addNoteCategory,
  deleteNoteCategory,
  noteColorBg,
  noteColorBorder,
  refreshFromCloud,
} from '@/utils/store.js'
import { noteTime, remindLabel } from '@/utils/format.js'
import { safeAreaBottom } from '@/utils/system.js'

onPullDownRefresh(async () => {
  await refreshFromCloud()
  uni.stopPullDownRefresh()
})

const keyword = ref('')
const activeCategory = ref('all')
const showCategoryDialog = ref(false)
const newCat = reactive({ name: '', icon: '📝' })

const emojiOptions = [
  '💼', '🏠', '📚', '💡', '📝', '🎯', '🎨', '🎵',
  '✈️', '🍜', '🛍️', '🏋️', '🐱', '🌸', '🎬', '☕',
  '💻', '🎁', '💰', '🏆',
]

const filteredNotes = computed(() =>
  queryNotes({ keyword: keyword.value, categoryId: activeCategory.value }),
)
const pinnedNotes = computed(() => filteredNotes.value.filter((note) => note.pinned))
const normalNotes = computed(() => filteredNotes.value.filter((note) => !note.pinned))

function cardStyle(note) {
  return {
    backgroundColor: noteColorBg(note.color),
    borderColor: noteColorBorder(note.color),
  }
}

function onEmptyAction() {
  if (keyword.value) {
    keyword.value = ''
  } else {
    goCreate()
  }
}

function goCreate() {
  uni.navigateTo({ url: '/pages/notes/edit' })
}

function goEdit(id) {
  uni.navigateTo({ url: `/pages/notes/edit?id=${id}` })
}

function onTogglePin(note) {
  const result = toggleNotePin(note.id)
  uni.showToast({ title: result.message, icon: 'none' })
}

function onLongPress(note) {
  uni.showActionSheet({
    itemList: [note.pinned ? '取消置顶' : '置顶', '删除记事'],
    success: (res) => {
      if (res.tapIndex === 0) onTogglePin(note)
      if (res.tapIndex === 1) confirmDelete(note)
    },
  })
}

function confirmDelete(note) {
  uni.showModal({
    title: '删除记事',
    content: `确定删除「${note.title || '未命名记事'}」吗？删除后不可恢复。`,
    confirmText: '删除',
    confirmColor: '#f5483b',
    success: (res) => {
      if (!res.confirm) return
      const result = deleteNote(note.id)
      uni.showToast({ title: result.message, icon: 'none' })
    },
  })
}

function openCategoryDialog() {
  newCat.name = ''
  newCat.icon = '📝'
  showCategoryDialog.value = true
}

function saveCategory() {
  const result = addNoteCategory({ name: newCat.name, icon: newCat.icon })
  uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
  if (result.ok) {
    newCat.name = ''
    newCat.icon = '📝'
    showCategoryDialog.value = false
  }
}

function removeCategory(cat) {
  uni.showModal({
    title: '删除分类',
    content: `确定删除「${cat.name}」吗？该分类下的记事会保留。`,
    confirmText: '删除',
    confirmColor: '#f5483b',
    success: (res) => {
      if (!res.confirm) return
      const result = deleteNoteCategory(cat.id)
      uni.showToast({ title: result.message, icon: 'none' })
      if (activeCategory.value === cat.id) activeCategory.value = 'all'
    },
  })
}
</script>

<style src="./notes.css"></style>
