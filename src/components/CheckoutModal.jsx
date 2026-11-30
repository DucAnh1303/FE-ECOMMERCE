import React, { useEffect, useState } from 'react';
import { useAuth } from '../authLogin';
import { orderService } from '../services/orderService';

/**
 * Modal xử lý tiến trình Mua hàng / Đặt hàng qua Gateway :8080 (/api/v1/order/*)
 * Chỉ được phép mở khi isAuthenticated === true.
 */
export function CheckoutModal({ items, onClose, onOrderSuccess }) {
  const { user, isAuthenticated } = useAuth();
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

  // Tự động kiểm tra trạng thái Saga khi đơn hàng vừa tạo (PENDING -> STOCK_RESERVED)
  useEffect(() => {
    if (!createdOrder?.orderId) return;
    if (createdOrder.status !== 'PENDING' && createdOrder.status !== 'ROLLBACK_STOCK') {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const updated = await orderService.getOrderById(createdOrder.orderId);
        setCreatedOrder(updated);
      } catch {
        // Bỏ qua lỗi tạm thời khi polling
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [createdOrder?.orderId, createdOrder?.status]);

  if (!isAuthenticated) {
    return null;
  }

  const totalAmount = orderItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  const formatVnd = (price) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(
      price || 0
    );

  const updateItemQty = (productId, delta) => {
    setOrderItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        const nextQty = Math.max(1, Math.min(item.maxStock, item.quantity + delta));
        return { ...item, quantity: nextQty };
      })
    );
  };

  // Bước 1: Tạo đơn hàng (POST /api/v1/order/create)
  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setError('');

    if (!shippingAddress.trim()) {
      setError('Vui lòng nhập địa chỉ giao hàng (shippingAddress)');
      return;
    }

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
      setError(err?.message || 'Không thể tạo đơn hàng qua Gateway :8080');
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
        note: note || 'Thanh toán từ ShopDA FE',
      });
      setCreatedOrder(paidOrder);
      if (onOrderSuccess) {
        onOrderSuccess(paidOrder);
      }
    } catch (err) {
      setError(err?.message || 'Thanh toán đơn hàng thất bại');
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
        failReason: success ? null : 'Khách hàng hủy giao dịch tại cổng thanh toán',
      });
      setCreatedOrder(confirmed);
      if (onOrderSuccess) {
        onOrderSuccess(confirmed);
      }
    } catch (err) {
      setError(err?.message || 'Xác nhận thanh toán thất bại');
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
      if (onOrderSuccess) {
        onOrderSuccess(cancelled);
      }
    } catch (err) {
      setError(err?.message || 'Không thể hủy đơn hàng');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="badge-success">✓ Đã xác thực: {user?.userName}</span>
            <h3>Tiến trình Đặt hàng & Thanh toán (Gateway :8080)</h3>
          </div>
          <button type="button" className="btn-close" onClick={onClose}>
            ✕
          </button>
        </div>

        {error && (
          <div className="auth-error-box">
            <span>⚠️ {error}</span>
          </div>
        )}

        {!createdOrder ? (
          <form onSubmit={handleCreateOrder} className="checkout-form">
            <div className="checkout-section">
              <h4>1. Danh sách sản phẩm chọn mua</h4>
              <div className="checkout-item-list">
                {orderItems.map((item) => (
                  <div key={item.productId} className="checkout-item-row">
                    <div className="checkout-item-info">
                      <strong>{item.productName}</strong>
                      <span className="text-muted">
                        Đơn giá: {formatVnd(item.unitPrice)}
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
                <span>Tổng thanh toán:</span>
                <strong>{formatVnd(totalAmount)}</strong>
              </div>
            </div>

            <div className="checkout-section">
              <h4>2. Thông tin giao hàng</h4>
              <div className="form-group">
                <label>Địa chỉ nhận hàng (shippingAddress) *</label>
                <input
                  type="text"
                  placeholder="Nhập số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố..."
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
              <div className="form-group">
                <label>Ghi chú đơn hàng (note)</label>
                <input
                  type="text"
                  placeholder="Ghi chú giao giờ hành chính, gọi trước khi giao..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={onClose}
                disabled={loading}
              >
                Đóng
              </button>
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading
                  ? 'Đang tạo đơn hàng...'
                  : 'Xác nhận Đặt hàng (POST /api/v1/order/create) →'}
              </button>
            </div>
          </form>
        ) : (
          <div className="order-saga-view">
            <div className="order-status-card">
              <div className="order-status-header">
                <div>
                  <span className="text-muted">Mã đơn hàng:</span>{' '}
                  <strong>#{createdOrder.orderId}</strong>
                </div>
                <span className={`status-pill status-${createdOrder.status}`}>
                  {createdOrder.status}
                </span>
              </div>
              <p className="order-status-msg">{createdOrder.statusMessage}</p>
              {createdOrder.failReason && (
                <p className="text-danger">Lý do: {createdOrder.failReason}</p>
              )}
              <div className="order-meta-grid">
                <div>
                  <span>Người đặt:</span> <strong>{createdOrder.userName}</strong> (ID:{' '}
                  {createdOrder.userId})
                </div>
                <div>
                  <span>Tổng tiền:</span>{' '}
                  <strong>{formatVnd(createdOrder.totalAmount)}</strong>
                </div>
                <div>
                  <span>Địa chỉ:</span> <strong>{createdOrder.shippingAddress}</strong>
                </div>
              </div>
            </div>

            {createdOrder.status === 'PENDING' && (
              <div className="saga-waiting-box">
                <div className="spinner" />
                <span>
                  Đang kiểm tra và giữ tồn kho từ <code>be_service_product</code> qua
                  Kafka Saga...
                </span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={async () => {
                    const refreshed = await orderService.getOrderById(
                      createdOrder.orderId
                    );
                    setCreatedOrder(refreshed);
                  }}
                >
                  Làm mới trạng thái
                </button>
              </div>
            )}

            {createdOrder.status === 'STOCK_RESERVED' && (
              <div className="payment-step-box">
                <h4>Bước tiếp theo: Thanh toán đơn hàng</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label>Phương thức thanh toán</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option value="VNPAY">VNPAY</option>
                      <option value="MOMO">Ví MoMo</option>
                      <option value="BANK_TRANSFER">Chuyển khoản Ngân hàng</option>
                      <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                      <option value="CREDIT_CARD">Thẻ tín dụng</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Mã ngân hàng</label>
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
                    Tự động xác nhận thanh toán hoàn tất ngay (mockAutoConfirm = true)
                  </span>
                </label>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={handleCancelOrder}
                    disabled={loading}
                  >
                    Hủy đơn & Hoàn kho
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handlePayOrder}
                    disabled={loading}
                  >
                    {loading
                      ? 'Đang xử lý thanh toán...'
                      : `Thanh toán ngay ${formatVnd(createdOrder.totalAmount)}`}
                  </button>
                </div>
              </div>
            )}

            {createdOrder.status === 'PAYMENT_PENDING' && (
              <div className="payment-step-box">
                <h4>Xác nhận giao dịch từ cổng thanh toán</h4>
                {createdOrder.mockPaymentInfo && (
                  <div className="mock-payment-info">
                    <div>
                      <strong>URL thanh toán:</strong>{' '}
                      <code>{createdOrder.mockPaymentInfo.paymentUrl}</code>
                    </div>
                    <div>
                      <strong>Hướng dẫn:</strong>{' '}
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
                    Giả lập Thanh toán Thất bại
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => handleConfirmPayment(true)}
                    disabled={loading}
                  >
                    Xác nhận Thanh toán Thành công
                  </button>
                </div>
              </div>
            )}

            {createdOrder.status === 'COMPLETED' && (
              <div className="order-complete-banner">
                <h4>🎉 Mua hàng thành công!</h4>
                <p>
                  Mã giao dịch: <code>{createdOrder.transactionId}</code> • Đã thanh toán:{' '}
                  <strong>{formatVnd(createdOrder.paidAmount)}</strong>
                </p>
                <button type="button" className="btn-primary" onClick={onClose}>
                  Hoàn tất & Quay lại Ground
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
