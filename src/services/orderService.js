import { gatewayFetch } from '../api/gatewayClient';

/**
 * Service kết nối tới be_service_order thông qua Gateway (:8080/api/v1/order)
 * Yêu cầu bắt buộc phải có JWT Access Token (Authorization: Bearer <token>)
 */
export const orderService = {
  /**
   * Tạo đơn hàng mới (khởi động Saga kiểm tra tồn kho):
   * POST /api/v1/order → 201 + OrderResponse (trạng thái PENDING)
   * @param {{
   *   items: Array<{ productId: number, productName: string, quantity: number, unitPrice: number }>,
   *   shippingAddress: string,
   *   note?: string
   * }} payload
   */
  async createOrder(payload) {
    return gatewayFetch('/api/v1/order', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Lấy chi tiết đơn hàng theo ID (chỉ chủ đơn hoặc ADMIN, đơn của người khác → 404):
   * GET /api/v1/order/{orderId}
   */
  async getOrderById(orderId) {
    return gatewayFetch(`/api/v1/order/${orderId}`, {
      method: 'GET',
    });
  },

  /**
   * Đơn hàng của user hiện tại, mới nhất trước:
   * GET /api/v1/order/me?page=&size= → { total, page, pageSize, totalPages, items }
   */
  async getMyOrders({ page = 1, size = 20 } = {}) {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    const res = await gatewayFetch(`/api/v1/order/me?${params.toString()}`, {
      method: 'GET',
    });
    return {
      total: res?.total ?? 0,
      page: res?.page ?? page,
      pageSize: res?.pageSize ?? size,
      totalPages: res?.totalPages ?? 1,
      items: Array.isArray(res?.items) ? res.items : [],
    };
  },

  /**
   * Thực hiện thanh toán đơn hàng (khi trạng thái đơn = STOCK_RESERVED):
   * POST /api/v1/order/{orderId}/pay
   */
  async payOrder(orderId, paymentPayload) {
    return gatewayFetch(`/api/v1/order/${orderId}/pay`, {
      method: 'POST',
      body: JSON.stringify(paymentPayload),
    });
  },

  /**
   * Xác nhận thanh toán (Webhook / IPN hoặc test):
   * POST /api/v1/order/{orderId}/confirm-payment
   */
  async confirmPayment(orderId, confirmPayload) {
    return gatewayFetch(`/api/v1/order/${orderId}/confirm-payment`, {
      method: 'POST',
      body: JSON.stringify(confirmPayload),
    });
  },

  /**
   * Hủy đơn hàng (hoàn trả tồn kho qua Saga):
   * POST /api/v1/order/{orderId}/cancel
   */
  async cancelOrder(orderId) {
    return gatewayFetch(`/api/v1/order/${orderId}/cancel`, {
      method: 'POST',
    });
  },
};
