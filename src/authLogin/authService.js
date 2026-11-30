import {
  TOKEN_STORAGE_KEYS,
  clearTokens,
  decodeJwtPayload,
  gatewayFetch,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from '../api/gatewayClient';


/**
 * Service kết nối tới package be_service_auth thông qua Gateway (:8080/api/v1/auth)
 *
 * Endpoints trong AuthController (be_service_auth):
 * - POST /api/v1/auth/login     body: { userName, password } -> { accessToken, refreshToken }
 * - POST /api/v1/auth/refresh   body: { refreshToken }       -> { accessToken, refreshToken }
 * - POST /api/v1/auth/logout    header: Authorization, body: { refreshToken }
 * - POST /api/v1/auth/validate  header: Authorization        -> UserDTO
 */
export const authService = {
  /**
   * Đăng nhập tài khoản qua Gateway: POST http://localhost:8080/api/v1/auth/login
   * @param {{ userName: string, password: string }} credentials
   */
  async login({ userName, password }) {
    const authResponse = await gatewayFetch('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        userName: userName.trim(),
        password,
      }),
    });

    if (!authResponse?.accessToken) {
      throw new Error('Không nhận được accessToken từ be_service_auth');
    }

    saveTokens(authResponse);

    // Lấy thông tin UserDTO từ /api/v1/auth/validate hoặc giải mã từ JWT claims
    const user = await this.fetchCurrentUser(authResponse.accessToken);
    return {
      accessToken: authResponse.accessToken,
      refreshToken: authResponse.refreshToken,
      user,
    };
  },

  /**
   * Xác thực token & lấy UserDTO từ POST /api/v1/auth/validate
   * Nếu endpoint validate gặp sự cố tạm thời, fallback sang claims trong JWT RS256
   */
  async fetchCurrentUser(tokenOverride) {
    const token = tokenOverride || getAccessToken();
    if (!token) return null;

    const claims = decodeJwtPayload(token);

    try {
      const userDto = await gatewayFetch('/api/v1/auth/validate', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (userDto) {
        localStorage.setItem(TOKEN_STORAGE_KEYS.USER_INFO, JSON.stringify(userDto));
        return userDto;
      }
    } catch {
      // Fallback sang thông tin có sẵn trong JWT claims (uid, sub, roles)
    }

    if (claims) {
      const fallbackUser = {
        userId: claims.uid,
        userName: claims.sub,
        nickName: claims.sub,
        roles: claims.roles || [],
      };
      localStorage.setItem(TOKEN_STORAGE_KEYS.USER_INFO, JSON.stringify(fallbackUser));
      return fallbackUser;
    }

    return null;
  },

  /**
   * Làm mới token qua POST /api/v1/auth/refresh
   */
  async refresh() {
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      throw new Error('Không có refreshToken');
    }
    const authResponse = await gatewayFetch('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
    saveTokens(authResponse);
    return authResponse;
  },

  /**
   * Đăng xuất: thu hồi cả accessToken (Redis Blacklist) và refreshToken (DB)
   * POST http://localhost:8080/api/v1/auth/logout
   */
  async logout() {
    const accessToken = getAccessToken();
    const refreshToken = getRefreshToken();
    try {
      if (accessToken || refreshToken) {
        await gatewayFetch(
          '/api/v1/auth/logout',
          {
            method: 'POST',
            headers: {
              ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            },
            body: JSON.stringify({ refreshToken }),
          },
          false
        );
      }
    } catch {
      // Bỏ qua lỗi mạng khi logout, luôn xoá token ở client
    } finally {
      clearTokens();
    }
  },

  getStoredUser() {
    try {
      const raw = localStorage.getItem(TOKEN_STORAGE_KEYS.USER_INFO);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
};
