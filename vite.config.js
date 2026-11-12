import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueJsx(),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      // 当请求路径以 /api 开头时，转发到后端的 8000 端口
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        // 如果你的后端接口本身没有 /api 前缀（比如你的路由是 /chat/stream），
        // 需要把 /api 重写为空，相当于去掉前缀。
        rewrite: (path) => path.replace(/^\/api/, '')
      }
    }
  },
})
