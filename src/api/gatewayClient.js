// Gateway URL hiển thị & cấu hình đích (port 8080)
export const GATEWAY_BASE_URL =
  import.meta.env.VITE_GATEWAY_URL || 'http://localhost:8080';

// Mặc định gọi đường dẫn tương đối (/api/...) ở CẢ dev lẫn production → cùng origin với trang,
// không dính CORS và không nhúng cứng URL gateway vào bản build:
//   - dev (npm run dev) / npm run preview: Vite proxy → gateway (vite.config.js)
//   - production (Jenkins): nginx trong container shopda-fe proxy → gateway (deploy/nginx)
// Chỉ đặt VITE_API_BASE_URL khi FE được host ở nơi KHÔNG có reverse proxy (gọi thẳng gateway, cần CORS).
export const REQUEST_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export const TOKEN_STORAGE_KEYS = {
  ACCESS_TOKEN: 'shopda_access_token',
  REFRESH_TOKEN: 'shopda_refresh_token',
  USER_INFO: 'shopda_user_info',
};

export function getAccessToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN);
}

export function getRefreshToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN);
}

export function saveTokens({ accessToken, refreshToken }) {
  if (accessToken) {
    localStorage.setItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN, accessToken);
  }
  if (refreshToken) {
    localStorage.setItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
  }
  window.dispatchEvent(
    new CustomEvent('shopda:token-updated', { detail: { accessToken, refreshToken } })
  );
}

export function clearTokens() {
  localStorage.removeItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN);
  window.dispatchEvent(new CustomEvent('shopda:auth-cleared'));
}

/**
 * Giải mã payload JWT (RS256) từ be_service_auth:
 * { iss, sub: userName, uid: userId, roles: [...], type: "access", jti, iat, exp }
 */
export function decodeJwtPayload(token) {
  if (!token) return null;
  try {
    const base64Url = token.split('.')[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

let isRefreshing = false;
let refreshPromise = null;

async function tryRefreshToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (isRefreshing && refreshPromise) {
    return refreshPromise;
  }

  isRefreshing = true;
  refreshPromise = fetch(`${REQUEST_BASE_URL}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
    .then(async (res) => {
      if (!res.ok) {
        clearTokens();
        return null;
      }
      const data = await res.json();
      saveTokens(data);
      return data.accessToken;
    })
    .catch(() => {
      clearTokens();
      return null;
    })
    .finally(() => {
      isRefreshing = false;
      refreshPromise = null;
    });

  return refreshPromise;
}

/**
 * Hàm gọi API trung tâm qua Gateway (http://localhost:8080)
 * Tự động đính kèm Authorization: Bearer <accessToken> và tự refresh khi 401
 */
export async function gatewayFetch(path, options = {}, retry = true) {
  const url = path.startsWith('http') ? path : `${REQUEST_BASE_URL}${path}`;
  const headers = new Headers(options.headers || {});

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  // Không đính kèm token cũ khi gọi API login hoặc refresh
  const isPublicAuthEndpoint =
    path.includes('/api/v1/auth/login') || path.includes('/api/v1/auth/refresh');

  const accessToken = getAccessToken();
  if (accessToken && !headers.has('Authorization') && !isPublicAuthEndpoint) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  // Nếu token hết hạn (401) và không phải request login/refresh -> thử refresh token
  if (response.status === 401 && retry && !isPublicAuthEndpoint) {
    const newAccessToken = await tryRefreshToken();
    if (newAccessToken) {
      headers.set('Authorization', `Bearer ${newAccessToken}`);
      return gatewayFetch(path, { ...options, headers }, false);
    }
  }

  // Đọc dữ liệu trả về
  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (response.status !== 204 && contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else if (response.status !== 204) {
    try {
      const text = await response.text();
      data = text ? { message: text } : null;
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errorMessage =
      data?.message ||
      data?.error ||
      data?.details ||
      `Lỗi kết nối Gateway (${response.status})`;
    const error = new Error(errorMessage);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}
