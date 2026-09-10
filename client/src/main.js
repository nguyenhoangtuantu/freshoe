// client/src/main.js
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPersistedstate from 'pinia-plugin-persistedstate'
import router from './router'
import App from './App.vue'
import './style.css'

const app = createApp(App)

const pinia = createPinia()
pinia.use(piniaPersistedstate)

app.use(pinia)
app.use(router)

// Verify cookie auth on app load — KHÔNG persist user, luôn verify từ server
import { useAuthStore } from '@/stores/authStore'
const auth = useAuthStore()
auth.fetchProfile()

app.mount('#app')
