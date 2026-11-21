<template>
  <div :class="['message-item', message.role]">
    <div class="avatar">{{ message.role === 'user' ? '我' : 'AI' }}</div>
    <div class="content">{{ message.content }}</div>
  </div>
</template>

<script setup>
// ============================================================
// 【展示层】MessageItem.vue —— 最小颗粒：一条气泡
// 纯展示组件的判定标准：props 进、样式出，没有 import 业务、没有 emit、
// 没有任何"动作"。它连"这条消息是流式中的还是已完成的"都不关心。
// 拆到这个粒度的收益：改气泡配色/圆角/头像，只动这一个文件。
// ============================================================
defineProps({ message: { type: Object, required: true } })
</script>

<style scoped>
.message-item {
  display: flex;
  margin-bottom: 20px;
}

.message-item.user {
  flex-direction: row-reverse;
}

.avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background-color: #409eff;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  flex-shrink: 0;
}

.message-item.user .avatar {
  background-color: #67c23a;
  margin-left: 10px;
}

.message-item.assistant .avatar {
  margin-right: 10px;
}

.content {
  max-width: 70%;
  padding: 10px 15px;
  border-radius: 8px;
  background-color: white;
  border: 1px solid #ebeef5;
  line-height: 1.5;
  white-space: pre-wrap; /* 保留换行符 */
  word-break: break-all;
}

.message-item.user .content {
  background-color: #95d475;
  color: white;
  border: none;
}
</style>
