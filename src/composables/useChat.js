// ============================================================
// 【业务编排层】composables/useChat.js
// 职责：把传输层 yield 出来的事件翻译成界面状态。懂"聊天"，
//   但既不懂 SSE 帧格式（那是 chat.js 的事），也不懂按钮和滚动（那是组件的事）。
// composable = "把一段有状态的业务逻辑抽成一个可复用的函数"，
//   是 Vue3 替代 mixins 的标准做法：谁用谁调用，状态天然独立。
// 为什么单独成层：加指标、改文案、换状态结构，只改这里。
// ============================================================
import { ref } from 'vue'
import { streamChat } from '../api/chat'

// crypto.randomUUID 只在安全上下文（https / localhost）可用；
// 公网裸 IP 的 http 页面里它是 undefined，这里给一个等价退路。
const randomId = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40 // 版本 4
  b[8] = (b[8] & 0x3f) | 0x80 // variant 10
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function useChat() {
  const messages = ref([
    {
      id: randomId(),
      role: 'assistant',
      content: '你好！我是 大肥鱼 ，有什么可以帮你哒？',
    },
  ])
  const isLoading = ref(false)
  let controller = null // setup 级只留一个空引用；每请求新建，用完作废

  // session_id：标签页打开时生成一次，sessionStorage 持久化
  let sessionId = sessionStorage.getItem('session_id')
  if (!sessionId) {
    sessionId = randomId()
    sessionStorage.setItem('session_id', sessionId)
  }

  const sendMessage = async (userText) => {
    if (!userText?.trim() || isLoading.value) return
    controller = new AbortController()

    // 1. 把用户消息压入列表  2. 预占一条空的 AI 消息，用于后面逐个 token 填入
    messages.value.push({ id: randomId(), role: 'user', content: userText })
    messages.value.push({ id: randomId(), role: 'assistant', content: '' })
    const aiMsg = messages.value[messages.value.length - 1] // 直接拿对象引用，不再按下标取

    isLoading.value = true

    // 三指标测量点：请求发起时刻 / 首 token 到达时刻 / 是否超时
    const t0 = performance.now()
    let firstTokenAt = null
    let timedOut = false

    try {
      // 四条路径（正常 / 超时 / 流内错误 / abort）在这里塌缩成一个 switch + 一个 catch
      for await (const ev of streamChat({ userText, sessionId, signal: controller.signal })) {
        switch (ev.type) {
          case 'token':
            if (firstTokenAt === null) firstTokenAt = performance.now()
            aiMsg.content += ev.text
            break
          case 'done':
            console.log('对话结束，使用量:', ev.usage)
            break
          case 'error':
            aiMsg.content += `\n[错误: ${ev.message}]`
            break
          case 'timeout':
            timedOut = true
            aiMsg.content += '\n对话超时'
            console.log('读取超时，结束对话')
            break
        }
      }

      // 三指标：首 token 延迟 / 总耗时 / 是否超时
      console.log(
        `指标 | 首token延迟: ${firstTokenAt === null ? '未收到' : Math.round(firstTokenAt - t0) + 'ms'}` +
          ` | 总耗时: ${Math.round(performance.now() - t0)}ms` +
          ` | 是否超时: ${timedOut}`,
      )
    } catch (error) {
      if (error.kind === 'http') {
        aiMsg.content += `\n服务异常（${error.httpStatus}），请稍后重试`
      } else if (error.name === 'AbortError') {
        aiMsg.content += '\n（已停止）' // 用户主动停：保留已收内容 + 标注，不弹错误
      } else if (error.kind === 'network') {
        aiMsg.content += '\n网络连接失败，请检查网络'
      } else {
        throw error // 没有分类标记 = 大概率是编程错误，让它炸出来，别混进用户文案
      }
    } finally {
      isLoading.value = false
      controller = null
    }
  }

  const stopGeneration = () => controller?.abort()

  return { messages, isLoading, sendMessage, stopGeneration }
}
