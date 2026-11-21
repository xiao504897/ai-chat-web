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
// ============================================================
// 【组装层】App.vue —— 目标：永远"没有可改的东西"
// 只干三件事：调 useChat 拿状态和动作；把数据往下传给 MessageList；
// 把事件往上接回 useChat。40 行封顶，任何需求来了都能回答
// "改哪个文件"——如果答案经常是 App.vue，说明分层在退化。
// ============================================================
import MessageList from './components/MessageList.vue'
import Composer from './components/Composer.vue'
import { useChat } from './composables/useChat'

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
