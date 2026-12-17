import React, { useEffect, useState } from 'react';
import { useAuth } from '../../authLogin';
import { AppNavbar } from '../../components/AppNavbar';
import { CheckoutModal } from '../../components/CheckoutModal';
import { productService } from '../../services/productService';
import { formatMoney } from '../../services/orderStatus';
import { Presence } from '../../components/Presence';
import { useI18n } from '../../i18n';

// Màn hình Giỏ hàng & Thanh toán (/cart) - chỉ cho phép USER hoặc ADMIN đã đăng nhập
export function CartPage({
  cart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onBackToGround,
  onNavigateLogin,
  onNavigateSeller,
  onNavigateCategoryManage,
}) {
  const { user, isAuthenticated } = useAuth();
  const { t, locale } = useI18n();
  const [checkoutItems, setCheckoutItems] = useState(null);

  useEffect(() => {
    if (!isAuthenticated && onNavigateLogin) {
      onNavigateLogin();
    }
  }, [isAuthenticated, onNavigateLogin]);

  if (!isAuthenticated) {
    return null;
  }

  const isAdmin =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'ADMIN' || r === 'ROLE_ADMIN');

  const isUser =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'USER' || r === 'ROLE_USER');

  const canUseCart = isAuthenticated && (isUser || isAdmin);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  const formatPrice = (price, currency = 'VND') => formatMoney(price, locale, currency);

  return (
    <div className="seller-page-wrapper">
      <AppNavbar
        currentPage="cart"
        onNavigateGround={onBackToGround}
        onNavigateLogin={onNavigateLogin}
        onNavigateSeller={onNavigateSeller}
        onNavigateCategoryManage={onNavigateCategoryManage}
      />

      <main className="seller-container">
        {!canUseCart ? (
          <div className="seller-permission-warning">
            <span className="warning-icon">⛔</span>
            <h2>{t('cart.forbiddenTitle')}</h2>
            <p>{t('nav.cartNotAllowed')}</p>
            <button type="button" className="btn-secondary" onClick={onBackToGround}>
              {t('cart.home')}
            </button>
          </div>
        ) : (
          <>
            <div className="seller-header-banner">
              <div className="seller-title-group">
                <div className="cart-title-icon">🛒</div>
                <div>
                  <h2>{t('cart.title', { count: cartCount })}</h2>
                </div>
              </div>

              {cart.length > 0 && (
                <button
                  type="button"
                  className="btn-outline-sm btn-logout-seller"
                  onClick={() => {
                    if (window.confirm(t('cart.clearConfirm'))) {
                      onClearCart();
                    }
                  }}
                >
                  {t('cart.clearAll')}
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="cart-empty-card">
                <span className="empty-icon">🛒</span>
                <h3>{t('cart.empty')}</h3>
                <button type="button" className="btn-primary" onClick={onBackToGround}>
                  {t('cart.shopNow')}
                </button>
              </div>
            ) : (
              <div className="cart-page-grid">
                <div className="cart-items-card">
                  {cart.map((item) => {
                    const imgUrl = productService.getImageUrl(item.proImg, item.proImgUrl);
                    return (
                      <div key={item.productId} className="cart-item-row">
                        <div className="cart-item-thumb">
                          {imgUrl ? (
                            <img src={imgUrl} alt={item.productName} loading="lazy" decoding="async" />
                          ) : (
                            <div className="empty-img-placeholder" />
                          )}
                        </div>

                        <div className="cart-item-info">
                          <h4>{item.productName}</h4>
                          <div className="cart-item-meta">
                            <span>{formatPrice(item.unitPrice)}</span>
                            <span className="text-muted">• {t('cart.stock', { stock: item.proStock })}</span>
                          </div>
                        </div>

                        <div className="checkout-item-qty">
                          <button
                            type="button"
                            className="btn-qty"
                            onClick={() => onUpdateQty(item.productId, item.quantity - 1)}
                          >
                            -
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            className="btn-qty"
                            disabled={item.quantity >= item.proStock}
                            onClick={() => onUpdateQty(item.productId, item.quantity + 1)}
                          >
                            +
                          </button>
                        </div>

                        <div className="cart-item-subtotal">
                          <strong>{formatPrice(item.unitPrice * item.quantity)}</strong>
                        </div>

                        <button
                          type="button"
                          className="btn-action-delete"
                          onClick={() => onRemoveItem(item.productId)}
                          title={t('cart.removeItem')}
                          aria-label={t('cart.removeItem')}
                        >
                          🗑️
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="cart-summary-card">
                  <h3>{t('cart.summary')}</h3>
                  <div className="cart-summary-row">
                    <span>{t('cart.totalQty')}</span>
                    <strong>{t('order.itemsCount', { count: cartCount })}</strong>
                  </div>
                  <div className="cart-summary-row cart-summary-total">
                    <span>{t('checkout.total')}</span>
                    <strong>{formatPrice(cartTotal)}</strong>
                  </div>
                  <button
                    type="button"
                    className="btn-primary btn-full"
                    onClick={() => setCheckoutItems(cart)}
                  >
                    {t('cart.checkout')}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-full"
                    onClick={onBackToGround}
                  >
                    {t('cart.continue')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <Presence show={Boolean(checkoutItems) && canUseCart}>
        <CheckoutModal
          items={checkoutItems}
          onClose={() => setCheckoutItems(null)}
          onOrderSuccess={() => {
            onClearCart();
            setCheckoutItems(null);
          }}
        />
      </Presence>
    </div>
  );
}
