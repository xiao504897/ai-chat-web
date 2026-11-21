<template>
  <el-scrollbar class="message-list" ref="scrollbarRef">
    <MessageItem v-for="msg in messages" :key="msg.id" :message="msg" />
  </el-scrollbar>
</template>

<script setup>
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

// 消息条数变化（新增气泡）或最后一条内容增长（token 拼接）时自动贴底
watch(
  () => [props.messages.length, props.messages[props.messages.length - 1]?.content],
  scrollToBottom,
)
</script>

<style scoped>
.message-list {
  flex: 1;
  padding: 20px;
}
</style>
