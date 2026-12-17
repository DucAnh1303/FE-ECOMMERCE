import { gatewayFetch } from '../api/gatewayClient';

// Cache nhẹ tại client cho chi tiết sản phẩm để mở popup mượt tức thì, không bị giật
const productDetailCache = new Map();

/** 'en', 'en-US', 'en-GB'... → true */
const isEnglish = (locale) => /^en\b/i.test(String(locale || ''));

function cacheProducts(list) {
  if (Array.isArray(list)) {
    list.forEach((item) => {
      if (item?.id != null) {
        productDetailCache.set(item.id, item);
      }
    });
  }
}

/**
 * Chuẩn hoá PageResponse của BE: { total, page (bắt đầu từ 1), pageSize, totalPages, items }.
 * `total` là tổng số bản ghi thật (Page#getTotalElements), dùng để biết còn trang hay không.
 */
function normalizePageResponse(res, fallbackPage = 1, fallbackSize = 20) {
  const items = Array.isArray(res?.items) ? res.items : [];
  cacheProducts(items);
  const total = typeof res?.total === 'number' ? res.total : items.length;
  const pageSize = res?.pageSize ?? fallbackSize;
  return {
    total,
    page: res?.page ?? fallbackPage,
    pageSize,
    totalPages: res?.totalPages ?? Math.max(1, Math.ceil(total / Math.max(1, pageSize))),
    items,
    hasTotal: true,
  };
}

/** Danh sách đủ nhỏ để tải một lần (danh mục, sản phẩm của người bán): lấy trang lớn nhất BE cho phép. */
const MAX_PAGE_SIZE = 100;

/**
 * Service kết nối tới package be_service_product thông qua Gateway (:8080/api/v1/product)
 */
