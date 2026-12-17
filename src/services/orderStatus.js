/**
 * Bảng trạng thái đơn hàng + diễn giải mã lý do (failReason) từ be_service_order.
 * BE trả mã ổn định (OUT_OF_STOCK, RESERVATION_EXPIRED, ...) kèm failParams; FE tự quyết câu chữ.
 */

/** Màu theo trạng thái; nhãn lấy từ i18n `order.status.<STATUS>`. */
export const ORDER_STATUS_META = {
  PENDING: { tone: 'warning' },
  STOCK_RESERVED: { tone: 'success' },
  PAYMENT_PENDING: { tone: 'warning' },
  COMPLETED: { tone: 'success' },
  STOCK_FAILED: { tone: 'danger' },
  PAYMENT_FAILED: { tone: 'danger' },
  CANCELLED: { tone: 'muted' },
  EXPIRED: { tone: 'muted' },
};

/** Trạng thái cuối: không còn thay đổi, dừng polling. */
export const FINAL_ORDER_STATUSES = new Set([
  'COMPLETED',
  'STOCK_FAILED',
  'PAYMENT_FAILED',
  'CANCELLED',
  'EXPIRED',
]);

/** Đơn kết thúc không thành công → cho phép "Đặt lại" với cùng giỏ hàng. */
export const REORDERABLE_STATUSES = new Set(['STOCK_FAILED', 'PAYMENT_FAILED', 'CANCELLED', 'EXPIRED']);

/** Đơn đang giữ hàng, có hạn reservedUntil. */
export const HOLDING_STATUSES = new Set(['STOCK_RESERVED', 'PAYMENT_PENDING']);

/** Nhãn trạng thái đơn theo ngôn ngữ hiện tại. */
export function orderStatusLabel(t, status) {
  return ORDER_STATUS_META[status] ? t(`order.status.${status}`) : status || '—';
}

export function isFinalStatus(status) {
  return FINAL_ORDER_STATUSES.has(status);
}

/** Định dạng tiền theo locale đang chọn (mặc định VND). */
export function formatMoney(amount, locale = 'vi-VN', currency = 'VND') {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'VND' }).format(amount || 0);
  } catch {
    return `${amount ?? 0} ${currency || 'VND'}`;
  }
}

const KNOWN_REASONS = new Set([
  'OUT_OF_STOCK',
  'PRODUCT_NOT_FOUND',
  'PRICE_CHANGED',
  'INVALID_ORDER',
  'RESERVATION_EXPIRED',
  'STOCK_TIMEOUT',
  'CANCELLED_BY_USER',
  'PAYMENT_DECLINED',
]);

/**
 * Câu mô tả lý do đơn thất bại/kết thúc theo mã từ BE (i18n `order.reason.<CODE>`).
 * @param {Function} t        hàm dịch từ useT()
 * @param {string}   code     failReason của OrderResponse
 * @param {object}   params   failParams của OrderResponse
 * @param {string}   locale   locale định dạng tiền
 */
export function describeFailReason(t, code, params = {}, locale = 'vi-VN') {
  if (!code) return '';
  const p = params || {};
  if (!KNOWN_REASONS.has(code)) return t('order.reason.unknown', { code });
  return t(`order.reason.${code}`, {
    ...p,
    expectedPrice: formatMoney(p.expectedPrice, locale),
    currentPrice: formatMoney(p.currentPrice, locale),
  });
}
