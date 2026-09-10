// client/src/composables/useApi.js
// Cookie tự được gửi kèm mọi request nhờ withCredentials
import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  withCredentials: true, // BẮT BUỘC để browser gửi httpOnly cookie
  headers: {
    'Content-Type': 'application/json',
  },
})

// [v3.2 FIX C] Đọc cookie csrf_token, gắn vào header cho mọi request ghi dữ liệu
function getCookie(name) {
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'))
  return match ? match[2] : null
}

api.interceptors.request.use((config) => {
  if (['post', 'put', 'delete', 'patch'].includes(config.method)) {
    const csrfToken = getCookie('csrf_token')
    if (csrfToken) {
      config.headers['X-CSRF-Token'] = csrfToken
    }
  }
  return config
})

// Response interceptor: xử lý lỗi auth
// KHÔNG redirect ở đây — để router guard + component tự xử lý
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // 401 = token hết hạn hoặc chưa login
    // Chỉ log, KHÔNG redirect — vì fetchProfile() gọi lúc app load
    // sẽ luôn trả 401 cho guest → redirect ở đây = vòng lặp vô tận
    return Promise.reject(error)
  }
)

export default api
