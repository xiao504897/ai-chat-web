# ai-chat-web

Vue 3 + Element Plus 的流式对话前端。通过 SSE 逐字渲染回答，支持"停止生成"和 30 秒空闲超时，适配 375px 移动端。

## 技术栈

- Vue 3（`<script setup>` 组合式 API）
- Vite 构建，开发期用代理联调后端
- Element Plus 组件库

## 快速开始

```bash
npm install
npm run dev -- --host 127.0.0.1
```

打开 `http://127.0.0.1:5173`。

**为什么必须带 `--host 127.0.0.1`**：Vite 默认只绑 `localhost`，Windows 下可能解析到 IPv6 的 `::1`，用 `127.0.0.1:5173` 访问会直接 `ERR_CONNECTION_REFUSED`。另外 `--` 是 npm 的参数分隔符，漏掉它，后面的 `--host` 会被 npm 自己吞掉。

## 与后端联调

`vite.config.js` 里把 `/api` 前缀代理到 `http://127.0.0.1:8000`，并在 `rewrite` 中剥掉 `/api`：

- 前端请求 `/api/chat/stream`
- 后端实际收到 `/chat/stream`

所以先起后端（`uv run uvicorn app.main:app --reload`），再起前端。代理只存在于开发环境，生产部署时需要在 Nginx 上做同样的转发规则。

## 目录结构（四层）

```
src/
├── api/chat.js              传输层：只懂 HTTP 怎么发、SSE 帧怎么切，禁止出现 vue / DOM
├── composables/useChat.js   状态层：messages、isLoading、sendMessage、stopGeneration
├── components/
│   ├── MessageList.vue      展示层：列表容器 + 滚动归自己管
│   ├── MessageItem.vue      展示层：单条消息渲染
│   └── Composer.vue         展示层：输入框，只向上发 send / stop 事件
└── App.vue                  组装层：只负责把数据传下去、把事件接回来
```

分层的检验标准：把 `api/chat.js` 复制到任何 React / 原生 JS 项目里都能直接用；如果做不到，说明有耦合泄漏。

## 关键设计

1. **SSE 切帧**：`buffer` 累积字节流 → 按 `\n\n` 切分 → `frames.pop()` 把不完整尾帧退回 `buffer` 等下一块。对半包、粘包、分隔符被拆开全部免疫，前提是**载荷内不裸出现 `\n\n`**（由 `JSON.stringify` 把换行转义成两个字符兜底）。
2. **`TextDecoder` 的 `stream: true`**：多字节汉字跨块被截断时不乱码，半个字符缓存在 decoder **实例内部**，所以 decoder 必须在循环外创建、跨 chunk 复用；每块 new 一个等于自废。
3. **EOF 收尾（两道缺口）**：流结束时调一次**无参** `decoder.decode()` 冲刷残留字节；`buffer` 里若还压着没有 `\n\n` 结尾的最后一帧，补上分隔符后再解析一次。正常协议下不触发，对端失约时能避免静默丢数据。
4. **滚动策略**：新增消息（`messages.length` 变化）无条件贴底；token 追加只在"用户本来就在底部附近（<80px）"时跟随。判据必须在 `nextTick` 里、赋值 `scrollTop` **之前**取——`watch` 默认 `flush:'pre'`，读到的是追加前的 DOM，判与写分开会导致"上翻被强制拽回底部"。
5. **停止生成**：`AbortController` 每个请求新建一个（它是一次性开关，`abort()` 后 `signal.aborted` 永久为真）。用户点停止走 `abort()` → `reader` 抛 `AbortError` → `useChat` 按 `error.name === 'AbortError'` 分流；**超时不走 abort**，走生成器 `yield { type: 'timeout' }` 的业务事件，两条通道从源头分开，避免"超时也显示已停止"的误报。

## 常用命令

| 命令 | 作用 |
| :--- | :--- |
| `npm run dev -- --host 127.0.0.1` | 启动开发服务器 |
| `npm run build` | 生产构建 |
| `npm run preview` | 预览构建产物 |
| `npm run lint` | oxlint + eslint |
| `npm run format` | 格式化 `src/` |

## 环境要求

Node `^22.18.0 || >=24.12.0`，后端需先启动在 `http://127.0.0.1:8000`。
