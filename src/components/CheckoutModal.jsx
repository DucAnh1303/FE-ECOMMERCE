import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../authLogin';
import { orderService } from '../services/orderService';
import { productService } from '../services/productService';
import { noticeSocket } from '../services/noticeSocket';
import {
  HOLDING_STATUSES,
  REORDERABLE_STATUSES,
  describeFailReason,
  isFinalStatus,
  formatMoney,
  orderStatusLabel,
} from '../services/orderStatus';
import { OrderCountdown } from './OrderCountdown';
import { FieldError, fieldErrorProps } from './FieldError';
import { useI18n } from '../i18n';

// Polling dự phòng khi WebSocket chưa đẩy kịp: 3s trong 30s đầu, sau đó 10s; dừng ở trạng thái cuối
const FAST_POLL_MS = 3000;
const SLOW_POLL_MS = 10000;
const FAST_POLL_WINDOW_MS = 30000;

/**
 * Modal đặt hàng & thanh toán theo saga của be_service_order:
 * PENDING → (giữ hàng) STOCK_RESERVED → thanh toán → COMPLETED; giữ hàng có hạn (reservedUntil),
 * hết hạn/thất bại/huỷ thì cho "Đặt lại" với cùng giỏ. Trạng thái cập nhật qua WebSocket + polling dự phòng.
 * Chỉ được phép mở khi isAuthenticated === true.
 */
