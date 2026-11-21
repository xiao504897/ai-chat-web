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
import { ref } from 'vue'

// 输入组件：文本自己管（局部状态），只向上发事件；不知道请求怎么发、怎么停
const props = defineProps({ isLoading: { type: Boolean, default: false } })
const emit = defineEmits(['send', 'stop'])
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
