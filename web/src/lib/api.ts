// web/src/lib/api.ts
// Port từ client/src/composables/useApi.js
// Cookie httpOnly tự được gửi kèm mọi request nhờ withCredentials.
import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  withCredentials: true, // BẮT BUỘC để browser gửi httpOnly cookie
  headers: {
    "Content-Type": "application/json",
  },
});

/** Đọc cookie theo tên (chỉ chạy được ở browser) */
function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? match[2] : null;
}

// Gắn csrf_token vào header cho mọi request ghi dữ liệu
api.interceptors.request.use((config) => {
  const method = (config.method || "get").toLowerCase();
  if (["post", "put", "delete", "patch"].includes(method)) {
    const csrfToken = getCookie("csrf_token");
    if (csrfToken) {
      config.headers["X-CSRF-Token"] = csrfToken;
    }
  }
  return config;
});

// KHÔNG redirect trong interceptor — fetchProfile() luôn trả 401 cho guest,
// redirect ở đây sẽ thành vòng lặp vô tận. Để component/middleware tự xử lý.
api.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(error),
);

/** Lấy message lỗi từ response của Express API */
export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: string; message?: string; errors?: Array<{ message?: string; msg?: string }> }
      | undefined;
    if (data?.errors && Array.isArray(data.errors)) {
      return data.errors.map((item) => item.message || item.msg).join(", ");
    }
    return data?.error || data?.message || fallback;
  }
  return fallback;
}

/** Lấy mã lỗi nghiệp vụ (EMAIL_TAKEN, OUT_OF_STOCK, ...) */
export function getApiErrorCode(err: unknown): string | null {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { code?: string } | undefined;
    return data?.code || null;
  }
  return null;
}

export default api;
