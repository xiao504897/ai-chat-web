// ============================================================
// 【传输层】api/chat.js
// 职责：只懂两件事——HTTP 怎么发、SSE 协议帧怎么切。
// 边界规则：本文件禁止出现 vue / DOM API。检验标准：把它复制到
//   任何 React / 原生 JS 项目里也能直接用。做不到就说明有泄漏。
// 为什么单独成层：将来 SSE 协议变了（换平台、换帧格式），只改这里。
//
// 对外契约（这是整个应用最重要的一份"接口设计"）：
//   预期内的业务分支 → yield 事件，消费方用 switch 处理：
//     { type: 'token', text }      增量文本
//     { type: 'done', usage }      done 帧（协议终点）
//     { type: 'error', message }   流内业务错误帧
//     { type: 'timeout' }          连续 30s 无数据
//   预期外的失败 → throw 异常，消费方用 catch 处理：
//     err.kind === 'network'       传输层失败（fetch 本身没连上）
//     err.kind === 'http'          连上了但响应非 200（err.httpStatus）
//     AbortError                   消费方 abort（signal 由外部传入）
//   判断口诀："预期内的失败不是异常"——超时/流内错误 UI 要保留已收
//   内容再追加文案，走异常通道会和真异常混在一起没法分流。
//
// 为什么用异步生成器（async function*）而不是回调注册表：
//   回调 = 传输层"推"、UI 被动接，控制权倒置；生成器 = UI 用
//   for await 主动"拉"，节奏在消费方。附带福利：消费方 break /
//   抛异常 / 正常耗尽时，JS 自动调用生成器的 return() 触发 finally，
//   所以资源清理只需在 finally 写一次，不需要旧版的信号旗分情况判断。
// ============================================================

const IDLE_TIMEOUT_MS = 30000 //30s

// 把一块文本解析成事件列表；返回值里 rest 是不完整的尾帧，要留在 buffer 等下一轮
export function parseFrames(text) {
  const events = []
  const frames = text.split('\n\n')
  const rest = frames.pop() // 最后一段可能不完整，退回去
  for (const frame of frames) {
    if (!frame.startsWith('data: ')) continue
    const jsonStr = frame.slice(6).trim()
    if (!jsonStr) continue
    let data
    try {
      data = JSON.parse(jsonStr)
    } catch (e) {
      console.error('解析 JSON 失败:', jsonStr)
      continue
    }
    if (data.done) {
      events.push({ type: 'done', usage: data.usage })
      break
    } // done 即终点
    if (data.token) events.push({ type: 'token', text: data.token })
    if (data.error) events.push({ type: 'error', message: data.error })
  }
  return { events, rest }
}

export async function* streamChat({ userText, sessionId, signal }) {
  // 1. 建立连接
  let response
  try {
    response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sessionId,
        messages: [{ role: 'user', content: userText }],
      }),
      signal, // 挂在 init 上，和 method 平级；生命周期归调用方所有
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e // 连接建立前就被 abort：原样上抛，与流中途 abort 同类
    const err = new Error('network')
    err.kind = 'network'
    err.cause = e
    throw err
  }

  if (!response.ok) {
    const err = new Error(`HTTP ${response.status}`)
    err.kind = 'http'
    err.httpStatus = response.status // number
    throw err
  }

  // 2. 读流：reader / decoder / buffer 全是本层内部细节，消费方看不见
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let timerId = null

  try {
    while (true) {
      // 空闲超时：每圈新建 race，任一方胜出都立即 clearTimeout，只有连续 30s 无数据才算流死
      const timeoutPromise = new Promise((resolve) => {
        timerId = setTimeout(() => {
          resolve({ timeOut: true })
        }, IDLE_TIMEOUT_MS)
      })
      const result = await Promise.race([timeoutPromise, reader.read()])
      clearTimeout(timerId)

      if (result.timeOut) {
        yield { type: 'timeout' }
        return // 退出生成器 → 走 finally 统一释放连接
      }

      const { done, value } = result
      if (done) break // 自然 EOF：服务端关闭了流

      // 将二进制流转为字符串，追加到 buffer（stream: true 防止中文被生硬截断导致乱码）
      const { events, rest } = parseFrames(buffer + decoder.decode(value, { stream: true }))
      buffer = rest

      for (const ev of events) {
        yield ev
        if (ev.type === 'done') return
      }
    }
    // ── EOF 收尾：补上两道原本缺失的收口 ──
    // ① decoder 内部还压着半个多字节字符，无参 decode() 把它冲刷出来
    buffer += decoder.decode()
    // ② buffer 里可能还剩最后一帧（对端没按 \n\n 收尾）：补齐分隔符后尽力解析一次
    if (buffer.trim()) {
      const { events } = parseFrames(buffer + '\n\n')
      for (const ev of events) yield ev
    }
    buffer = ''
  } finally {
    // 所有退出路径（done / 超时 / EOF / abort / 消费方 break）统一在这里释放底层连接。
    // 对已关闭的流再 cancel 是无害的空操作，所以不需要像旧版那样分情况判断。
    reader.cancel().catch(() => {})
  }
}
