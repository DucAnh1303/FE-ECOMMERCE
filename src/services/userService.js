import { gatewayFetch } from '../api/gatewayClient';

/**
 * Gọi tới UserController qua Gateway (:8080).
 * Tự động gọi /api/v1/user... và nếu Gateway chưa được restart (chưa nạp route /api/v1/user/**)
 * dẫn tới 404 Not Found thì tự động fallback sang /api/v1/auth/user... (vốn đi qua route /api/v1/auth/** có sẵn trên Gateway).
 */
async function userGatewayFetch(subPath = '', options = {}) {
  try {
    return await gatewayFetch(`/api/v1/user${subPath}`, options);
  } catch (err) {
    if (err?.status === 404) {
      return await gatewayFetch(`/api/v1/auth/user${subPath}`, options);
    }
    throw err;
  }
}

export const userService = {
  /**
   * Lấy danh sách người dùng (Chỉ ADMIN):
   * GET /api/v1/user?page={page}&size={size}&username={username}&email={email}&phone={phone}
   */
  async getListUser(search = {}) {
    const page = search.page ?? 1;
    const size = search.size ?? 20;
    const username = (search.username ?? '').trim();
    const email = (search.email ?? '').trim();
    const phone = (search.phone ?? '').trim();

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('size', String(size));
    if (username) params.set('username', username);
    if (email) params.set('email', email);
    if (phone) params.set('phone', phone);

    const res = await userGatewayFetch(`?${params.toString()}`, {
      method: 'GET',
    });

    if (res && Array.isArray(res.items)) {
      return {
        total: res.total ?? res.items.length,
        page: res.page ?? Math.max(0, page - 1),
        pageSize: res.pageSize ?? size,
        items: res.items,
      };
    }
    if (Array.isArray(res)) {
      return {
        total: res.length,
        page: 0,
        pageSize: size,
        items: res,
      };
    }
    return {
      total: 0,
      page: 0,
      pageSize: size,
      items: [],
    };
  },

  /**
   * Lấy thông tin Detail của chính account đang đăng nhập (hoặc truyền userId):
   * GET /api/v1/user/detail hoặc GET /api/v1/user/{userId}
   */
  async getUserDetail(userId) {
    try {
      if (userId != null) {
        return await userGatewayFetch(`/${userId}`, { method: 'GET' });
      }
      return await userGatewayFetch('/detail', { method: 'GET' });
    } catch (err) {
      // Nếu Gateway chưa restart và đang xem chính account đang login, fallback sang /api/v1/auth/validate
      if (err?.status === 404) {
        return await gatewayFetch('/api/v1/auth/validate', { method: 'POST' });
      }
      throw err;
    }
  },

  /**
   * Tạo mới tài khoản người dùng:
   * POST /api/v1/user
   */
  async createUser(payload) {
    return userGatewayFetch('', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Danh sách tài khoản SELLER_VENDOR theo trạng thái duyệt (Chỉ ADMIN):
   * GET /api/v1/user/vendor-approvals?status={PENDING_APPROVAL|REJECTED|ACTIVE}&page=&size=
   * Bỏ trống status → PENDING_APPROVAL + REJECTED. Trả về { total, page, pageSize, items: UserDto[] }
   */
  async getVendorApprovals({ status = 'PENDING_APPROVAL', page = 1, size = 20 } = {}) {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    params.set('page', String(page));
    params.set('size', String(size));
    const res = await userGatewayFetch(`/vendor-approvals?${params.toString()}`, { method: 'GET' });
    return {
      total: res?.total ?? 0,
      page: res?.page ?? 0,
      pageSize: res?.pageSize ?? size,
      items: Array.isArray(res?.items) ? res.items : [],
    };
  },

  /**
   * Chấp nhận tài khoản vendor (Chỉ ADMIN): PUT /api/v1/user/{userId}/approve
   */
  async approveVendor(userId) {
    return userGatewayFetch(`/${userId}/approve`, { method: 'PUT' });
  },

  /**
   * Từ chối tài khoản vendor (Chỉ ADMIN): PUT /api/v1/user/{userId}/reject  body: { reason }
   */
  async rejectVendor(userId, reason) {
    return userGatewayFetch(`/${userId}/reject`, {
      method: 'PUT',
      body: JSON.stringify({ reason: reason?.trim() || null }),
    });
  },

  /**
   * Cập nhật thông tin người dùng:
   * PUT /api/v1/user/{userId}
   */
  async updateUser(userId, payload) {
    return userGatewayFetch(`/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
