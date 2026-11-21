<template>
  <div class="chat-container">
    <h2>AI Chat 极简版</h2>

    <!-- 消息列表：数据往下流，滚动自己管 -->
    <MessageList :messages="messages" />

    <!-- 输入区：事件往上冒，发送/停止互斥切换 -->
    <Composer :is-loading="isLoading" @send="sendMessage" @stop="stopGeneration" />
  </div>
</template>

<script setup>
import MessageList from './components/MessageList.vue'
import Composer from './components/Composer.vue'
import { useChat } from './composables/useChat'

// App.vue 只做组装：状态和动作全部来自 useChat，渲染拆给两个子组件
const { messages, isLoading, sendMessage, stopGeneration } = useChat()
</script>

<style scoped>
.chat-container {
  max-width: 1800px;
  margin: 20px auto;
  height: 90vh;
  display: flex;
  flex-direction: column;
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  background-color: #f5f7fa;
}

h2 {
  text-align: center;
  padding: 10px;
  margin: 0;
  border-bottom: 1px solid #dcdfe6;
}
</style>
