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

const isNearBottom = (wrap) => wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight < 80

// force=true：新增消息，无条件贴底；force=false：流式追加，写之前仍在底部才跟
const scrollToBottom = (force) => {
  nextTick(() => {
    const wrap = scrollbarRef.value?.wrapRef
    if (!wrap) return
    if (!force && !isNearBottom(wrap)) return // 判据取在写入前的实时位置
    wrap.scrollTop = wrap.scrollHeight
  })
}

watch(
  () => props.messages.length,
  () => scrollToBottom(true),
)

watch(
  () => props.messages[props.messages.length - 1]?.content,
  () => scrollToBottom(false),
)
</script>

<style scoped>
.message-list {
  flex: 1;
  padding: 20px;
}
</style>