export function CheckoutModal({ items, onClose, onOrderSuccess }) {
  const { user, isAuthenticated } = useAuth();
  const { t, locale } = useI18n();
  const [fieldErrors, setFieldErrors] = useState({});
  const [orderItems, setOrderItems] = useState(() =>
    (items || []).map((item) => ({
      productId: item.productId || item.id,
      productName: item.productName || item.proName,
      quantity: item.quantity || 1,
      unitPrice: item.unitPrice ?? item.proPrice ?? 0,
      maxStock: item.proStock ?? 999,
    }))
  );
  const [shippingAddress, setShippingAddress] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('VNPAY');
  const [bankCode, setBankCode] = useState('NCB');
  const [mockAutoConfirm, setMockAutoConfirm] = useState(true);

  const [createdOrder, setCreatedOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [holdExpired, setHoldExpired] = useState(false);
  const orderIdRef = useRef(null);

  const orderId = createdOrder?.orderId;
  const status = createdOrder?.status;

  const refreshOrder = useCallback(async () => {
    const id = orderIdRef.current;
    if (!id) return;
    try {
      const updated = await orderService.getOrderById(id);
      if (orderIdRef.current === id) setCreatedOrder(updated);
    } catch {
      // Bỏ qua lỗi tạm thời, lần sau thử lại
    }
  }, []);

  useEffect(() => {
    orderIdRef.current = orderId ?? null;
    setHoldExpired(false);
  }, [orderId]);

  // Realtime: notice đẩy sự kiện saga (giữ hàng, hết hạn, thanh toán) → tải lại đơn ngay
  useEffect(() => {
    if (!orderId) return undefined;
    const onEvent = (msg) => {
      if (String(msg?.data?.orderId) === String(orderId)) refreshOrder();
    };
    const offOrder = noticeSocket.subscribe('/user/queue/order', onEvent);
    const offPayment = noticeSocket.subscribe('/user/queue/payment', onEvent);
    return () => {
      offOrder();
      offPayment();
    };
  }, [orderId, refreshOrder]);

  // Polling dự phòng cho tới khi đơn ở trạng thái cuối
  useEffect(() => {
    if (!orderId || !status || isFinalStatus(status)) return undefined;
    const startedAt = Date.now();
    let timer;
    const tick = async () => {
      await refreshOrder();
      const delay = Date.now() - startedAt < FAST_POLL_WINDOW_MS ? FAST_POLL_MS : SLOW_POLL_MS;
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, FAST_POLL_MS);
    return () => clearTimeout(timer);
  }, [orderId, status, refreshOrder]);

  if (!isAuthenticated) {
    return null;
  }

  const totalAmount = orderItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  const formatVnd = (price) => formatMoney(price, locale);

  /** Lỗi từ BE: đơn hết hạn → tải lại để hiện trạng thái EXPIRED và nút Đặt lại. */
  const handleApiError = async (err, fallback) => {
    if (err?.error === 'ORDER_EXPIRED') {
      setHoldExpired(true);
      await refreshOrder();
    }
    setError(err?.message || t(fallback));
  };

  /** Đặt lại: quay về form với cùng giỏ; nếu giá đổi thì cập nhật giá mới từ product. */
  const handleReorder = async () => {
    const reason = createdOrder?.failReason;
    setError('');
    setInfo('');
    setCreatedOrder(null);
    if (reason !== 'PRICE_CHANGED' && reason !== 'OUT_OF_STOCK') return;
    try {
      const res = await productService.checkStock(
        orderItems.map((i) => ({ productId: i.productId, quantity: Number(i.quantity) }))
      );
      const byId = new Map((res?.items || []).map((it) => [it.productId, it]));
      setOrderItems((prev) =>
        prev.map((item) => {
          const latest = byId.get(item.productId);
          if (!latest) return item;
          const maxStock = latest.currentStock ?? item.maxStock;
          return {
            ...item,
            unitPrice: latest.currentPrice ?? item.unitPrice,
            maxStock,
            quantity: Math.max(1, Math.min(item.quantity, maxStock || 1)),
          };
        })
      );
      setInfo(t('checkout.pricesRefreshed'));
    } catch {
      setInfo(t('checkout.pricesRefreshFailed'));
    }
  };

  const updateItemQty = (productId, delta) => {
    setOrderItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        const nextQty = Math.max(1, Math.min(item.maxStock, item.quantity + delta));
        return { ...item, quantity: nextQty };
      })
    );
  };

  // Bước 1: Tạo đơn hàng → PENDING, saga giữ hàng chạy nền
  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setFieldErrors({});

    setLoading(true);
    try {
      const payload = {
        items: orderItems.map((i) => ({
          productId: i.productId,
          productName: i.productName,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
        })),
        shippingAddress: shippingAddress.trim(),
        note: note.trim(),
      };
      const orderRes = await orderService.createOrder(payload);
      setCreatedOrder(orderRes);
    } catch (err) {
      setFieldErrors(err?.fields || {});
      setError(err?.message || t('checkout.createFailed'));
    } finally {
      setLoading(false);
    }
  };

  // Bước 2: Thanh toán đơn hàng (POST /api/v1/order/{orderId}/pay)
  const handlePayOrder = async () => {
    if (!createdOrder?.orderId) return;
    setError('');
    setLoading(true);
    try {
      const paidOrder = await orderService.payOrder(createdOrder.orderId, {
        paymentMethod,
        bankCode,
        mockAutoConfirm,
        note: note || 'ShopDA web',
      });
      setCreatedOrder(paidOrder);
      if (onOrderSuccess && paidOrder?.status === 'COMPLETED') {
        // Chỉ xoá giỏ khi mua xong; huỷ/thất bại thì giữ giỏ để đặt lại
        onOrderSuccess(paidOrder);
      }
    } catch (err) {
      await handleApiError(err, 'checkout.payFailed');
    } finally {
      setLoading(false);
    }
  };

  // Bước 2b: Xác nhận thanh toán IPN/Webhook nếu chọn không auto-confirm
  const handleConfirmPayment = async (success) => {
    if (!createdOrder?.orderId) return;
    setError('');
    setLoading(true);
    try {
      const confirmed = await orderService.confirmPayment(createdOrder.orderId, {
        transactionId: createdOrder.transactionId || `TXN_${Date.now()}`,
        paidAmount: createdOrder.totalAmount,
        paymentMethod: createdOrder.paymentMethod || paymentMethod,
        success,
      });
      setCreatedOrder(confirmed);
      if (onOrderSuccess && confirmed?.status === 'COMPLETED') {
        // Chỉ xoá giỏ khi mua xong; huỷ/thất bại thì giữ giỏ để đặt lại
        onOrderSuccess(confirmed);
      }
    } catch (err) {
      await handleApiError(err, 'checkout.confirmFailed');
    } finally {
      setLoading(false);
    }
  };

  // Hủy đơn hàng
  const handleCancelOrder = async () => {
    if (!createdOrder?.orderId) return;
    setError('');
    setLoading(true);
    try {
      const cancelled = await orderService.cancelOrder(createdOrder.orderId);
      setCreatedOrder(cancelled);
      if (onOrderSuccess && cancelled?.status === 'COMPLETED') {
        // Chỉ xoá giỏ khi mua xong; huỷ/thất bại thì giữ giỏ để đặt lại
        onOrderSuccess(cancelled);
      }
    } catch (err) {
      setError(err?.message || t('checkout.cancelFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="badge-success">{t('checkout.signedInAs', { user: user?.userName })}</span>
            <h3>{t('checkout.title')}</h3>
          </div>
          <button type="button" className="btn-close" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        {error && (
          <div className="auth-error-box">
            <span>⚠️ {error}</span>
          </div>
        )}

        {info && <div className="checkout-info-box">ℹ️ {info}</div>}

        {!createdOrder ? (
          <form onSubmit={handleCreateOrder} className="checkout-form">
            <div className="checkout-section">
              <h4>{t('checkout.itemsTitle')}</h4>
              <div className="checkout-item-list">
                {orderItems.map((item) => (
                  <div key={item.productId} className="checkout-item-row">
                    <div className="checkout-item-info">
                      <strong>{item.productName}</strong>
                      <span className="text-muted">
                        {t('checkout.unitPrice', { price: formatVnd(item.unitPrice) })}
                      </span>
                    </div>
                    <div className="checkout-item-qty">
                      <button
                        type="button"
                        className="btn-qty"
                        onClick={() => updateItemQty(item.productId, -1)}
                      >
                        -
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        className="btn-qty"
                        onClick={() => updateItemQty(item.productId, 1)}
                      >
                        +
                      </button>
                    </div>
                    <div className="checkout-item-subtotal">
                      {formatVnd(item.unitPrice * item.quantity)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="checkout-total-bar">
                <span>{t('checkout.total')}</span>
                <strong>{formatVnd(totalAmount)}</strong>
              </div>
            </div>

            <div className="checkout-section">
              <h4>{t('checkout.shippingTitle')}</h4>
              <div className="form-group">
                <label htmlFor="shippingAddress">{t('checkout.address')}</label>
                <input
                  id="shippingAddress"
                  type="text"
                  placeholder={t('checkout.addressPlaceholder')}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  required
                  disabled={loading}
                  {...fieldErrorProps('shippingAddress', fieldErrors)}
                />
                <FieldError name="shippingAddress" errors={fieldErrors} />
              </div>
              <div className="form-group">
                <label htmlFor="orderNote">{t('checkout.note')}</label>
                <input
                  id="orderNote"
                  type="text"
                  placeholder={t('checkout.notePlaceholder')}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={loading}
                  {...fieldErrorProps('note', fieldErrors)}
                />
                <FieldError name="note" errors={fieldErrors} />
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={onClose}
                disabled={loading}
              >
                {t('common.close')}
              </button>
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? t('checkout.creating') : t('checkout.placeOrder')}
              </button>
            </div>
          </form>
        ) : (
          <div className="order-saga-view">
            <div className="order-status-card">
              <div className="order-status-header">
                <div>
                  <span className="text-muted">{t('checkout.orderId')}</span>{' '}
                  <strong>#{createdOrder.orderId}</strong>
                </div>
                <span className={`status-pill status-${createdOrder.status}`}>
                  {orderStatusLabel(t, createdOrder.status)}
                </span>
              </div>
              <p className="order-status-msg">{t(`order.statusHint.${createdOrder.status}`)}</p>
              {HOLDING_STATUSES.has(createdOrder.status) && (
                <OrderCountdown
                  until={createdOrder.reservedUntil}
                  onExpire={() => {
                    setHoldExpired(true);
                    refreshOrder();
                  }}
                />
              )}
              {createdOrder.failReason && (
                <p className="text-danger">
                  {describeFailReason(t, createdOrder.failReason, createdOrder.failParams, locale)}
                </p>
              )}
              {createdOrder.refundRequired && (
                <p className="text-danger">
                  {t('checkout.refundRequired')}
                </p>
              )}
              <div className="order-meta-grid">
                <div>
                  <span>{t('checkout.buyer')}</span> <strong>{createdOrder.userName}</strong>
                </div>
                <div>
                  <span>{t('checkout.totalAmount')}</span>{' '}
                  <strong>{formatVnd(createdOrder.totalAmount)}</strong>
                </div>
                <div>
                  <span>{t('checkout.addressShort')}</span> <strong>{createdOrder.shippingAddress}</strong>
                </div>
              </div>
            </div>

            {createdOrder.status === 'PENDING' && (
              <div className="saga-waiting-box">
                <div className="spinner" />
                <span>{t('checkout.reserving')}</span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={refreshOrder}
                  disabled={loading}
                >
                  {t('checkout.refresh')}
                </button>
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  onClick={handleCancelOrder}
                  disabled={loading}
                >
                  {t('checkout.cancelOrder')}
                </button>
              </div>
            )}

            {createdOrder.status === 'STOCK_RESERVED' && (
              <div className="payment-step-box">
                <h4>{t('checkout.payTitle')}</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>{t('checkout.paymentMethod')}</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option value="VNPAY">VNPAY</option>
                      <option value="MOMO">{t('checkout.method.MOMO')}</option>
                      <option value="BANK_TRANSFER">{t('checkout.method.BANK_TRANSFER')}</option>
                      <option value="COD">{t('checkout.method.COD')}</option>
                      <option value="CREDIT_CARD">{t('checkout.method.CREDIT_CARD')}</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>{t('checkout.bankCode')}</label>
                    <input
                      type="text"
                      value={bankCode}
                      onChange={(e) => setBankCode(e.target.value)}
                      placeholder="NCB, VCB, MB..."
                    />
                  </div>
                </div>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={mockAutoConfirm}
                    onChange={(e) => setMockAutoConfirm(e.target.checked)}
                  />
                  <span>
                    {t('checkout.mockAutoConfirm')}
                  </span>
                </label>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={handleCancelOrder}
                    disabled={loading}
                  >
                    {t('checkout.cancelOrder')}
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handlePayOrder}
                    disabled={loading || holdExpired}
                  >
                    {loading
                      ? t('checkout.paying')
                      : t('checkout.payNow', { amount: formatVnd(createdOrder.totalAmount) })}
                  </button>
                </div>
              </div>
            )}

            {createdOrder.status === 'PAYMENT_PENDING' && (
              <div className="payment-step-box">
                <h4>{t('checkout.gatewayTitle')}</h4>
                {createdOrder.mockPaymentInfo && (
                  <div className="mock-payment-info">
                    <div>
                      <strong>{t('checkout.paymentUrl')}</strong>{' '}
                      <code>{createdOrder.mockPaymentInfo.paymentUrl}</code>
                    </div>
                    <div>
                      <strong>{t('checkout.instruction')}</strong>{' '}
                      {createdOrder.mockPaymentInfo.testInstruction}
                    </div>
                  </div>
                )}
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => handleConfirmPayment(false)}
                    disabled={loading}
                  >
                    {t('checkout.mockFail')}
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => handleConfirmPayment(true)}
                    disabled={loading || holdExpired}
                  >
                    {t('checkout.mockSuccess')}
                  </button>
                </div>
              </div>
            )}

            {createdOrder.status === 'COMPLETED' && (
              <div className="order-complete-banner">
                <h4>{t('checkout.successTitle')}</h4>
                <p>
                  {t('checkout.transactionId')} <code>{createdOrder.transactionId}</code> • {t('checkout.paid')}{' '}
                  <strong>{formatVnd(createdOrder.paidAmount)}</strong>
                </p>
                <button type="button" className="btn-primary" onClick={onClose}>
                  {t('checkout.done')}
                </button>
              </div>
            )}

            {(REORDERABLE_STATUSES.has(createdOrder.status) || holdExpired) && (
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={onClose}>
                  {t('common.close')}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleReorder}
                  disabled={loading}
                >
                  {t('checkout.reorder')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
