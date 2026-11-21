<template>
  <div class="chat-container">
    <h2>AI Chat 极简版</h2>

    <!-- 消息列表区域 -->
    <el-scrollbar class="message-list" ref="scrollbarRef">
      <div v-for="msg in messages" :key="msg.id" :class="['message-item', msg.role]">
        <div class="avatar">{{ msg.role === 'user' ? '我' : 'AI' }}</div>
        <div class="content">{{ msg.content }}</div>
      </div>
    </el-scrollbar>

    <!-- 输入区域 -->
    <div class="input-area">
      <el-input
        type="textarea"
        resize="none"
        v-model="userInput"
        placeholder="请输入你的问题..."
        @keyup.enter="sendMessage"
        :disabled="isLoading"
        :autosize="{ minRows: 1, maxRows: 6 }"
      />
      <el-button type="primary" @click="sendMessage" v-if="!isLoading"> 发送 </el-button>
      <el-button type="danger" v-else @click="stopGeneration"> 停止 </el-button>
    </div>
  </div>
</template>

<script setup>
import { ref, nextTick } from 'vue'

// 状态管理
const messages = ref([
  { id: crypto.randomUUID(), role: 'assistant', content: '你好！我是 AI 助手，有什么可以帮你的？' },
])
let sessionId = sessionStorage.getItem('session_id')
if (!sessionId) {
  sessionId = crypto.randomUUID()
  sessionStorage.setItem('session_id', sessionId)
}
const userInput = ref('')
const isLoading = ref(false)
const scrollbarRef = ref(null)
let controller = null //顶部，setup级，只留一个空引用。

// 发送消息核心逻辑
const sendMessage = async () => {
  if (!userInput.value.trim() || isLoading.value) return
  controller = new AbortController() //每请求新建，用完作废。

  const userText = userInput.value
  userInput.value = ''
  isLoading.value = true

  // 1. 把用户消息压入列表
  messages.value.push({ id: crypto.randomUUID(), role: 'user', content: userText })

  // 2. 预占一条空的 AI 消息，用于后面逐个字填入
  messages.value.push({ id: crypto.randomUUID(), role: 'assistant', content: '' })
  const aiMsgIndex = messages.value.length - 1

  scrollToBottom()

  // 三指标测量点：请求发起时刻 / 首 token 到达时刻 / 是否超时
  const t0 = performance.now()
  let firstTokenAt = null
  let timedOut = false

  try {
    // 3. 发起请求（注意路径带上了 /api 前缀，走 vite 代理）
    // fetch 本身失败 = 断网/服务不可达，打上 kind='network' 交给下方统一 catch 分流
    let response
    try {
      response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          messages: [{ role: 'user', content: userText }],
        }),
        signal: controller.signal, //挂在init上，和method平级
      })
    } catch (e) {
      const err = new Error('network')
      err.kind = 'network'
      err.cause = e
      throw err
    }

    // if (!response.ok) throw new Error(response.status, '网络请求失败')
    if (!response.ok) {
      const err = Error(`HTTP ${response.status}`)
      err.kind = 'http'
      err.httpStatus = response.status //number
      throw err
    }

    // 4. 获取流式读取器
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = '' // 用于处理截断的 SSE 数据块
    let finishedByDoneFrame = false // 用于标记是否通过 SSE 的 done 帧结束
    let timerId = null

    while (true) {
      // 空闲超时：每圈新建 race，任一方胜出都立即 clearTimeout，只有连续 30s 无数据才算流死
      const timeoutPromise = new Promise((resolve) => {
        timerId = setTimeout(() => {
          resolve({ timeOut: true })
        }, 30000)
      })
      const result = await Promise.race([timeoutPromise, reader.read()])

      if (result.timeOut) {
        timedOut = true
        clearTimeout(timerId)
        reader.cancel() // 超时，主动释放底层链接，避免白占资源。
        messages.value[aiMsgIndex].content += '\n对话超时'
        console.log('读取超时，结束对话')
        break
      }
      const { done, value } = result
      clearTimeout(timerId)
      if (done) break // 结束读取器,主动释放底层链接，避免白占资源。

      // 将二进制流转为字符串，并追加到 buffer
      // stream: true 必须加，防止中文字符被生硬截断导致乱码
      buffer += decoder.decode(value, { stream: true })

      // 按双换行切分 SSE 帧
      const lines = buffer.split('\n\n')

      // 最后一段可能是不完整的，留在 buffer 里等下一次读取
      buffer = lines.pop()

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue

        const jsonStr = line.slice(6).trim()
        if (!jsonStr) continue

        try {
          const data = JSON.parse(jsonStr)

          if (data.done) {
            finishedByDoneFrame = true
            console.log('对话结束，使用量:', data.usage)
            // 结束标记，直接跳出循环
            break
          }

          if (data.token) {
            // 5. 核心：把收到的 token 拼接到最后一条 AI 消息里
            if (firstTokenAt === null) firstTokenAt = performance.now() // 三指标：首 token 到达
            messages.value[aiMsgIndex].content += data.token
            scrollToBottom()
          }
          if (data.error) {
            messages.value[aiMsgIndex].content += `\n[错误: ${data.error}]`
          }
        } catch (e) {
          console.error('解析 JSON 失败:', jsonStr)
        }
      }
      if (finishedByDoneFrame) break
    }
    if (finishedByDoneFrame) reader.cancel() // 如果是 done 帧结束，主动释放底层链接，避免白占资源。

    // 三指标：首 token 延迟 / 总耗时 / 是否超时
    console.log(
      `指标 | 首token延迟: ${firstTokenAt === null ? '未收到' : Math.round(firstTokenAt - t0) + 'ms'}` +
        ` | 总耗时: ${Math.round(performance.now() - t0)}ms` +
        ` | 是否超时: ${timedOut}`,
    )
  } catch (error) {
    if (error.kind === 'http') {
      messages.value[aiMsgIndex].content += `\n服务异常（${error.httpStatus}），请稍后重试`
    } else if (error.name === 'AbortError') {
      // 用户主动停：保留已收内容 + 标注，不弹错误
      messages.value[aiMsgIndex].content += '\n（已停止）'
    } else if (error.kind === 'network') {
      messages.value[aiMsgIndex].content += `\n网络连接失败，请检查网络`
    } else {
      throw error //没有分类标记 = 大概率是编程错误，让他炸出来，别混进用户文案
    }
  } finally {
    isLoading.value = false
    controller = null
    scrollToBottom()
  }
}

// 自动滚动到底部
const scrollToBottom = () => {
  nextTick(() => {
    const wrap = scrollbarRef.value?.wrapRef
    if (wrap) {
      wrap.scrollTop = wrap.scrollHeight
    }
  })
}

const stopGeneration = () => {
  controller.abort()
}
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

.message-list {
  flex: 1;
  padding: 20px;
}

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

.input-area {
  display: flex;
  padding: 15px;
  border-top: 1px solid #dcdfe6;
  background-color: white;
  gap: 10px;
}
</style>
