import { gatewayFetch } from '../api/gatewayClient';

// Cache nhẹ tại client cho chi tiết sản phẩm để mở popup mượt tức thì, không bị giật
const productDetailCache = new Map();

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
 * Chuẩn hoá dữ liệu trả về từ GET /api/v1/product (PageResponseDto<ProductDto>)
 * Cấu trúc PageResponseDto: { total, page, pageSize, items: ProductDto[] }
 */
function normalizePageResponse(res, fallbackPage = 1, fallbackSize = 20) {
  if (res && Array.isArray(res.items)) {
    cacheProducts(res.items);
    return {
      total: res.total ?? res.items.length,
      page: res.page ?? Math.max(0, fallbackPage - 1),
      pageSize: res.pageSize ?? fallbackSize,
      items: res.items,
      // true khi BE trả về tổng số bản ghi -> dùng để tính tổng số trang
      hasTotal: typeof res.total === 'number',
    };
  }
  if (Array.isArray(res)) {
    cacheProducts(res);
    return {
      total: res.length,
      page: Math.max(0, fallbackPage - 1),
      pageSize: fallbackSize,
      items: res,
      hasTotal: false,
    };
  }
  return {
    total: 0,
    page: 0,
    pageSize: fallbackSize,
    items: [],
    hasTotal: false,
  };
}

/**
 * Service kết nối tới package be_service_product thông qua Gateway (:8080/api/v1/product)
 */
export const productService = {
  /**
   * Tìm kiếm & phân trang sản phẩm qua API:
   * GET /api/v1/product?page={page}&size={size}&keyword={keyword}
   * Mapping với ProductController.getAllProducts(ProductSearch search) -> PageResponseDto<ProductDto>
   *
   * @param {{ keyword?: string, page?: number, size?: number }} search
   * @returns {Promise<{ total: number, page: number, pageSize: number, items: Array, hasTotal: boolean }>}
   */
  async getAllProducts(search = {}) {
    const page = search.page ?? 1;
    const size = search.size ?? 20;
    const keyword = (search.keyword ?? '').trim();

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('size', String(size));
    params.set('keyword', keyword);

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

  /**
   * Lấy danh sách sản phẩm theo danh mục: GET /api/v1/product/category/{categoryId}
   */
  async getProductsByCategoryId(categoryId) {
    const list = await gatewayFetch(`/api/v1/product/category/${categoryId}`, {
      method: 'GET',
    });
    cacheProducts(list);
    return Array.isArray(list) ? list : [];
  },

  // Lấy toàn bộ danh mục: GET /api/v1/product/categories
  async getAllCategories() {
    const list = await gatewayFetch('/api/v1/product/categories', { method: 'GET' });
    return Array.isArray(list) ? list : [];
  },

  // Upload ảnh (MultipartFile) lên BE và nhận về { id, imageUrl, contentType }
  async uploadImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    return gatewayFetch('/api/v1/product/images/upload', {
      method: 'POST',
      body: formData,
    });
  },

  // Tạo URL hiển thị ảnh từ imageId; trả về null nếu chưa có ảnh
  getImageUrl(imageId, fallbackUrl = null) {
    if (fallbackUrl) return fallbackUrl;
    if (imageId == null || imageId === '') return null;
    return `/api/v1/product/images/${imageId}`;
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
   * Lấy danh sách sản phẩm do chính người bán đăng:
   * GET /api/v1/product/seller
   */
  async getSellerProducts() {
    const list = await gatewayFetch('/api/v1/product/seller', {
      method: 'GET',
    });
    return Array.isArray(list) ? list : [];
  },

  /**
   * Người bán tạo sản phẩm mới:
   * POST /api/v1/product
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
};
