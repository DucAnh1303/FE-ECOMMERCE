import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../authLogin';
import { AppNavbar } from '../../components/AppNavbar';
import { CheckoutModal } from '../../components/CheckoutModal';
import { OrderCountdown } from '../../components/OrderCountdown';
import { orderService } from '../../services/orderService';
import { productService } from '../../services/productService';
import {
  HOLDING_STATUSES,
  describeFailReason,
  formatMoney,
  orderStatusLabel,
} from '../../services/orderStatus';
import { Pagination } from '../../components/Pagination';
import { Presence } from '../../components/Presence';
import { ProductImageCarousel } from '../../components/ProductImageCarousel';
import { useI18n } from '../../i18n';

// Số sản phẩm mỗi trang (mặc định + các lựa chọn) và số đơn hàng mỗi trang
const PRODUCT_PAGE_SIZE = 20;
const PRODUCT_PAGE_SIZE_OPTIONS = [12, 20, 40];
const ORDER_PAGE_SIZE = 10;

/**
 * Đọc bộ lọc từ URL (?q=&category=&page=&size=) để F5 / đổi ngôn ngữ (reload) vẫn giữ
 * đúng trang, từ khoá và danh mục đang xem.
 */
function readGroundQuery() {
  const params = new URLSearchParams(window.location.search);
  const toPositiveInt = (value, fallback) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const size = toPositiveInt(params.get('size'), PRODUCT_PAGE_SIZE);
  return {
    keyword: (params.get('q') || '').trim(),
    categoryId: params.get('category') || 'ALL',
    page: toPositiveInt(params.get('page'), 1),
    size: PRODUCT_PAGE_SIZE_OPTIONS.includes(size) ? size : PRODUCT_PAGE_SIZE,
  };
}

function writeGroundQuery({ keyword, categoryId, page, size }) {
  const params = new URLSearchParams(window.location.search);
  const setOrDelete = (key, value, isDefault) => {
    if (isDefault) params.delete(key);
    else params.set(key, String(value));
  };
  setOrDelete('q', keyword, !keyword);
  setOrDelete('category', categoryId, categoryId === 'ALL');
  setOrDelete('page', page, page <= 1);
  setOrDelete('size', size, size === PRODUCT_PAGE_SIZE);
  const search = params.toString();
  const url = `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`;
  window.history.replaceState(window.history.state, '', url);
}

