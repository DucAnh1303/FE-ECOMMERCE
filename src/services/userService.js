import { gatewayFetch } from '../api/gatewayClient';

const USER_API = '/api/v1/user';

/** PageResponse của BE: { total, page (bắt đầu từ 1), pageSize, totalPages, items }. */
function normalizePage(res, page, size) {
  const items = Array.isArray(res?.items) ? res.items : [];
  return {
    total: res?.total ?? items.length,
    page: res?.page ?? page,
    pageSize: res?.pageSize ?? size,
    totalPages: res?.totalPages ?? 1,
    items,
  };
}

/**
 * Gọi UserController / VendorApprovalController (auth) qua Gateway.
 * - Hồ sơ của tôi: /me (mọi user đã đăng nhập).
 * - Danh sách, xem, đặt lại mật khẩu, xoá tài khoản khác, duyệt vendor: chỉ ADMIN.
 */
export const userService = {
  /**
   * Danh sách người dùng (ADMIN):
   * GET /api/v1/user?page=&size=&username=&email=&phone=
   */
  async getListUser(search = {}) {
    const page = search.page ?? 1;
    const size = search.size ?? 20;
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    ['username', 'email', 'phone'].forEach((key) => {
      const value = (search[key] ?? '').trim();
      if (value) params.set(key, value);
    });
    const res = await gatewayFetch(`${USER_API}?${params.toString()}`, { method: 'GET' });
    return normalizePage(res, page, size);
  },

  /** Hồ sơ của người đang đăng nhập: GET /api/v1/user/me */
  async getMyProfile() {
    return gatewayFetch(`${USER_API}/me`, { method: 'GET' });
  },

  /**
   * Tự cập nhật hồ sơ: PUT /api/v1/user/me.
   * Đổi mật khẩu cần gửi kèm currentPassword (sai → lỗi ở ô currentPassword).
   */
  async updateMyProfile(payload) {
    return gatewayFetch(`${USER_API}/me`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  /** Xem tài khoản bất kỳ (ADMIN): GET /api/v1/user/{userId} */
  async getUserDetail(userId) {
    return gatewayFetch(`${USER_API}/${userId}`, { method: 'GET' });
  },

  /** Đăng ký (public) hoặc ADMIN tạo hộ: POST /api/v1/user → 201 */
  async createUser(payload) {
    return gatewayFetch(USER_API, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Đổi ảnh đại diện của chính mình: PUT /api/v1/user/me/avatar (multipart, field `file`;
   * JPEG/PNG/WEBP, tối đa 2MB) → UserDto với `avatar` mới.
   */
  async uploadMyAvatar(file) {
    const formData = new FormData();
    formData.append('file', file);
    return gatewayFetch(`${USER_API}/me/avatar`, { method: 'PUT', body: formData });
  },

  /** ADMIN đặt lại mật khẩu: PUT /api/v1/user/{userId}/password  body: { password, confirmPassword } → 204 */
  async resetUserPassword(userId, { password, confirmPassword }) {
    return gatewayFetch(`${USER_API}/${userId}/password`, {
      method: 'PUT',
      body: JSON.stringify({ password, confirmPassword }),
    });
  },

  /** ADMIN xoá tài khoản: DELETE /api/v1/user/{userId} → 204 */
  async deleteUser(userId) {
    return gatewayFetch(`${USER_API}/${userId}`, { method: 'DELETE' });
  },

  /**
   * Vendor theo trạng thái duyệt (ADMIN):
   * GET /api/v1/user/vendor-approvals?status=&page=&size= (bỏ trống status → PENDING_APPROVAL + REJECTED)
   */
  async getVendorApprovals({ status = 'PENDING_APPROVAL', page = 1, size = 20 } = {}) {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (status) params.set('status', status);
    const res = await gatewayFetch(`${USER_API}/vendor-approvals?${params.toString()}`, { method: 'GET' });
    return normalizePage(res, page, size);
  },

  /** Duyệt vendor (ADMIN): POST /api/v1/user/{userId}/approve */
  async approveVendor(userId) {
    return gatewayFetch(`${USER_API}/${userId}/approve`, { method: 'POST' });
  },

  /** Từ chối vendor (ADMIN): POST /api/v1/user/{userId}/reject  body: { reason } */
  async rejectVendor(userId, reason) {
    return gatewayFetch(`${USER_API}/${userId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason?.trim() || null }),
    });
  },
};