export const productService = {
  /**
   * Tìm kiếm & phân trang sản phẩm qua API:
   * GET /api/v1/product?page={page}&size={size}&keyword={keyword}&categoryId={categoryId}
   *
   * @param {{ keyword?: string, page?: number, size?: number, categoryId?: number|string }} search
   * @returns {Promise<{ total: number, page: number, pageSize: number, items: Array, hasTotal: boolean }>}
   */
  async getAllProducts(search = {}) {
    const page = search.page ?? 1;
    const size = search.size ?? 20;
    const keyword = (search.keyword ?? '').trim();

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('size', String(size));
    if (keyword) params.set('keyword', keyword);
    if (search.categoryId != null && search.categoryId !== 'ALL') {
      params.set('categoryId', String(search.categoryId));
    }

    const res = await gatewayFetch(`/api/v1/product?${params.toString()}`, {
      method: 'GET',
    });
    return normalizePageResponse(res, page, size);
  },

  /**
   * Lấy chi tiết 1 sản phẩm theo ID: GET /api/v1/product/{id}
   */
  async getProductById(id, { forceRefresh = false } = {}) {
    if (!forceRefresh && productDetailCache.has(id)) {
      gatewayFetch(`/api/v1/product/${id}`, { method: 'GET' })
        .then((fresh) => {
          if (fresh?.id != null) productDetailCache.set(fresh.id, fresh);
        })
        .catch(() => {});
      return productDetailCache.get(id);
    }

    const detail = await gatewayFetch(`/api/v1/product/${id}`, { method: 'GET' });
    if (detail?.id != null) {
      productDetailCache.set(detail.id, detail);
    }
    return detail;
  },

  // Danh mục (công khai, trả về trang): GET /api/v1/product/categories?page=1&size=100
  async getAllCategories() {
    const res = await gatewayFetch(`/api/v1/product/categories?page=1&size=${MAX_PAGE_SIZE}`, {
      method: 'GET',
    });
    return Array.isArray(res?.items) ? res.items : [];
  },

  // Danh mục có phân trang (bảng quản trị): GET /api/v1/product/categories?page=&size=
  async searchCategories({ page = 1, size = 20 } = {}) {
    const safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
    const res = await gatewayFetch(
      `/api/v1/product/categories?page=${page}&size=${safeSize}`,
      { method: 'GET' }
    );
    return normalizePageResponse(res, page, safeSize);
  },

  // Upload ảnh: POST /api/v1/product/images (201) → { id, imageUrl, contentType }
  async uploadImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    return gatewayFetch('/api/v1/product/images', {
      method: 'POST',
      body: formData,
    });
  },

  // Tên danh mục theo ngôn ngữ đang chọn: en → cateNameEn (chưa dịch thì dùng cateName).
  // Nhận cả mã ngôn ngữ ('en') lẫn locale ('en-US' từ useI18n().locale)
  getCategoryLabel(category, locale) {
    if (!category) return '';
    return isEnglish(locale) && category.cateNameEn ? category.cateNameEn : category.cateName;
  },

  // Mô tả danh mục theo ngôn ngữ: en → cateDesEn (chưa dịch thì dùng cateDes)
  getCategoryDescription(category, locale) {
    if (!category) return '';
    return (isEnglish(locale) && category.cateDesEn) || category.cateDes || '';
  },

  // Tạo URL hiển thị ảnh từ imageId; trả về null nếu chưa có ảnh
  getImageUrl(imageId, fallbackUrl = null) {
    if (fallbackUrl) return fallbackUrl;
    if (imageId == null || imageId === '') return null;
    return `/api/v1/product/images/${imageId}`;
  },

  /**
   * ID bộ ảnh của sản phẩm theo thứ tự hiển thị (ảnh đầu = ảnh đại diện).
   * BE trả `images: [{ id, imageUrl }]`; dữ liệu cũ chỉ có `proImg` → dùng làm ảnh duy nhất.
   */
  getProductImageIds(product) {
    if (!product) return [];
    const ids = Array.isArray(product.images)
      ? product.images.map((img) => (img && typeof img === 'object' ? img.id : img))
      : [];
    const clean = [...new Set(ids.filter((id) => id != null && id !== ''))];
    if (clean.length > 0) return clean;
    return product.proImg != null ? [product.proImg] : [];
  },

  /** URL bộ ảnh của sản phẩm theo thứ tự hiển thị (ảnh đầu = ảnh đại diện) để xem dạng carousel. */
  getProductImageUrls(product) {
    if (!product) return [];
    const list = Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : Array.isArray(product.proImgList)
      ? product.proImgList
      : [];
    const urls = list
      .map((item) =>
        item && typeof item === 'object'
          ? this.getImageUrl(item.id, item.imageUrl)
          : this.getImageUrl(item)
      )
      .filter(Boolean);
    if (urls.length > 0) return [...new Set(urls)];
    const single = this.getImageUrl(product.proImg, product.proImgUrl);
    return single ? [single] : [];
  },

  // Tạo danh mục mới (Chỉ ADMIN)
  async createCategory(categoryData) {
    return gatewayFetch('/api/v1/product/categories', {
      method: 'POST',
      body: JSON.stringify(categoryData),
    });
  },

  // Cập nhật danh mục (Chỉ ADMIN)
  async updateCategory(id, categoryData) {
    return gatewayFetch(`/api/v1/product/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(categoryData),
    });
  },

  // Xoá danh mục (Chỉ ADMIN)
  async deleteCategory(id) {
    return gatewayFetch(`/api/v1/product/categories/${id}`, {
      method: 'DELETE',
    });
  },

  /**
   * Sản phẩm do chính người bán đăng (phân trang ở server):
   * GET /api/v1/product/me?page=&size=&categoryId= → { items, total, page, pageSize, totalPages }
   */
  async getSellerProducts({ page = 1, size = 20, categoryId } = {}) {
    const safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
    const params = new URLSearchParams({ page: String(page), size: String(safeSize) });
    if (categoryId) params.set('categoryId', String(categoryId));
    const res = await gatewayFetch(`/api/v1/product/me?${params}`, {
      method: 'GET',
    });
    return normalizePageResponse(res, page, safeSize);
  },

  /**
   * Người bán tạo sản phẩm mới (bắt buộc categoryId):
   * POST /api/v1/product → 201 + ProductResponse
   */
  async createProduct(productData) {
    return gatewayFetch('/api/v1/product', {
      method: 'POST',
      body: JSON.stringify(productData),
    });
  },

  /**
   * Người bán cập nhật sản phẩm:
   * PUT /api/v1/product/{id}
   */
  async updateProduct(id, productData) {
    return gatewayFetch(`/api/v1/product/${id}`, {
      method: 'PUT',
      body: JSON.stringify(productData),
    });
  },

  /**
   * Người bán xoá sản phẩm:
   * DELETE /api/v1/product/{id}
   */
  async deleteProduct(id) {
    return gatewayFetch(`/api/v1/product/${id}`, {
      method: 'DELETE',
    });
  },

  /**
   * Kiểm tra tồn kho + giá hiện tại (không trừ kho), dùng để cập nhật giỏ khi giá đổi:
   * POST /api/v1/product/stock/check
   * @param {Array<{ productId: number, quantity: number }>} items
   * @returns {Promise<{ allAvailable: boolean, items: Array<{ productId, currentPrice, currentStock, isAvailable, reasonCode }> }>}
   */
  async checkStock(items) {
    return gatewayFetch('/api/v1/product/stock/check', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  },
};
