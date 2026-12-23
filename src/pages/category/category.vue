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
      <view v-if="list.length" class="cat-card app-card">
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
            <view class="cat-count-row">
              <text class="cat-count">本月 {{ countOf(category.id) }} 笔</text>
              <text :class="['cat-amount', category.type]">
                {{ category.type === 'income' ? '+' : '-' }}¥{{ money(amountOf(category.id)) }}
              </text>
            </view>
          </view>
          <view class="cat-actions">
            <view class="cat-edit" @click.stop="openEdit(category)">
              <text>✏️</text>
            </view>
            <text class="cat-detail">明细 ›</text>
            <view class="cat-delete" @click.stop="remove(category)">
              <text>🗑</text>
            </view>
          </view>
        </view>
      </view>
      <view v-else class="cat-empty">
        <text class="cat-empty__text">当前{{ activeType === 'expense' ? '支出' : '收入' }}分类暂无账目记录</text>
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
    <view v-if="showDialog" class="modal-mask" @click="showDialog = false">
      <view class="modal" @click.stop>
        <view class="modal-head">
          <text class="modal-title">{{ editingId ? '编辑' : '新增' }}{{ activeType === 'expense' ? '支出' : '收入' }}分类</text>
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
import { store, addCategory, updateCategory, deleteCategory, recordsOfMonth, categoryUsageCount } from '@/utils/store.js'
import { money, round2 } from '@/utils/format.js'
import { safeAreaBottom } from '@/utils/system.js'

const activeType = ref('expense')
const showDialog = ref(false)
const editingId = ref('')
const form = reactive({ name: '', icon: '📦' })

const emojiOptions = [
  '🍜', '🛍️', '🚌', '🏠', '🎮', '💊', '📚', '✈️',
  '📱', '🎁', '🐱', '💄', '🏋️', '🎬', '☕', '🍔',
  '🚗', '👕', '💼', '🎉', '📈', '💻', '🧧', '💰',
  '🏆', '🎵', '🐶', '🌸',
]

// 分类管理页只显示本月有账目记录的分类，本月无记录的隐藏（记一笔选择仍用全量分类）
const list = computed(() =>
  store.categories.filter(
    (c) => c.type === activeType.value && countOf(c.id) > 0,
  ),
)

function countOf(categoryId) {
  return recordsOfMonth(store.selectedMonth).filter((r) => r.categoryId === categoryId).length
}

/** 该分类本月金额合计（支出/收入均按正数汇总，颜色按类型区分）。 */
function amountOf(categoryId) {
  return round2(
    recordsOfMonth(store.selectedMonth)
      .filter((r) => r.categoryId === categoryId)
      .reduce((sum, r) => sum + Number(r.amount || 0), 0),
  )
}

function openDialog() {
  editingId.value = ''
  form.name = ''
  form.icon = activeType.value === 'income' ? '💰' : '📦'
  showDialog.value = true
}

function openEdit(category) {
  editingId.value = category.id
  form.name = category.name
  form.icon = category.icon
  showDialog.value = true
}

function save() {
  const payload = { name: form.name, icon: form.icon }
  const result = editingId.value
    ? updateCategory(editingId.value, payload)
    : addCategory({ ...payload, type: activeType.value })
  uni.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
  if (result.ok) showDialog.value = false
}

function remove(category) {
  const used = categoryUsageCount(category.id)
  const content =
    used > 0
      ? `该分类下有 ${used} 笔历史记录，删除后账目会保留原分类名，仍要删除吗？`
      : `确定删除「${category.name}」吗？历史账目会保留并显示原分类名。`
  uni.showModal({
    title: used > 0 ? '删除使用中的分类' : '删除分类',
    content,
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
