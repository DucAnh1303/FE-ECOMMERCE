import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearTokens,
  decodeJwtPayload,
  getAccessToken,
  getRefreshToken,
} from '../api/gatewayClient';

// Key i18n của thông báo khi phiên kết thúc ngoài ý muốn (LoginPage dịch bằng t())
const SESSION_END_MESSAGES = {
  expired: 'auth.sessionExpired',
  revoked: 'auth.sessionRevoked',
};
import { authService } from './authService';

const AuthContext = createContext(null);

export function AuthProvider({ children, onReturnToGround, onSessionEnded }) {
  const [user, setUser] = useState(() => authService.getStoredUser());
  const [accessToken, setAccessToken] = useState(() => getAccessToken());
  const [loading, setLoading] = useState(true);
  // Lưu thông tin sản phẩm/giỏ hàng đang chờ mua khi user chưa đăng nhập
  const [pendingPurchase, setPendingPurchase] = useState(null);
  const [authNotice, setAuthNotice] = useState('');

  // Kiểm tra phiên đăng nhập khi khởi động
  useEffect(() => {
    let mounted = true;
    async function initAuth() {
      const token = getAccessToken();
      if (!token) {
        if (mounted) {
          setUser(null);
          setAccessToken(null);
          setLoading(false);
        }
        return;
      }

      const payload = decodeJwtPayload(token);
      if (payload?.exp && payload.exp * 1000 < Date.now()) {
        // Token đã hết hạn -> thử refresh
        try {
          const refreshed = await authService.refresh();
          if (mounted && refreshed?.accessToken) {
            setAccessToken(refreshed.accessToken);
            const currentUser = await authService.fetchCurrentUser(refreshed.accessToken);
            setUser(currentUser);
          }
        } catch {
          clearTokens('expired');
          if (mounted) {
            setUser(null);
            setAccessToken(null);
          }
        } finally {
          if (mounted) setLoading(false);
        }
        return;
      }

      const currentUser = await authService.fetchCurrentUser(token);
      if (mounted) {
        setUser(currentUser);
        setAccessToken(token);
        setLoading(false);
      }
    }

    initAuth();
    return () => {
      mounted = false;
    };
  }, []);

  // Đồng bộ state khi gatewayClient tự động refresh token (khi bắt 401) hoặc khi cả refreshToken hết hạn
  useEffect(() => {
    const handleTokenUpdated = (e) => {
      if (e.detail?.accessToken) {
        setAccessToken(e.detail.accessToken);
      }
    };
    const handleAuthCleared = (e) => {
      setAccessToken(null);
      setUser(null);
      const reason = e.detail?.reason;
      if (reason && reason !== 'logout') {
        // Phiên kết thúc ngoài ý muốn → báo lý do và đưa về trang đăng nhập
        setAuthNotice(SESSION_END_MESSAGES[reason] || SESSION_END_MESSAGES.revoked);
        if (onSessionEnded) onSessionEnded(reason);
      }
    };
    window.addEventListener('shopda:token-updated', handleTokenUpdated);
    window.addEventListener('shopda:auth-cleared', handleAuthCleared);
    return () => {
      window.removeEventListener('shopda:token-updated', handleTokenUpdated);
      window.removeEventListener('shopda:auth-cleared', handleAuthCleared);
    };
  }, [onSessionEnded]);

  // Chủ động hẹn giờ tự động gọi authService.refresh() trước khi accessToken hết hạn 60 giây
  useEffect(() => {
    if (!accessToken) return;
    const payload = decodeJwtPayload(accessToken);
    if (!payload?.exp) return;

    // Tính thời gian còn lại tới lúc hết hạn (trừ hao 60 giây để làm mới trước khi hết hạn)
    const msUntilRefresh = Math.max(5000, payload.exp * 1000 - Date.now() - 60_000);

    const timer = setTimeout(async () => {
      try {
        const refreshed = await authService.refresh();
        if (refreshed?.accessToken) {
          setAccessToken(refreshed.accessToken);
        }
      } catch {
        // refreshSession() đã tự đăng xuất nếu phiên kết thúc; lỗi mạng thì để request sau thử lại
      }
    }, msUntilRefresh);

    return () => clearTimeout(timer);
  }, [accessToken]);

  // Hẹn giờ tự đăng xuất đúng lúc refresh token hết hạn (phiên kết thúc, không refresh được nữa)
  useEffect(() => {
    if (!accessToken) return undefined;
    const refreshExp = decodeJwtPayload(getRefreshToken())?.exp;
    if (!refreshExp) return undefined;
    const msLeft = refreshExp * 1000 - Date.now();
    if (msLeft <= 0) {
      clearTokens('expired');
      return undefined;
    }
    // setTimeout tối đa ~24.8 ngày; refresh token ngắn hơn nhiều
    const timer = setTimeout(() => clearTokens('expired'), Math.min(msLeft, 2_147_000_000));
    return () => clearTimeout(timer);
  }, [accessToken]);

  /**
   * Đăng nhập qua be_service_auth (/api/v1/auth/login) -> Return về Ground
   */
  const login = useCallback(
    async ({ userName, password }) => {
      const result = await authService.login({ userName, password });
      setAccessToken(result.accessToken);
      setUser(result.user);
      setAuthNotice('');
      if (onReturnToGround) {
        onReturnToGround(result.user, pendingPurchase);
      }
      return result;
    },
    [onReturnToGround, pendingPurchase]
  );

  /**
   * Đăng xuất qua be_service_auth (/api/v1/auth/logout)
   */
  const logout = useCallback(async () => {
    await authService.logout();
    setAccessToken(null);
    setUser(null);
    setPendingPurchase(null);
  }, []);

  const clearPendingPurchase = useCallback(() => {
    setPendingPurchase(null);
  }, []);

  const isAuthenticated = Boolean(accessToken && user);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        accessToken,
        isAuthenticated,
        loading,
        pendingPurchase,
        setPendingPurchase,
        clearPendingPurchase,
        authNotice,
        setAuthNotice,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong <AuthProvider>');
  }
  return ctx;
}
