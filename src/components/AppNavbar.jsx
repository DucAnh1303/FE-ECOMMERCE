import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TOKEN_STORAGE_KEYS } from '../api/gatewayClient';
import { useAuth } from '../authLogin';
import { AccountDetailModal, UserManageModal } from './UserModals';
import { VendorApprovalModal } from './VendorApprovalModal';
import { userService } from '../services/userService';
import { noticeSocket } from '../services/noticeSocket';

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

  const pushToast = useCallback((toast) => {
    const id = toast.id || `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.filter((t) => t.id !== id), { ...toast, id }].slice(-4));
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 8000);
  }, []);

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
      alert('Chỉ tài khoản có vai trò USER hoặc ADMIN mới được phép sử dụng giỏ hàng.');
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
              title={currentPage !== 'ground' ? 'Quay lại trang chủ' : 'ShopDA'}
            >
              <div className="brand-logo">🛍️</div>
              <div>
                <h1>ShopDA</h1>
              </div>
            </div>

            {/* Slot trung tâm ngang hàng với ShopDA (ví dụ thanh tìm kiếm trên GroundPage) */}
            {children}

            <div className="navbar-actions">
              {showCartButton && (
                <button
                  type="button"
                  className="btn-nav"
                  onClick={handleCartClick}
                >
                  {isAuthenticated ? `🛒 Giỏ hàng (${cartCount})` : '🔒 Giỏ hàng'}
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
                    <div className="user-avatar">
                      {(user?.nickName || user?.userName || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="user-meta">
                      <strong>{user?.nickName || user?.userName}</strong>
                    </div>
                    {isAdmin && pendingVendorCount > 0 && (
                      <span
                        className="vendor-pending-badge"
                        title={`${pendingVendorCount} tài khoản người bán chờ duyệt`}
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
                        {Array.isArray(user?.roles) && user.roles.length > 0
                          ? user.roles.join(', ')
                          : 'USER'}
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
                      <span>Detail</span>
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
                          <span>UserManage</span>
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
                          <span>Duyệt người bán</span>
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
                          <span>CategoryManage</span>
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
                        <span>Product Manager</span>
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
                        <span>Đơn hàng của tôi</span>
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
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={onNavigateLogin}
                >
                  🔐 Đăng nhập
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Modal Detail tài khoản (dùng chung cho mọi page) */}
      {showAccountDetail && isAuthenticated && (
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
      )}

      {/* Modal UserManage (chỉ ADMIN, dùng chung cho mọi page) */}
      {showUserManage && isAuthenticated && isAdmin && (
        <UserManageModal onClose={() => setShowUserManage(false)} />
      )}

      {/* Modal duyệt tài khoản người bán (chỉ ADMIN) */}
      {showVendorApproval && isAuthenticated && isAdmin && (
        <VendorApprovalModal
          refreshKey={vendorRefreshKey}
          onChanged={refreshPendingVendorCount}
          onClose={() => setShowVendorApproval(false)}
        />
      )}

      {/* Toast thông báo realtime */}
      {toasts.length > 0 && (
        <div className="notice-toast-stack">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`notice-toast ${String(t.severity || 'INFO').toLowerCase()}`}
              role="status"
            >
              <div className="notice-toast-body">
                <strong>{t.title}</strong>
                <p>{t.content}</p>
                {t.actionable && isAdmin && (
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => {
                      setShowVendorApproval(true);
                      setToasts((prev) => prev.filter((x) => x.id !== t.id));
                    }}
                  >
                    Xem & duyệt
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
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
