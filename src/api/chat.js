// 纯传输层：fetch + SSE 分帧 + 空闲超时。本文件禁止出现任何 Vue / DOM API。
// 事件协议（yield 给消费方，都是"预期内的业务分支"）：
//   { type: 'token', text }      增量文本
//   { type: 'done', usage }      done 帧（协议终点）
//   { type: 'error', message }   流内业务错误帧
//   { type: 'timeout' }          连续 30s 无数据
// 异常（throw 给消费方 catch，都是"根本没开始/被掐断"）：
//   err.kind === 'network'       传输层失败（fetch 本身没连上）
//   err.kind === 'http'          连上了但响应非 200（err.httpStatus）
//   AbortError                   消费方 abort（signal 由外部传入）

const IDLE_TIMEOUT_MS = 30000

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
      buffer += decoder.decode(value, { stream: true })

      // 按双换行切分 SSE 帧；最后一段可能是不完整的，留在 buffer 里等下一次读取
      const frames = buffer.split('\n\n')
      buffer = frames.pop()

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

        // 按字段存在性分流，不依赖固定帧形（不同兼容平台 chunk 结构有差异）
        if (data.done) {
          yield { type: 'done', usage: data.usage }
          return // done 帧即终点，退出生成器 → finally 里 cancel 释放连接
        }
        if (data.token) yield { type: 'token', text: data.token }
        if (data.error) yield { type: 'error', message: data.error }
      }
    }
  } finally {
    // 所有退出路径（done / 超时 / EOF / abort / 消费方 break）统一在这里释放底层连接。
    // 对已关闭的流再 cancel 是无害的空操作，所以不需要像旧版那样分情况判断。
    reader.cancel().catch(() => {})
  }
}
