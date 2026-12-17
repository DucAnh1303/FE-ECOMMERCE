import React, { useEffect, useState } from 'react';
import { AuthProvider, LoginPage } from './authLogin';
import { I18nProvider, ThemeProvider, useI18n } from './i18n';
import {
  GroundPage,
  CartPage,
  SellerProductPage,
  CategoryManagePage,
} from './pages';

const CART_STORAGE_KEY = 'shopda_cart_items';

/**
 * Đổi ngôn ngữ → dựng lại các trang (key theo lang) để chúng gọi lại API với Accept-Language mới.
 * Đặt BÊN TRONG AuthProvider nên phiên đăng nhập, cùng giỏ hàng ở App, không bị ảnh hưởng.
 */
function RemountOnLanguageChange({ children }) {
  const { lang } = useI18n();
  return <React.Fragment key={lang}>{children}</React.Fragment>;
}

// Điều phối route chính của ứng dụng và chia sẻ state giỏ hàng
export default function App() {
  const [view, setView] = useState(() => {
    const path = window.location.pathname.toLowerCase();
    if (path.includes('/admin/categories')) return 'admin_categories';
    if (path.includes('/seller')) return 'seller';
    if (path.includes('/cart')) return 'cart';
    if (path.includes('/login')) return 'login';
    return 'ground';
  });

  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage error
    }
  }, [cart]);

  // Xóa giỏ hàng khi đăng xuất / hết phiên
  useEffect(() => {
    // Chỉ xoá giỏ khi user chủ động đăng xuất; hết phiên thì giữ giỏ để đăng nhập lại mua tiếp
    const handleAuthCleared = (e) => {
      if (e.detail?.reason && e.detail.reason !== 'logout') return;
      setCart([]);
      localStorage.removeItem(CART_STORAGE_KEY);
    };
    window.addEventListener('shopda:auth-cleared', handleAuthCleared);
    return () => window.removeEventListener('shopda:auth-cleared', handleAuthCleared);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.toLowerCase();
      if (path.includes('/admin/categories')) setView('admin_categories');
      else if (path.includes('/seller')) setView('seller');
      else if (path.includes('/cart')) setView('cart');
      else if (path.includes('/login')) setView('login');
      else setView('ground');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Thêm sản phẩm vào giỏ hàng
  const addToCart = (product, qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id
            ? { ...i, quantity: Math.min(product.proStock, i.quantity + qty) }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.proName,
          unitPrice: product.proPrice,
          quantity: qty,
          proStock: product.proStock,
          proImg: product.proImg ?? null,
          proImgUrl: product.proImgUrl ?? null,
        },
      ];
    });
  };

  // Cập nhật số lượng sản phẩm trong giỏ
  const updateCartQty = (productId, newQty) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId
            ? { ...i, quantity: Math.min(i.proStock, newQty) }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  // Xóa 1 sản phẩm khỏi giỏ
  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  // Xóa toàn bộ giỏ hàng
  const clearCart = () => {
    setCart([]);
  };

  const navigateToLogin = () => {
    window.history.pushState({}, '', '/login');
    setView('login');
  };

  const navigateToGround = () => {
    window.history.pushState({}, '', '/');
    setView('ground');
  };

  const navigateToSeller = () => {
    window.history.pushState({}, '', '/seller');
    setView('seller');
  };

  const navigateToCart = () => {
    window.history.pushState({}, '', '/cart');
    setView('cart');
  };

  const navigateToCategoryManage = () => {
    window.history.pushState({}, '', '/admin/categories');
    setView('admin_categories');
  };

  return (
    <ThemeProvider>
    <I18nProvider>
    <AuthProvider onReturnToGround={navigateToGround} onSessionEnded={navigateToLogin}>
    <RemountOnLanguageChange>
      {view === 'login' ? (
        <LoginPage
          onBackToGround={navigateToGround}
          onLoginSuccess={navigateToGround}
        />
      ) : view === 'seller' ? (
        <SellerProductPage
          onBackToGround={navigateToGround}
          onNavigateLogin={navigateToLogin}
        />
      ) : view === 'admin_categories' ? (
        <CategoryManagePage
          onBackToGround={navigateToGround}
          onNavigateLogin={navigateToLogin}
        />
      ) : view === 'cart' ? (
        <CartPage
          cart={cart}
          onUpdateQty={updateCartQty}
          onRemoveItem={removeFromCart}
          onClearCart={clearCart}
          onBackToGround={navigateToGround}
          onNavigateLogin={navigateToLogin}
          onNavigateSeller={navigateToSeller}
          onNavigateCategoryManage={navigateToCategoryManage}
        />
      ) : (
        <GroundPage
          cart={cart}
          onAddToCart={addToCart}
          onClearCart={clearCart}
          onNavigateLogin={navigateToLogin}
          onNavigateSeller={navigateToSeller}
          onNavigateCart={navigateToCart}
          onNavigateCategoryManage={navigateToCategoryManage}
        />
      )}
    </RemountOnLanguageChange>
    </AuthProvider>
    </I18nProvider>
    </ThemeProvider>
  );
}
