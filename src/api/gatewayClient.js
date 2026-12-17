// Gateway URL hiển thị & cấu hình đích (port 8080)
export const GATEWAY_BASE_URL =
  import.meta.env.VITE_GATEWAY_URL || 'http://localhost:8080';

// Mặc định gọi đường dẫn tương đối (/api/...) ở CẢ dev lẫn production → cùng origin với trang,
// không dính CORS và không nhúng cứng URL gateway vào bản build:
//   - dev (npm run dev) / npm run preview: Vite proxy → gateway (vite.config.js)
//   - production (Jenkins): nginx trong container shopda-fe proxy → gateway (deploy/nginx)
// Chỉ đặt VITE_API_BASE_URL khi FE được host ở nơi KHÔNG có reverse proxy (gọi thẳng gateway, cần CORS).
export const REQUEST_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

/** Ngôn ngữ gửi qua Accept-Language để BE trả message lỗi đã dịch (vi | en). */
export const LANGUAGE_STORAGE_KEY = 'shopda_lang';
export const DEFAULT_LANGUAGE = 'vi';

export function getLanguage() {
  const lang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return lang === 'en' || lang === 'vi' ? lang : DEFAULT_LANGUAGE;
}

/**
 * Lỗi chuẩn hoá từ ErrorResponse của BE:
 * - status: HTTP status
 * - error: mã ổn định (ORDER_EXPIRED, INVALID_REQUEST...) — chỉ dùng để rẽ nhánh luồng
 * - message: câu đã dịch theo Accept-Language — hiển thị trực tiếp cho user
 * - fields: { tênField: message } khi lỗi validation
 * - data: ngữ cảnh bổ sung (vd. accountStatus khi đăng nhập)
 */
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || body?.error || `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.error = body?.error ?? null;
    this.fields = body?.fields ?? null;
    this.data = body;
  }
}

/** Ghép lỗi validation thành một dòng "field: message | ..." (chuỗi rỗng nếu không có). */
export function formatFieldErrors(err) {
  const fields = err?.fields ?? err?.data?.fields;
  if (!fields || typeof fields !== 'object') return '';
  return Object.values(fields).join(' | ');
}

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

/**
 * Xoá token phía client.
 * @param {'logout'|'expired'|'revoked'} reason  logout = user chủ động đăng xuất;
 *   expired/revoked = phiên kết thúc ngoài ý muốn → AuthContext báo và chuyển về trang đăng nhập.
 */
export function clearTokens(reason = 'logout') {
  localStorage.removeItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN);
  window.dispatchEvent(new CustomEvent('shopda:auth-cleared', { detail: { reason } }));
}

/** Mã lỗi 401 nghĩa là phiên đã kết thúc hẳn (không refresh được) → đăng xuất. */
const SESSION_ENDED_CODES = new Set([
  'TOKEN_REVOKED',
  'INVALID_TOKEN',
  'REFRESH_TOKEN_EXPIRED',
  'REFRESH_TOKEN_REUSED',
  'INVALID_REFRESH_TOKEN',
  'TOKEN_BLACKLISTED',
]);

/** Access token còn sống thêm ít nhất `marginMs`? */
export function isTokenFresh(token, marginMs = 0) {
  const exp = decodeJwtPayload(token)?.exp;
  return Boolean(exp && exp * 1000 - Date.now() > marginMs);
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

let refreshPromise = null;

async function callRefreshApi(startAccessToken) {
  // Tab khác đã refresh trong lúc chờ khoá → dùng luôn token mới, không gọi lại
  const current = getAccessToken();
  if (current && current !== startAccessToken && isTokenFresh(current, 30_000)) {
    return current;
  }
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  let res;
  try {
    res = await fetch(`${REQUEST_BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    // Lỗi mạng: giữ phiên, lần sau thử lại
    return null;
  }
  if (!res.ok) {
    let code = null;
    try {
      code = (await res.json())?.error;
    } catch {
      // body không phải JSON
    }
    if (res.status === 401 || res.status === 400) {
      clearTokens(code === 'REFRESH_TOKEN_EXPIRED' ? 'expired' : 'revoked');
    }
    return null;
  }
  const data = await res.json();
  saveTokens(data);
  return data.accessToken;
}

/**
 * Làm mới access token — nơi DUY NHẤT gọi /auth/refresh.
 * Refresh token chỉ dùng được một lần (BE xoay vòng, dùng lại = thu hồi cả phiên), nên:
 *  - gom các lời gọi đồng thời trong tab thành một promise;
 *  - khoá giữa các tab bằng Web Locks API để hai tab không refresh cùng lúc.
 * @returns {Promise<string|null>} access token mới, hoặc null nếu không refresh được
 */
export function refreshSession() {
  if (refreshPromise) return refreshPromise;
  const startAccessToken = getAccessToken();
  const run = () => callRefreshApi(startAccessToken);
  refreshPromise = (navigator.locks?.request
    ? navigator.locks.request('shopda-token-refresh', run)
    : run()
  ).finally(() => {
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
  if (!headers.has('Accept-Language')) {
    headers.set('Accept-Language', getLanguage());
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

  // 401: access token hết hạn → refresh một lần rồi gửi lại; phiên đã bị thu hồi → đăng xuất
  if (response.status === 401 && !isPublicAuthEndpoint && accessToken) {
    let code = null;
    try {
      code = (await response.clone().json())?.error;
    } catch {
      // body rỗng (thiếu token) hoặc không phải JSON
    }
    // Token thực sự đã gửi (có thể được truyền sẵn qua header, vd. /auth/validate)
    const sentToken = headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || accessToken;
    const latestToken = getAccessToken();
    if (SESSION_ENDED_CODES.has(code)) {
      // Request mang token cũ trong lúc token vừa được refresh (BE thu hồi token cũ ngay khi cấp
      // token mới) → gửi lại bằng token mới thay vì đăng xuất nhầm
      if (retry && latestToken && latestToken !== sentToken) {
        headers.set('Authorization', `Bearer ${latestToken}`);
        return gatewayFetch(path, { ...options, headers }, false);
      }
      clearTokens('revoked');
    } else if (retry) {
      const newAccessToken = await refreshSession();
      if (newAccessToken) {
        headers.set('Authorization', `Bearer ${newAccessToken}`);
        return gatewayFetch(path, { ...options, headers }, false);
      }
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
    throw new ApiError(response.status, data);
  }

  return data;
}
