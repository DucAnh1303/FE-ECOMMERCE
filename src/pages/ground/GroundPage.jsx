import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../authLogin';
import { AppNavbar } from '../../components/AppNavbar';
import { CheckoutModal } from '../../components/CheckoutModal';
import { orderService } from '../../services/orderService';
import { productService } from '../../services/productService';

// So khớp từ khoá với tên hoặc mô tả sản phẩm (dùng khi lọc trong 1 danh mục)
function matchesKeyword(product, keyword) {
  const q = (keyword || '').trim().toLowerCase();
  if (!q) return true;
  return [product?.proName, product?.proDes].some((v) =>
    String(v || '').toLowerCase().includes(q)
  );
}

// Màn hình trang chủ hiển thị danh mục và danh sách sản phẩm
export function GroundPage({
  cart = [],
  onAddToCart,
  onClearCart,
  onNavigateLogin,
  onNavigateSeller,
  onNavigateCart,
  onNavigateCategoryManage,
}) {
  const {
    user,
    setUser,
    isAuthenticated,
    logout,
    pendingPurchase,
    setPendingPurchase,
    clearPendingPurchase,
    setAuthNotice,
  } = useAuth();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('ALL');

  // State cho ProductSearch (keyword, page, size) & PageResponseDto (total, page, pageSize, items)
  const [keywordInput, setKeywordInput] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [pageMeta, setPageMeta] = useState({
    total: 0,
    page: 0,
    pageSize: 20,
    hasTotal: false,
  });

  const [loadingProducts, setLoadingProducts] = useState(true);
  const [searchingApi, setSearchingApi] = useState(false);
  const [apiError, setApiError] = useState('');

  // Chi tiết sản phẩm đang chọn xem & index ảnh đang xem trong gallery
  const [detailProduct, setDetailProduct] = useState(null);
  const [activeDetailImgIdx, setActiveDetailImgIdx] = useState(0);
  const [syncingDetail, setSyncingDetail] = useState(false);

  // Modal xử lý đặt hàng (chỉ mở khi đã login)
  const [checkoutItems, setCheckoutItems] = useState(null);

  // Danh sách đơn hàng của user đã đăng nhập
  const [showMyOrders, setShowMyOrders] = useState(false);
  const [myOrders, setMyOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const searchInputRef = useRef(null);
  // Id của request gần nhất: bỏ qua response cũ về muộn để không ghi đè kết quả mới
  const latestRequestRef = useRef(0);

  const isAdmin =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'ADMIN' || r === 'ROLE_ADMIN');

  const isUser =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'USER' || r === 'ROLE_USER');

  const isSeller =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'SELLER_VENDOR' || r === 'ROLE_SELLER_VENDOR');

  // Chỉ tài khoản đã đăng nhập với vai trò USER hoặc ADMIN mới được phép thêm vào giỏ hàng
  const canUseCart = isAuthenticated && (isUser || isAdmin);

  // Khoá cuộn trang nền và bù độ rộng thanh cuộn để giao diện không bị giật/nhảy ngang khi mở popup
  const isAnyModalOpen = Boolean(detailProduct || showMyOrders || checkoutItems);

  useEffect(() => {
    if (!isAnyModalOpen) return;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDetailProduct(null);
        setShowMyOrders(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAnyModalOpen]);

  /**
   * Tải danh sách sản phẩm theo bộ lọc hiện tại:
   * - Tất cả danh mục: GET /api/v1/product?page={page}&size={size}&keyword={keyword}
   *   (ProductController.getAllProducts(ProductSearch search) -> PageResponseDto<ProductDto>)
   * - Theo danh mục: GET /api/v1/product/category/{categoryId}, lọc tiếp theo từ khoá tại client
   */
  const loadProducts = useCallback(
    async ({ kw = '', pg = 1, sz = 20, categoryId = 'ALL', showSkeleton = false }) => {
      const requestId = ++latestRequestRef.current;
      if (showSkeleton) {
        setLoadingProducts(true);
      } else {
        setSearchingApi(true);
      }
      setApiError('');

      try {
        if (categoryId === 'ALL') {
          const pageRes = await productService.getAllProducts({
            keyword: kw,
            page: pg,
            size: sz,
          });
          if (requestId !== latestRequestRef.current) return;
          setProducts(pageRes.items);
          setPageMeta({
            total: pageRes.total,
            page: pageRes.page,
            pageSize: pageRes.pageSize,
            hasTotal: pageRes.hasTotal,
          });
        } else {
          const catProds = await productService.getProductsByCategoryId(categoryId);
          if (requestId !== latestRequestRef.current) return;
          const filtered = catProds.filter((p) => matchesKeyword(p, kw));
          setProducts(filtered);
          setPageMeta({
            total: filtered.length,
            page: 0,
            pageSize: filtered.length || sz,
            hasTotal: true,
          });
        }
      } catch (err) {
        if (requestId !== latestRequestRef.current) return;
        setApiError(
          err?.message ||
          'Không thể tải danh sách sản phẩm (/api/v1/product). Vui lòng thử lại.'
        );
      } finally {
        if (requestId === latestRequestRef.current) {
          setLoadingProducts(false);
          setSearchingApi(false);
        }
      }
    },
    []
  );

  // Tải danh mục & trang sản phẩm đầu tiên khi vào Ground
  useEffect(() => {
    loadProducts({ kw: '', pg: 1, sz: 20, categoryId: 'ALL', showSkeleton: true });
    productService
      .getAllCategories()
      .then((cats) => setCategories(Array.isArray(cats) ? cats : []))
      .catch(() => setCategories([]));
  }, [loadProducts]);

  // Tải lại đúng bộ lọc đang xem (sau khi đặt hàng, bấm "Thử tải lại"...)
  const reloadCurrentProducts = (showSkeleton = false) =>
    loadProducts({
      kw: appliedKeyword,
      pg: page,
      sz: size,
      categoryId: selectedCategoryId,
      showSkeleton,
    });

  // Áp dụng từ khoá (giữ nguyên danh mục đang chọn) và quay về trang 1
  const applySearch = (rawKeyword) => {
    const kw = rawKeyword.trim();
    setAppliedKeyword(kw);
    setPage(1);
    loadProducts({ kw, pg: 1, sz: size, categoryId: selectedCategoryId });
  };

  // Chỉ thực hiện tìm kiếm qua API khi nhấn Enter hoặc bấm nút "Tìm kiếm"
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!canSubmitSearch) return;
    applySearch(keywordInput);
  };

  const handleClearSearch = () => {
    setKeywordInput('');
    searchInputRef.current?.focus();
    if (appliedKeyword) applySearch('');
  };

  // Xoá toàn bộ bộ lọc: từ khoá, danh mục, trang
  const handleResetFilters = () => {
    setKeywordInput('');
    setAppliedKeyword('');
    setSelectedCategoryId('ALL');
    setPage(1);
    loadProducts({ kw: '', pg: 1, sz: size, categoryId: 'ALL' });
  };

  // Đổi trang hoặc kích thước trang (PageRequestDto: page, size)
  const handleChangePage = (nextPage) => {
    if (nextPage < 1) return;
    setPage(nextPage);
    loadProducts({ kw: appliedKeyword, pg: nextPage, sz: size, categoryId: 'ALL' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeSize = (nextSize) => {
    setSize(nextSize);
    setPage(1);
    loadProducts({ kw: appliedKeyword, pg: 1, sz: nextSize, categoryId: 'ALL' });
  };

  // Lọc theo danh mục, vẫn giữ từ khoá đang tìm
  const handleSelectCategory = (categoryId) => {
    setSelectedCategoryId(categoryId);
    setPage(1);
    loadProducts({
      kw: appliedKeyword,
      pg: 1,
      sz: size,
      categoryId,
      showSkeleton: true,
    });
  };

  const trimmedKeywordInput = keywordInput.trim();
  // Cho phép submit khi có từ khoá mới, hoặc submit ô trống để bỏ tìm kiếm đang áp dụng
  const canSubmitSearch =
    !searchingApi && (trimmedKeywordInput !== '' || appliedKeyword !== '');
  const isFiltering = appliedKeyword !== '' || selectedCategoryId !== 'ALL';
  const totalPages =
    pageMeta.hasTotal && size > 0 ? Math.max(1, Math.ceil(pageMeta.total / size)) : null;
  const hasNextPage =
    products.length >= size && (!pageMeta.hasTotal || page * size < pageMeta.total);
  const resultCount = pageMeta.hasTotal ? pageMeta.total : products.length;

  // Tự động tiếp tục tiến trình mua hàng sau khi user vừa login từ authLogin quay về Ground
  useEffect(() => {
    if (isAuthenticated && pendingPurchase?.items?.length > 0) {
      setCheckoutItems(pendingPurchase.items);
      clearPendingPurchase();
    }
  }, [isAuthenticated, pendingPurchase, clearPendingPurchase]);

  // Xem chi tiết 1 sản phẩm qua GET /api/v1/product/{id} (mượt, không nhảy layout)
  const handleOpenProductDetail = async (product) => {
    setDetailProduct(product);
    setSyncingDetail(true);
    try {
      const freshDetail = await productService.getProductById(product.id, {
        forceRefresh: true,
      });
      if (freshDetail) {
        setDetailProduct((prev) => {
          if (!prev || prev.id !== freshDetail.id) return prev;
          const hasChanged =
            prev.proStock !== freshDetail.proStock ||
            prev.proPrice !== freshDetail.proPrice ||
            prev.proName !== freshDetail.proName ||
            prev.proDes !== freshDetail.proDes ||
            prev.proImg !== freshDetail.proImg;
          return hasChanged ? freshDetail : prev;
        });
      }
    } catch {
      // Giữ thông tin hiện có nếu gọi chi tiết lỗi
    } finally {
      setSyncingDetail(false);
    }
  };

  // Thêm vào giỏ hàng: Bắt buộc đăng nhập & chỉ USER hoặc ADMIN mới được phép thêm giỏ hàng
  const handleAddToCart = (product, qty = 1) => {
    if (!isAuthenticated) {
      setDetailProduct(null);
      onNavigateLogin();
      return;
    }
    if (!canUseCart) {
      alert('Chỉ tài khoản có vai trò USER hoặc ADMIN mới được phép thêm vào giỏ hàng.');
      return;
    }
    if (onAddToCart) {
      onAddToCart(product, qty);
    }
  };

  /**
   * HÀM KIỂM TRA BẮT BUỘC LOGIN KHI MUA HÀNG:
   * - Nếu chưa đăng nhập (!isAuthenticated): Lưu sản phẩm vào pendingPurchase và chuyển sang trang authLogin
   * - Nếu đã đăng nhập: Mở ngay tiến trình Checkout & Đặt hàng qua Gateway :8080
   */
  const handleInitiatePurchase = (itemsToBuy, source = 'buy_now') => {
    if (!itemsToBuy || itemsToBuy.length === 0) return;

    if (isSeller) {
      alert('Tài khoản Người bán hàng (SELLER_VENDOR) không có quyền đặt mua hàng.');
      return;
    }

    if (!isAuthenticated) {
      setPendingPurchase({
        items: itemsToBuy,
        source,
      });
      setDetailProduct(null);
      onNavigateLogin();
      return;
    }

    setDetailProduct(null);
    setCheckoutItems(itemsToBuy);
  };

  const handleBuyNowProduct = (product) => {
    const item = {
      productId: product.id,
      productName: product.proName,
      unitPrice: product.proPrice,
      quantity: 1,
      proStock: product.proStock,
    };
    handleInitiatePurchase([item], 'buy_now');
  };

  const handleOpenMyOrders = async () => {
    if (!isAuthenticated) {
      onNavigateLogin();
      return;
    }
    setShowMyOrders(true);
    setLoadingOrders(true);
    try {
      const list = await orderService.getMyOrders();
      setMyOrders(Array.isArray(list) ? list : []);
    } catch {
      setMyOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  const formatPrice = (price, currency = 'VND') => {
    try {
      return new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: currency || 'VND',
      }).format(price || 0);
    } catch {
      return `${Number(price || 0).toLocaleString('vi-VN')} ${currency || 'VND'}`;
    }
  };

  // Lấy danh sách ảnh của sản phẩm (hỗ trợ cả ảnh đơn hiện tại và list nhiều mẫu ảnh sau này)
  const getProductGalleryImages = (prod) => {
    if (!prod) return [];
    if (Array.isArray(prod.proImgList) && prod.proImgList.length > 0) {
      return prod.proImgList
        .map((item) =>
          typeof item === 'object'
            ? productService.getImageUrl(item?.id, item?.imageUrl)
            : productService.getImageUrl(item)
        )
        .filter(Boolean);
    }
    const single = productService.getImageUrl(prod.proImg, prod.proImgUrl);
    return single ? [single] : [];
  };

  // Lấy object danh mục từ list categories theo categoryId
  const getCategoryById = (categoryId) =>
    categories.find((c) => String(c.id) === String(categoryId)) || null;

  const getCategoryName = (categoryId) => {
    const found = getCategoryById(categoryId);
    return found ? found.cateName : `Danh mục #${categoryId}`;
  };

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="ground-container">
      <AppNavbar
        currentPage="ground"
        cartCount={cartCount}
        onNavigateLogin={onNavigateLogin}
        onNavigateCart={onNavigateCart}
        onNavigateSeller={onNavigateSeller}
        onNavigateCategoryManage={onNavigateCategoryManage}
        onOpenMyOrders={handleOpenMyOrders}
      >
        {/* Thanh tìm kiếm sản phẩm hiển thị trên GroundPage */}
        <form className="navbar-search" role="search" onSubmit={handleSearchSubmit}>
          <div className="search-input-container">
            <span className="search-icon" aria-hidden="true">🔍</span>
            <input
              ref={searchInputRef}
              type="search"
              enterKeyHint="search"
              aria-label="Tìm kiếm sản phẩm"
              placeholder="Tìm theo tên hoặc mô tả sản phẩm..."
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && keywordInput) {
                  e.preventDefault();
                  handleClearSearch();
                }
              }}
            />
            {keywordInput && (
              <button
                type="button"
                className="btn-clear-search"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleClearSearch}
                tabIndex={-1}
                title="Xoá từ khoá"
                aria-label="Xoá từ khoá"
              >
                ✕
              </button>
            )}
            <button
              type="submit"
              className={`btn-search-submit ${canSubmitSearch ? 'has-text' : 'is-empty'} ${
                searchingApi ? 'is-acting' : ''
              }`}
              disabled={!canSubmitSearch}
            >
              {searchingApi ? 'Đang tìm...' : 'Tìm kiếm'}
            </button>
          </div>
        </form>
      </AppNavbar>

      {/* Banner trạng thái xác thực & hướng dẫn luồng hoạt động */}
      <section className="ground-hero">

        {/* Thanh lọc danh mục lấy từ /api/v1/product/categories kèm ảnh danh mục */}
        <div className="category-bar">
          <button
            type="button"
            className={`category-chip ${selectedCategoryId === 'ALL' ? 'active' : ''}`}
            onClick={() => handleSelectCategory('ALL')}
          >
            Tất cả sản phẩm
          </button>
          {categories.map((cat) => {
            const cateImgUrl = productService.getImageUrl(cat.cateImg, cat.cateImgUrl);
            return (
              <button
                key={cat.id}
                type="button"
                className={`category-chip ${selectedCategoryId === cat.id ? 'active' : ''}`}
                onClick={() => handleSelectCategory(cat.id)}
                title={cat.cateDes || cat.cateName}
              >
                {cateImgUrl ? (
                  <img
                    src={cateImgUrl}
                    alt={cat.cateName}
                    className="category-chip-img"
                  />
                ) : (
                  <span className="category-chip-img-empty" />
                )}
                <span>{cat.cateName}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Nội dung chính: Danh sách sản phẩm */}
      <main className="ground-main">
        {apiError && (
          <div className="api-error-banner">
            <div>
              <strong>⚠️ Lỗi kết nối API qua Gateway :8080</strong>
              <p>{apiError}</p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => reloadCurrentProducts(true)}
            >
              🔄 Thử tải lại
            </button>
          </div>
        )}

        {/* Tóm tắt kết quả tìm kiếm / bộ lọc đang áp dụng */}
        {isFiltering && !loadingProducts && (
          <div className="search-summary" aria-live="polite">
            <span>
              {appliedKeyword ? (
                <>
                  Kết quả tìm kiếm cho <strong>“{appliedKeyword}”</strong>
                  {selectedCategoryId !== 'ALL' && (
                    <>
                      {' '}trong danh mục <strong>{getCategoryName(selectedCategoryId)}</strong>
                    </>
                  )}
                </>
              ) : (
                <>
                  Danh mục <strong>{getCategoryName(selectedCategoryId)}</strong>
                </>
              )}
              <span className="search-summary-count"> · {resultCount} sản phẩm</span>
            </span>
            <button type="button" className="btn-link" onClick={handleResetFilters}>
              Xoá bộ lọc
            </button>
          </div>
        )}

        {loadingProducts ? (
          <div className="loading-grid">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div key={n} className="product-skeleton" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="empty-state">
            <h3>Không tìm thấy sản phẩm nào</h3>
            <p>
              {appliedKeyword ? (
                <>
                  Không có sản phẩm nào khớp với từ khoá <code>{appliedKeyword}</code>
                  {selectedCategoryId !== 'ALL' && (
                    <> trong danh mục <strong>{getCategoryName(selectedCategoryId)}</strong></>
                  )}
                  {selectedCategoryId === 'ALL' && page > 1 && <> ở trang {page}</>}. Hãy thử
                  từ khoá khác.
                </>
              ) : selectedCategoryId !== 'ALL' ? (
                'Danh mục này hiện chưa có sản phẩm.'
              ) : page > 1 ? (
                `Trang ${page} không có sản phẩm.`
              ) : (
                'Hiện chưa có sản phẩm nào.'
              )}
            </p>
            {(isFiltering || page > 1) && (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleResetFilters}
              >
                Xem tất cả sản phẩm
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              className={`product-grid ${searchingApi ? 'is-refreshing' : ''}`}
              aria-busy={searchingApi}
            >
              {products.map((product) => {
                const outOfStock = product.proStock <= 0;
                const imgUrl = productService.getImageUrl(product.proImg, product.proImgUrl);
                const categoryObj = getCategoryById(product.categoryId);
                const cateImgUrl = categoryObj
                  ? productService.getImageUrl(categoryObj.cateImg, categoryObj.cateImgUrl)
                  : null;

                return (
                  <article key={product.id} className="product-card">
                    <div
                      className="product-thumb"
                      onClick={() => handleOpenProductDetail(product)}
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={product.proName}
                          className="product-thumb-img"
                        />
                      ) : (
                        <div className="empty-img-placeholder" />
                      )}
                      <span
                        className={`stock-badge ${outOfStock ? 'stock-out' : 'stock-ok'
                          }`}
                      >
                        {outOfStock ? 'Hết hàng' : `Tồn kho: ${product.proStock}`}
                      </span>
                    </div>

                    <div className="product-body">
                      <div className="product-category-label">
                        {cateImgUrl && (
                          <img
                            src={cateImgUrl}
                            alt={getCategoryName(product.categoryId)}
                            className="product-cat-mini-img"
                          />
                        )}
                        <span>{getCategoryName(product.categoryId)}</span>
                      </div>
                      <h3
                        className="product-title"
                        onClick={() => handleOpenProductDetail(product)}
                      >
                        {product.proName}
                      </h3>
                      <p className="product-desc">{product.proDes}</p>

                      <div className="product-price-row">
                        <span className="product-price">
                          {formatPrice(product.proPrice, product.currency)}
                        </span>
                        <button
                          type="button"
                          className="btn-link"
                          onClick={() => handleOpenProductDetail(product)}
                        >
                          Chi tiết
                        </button>
                      </div>

                      <div className="product-card-actions">
                        <button
                          type="button"
                          className="btn-outline"
                          disabled={outOfStock || (isAuthenticated && !canUseCart)}
                          title={
                            isAuthenticated && !canUseCart
                              ? 'Chỉ tài khoản USER và ADMIN mới được phép thêm vào giỏ hàng'
                              : ''
                          }
                          onClick={() => handleAddToCart(product, 1)}
                        >
                          {isAuthenticated ? '+ Giỏ hàng' : '🔒 + Giỏ hàng'}
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={outOfStock}
                          onClick={() => handleBuyNowProduct(product)}
                        >
                          {isAuthenticated ? 'Mua ngay →' : '🔒 Mua ngay'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {/* Thanh phân trang luôn ghim ở cuối chiều cao màn hình */}
        {selectedCategoryId === 'ALL' && !loadingProducts && (
          <div className="pagination-bar">
            <div className="pagination-info">
              Hiển thị <strong>{products.length}</strong>
              {pageMeta.hasTotal && (
                <>
                  {' '}/ <strong>{pageMeta.total}</strong>
                </>
              )}{' '}
              sản phẩm
              {appliedKeyword && <> cho “{appliedKeyword}”</>} (Trang <strong>{page}</strong>
              {totalPages && <> / {totalPages}</>})
            </div>

            <div className="pagination-controls">
              <label className="size-selector">
                <span>Số SP / trang:</span>
                <select
                  value={size}
                  disabled={searchingApi}
                  onChange={(e) => handleChangeSize(Number(e.target.value))}
                >
                  <option value={8}>8</option>
                  <option value={12}>12</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </label>

              <button
                type="button"
                className="btn-secondary"
                disabled={page <= 1 || searchingApi}
                onClick={() => handleChangePage(page - 1)}
              >
                ← Trang trước
              </button>
              <span className="page-indicator">
                Trang {page}
                {totalPages && ` / ${totalPages}`}
              </span>
              <button
                type="button"
                className="btn-secondary"
                disabled={!hasNextPage || searchingApi}
                onClick={() => handleChangePage(page + 1)}
              >
                Trang sau →
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Modal Xem chi tiết sản phẩm (GET /api/v1/product/{id}) */}
      {detailProduct && (() => {
        const galleryImages = getProductGalleryImages(detailProduct);
        const safeIdx = Math.min(activeDetailImgIdx, Math.max(0, galleryImages.length - 1));
        const activeImgUrl = galleryImages[safeIdx] || null;

        return (
        <div
          className="modal-backdrop"
          onClick={() => {
            setDetailProduct(null);
            setActiveDetailImgIdx(0);
          }}
        >
          <div
            className="modal-panel modal-detail-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <div className="detail-header-meta">
                  <span className="text-muted">Chi tiết sản phẩm</span>
                  <span
                    className={`sync-pill ${syncingDetail ? 'sync-active' : 'sync-done'
                      }`}
                  >
                    {syncingDetail ? '⟳ Đang đồng bộ' : '✓ Dữ liệu mới nhất'}
                  </span>
                </div>
                <h3>{detailProduct.proName}</h3>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => {
                  setDetailProduct(null);
                  setActiveDetailImgIdx(0);
                }}
              >
                ✕
              </button>
            </div>

            {/* Khu vực gallery ảnh sản phẩm to rõ nét, hỗ trợ lướt nhiều mẫu ảnh */}
            <div className="detail-gallery-section">
              <div className="detail-gallery-stage">
                {activeImgUrl ? (
                  <img
                    src={activeImgUrl}
                    alt={detailProduct.proName}
                    className="detail-gallery-main-img"
                  />
                ) : (
                  <div className="empty-img-placeholder" />
                )}

                {galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="gallery-nav-btn gallery-prev"
                      onClick={() =>
                        setActiveDetailImgIdx(
                          (prev) => (prev - 1 + galleryImages.length) % galleryImages.length
                        )
                      }
                      aria-label="Ảnh trước"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className="gallery-nav-btn gallery-next"
                      onClick={() =>
                        setActiveDetailImgIdx((prev) => (prev + 1) % galleryImages.length)
                      }
                      aria-label="Ảnh sau"
                    >
                      ›
                    </button>
                  </>
                )}
              </div>

              {galleryImages.length > 0 && (
                <div className="detail-gallery-thumbs">
                  {galleryImages.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      className={`detail-gallery-thumb ${idx === safeIdx ? 'active' : ''}`}
                      onClick={() => setActiveDetailImgIdx(idx)}
                    >
                      <img src={url} alt={`${detailProduct.proName} #${idx + 1}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="detail-hero-box">
              <div className="detail-hero-info">
                <div className="detail-price-big">
                  {formatPrice(detailProduct.proPrice, detailProduct.currency)}
                </div>
                <div className="detail-badges">
                  <span
                    className={`stock-badge-inline ${detailProduct.proStock <= 0 ? 'stock-out' : 'stock-ok'
                      }`}
                  >
                    {detailProduct.proStock <= 0
                      ? 'Hết hàng'
                      : `Còn ${detailProduct.proStock} sản phẩm`}
                  </span>
                  <span className="category-badge-inline">
                    {getCategoryName(detailProduct.categoryId)}
                  </span>
                </div>
              </div>
            </div>

            <div className="product-detail-table">
              <div>
                <span>Tên sản phẩm:</span>
                <strong>{detailProduct.proName}</strong>
              </div>
              <div>
                <span>Danh mục:</span>
                <strong>{getCategoryName(detailProduct.categoryId)}</strong>
              </div>
              <div className="detail-desc-row">
                <span>Mô tả:</span>
                <p>{detailProduct.proDes || 'Chưa có mô tả chi tiết.'}</p>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-outline"
                disabled={detailProduct.proStock <= 0 || (isAuthenticated && !canUseCart)}
                title={
                  isAuthenticated && !canUseCart
                    ? 'Chỉ tài khoản USER và ADMIN mới được phép thêm vào giỏ hàng'
                    : ''
                }
                onClick={() => {
                  handleAddToCart(detailProduct, 1);
                  setDetailProduct(null);
                }}
              >
                {isAuthenticated
                  ? '+ Thêm vào giỏ hàng'
                  : '🔒 Đăng nhập để thêm giỏ'}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={detailProduct.proStock <= 0}
                onClick={() => handleBuyNowProduct(detailProduct)}
              >
                {isAuthenticated
                  ? 'Tiến hành Mua ngay →'
                  : '🔒 Đăng nhập để Mua ngay →'}
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Modal Lịch sử đơn hàng của tôi (GET /api/v1/order/my-orders) */}
      {showMyOrders && (
        <div className="modal-backdrop" onClick={() => setShowMyOrders(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="text-muted">
                  <code>GET /api/v1/order/my-orders</code>
                </span>
                <h3>📦 Đơn hàng của {user?.userName}</h3>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => setShowMyOrders(false)}
              >
                ✕
              </button>
            </div>

            {loadingOrders ? (
              <div className="empty-state">Đang tải danh sách đơn hàng...</div>
            ) : myOrders.length === 0 ? (
              <div className="empty-state">Bạn chưa có đơn hàng nào.</div>
            ) : (
              <div className="orders-list">
                {myOrders.map((ord) => (
                  <div key={ord.orderId} className="order-status-card">
                    <div className="order-status-header">
                      <strong>Đơn hàng #{ord.orderId}</strong>
                      <span className={`status-pill status-${ord.status}`}>
                        {ord.status}
                      </span>
                    </div>
                    <p className="order-status-msg">{ord.statusMessage}</p>
                    <div className="text-muted">
                      Tổng tiền: <strong>{formatPrice(ord.totalAmount)}</strong> • Địa
                      chỉ: {ord.shippingAddress}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Tiến trình Mua hàng / Đặt hàng (Chỉ hiển thị khi đã đăng nhập) */}
      {checkoutItems && isAuthenticated && (
        <CheckoutModal
          items={checkoutItems}
          onClose={() => {
            setCheckoutItems(null);
            reloadCurrentProducts();
          }}
          onOrderSuccess={() => {
            if (onClearCart) onClearCart();
            reloadCurrentProducts();
          }}
        />
      )}
    </div>
  );
}
