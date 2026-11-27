<template>
  <el-scrollbar class="message-list" ref="scrollbarRef">
    <MessageItem v-for="msg in messages" :key="msg.id" :message="msg" />
  </el-scrollbar>
</template>

<script setup>
// ============================================================
// 【展示层】MessageList.vue —— 列表容器 + 滚动归自己管
// 边界规则：只接收 messages 数组（props 向下流），不调任何业务函数。
// 数据驱动思想的典型体现：旧版 sendMessage 里散落三处手动
// scrollToBottom()，现在改成"数据变了就滚"——业务层根本不知道
// 有滚动这回事。将来换虚拟列表、加分页，改动也被隔离在这个文件里。
// key 用消息自带的 UUID 而非数组下标：列表非尾部变更时 DOM 不会错位。
// ============================================================
import { ref, watch, nextTick } from 'vue'
import MessageItem from './MessageItem.vue'

// 列表组件：滚动容器归自己管——旧版 sendMessage 里手动调的 scrollToBottom，
// 现在改成"数据变了自己滚"，业务层不需要知道滚动这回事
const props = defineProps({ messages: { type: Array, required: true } })
const scrollbarRef = ref(null)

const scrollToBottom = () => {
  nextTick(() => {
    const wrap = scrollbarRef.value?.wrapRef
    if (wrap) {
      wrap.scrollTop = wrap.scrollHeight
    }
  })
}

watch(
  () => props.messages.length,
  () => scrollToBottom(),
)

// 最后一条内容增长（token 逐字追加）：只在用户本来贴底时跟随，
// 主动上翻看历史时不抢滚动条。新增消息的贴底由上面按 length 的 watch 负责。
watch(
  () => props.messages[props.messages.length - 1]?.content,
  () => {
    const wrap = scrollbarRef.value?.wrapRef
    if (!wrap) return
    // watch 默认 flush:'pre'，此刻 DOM 还没更新，读到的是追加前的距离
    const nearBottom = wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight < 80
    if (nearBottom) scrollToBottom()
  },
)
</script>

<style scoped>
.message-list {
  flex: 1;
  padding: 20px;
}
</style>
