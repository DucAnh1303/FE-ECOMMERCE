import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TOKEN_STORAGE_KEYS } from '../api/gatewayClient';
import { useAuth } from '../authLogin';
import { AccountDetailModal, UserManageModal } from './UserModals';
import { UserAvatar } from './UserAvatar';
import { VendorApprovalModal } from './VendorApprovalModal';
import { userService } from '../services/userService';
import { noticeSocket } from '../services/noticeSocket';
import { useI18n, useTheme } from '../i18n';
import { Presence } from './Presence';

// Thời gian animation đóng toast — khớp --duration-exit (styles/tokens.css)
const TOAST_EXIT_MS = 260;

// Kênh STOMP riêng cho ADMIN nhận yêu cầu duyệt tài khoản người bán (be_service_notice)
const VENDOR_APPROVAL_DEST = '/user/queue/vendor-approval';

// Navbar dùng chung cho tất cả các page, phân quyền hiển thị theo role và currentPage
export function AppNavbar({
  currentPage = 'ground',
  cartCount = 0,
  onNavigateGround,
  onNavigateLogin,
  onNavigateCart,
  onNavigateSeller,
  onNavigateCategoryManage,
  onOpenMyOrders,
  children,
}) {
  const { user, setUser, isAuthenticated, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [showAccountDetail, setShowAccountDetail] = useState(false);
  const [showUserManage, setShowUserManage] = useState(false);
  const [showVendorApproval, setShowVendorApproval] = useState(false);
  const [pendingVendorCount, setPendingVendorCount] = useState(0);
  const [vendorRefreshKey, setVendorRefreshKey] = useState(0);
  const [toasts, setToasts] = useState([]);
  const accountMenuRef = useRef(null);

  const isAdmin =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'ADMIN' || r === 'ROLE_ADMIN');

  const isUser =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'USER' || r === 'ROLE_USER');

  const isSeller =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'SELLER_VENDOR' || r === 'ROLE_SELLER_VENDOR');

  const canUseCart = isAuthenticated && (isUser || isAdmin);

  // ADMIN: số tài khoản người bán đang chờ duyệt (REST – nguồn chính xác kể cả khi offline lúc có thông báo)
  const refreshPendingVendorCount = useCallback(async () => {
    try {
      const res = await userService.getVendorApprovals({ status: 'PENDING_APPROVAL', page: 1, size: 1 });
      setPendingVendorCount(res.total || 0);
    } catch {
      // bỏ qua – badge không critical
    }
  }, []);

  // Đóng toast: gắn .is-closing để chạy animation rồi mới gỡ
  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.map((x) => (x.id === id ? { ...x, closing: true } : x)));
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), TOAST_EXIT_MS);
  }, []);

  const pushToast = useCallback((toast) => {
    const id = toast.id || `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.filter((x) => x.id !== id), { ...toast, id }].slice(-4));
    setTimeout(() => dismissToast(id), 8000);
  }, [dismissToast]);

  // ADMIN: nghe thông báo realtime từ be_service_notice
  useEffect(() => {
    if (!isAuthenticated || !isAdmin) {
      setPendingVendorCount(0);
      return undefined;
    }
    refreshPendingVendorCount();
    const off = noticeSocket.subscribe(VENDOR_APPROVAL_DEST, (msg) => {
      pushToast({
        id: msg.id,
        title: msg.title,
        content: msg.content,
        severity: msg.severity,
        actionable: msg.type === 'VENDOR_REGISTERED',
      });
      refreshPendingVendorCount();
      setVendorRefreshKey((k) => k + 1);
    });
    return off;
  }, [isAuthenticated, isAdmin, user?.userId, refreshPendingVendorCount, pushToast]);

  // Đóng menu tài khoản khi click ra ngoài hoặc nhấn Escape
  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleClickOutside = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [accountMenuOpen]);

  // Chỉ hiển thị nút Giỏ hàng ở màn Ground cho khách chưa login hoặc USER/ADMIN
  const showCartButton =
    currentPage === 'ground' && !isSeller && (!isAuthenticated || canUseCart);

  const handleCartClick = () => {
    if (!isAuthenticated) {
      if (onNavigateLogin) onNavigateLogin();
      return;
    }
    if (!canUseCart) {
      alert(t('nav.cartNotAllowed'));
      return;
    }
    if (onNavigateCart) onNavigateCart();
  };

  return (
    <>
      <header className="ground-navbar">
        <div className="navbar-inner">
          <div className="navbar-top-row">
            <div
              className={`navbar-brand ${currentPage !== 'ground' ? 'clickable-brand' : ''}`}
              onClick={currentPage !== 'ground' ? onNavigateGround : undefined}
              title={currentPage !== 'ground' ? t('nav.backHome') : t('common.appName')}
            >
              <div className="brand-logo">🛍️</div>
              <div>
                <h1>ShopDA</h1>
              </div>
            </div>

            {/* Slot trung tâm ngang hàng với ShopDA (ví dụ thanh tìm kiếm trên GroundPage) */}
            {children}

            <div className="navbar-actions">
              <div className="pref-switcher">
                <button
                  type="button"
                  className="pref-btn"
                  onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')}
                  title={t('common.switchLanguage')}
                  aria-label={t('common.switchLanguage')}
                >
                  {lang === 'vi' ? 'EN' : 'VI'}
                </button>
                <button
                  type="button"
                  className="pref-btn"
                  onClick={toggleTheme}
                  title={theme === 'dark' ? t('common.switchToLight') : t('common.switchToDark')}
                  aria-label={theme === 'dark' ? t('common.switchToLight') : t('common.switchToDark')}
                >
                  {theme === 'dark' ? '☀️' : '🌙'}
                </button>
              </div>
              {showCartButton && (
                <button
                  type="button"
                  className="btn-nav"
                  onClick={handleCartClick}
                >
                  {isAuthenticated ? t('nav.cartCount', { count: cartCount }) : t('nav.cartLocked')}
                </button>
              )}

              {isAuthenticated ? (
                <div
                  className={`user-account-dropdown ${accountMenuOpen ? 'open' : ''}`}
                  ref={accountMenuRef}
                >
                  <div
                    className="user-chip"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setAccountMenuOpen((prev) => !prev);
                      }
                    }}
                  >
                    <UserAvatar user={user} />
                    <div className="user-meta">
                      <strong>{user?.nickName || user?.userName}</strong>
                    </div>
                    {isAdmin && pendingVendorCount > 0 && (
                      <span
                        className="vendor-pending-badge"
                        title={t('nav.pendingVendors', { count: pendingVendorCount })}
                      >
                        {pendingVendorCount}
                      </span>
                    )}
                    <span className="dropdown-caret">▾</span>
                  </div>

                  {/* Menu luôn được mount trong DOM để hỗ trợ mượt cả hover và click */}
                  <div className="user-dropdown-menu">
                    <div className="user-dropdown-header">
                      <strong>{user?.nickName || user?.userName}</strong>
                      <span>
                        {(Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : ['USER'])
                          .map((r) => t(`roles.${String(r).replace(/^ROLE_/, '')}`))
                          .join(', ')}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="user-dropdown-item"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setShowAccountDetail(true);
                      }}
                    >
                      <span>👤</span>
                      <span>{t('nav.account')}</span>
                    </button>

                    {/* Quyền ADMIN: quản lý người dùng và quản lý danh mục */}
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          className="user-dropdown-item user-dropdown-admin"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setShowUserManage(true);
                          }}
                        >
                          <span>🛡️</span>
                          <span>{t('nav.userManage')}</span>
                        </button>
                        <button
                          type="button"
                          className="user-dropdown-item user-dropdown-admin"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setShowVendorApproval(true);
                          }}
                        >
                          <span>🔔</span>
                          <span>{t('nav.vendorApproval')}</span>
                          {pendingVendorCount > 0 && (
                            <span className="vendor-pending-badge inline">{pendingVendorCount}</span>
                          )}
                        </button>
                        <button
                          type="button"
                          className="user-dropdown-item user-dropdown-admin"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            if (currentPage !== 'admin_categories' && onNavigateCategoryManage) {
                              onNavigateCategoryManage();
                            }
                          }}
                        >
                          <span>📁</span>
                          <span>{t('nav.categoryManage')}</span>
                        </button>
                      </>
                    )}

                    {/* Quyền SELLER_VENDOR: quản lý sản phẩm */}
                    {isSeller && (
                      <button
                        type="button"
                        className="user-dropdown-item user-dropdown-seller"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          if (currentPage !== 'seller' && onNavigateSeller) {
                            onNavigateSeller();
                          }
                        }}
                      >
                        <span>🏪</span>
                        <span>{t('nav.productManage')}</span>
                      </button>
                    )}

                    {/* Đơn hàng của tôi: chỉ hiển thị ở màn Ground cho non-seller */}
                    {!isSeller && onOpenMyOrders && (
                      <button
                        type="button"
                        className="user-dropdown-item"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onOpenMyOrders();
                        }}
                      >
                        <span>📦</span>
                        <span>{t('nav.myOrders')}</span>
                      </button>
                    )}

                    <div className="user-dropdown-divider" />

                    <button
                      type="button"
                      className="user-dropdown-item user-dropdown-logout"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        logout();
                      }}
                    >
                      <span>🚪</span>
                      <span>{t('nav.logout')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={onNavigateLogin}
                >
                  {t('nav.login')}
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Modal Detail tài khoản (dùng chung cho mọi page) */}
      <Presence show={showAccountDetail && isAuthenticated}>
        <AccountDetailModal
          currentUser={user}
          isAdmin={isAdmin}
          onClose={() => setShowAccountDetail(false)}
          onOpenUserManage={() => {
            setShowAccountDetail(false);
            setShowUserManage(true);
          }}
          onUserUpdated={(updatedUser) => {
            setUser(updatedUser);
            localStorage.setItem(
              TOKEN_STORAGE_KEYS.USER_INFO,
              JSON.stringify(updatedUser)
            );
          }}
        />
      </Presence>

      {/* Modal UserManage (chỉ ADMIN, dùng chung cho mọi page) */}
      <Presence show={showUserManage && isAuthenticated && isAdmin}>
        <UserManageModal currentUserId={user?.userId} onClose={() => setShowUserManage(false)} />
      </Presence>

      {/* Modal duyệt tài khoản người bán (chỉ ADMIN) */}
      <Presence show={showVendorApproval && isAuthenticated && isAdmin}>
        <VendorApprovalModal
          refreshKey={vendorRefreshKey}
          onChanged={refreshPendingVendorCount}
          onClose={() => setShowVendorApproval(false)}
        />
      </Presence>

      {/* Toast thông báo realtime */}
      {toasts.length > 0 && (
        <div className="notice-toast-stack">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`notice-toast ${String(toast.severity || 'INFO').toLowerCase()}${toast.closing ? ' is-closing' : ''}`}
              role="status"
            >
              <div className="notice-toast-body">
                <strong>{toast.title}</strong>
                <p>{toast.content}</p>
                {toast.actionable && isAdmin && (
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => {
                      setShowVendorApproval(true);
                      dismissToast(toast.id);
                    }}
                  >
                    {t('nav.reviewVendor')}
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => dismissToast(toast.id)}
                aria-label={t('common.close')}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
