<template>
  <div class="input-area">
    <el-input
      type="textarea"
      resize="none"
      v-model="text"
      placeholder="请输入你的问题..."
      @keyup.enter="send"
      :disabled="isLoading"
      :autosize="{ minRows: 1, maxRows: 6 }"
    />
    <el-button type="primary" @click="send" v-if="!isLoading"> 发送 </el-button>
    <el-button type="danger" v-else @click="emit('stop')"> 停止 </el-button>
  </div>
</template>

<script setup>
// ============================================================
// 【展示层】Composer.vue —— 输入 + 发送/停止按钮
// "谁的数据谁管"的示范：输入文本是组件自己的局部状态，父层不
// v-model 它——父层只需要知道"发生了发送"（emit 向上冒），
// 不需要知道"打了什么字、什么时候打的"。
// 组件对业务的唯一感知是 isLoading 这个 boolean：用它做发送/停止
// 按钮的互斥切换（v-if/v-else），至于停止背后是 abort 还是别的，
// 它不知道也不该知道（那是 useChat 的事）。
// ============================================================
import { ref } from 'vue'

// 输入组件：文本自己管（局部状态），只向上发事件；不知道请求怎么发、怎么停
const props = defineProps({ isLoading: { type: Boolean, default: false } }) //接收父组件信息
const emit = defineEmits(['send', 'stop']) //向父组件发送信息
const text = ref('')

const send = () => {
  const userText = text.value.trim()
  if (!userText || props.isLoading) return
  text.value = ''
  emit('send', userText)
}
</script>

<style scoped>
.input-area {
  display: flex;
  padding: 15px;
  border-top: 1px solid #dcdfe6;
  background-color: white;
  gap: 10px;
}
</style>
