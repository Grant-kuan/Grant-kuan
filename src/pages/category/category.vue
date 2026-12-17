<template>
  <view class="category-page" :style="{ paddingBottom: 180 + safeAreaBottom + 'px' }">
    <nav-bar title="分类管理" :show-back="true" />

    <view class="category-body">
      <!-- 类型切换 -->
      <view class="seg">
        <view
          class="seg-item"
          :class="{ 'is-active': activeType === 'expense' }"
          @click="activeType = 'expense'"
        >
          支出分类
        </view>
        <view
          class="seg-item"
          :class="{ 'is-active': activeType === 'income' }"
          @click="activeType = 'income'"
        >
          收入分类
        </view>
      </view>

      <!-- 分类列表 -->
      <view class="cat-card app-card">
        <view
          v-for="category in list"
          :key="category.id"
          class="cat-row"
          @click="openDetail(category)"
        >
          <view class="cat-icon" :class="category.type">
            <text>{{ category.icon }}</text>
          </view>
          <view class="cat-main">
            <text class="cat-name">{{ category.name }}</text>
            <text class="cat-count">本月 {{ countOf(category.id) }} 笔</text>
          </view>
          <view class="cat-actions">
            <text class="cat-detail">明细 ›</text>
            <view class="cat-delete" @click.stop="remove(category)">
              <text>🗑</text>
            </view>
          </view>
        </view>
      </view>

      <view class="tip">
        <text>点击分类可查看该分类的月度明细；删除分类不会删除历史账目。</text>
      </view>
    </view>

    <!-- 底部新增按钮 -->
    <view class="add-bar" :style="{ paddingBottom: safeAreaBottom + 'px' }">
      <button class="add-btn" @click="openDialog">＋ 新增{{ activeType === 'expense' ? '支出' : '收入' }}分类</button>
    </view>

    <!-- 新增分类弹窗 -->
    <view v-if="showDialog" class="modal-mask" @click.self="showDialog = false">
      <view class="modal">
        <view class="modal-head">
          <text class="modal-title">新增{{ activeType === 'expense' ? '支出' : '收入' }}分类</text>
          <text class="modal-close" @click="showDialog = false">×</text>
        </view>

        <text class="modal-label">分类名称</text>
        <input
          v-model="form.name"
          class="modal-input"
          maxlength="8"
          placeholder="例如：宠物、健身、理财"
          placeholder-class="modal-placeholder"
        />

        <text class="modal-label">选择图标</text>
        <view class="emoji-grid">
          <view
            v-for="icon in emojiOptions"
            :key="icon"
            class="emoji-item"
            :class="{ 'is-active': form.icon === icon }"
            @click="form.icon = icon"
          >
            <text>{{ icon }}</text>
          </view>
        </view>

        <view class="modal-actions">
          <button class="modal-btn modal-btn--ghost" @click="showDialog = false">取消</button>
          <button class="modal-btn modal-btn--primary" @click="save">保存</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { store, addCategory, deleteCategory, recordsOfMonth } from '@/utils/store.js'
import { safeAreaBottom } from '@/utils/system.js'

const activeType = ref('expense')
const showDialog = ref(false)
const form = reactive({ name: '', icon: '📦' })

const emojiOptions = [
  '🍜', '🛍️', '🚌', '🏠', '🎮', '💊', '📚', '✈️',
  '📱', '🎁', '🐱', '💄', '🏋️', '🎬', '☕', '🍔',
  '🚗', '👕', '💼', '🎉', '📈', '💻', '🧧', '💰',
  '🏆', '🎵', '🐶', '🌸',
]

const list = computed(() => store.categories.filter((c) => c.type === activeType.value))

function countOf(categoryId) {
  return recordsOfMonth(store.selectedMonth).filter((r) => r.categoryId === categoryId).length
}

function openDialog() {
  form.name = ''
  form.icon = activeType.value === 'income' ? '💰' : '📦'
  showDialog.value = true
}

function save() {
  const result = addCategory({ name: form.name, icon: form.icon, type: activeType.value })
  uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
  if (result.ok) showDialog.value = false
}

function remove(category) {
  uni.showModal({
    title: '删除分类',
    content: `确定删除「${category.name}」吗？历史账目会保留并显示原分类名。`,
    confirmText: '删除',
    confirmColor: '#f5483b',
    success: (res) => {
      if (!res.confirm) return
      const result = deleteCategory(category.id)
      uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
    },
  })
}

function openDetail(category) {
  uni.navigateTo({
    url: `/pages/category/detail?id=${category.id}&name=${encodeURIComponent(category.name)}`,
  })
}
</script>

<style src="./category.css"></style>
