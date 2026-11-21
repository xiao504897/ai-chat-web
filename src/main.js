import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'

const app = createApp(App)

app.use(createPinia())
// router 未接线（App.vue 无 router-view），脚手架残留已从构建路径移除

// app.mount('#app')

// import { createApp } from 'vue'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
// import App from './App.vue'

// const app = createApp(App)
app.use(ElementPlus)
app.mount('#app')