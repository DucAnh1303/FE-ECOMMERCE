import { gatewayFetch } from '../api/gatewayClient';

/**
 * Service kết nối tới be_service_order thông qua Gateway (:8080/api/v1/order)
 * Yêu cầu bắt buộc phải có JWT Access Token (Authorization: Bearer <token>)
 */
export const orderService = {
  /**
   * Tạo đơn hàng mới (khởi động Saga kiểm tra tồn kho):
   * POST http://localhost:8080/api/v1/order/create
   * @param {{
   *   items: Array<{ productId: number, productName: string, quantity: number, unitPrice: number }>,
   *   shippingAddress: string,
   *   note?: string
   * }} payload
   */
  async createOrder(payload) {
    return gatewayFetch('/api/v1/order/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Lấy chi tiết đơn hàng theo ID:
   * GET http://localhost:8080/api/v1/order/{orderId}
   */
  async getOrderById(orderId) {
    return gatewayFetch(`/api/v1/order/${orderId}`, {
      method: 'GET',
    });
  },

  /**
   * Lấy danh sách đơn hàng của user hiện tại:
   * GET http://localhost:8080/api/v1/order/my-orders
   */
  async getMyOrders() {
    return gatewayFetch('/api/v1/order/my-orders', {
      method: 'GET',
    });
  },

  /**
   * Thực hiện thanh toán đơn hàng (khi trạng thái đơn = STOCK_RESERVED):
   * POST http://localhost:8080/api/v1/order/{orderId}/pay
   */
  async payOrder(orderId, paymentPayload) {
    return gatewayFetch(`/api/v1/order/${orderId}/pay`, {
      method: 'POST',
      body: JSON.stringify(paymentPayload),
    });
  },

  /**
   * Xác nhận thanh toán (Webhook / IPN hoặc test):
   * POST http://localhost:8080/api/v1/order/{orderId}/confirm-payment
   */
  async confirmPayment(orderId, confirmPayload) {
    return gatewayFetch(`/api/v1/order/${orderId}/confirm-payment`, {
      method: 'POST',
      body: JSON.stringify(confirmPayload),
    });
  },

  /**
   * Hủy đơn hàng (hoàn trả tồn kho qua Saga):
   * POST http://localhost:8080/api/v1/order/{orderId}/cancel
   */
  async cancelOrder(orderId) {
    return gatewayFetch(`/api/v1/order/${orderId}/cancel`, {
      method: 'POST',
    });
  },
};