function ProductSkeletonCard() {
  return (
    <div className="product-skeleton-card" aria-hidden="true">
      <div className="skeleton skeleton-img" />
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line short" />
    </div>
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
  const { t, locale } = useI18n();

  // Bộ lọc ban đầu lấy từ URL (giữ trạng thái sau khi reload)
  const [initialQuery] = useState(readGroundQuery);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialQuery.categoryId);

  // Tìm kiếm + phân trang ở server: page bắt đầu từ 1, total = tổng số sản phẩm khớp bộ lọc (BE)
  const [keywordInput, setKeywordInput] = useState(initialQuery.keyword);
  const [appliedKeyword, setAppliedKeyword] = useState(initialQuery.keyword);
  const [page, setPage] = useState(initialQuery.page);
  const [pageSize, setPageSize] = useState(initialQuery.size);
  const [total, setTotal] = useState(0);

  const [loadingProducts, setLoadingProducts] = useState(true);
  const [searchingApi, setSearchingApi] = useState(false);
  const [apiError, setApiError] = useState('');

  // Chi tiết sản phẩm đang chọn xem & index ảnh đang xem trong gallery
  const [detailProduct, setDetailProduct] = useState(null);
  const [syncingDetail, setSyncingDetail] = useState(false);

  // Modal xử lý đặt hàng (chỉ mở khi đã login)
  const [checkoutItems, setCheckoutItems] = useState(null);

  // Danh sách đơn hàng của user đã đăng nhập
  const [showMyOrders, setShowMyOrders] = useState(false);
  const [myOrders, setMyOrders] = useState([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState('');

  const searchInputRef = useRef(null);
  const productListTopRef = useRef(null);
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
   * Tải 1 trang sản phẩm: GET /api/v1/product?page=&size=&keyword=&categoryId= (lọc ở server).
   * Thành công thì ghi bộ lọc lên URL để reload (F5, đổi ngôn ngữ) mở lại đúng trang.
   */
  const loadProducts = useCallback(
    async ({ kw = '', pg = 1, sz = PRODUCT_PAGE_SIZE, categoryId = 'ALL', showSkeleton = false }) => {
      const requestId = ++latestRequestRef.current;
      if (showSkeleton) {
        setLoadingProducts(true);
      } else {
        setSearchingApi(true);
      }
      setApiError('');

      try {
        const pageRes = await productService.getAllProducts({
          keyword: kw,
          page: pg,
          size: sz,
          categoryId,
        });
        if (requestId !== latestRequestRef.current) return;

        // Trang yêu cầu vượt quá số trang hiện có (VD: URL cũ, dữ liệu bị xoá) → về trang cuối
        const lastPage = Math.max(1, Math.ceil((pageRes.total || 0) / Math.max(1, sz)));
        if (pg > lastPage && pageRes.items.length === 0 && pageRes.total > 0) {
          loadProducts({ kw, pg: lastPage, sz, categoryId, showSkeleton });
          return;
        }

        setProducts(pageRes.items);
        setPage(pg);
        setPageSize(sz);
        setTotal(pageRes.total);
        writeGroundQuery({ keyword: kw, categoryId, page: pg, size: sz });
      } catch (err) {
        if (requestId !== latestRequestRef.current) return;
        setApiError(err?.message || t('ground.loadFailed'));
      } finally {
        if (requestId === latestRequestRef.current) {
          setLoadingProducts(false);
          setSearchingApi(false);
        }
      }
    },
    [t]
  );

  // Tải danh mục & trang sản phẩm theo bộ lọc trên URL khi vào Ground
  useEffect(() => {
    loadProducts({
      kw: initialQuery.keyword,
      pg: initialQuery.page,
      sz: initialQuery.size,
      categoryId: initialQuery.categoryId,
      showSkeleton: true,
    });
    productService
      .getAllCategories()
      .then((cats) => setCategories(Array.isArray(cats) ? cats : []))
      .catch(() => setCategories([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Tải lại đúng trang đang xem (sau khi đặt hàng, bấm "Thử tải lại"...)
  const reloadCurrentProducts = (showSkeleton = false) =>
    loadProducts({
      kw: appliedKeyword,
      pg: page,
      sz: pageSize,
      categoryId: selectedCategoryId,
      showSkeleton,
    });

  // Chuyển trang: tải trang mới rồi cuộn lên đầu danh sách sản phẩm
  const handleChangePage = (nextPage) => {
    loadProducts({ kw: appliedKeyword, pg: nextPage, sz: pageSize, categoryId: selectedCategoryId });
    productListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleChangePageSize = (nextSize) => {
    loadProducts({ kw: appliedKeyword, pg: 1, sz: nextSize, categoryId: selectedCategoryId });
  };

  // Áp dụng từ khoá (giữ nguyên danh mục đang chọn) và tải lại từ đầu
  const applySearch = (rawKeyword) => {
    const kw = rawKeyword.trim();
    setAppliedKeyword(kw);
    loadProducts({ kw, pg: 1, sz: pageSize, categoryId: selectedCategoryId });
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

  // Xoá toàn bộ bộ lọc: từ khoá, danh mục
  const handleResetFilters = () => {
    setKeywordInput('');
    setAppliedKeyword('');
    setSelectedCategoryId('ALL');
    loadProducts({ kw: '', pg: 1, sz: pageSize, categoryId: 'ALL' });
  };

  // Lọc theo danh mục, vẫn giữ từ khoá đang tìm
  const handleSelectCategory = (categoryId) => {
    setSelectedCategoryId(categoryId);
    loadProducts({ kw: appliedKeyword, pg: 1, sz: pageSize, categoryId, showSkeleton: true });
  };

  const trimmedKeywordInput = keywordInput.trim();
  // Cho phép submit khi có từ khoá mới, hoặc submit ô trống để bỏ tìm kiếm đang áp dụng
  const canSubmitSearch =
    !searchingApi && (trimmedKeywordInput !== '' || appliedKeyword !== '');
  const isFiltering = appliedKeyword !== '' || selectedCategoryId !== 'ALL';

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
            prev.proImg !== freshDetail.proImg ||
            productService.getProductImageIds(prev).join(',') !==
              productService.getProductImageIds(freshDetail).join(',');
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
      alert(t('nav.cartNotAllowed'));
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
      alert(t('ground.sellerCannotBuy'));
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

  // Đơn hàng của tôi: GET /api/v1/order/me (phân trang ở server)
  const loadMyOrders = useCallback(async (pg = 1) => {
    setLoadingOrders(true);
    setOrdersError('');
    try {
      const res = await orderService.getMyOrders({ page: pg, size: ORDER_PAGE_SIZE });
      setMyOrders(res.items);
      setOrdersTotal(res.total);
      setOrdersPage(pg);
    } catch (err) {
      setMyOrders([]);
      setOrdersError(err?.message || t('order.myOrdersLoadFailed'));
    } finally {
      setLoadingOrders(false);
    }
  }, [t]);

  const handleOpenMyOrders = () => {
    if (!isAuthenticated) {
      onNavigateLogin();
      return;
    }
    setShowMyOrders(true);
    loadMyOrders(1);
  };

  const formatPrice = (price, currency = 'VND') => formatMoney(price, locale, currency);

  // Lấy object danh mục từ list categories theo categoryId
  const getCategoryById = (categoryId) =>
    categories.find((c) => String(c.id) === String(categoryId)) || null;

  const getCategoryName = (categoryId) => {
    const found = getCategoryById(categoryId);
    return found ? productService.getCategoryLabel(found, locale) : t('ground.categoryFallback', { id: categoryId });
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
              aria-label={t('ground.searchLabel')}
              placeholder={t('ground.searchPlaceholder')}
              title={t('ground.searchHint')}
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
                title={t('ground.clearKeyword')}
                aria-label={t('ground.clearKeyword')}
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
              {searchingApi ? t('ground.searching') : t('common.search')}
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
            className={`category-chip category-chip-all ${selectedCategoryId === 'ALL' ? 'active' : ''}`}
            onClick={() => handleSelectCategory('ALL')}
          >
            {t('ground.allProducts')}
          </button>
          {categories.map((cat) => {
            const cateImgUrl = productService.getImageUrl(cat.cateImg, cat.cateImgUrl);
            return (
              <button
                key={cat.id}
                type="button"
                className={`category-chip ${String(selectedCategoryId) === String(cat.id) ? 'active' : ''}`}
                onClick={() => handleSelectCategory(cat.id)}
                title={productService.getCategoryDescription(cat, locale) || productService.getCategoryLabel(cat, locale)}
              >
                {cateImgUrl ? (
                  <img
                    src={cateImgUrl}
                    alt={productService.getCategoryLabel(cat, locale)}
                    className="category-chip-img"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <span className="category-chip-img-empty" />
                )}
                <span>{productService.getCategoryLabel(cat, locale)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Nội dung chính: Danh sách sản phẩm */}
      <main className="ground-main" ref={productListTopRef}>
        {apiError && (
          <div className="api-error-banner">
            <div>
              <strong>{t('ground.loadErrorTitle')}</strong>
              <p>{apiError}</p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => reloadCurrentProducts(true)}
            >
              {t('ground.retry')}
            </button>
          </div>
        )}

        {/* Tóm tắt kết quả tìm kiếm / bộ lọc đang áp dụng */}
        {isFiltering && !loadingProducts && (
          <div className="search-summary" aria-live="polite">
            <span>
              {appliedKeyword ? (
                <>
                  {t('ground.resultsFor')} <strong>“{appliedKeyword}”</strong>
                  {selectedCategoryId !== 'ALL' && (
                    <>
                      {' '}{t('ground.inCategory')} <strong>{getCategoryName(selectedCategoryId)}</strong>
                    </>
                  )}
                </>
              ) : (
                <>
                  {t('ground.category')} <strong>{getCategoryName(selectedCategoryId)}</strong>
                </>
              )}
              <span className="search-summary-count"> · {t('ground.productCount', { count: total })}</span>
            </span>
            <button type="button" className="btn-link" onClick={handleResetFilters}>
              {t('common.clear')}
            </button>
          </div>
        )}

        {loadingProducts ? (
          <div className="product-grid" aria-busy="true">
            {Array.from({ length: 8 }, (_, n) => (
              <ProductSkeletonCard key={n} />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="empty-state">
            <h3>{t('ground.emptyTitle')}</h3>
            <p>
              {appliedKeyword ? (
                <>
                  {t('ground.emptyKeyword')} <code>{appliedKeyword}</code>
                  {selectedCategoryId !== 'ALL' && (
                    <> {t('ground.inCategory')} <strong>{getCategoryName(selectedCategoryId)}</strong></>
                  )}
                  . {t('ground.tryOther')}
                </>
              ) : selectedCategoryId !== 'ALL' ? (
                t('ground.emptyCategory')
              ) : (
                t('ground.emptyAll')
              )}
            </p>
            {isFiltering && (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleResetFilters}
              >
                {t('ground.viewAll')}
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
                                const categoryObj = getCategoryById(product.categoryId);
                const cateImgUrl = categoryObj
                  ? productService.getImageUrl(categoryObj.cateImg, categoryObj.cateImgUrl)
                  : null;

                return (
                  <article key={product.id} className="product-card fade-in">
                    <div
                      className="product-thumb"
                      onClick={() => handleOpenProductDetail(product)}
                    >
                      {/* Thẻ chỉ hiện ảnh bìa; xem các ảnh khác trong popup chi tiết */}
                      <ProductImageCarousel
                        images={productService.getProductImageUrls(product)}
                        alt={product.proName}
                        imgClassName="product-thumb-img"
                      >
                        <span
                          className={`stock-badge ${outOfStock ? 'stock-out' : 'stock-ok'
                            }`}
                        >
                          {outOfStock ? t('ground.outOfStock') : t('ground.inStock', { stock: product.proStock })}
                        </span>
                      </ProductImageCarousel>
                    </div>

                    <div className="product-body">
                      <div className="product-category-label">
                        {cateImgUrl && (
                          <img
                            src={cateImgUrl}
                            alt={getCategoryName(product.categoryId)}
                            className="product-cat-mini-img"
                            loading="lazy"
                          />
                        )}
                        <span>{getCategoryName(product.categoryId)}</span>
                      </div>
                      <h3
                        className="product-title"
                        title={product.proName}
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
                          {t('ground.detail')}
                        </button>
                      </div>

                      <div className="product-card-actions">
                        <button
                          type="button"
                          className="btn-outline"
                          disabled={outOfStock || (isAuthenticated && !canUseCart)}
                          title={
                            isAuthenticated && !canUseCart
                              ? t('nav.cartNotAllowed')
                              : ''
                          }
                          onClick={() => handleAddToCart(product, 1)}
                        >
                          {isAuthenticated ? t('ground.addToCart') : t('ground.addToCartLocked')}
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={outOfStock}
                          onClick={() => handleBuyNowProduct(product)}
                        >
                          {isAuthenticated ? t('ground.buyNow') : t('ground.buyNowLocked')}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

          </>
        )}

        {/* Phân trang theo số trang (server-side): khung riêng, dán ở đáy màn hình */}
        {!loadingProducts && total > 0 ? (
          <div className="ground-pager-bar">
            <Pagination
              page={page}
              pageSize={pageSize}
              total={total}
              onChange={handleChangePage}
              disabled={searchingApi}
              pageSizeOptions={PRODUCT_PAGE_SIZE_OPTIONS}
              onPageSizeChange={handleChangePageSize}
            />
          </div>
        ) : (
          <div className="ground-main-spacer" />
        )}
      </main>

      {/* Modal Xem chi tiết sản phẩm (GET /api/v1/product/{id}) */}
      <Presence show={Boolean(detailProduct)}>
      {detailProduct && (() => {

        return (
        <div
          className="modal-backdrop"
          onClick={() => {
            setDetailProduct(null);
          }}
        >
          <div
            className="modal-panel modal-detail-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <div className="detail-header-meta">
                  <span className="text-muted">{t('ground.detailTitle')}</span>
                  <span
                    className={`sync-pill ${syncingDetail ? 'sync-active' : 'sync-done'
                      }`}
                  >
                    {syncingDetail ? t('ground.syncing') : t('ground.synced')}
                  </span>
                </div>
                <h3>{detailProduct.proName}</h3>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => {
                  setDetailProduct(null);
                }}
              >
                ✕
              </button>
            </div>

            {/* Bộ ảnh sản phẩm: ảnh lớn + ‹ › + dải ảnh nhỏ */}
            <div className="detail-gallery-section">
              <ProductImageCarousel
                images={productService.getProductImageUrls(detailProduct)}
                alt={detailProduct.proName}
                variant="stage"
                showThumbs
              />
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
                      ? t('ground.outOfStock')
                      : t('ground.remaining', { stock: detailProduct.proStock })}
                  </span>
                  <span className="category-badge-inline">
                    {getCategoryName(detailProduct.categoryId)}
                  </span>
                </div>
              </div>
            </div>

            <div className="product-detail-table">
              <div>
                <span>{t('ground.name')}</span>
                <strong>{detailProduct.proName}</strong>
              </div>
              <div>
                <span>{t('ground.categoryLabel')}</span>
                <strong>{getCategoryName(detailProduct.categoryId)}</strong>
              </div>
              <div className="detail-desc-row">
                <span>{t('ground.description')}</span>
                <p>{detailProduct.proDes || t('ground.noDescription')}</p>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-outline"
                disabled={detailProduct.proStock <= 0 || (isAuthenticated && !canUseCart)}
                title={
                  isAuthenticated && !canUseCart
                    ? t('nav.cartNotAllowed')
                    : ''
                }
                onClick={() => {
                  handleAddToCart(detailProduct, 1);
                  setDetailProduct(null);
                }}
              >
                {isAuthenticated ? t('ground.addToCartFull') : t('ground.loginToAdd')}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={detailProduct.proStock <= 0}
                onClick={() => handleBuyNowProduct(detailProduct)}
              >
                {isAuthenticated ? t('ground.buyNowFull') : t('ground.loginToBuy')}
              </button>
            </div>
          </div>
        </div>
        );
      })()}
      </Presence>

      {/* Modal đơn hàng của tôi (phân trang ở server) */}
      <Presence show={showMyOrders}>
        <div className="modal-backdrop" onClick={() => setShowMyOrders(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{t('order.myOrdersTitle')}</h3>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => setShowMyOrders(false)}
                aria-label={t('common.close')}
              >
                ✕
              </button>
            </div>

            {ordersError ? (
              <div className="auth-error-box" role="alert">
                <span>⚠️ {ordersError}</span>
              </div>
            ) : loadingOrders && myOrders.length === 0 ? (
              <div className="orders-list" aria-busy="true">
                {Array.from({ length: 3 }, (_, n) => (
                  <div key={n} className="skeleton order-skeleton" />
                ))}
              </div>
            ) : myOrders.length === 0 ? (
              <div className="empty-state">{t('order.myOrdersEmpty')}</div>
            ) : (
              <div className={`orders-list ${loadingOrders ? 'is-refreshing' : ''}`} aria-busy={loadingOrders}>
                {myOrders.map((ord) => (
                  <div key={ord.orderId} className="order-status-card fade-in">
                    <div className="order-status-header">
                      <strong>#{ord.orderId}</strong>
                      <span className={`status-pill status-${ord.status}`}>
                        {orderStatusLabel(t, ord.status)}
                      </span>
                    </div>
                    <p className="order-status-msg">{t(`order.statusHint.${ord.status}`)}</p>
                    {HOLDING_STATUSES.has(ord.status) && (
                      <OrderCountdown until={ord.reservedUntil} />
                    )}
                    {ord.failReason && (
                      <p className="text-danger">
                        {describeFailReason(t, ord.failReason, ord.failParams, locale)}
                      </p>
                    )}
                    <div className="text-muted">
                      {t('checkout.totalAmount')} <strong>{formatPrice(ord.totalAmount)}</strong> •{' '}
                      {t('checkout.addressShort')} {ord.shippingAddress}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <Pagination
              page={ordersPage}
              pageSize={ORDER_PAGE_SIZE}
              total={ordersTotal}
              onChange={loadMyOrders}
              disabled={loadingOrders}
            />
          </div>
        </div>
      </Presence>

      {/* Modal Tiến trình Mua hàng / Đặt hàng (Chỉ hiển thị khi đã đăng nhập) */}
      <Presence show={Boolean(checkoutItems) && isAuthenticated}>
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
      </Presence>
    </div>
  );
}
