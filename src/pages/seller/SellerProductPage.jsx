import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../authLogin';
import { AppNavbar } from '../../components/AppNavbar';
import { productService } from '../../services/productService';
import { formatMoney } from '../../services/orderStatus';
import { FieldError } from '../../components/FieldError';
import { Pagination } from '../../components/Pagination';
import { Presence } from '../../components/Presence';
import { ProductImageCarousel } from '../../components/ProductImageCarousel';
import { useI18n } from '../../i18n';

const SELLER_PAGE_SIZE = 12;
// Khớp ProductCreateRequest.MAX_IMAGES ở BE
const MAX_PRODUCT_IMAGES = 10;

// Trang quản lý sản phẩm của Người bán (SELLER_VENDOR)
export function SellerProductPage({ onBackToGround, onNavigateLogin }) {
  const { user, isAuthenticated } = useAuth();
  const { t, locale } = useI18n();

  const isSeller =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'SELLER_VENDOR' || r === 'ROLE_SELLER_VENDOR');

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const catDropdownRef = useRef(null);
  const [detailProduct, setDetailProduct] = useState(null);

  const [productForm, setProductForm] = useState({
    id: null,
    proName: '',
    proPrice: '',
    proStock: '',
    proDes: '',
    imageIds: [],
    categoryId: '',
  });
  const [isEditingProduct, setIsEditingProduct] = useState(false);
  const [showProductFormModal, setShowProductFormModal] = useState(false);
  // Số ảnh đang tải lên (0 = không tải)
  const [uploadingCount, setUploadingCount] = useState(0);
  const uploadingImg = uploadingCount > 0;

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Tải danh mục hệ thống (do ADMIN quản lý) để chọn khi đăng sản phẩm
  const loadCategories = async () => {
    try {
      const data = await productService.getAllCategories();
      setCategories(Array.isArray(data) ? data : []);
    } catch {
      setCategories([]);
    }
  };

  // Tải một trang sản phẩm của người bán hiện tại (lọc danh mục ở server)
  const loadSellerProducts = async (pg = page, categoryId = selectedCategoryFilter) => {
    if (!isAuthenticated || !isSeller) return;
    setLoadingProducts(true);
    try {
      const res = await productService.getSellerProducts({
        page: pg,
        size: SELLER_PAGE_SIZE,
        categoryId,
      });
      // Trang hiện tại trống (vd. vừa xoá sản phẩm cuối) → lùi một trang
      if (res.items.length === 0 && pg > 1 && res.total > 0) {
        await loadSellerProducts(pg - 1, categoryId);
        return;
      }
      setProducts(res.items);
      setTotal(res.total);
      setPage(pg);
    } catch (err) {
      setErrorMsg(err?.message || t('seller.loadFailed'));
    } finally {
      setLoadingProducts(false);
    }
  };

  const handleSelectCategoryFilter = (categoryId) => {
    setSelectedCategoryFilter(categoryId);
    setCatDropdownOpen(false);
    loadSellerProducts(1, categoryId);
  };

  useEffect(() => {
    if (isAuthenticated && isSeller) {
      loadCategories();
      loadSellerProducts(1, '');
    }
  }, [isAuthenticated, isSeller]); // eslint-disable-line react-hooks/exhaustive-deps

  // Đóng dropdown danh mục khi click ra ngoài hoặc nhấn Escape
  useEffect(() => {
    if (!catDropdownOpen) return;
    const handleClickOutside = (e) => {
      if (catDropdownRef.current && !catDropdownRef.current.contains(e.target)) {
        setCatDropdownOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setCatDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [catDropdownOpen]);

  const clearMessages = () => {
    setErrorMsg('');
    setSuccessMsg('');
    setFieldErrors({});
  };

  const formatVnd = (price) => formatMoney(price, locale);

  // Mở popup thêm sản phẩm mới
  const handleOpenAddProduct = (presetCategoryId = '') => {
    clearMessages();
    setIsEditingProduct(false);
    setProductForm({
      id: null,
      proName: '',
      proPrice: '',
      proStock: '',
      proDes: '',
      imageIds: [],
      categoryId: presetCategoryId || (categories[0]?.id ? String(categories[0].id) : ''),
    });
    setShowProductFormModal(true);
  };

  // Mở popup chỉnh sửa sản phẩm
  const handleOpenEditProduct = (prod) => {
    clearMessages();
    setIsEditingProduct(true);
    setProductForm({
      id: prod.id,
      proName: prod.proName || '',
      proPrice: prod.proPrice ?? '',
      proStock: prod.proStock ?? '',
      proDes: prod.proDes || '',
      imageIds: productService.getProductImageIds(prod),
      categoryId: prod.categoryId ? String(prod.categoryId) : '',
    });
    setShowProductFormModal(true);
  };

  /**
   * Upload nhiều ảnh cùng lúc (POST /api/v1/product/images cho từng file, chạy song song)
   * rồi nối ID vào cuối bộ ảnh theo đúng thứ tự đã chọn. Tối đa MAX_PRODUCT_IMAGES ảnh.
   */
  const handleImageFilesChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setErrorMsg('');

    const remaining = MAX_PRODUCT_IMAGES - productForm.imageIds.length;
    const accepted = files.slice(0, Math.max(0, remaining));
    const messages = [];
    if (files.length > accepted.length) {
      messages.push(t('seller.tooManyImages', {
        max: MAX_PRODUCT_IMAGES,
        skipped: files.length - accepted.length,
      }));
    }
    if (accepted.length === 0) {
      setErrorMsg(messages.join(' '));
      return;
    }

    setUploadingCount(accepted.length);
    try {
      const results = await Promise.allSettled(accepted.map((file) => productService.uploadImage(file)));
      const newIds = results
        .filter((r) => r.status === 'fulfilled' && r.value?.id != null)
        .map((r) => r.value.id);
      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length > 0) {
        messages.push(
          failed.length === 1
            ? failed[0].reason?.message || t('seller.uploadFailed')
            : t('seller.someUploadsFailed', { failed: failed.length })
        );
      }
      if (newIds.length > 0) {
        setProductForm((prev) => ({
          ...prev,
          imageIds: [...new Set([...prev.imageIds, ...newIds])].slice(0, MAX_PRODUCT_IMAGES),
        }));
      }
    } finally {
      setUploadingCount(0);
      if (messages.length > 0) setErrorMsg(messages.join(' '));
    }
  };

  // Sắp xếp / xoá ảnh trong bộ ảnh (ảnh đầu = ảnh đại diện)
  const moveImage = (from, to) =>
    setProductForm((prev) => {
      if (to < 0 || to >= prev.imageIds.length) return prev;
      const next = [...prev.imageIds];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return { ...prev, imageIds: next };
    });

  const removeImage = (index) =>
    setProductForm((prev) => ({
      ...prev,
      imageIds: prev.imageIds.filter((_, i) => i !== index),
    }));

  // Lưu sản phẩm (tạo mới hoặc cập nhật)
  const handleSaveProduct = async (e) => {
    e.preventDefault();
    clearMessages();

    // Kiểm tra định dạng do BE đảm nhận (lỗi trả về theo từng ô trong err.fields)
    const toNumberOrNull = (v) => (v === '' || v == null ? null : Number(v));
    const priceNum = toNumberOrNull(productForm.proPrice);
    const stockNum = toNumberOrNull(productForm.proStock);

    setActionLoading(true);
    try {
      const payload = {
        proName: productForm.proName.trim(),
        proPrice: priceNum,
        proStock: stockNum,
        proDes: productForm.proDes.trim() || productForm.proName.trim(),
        // BE: imageIds theo thứ tự hiển thị, proImg (ảnh đại diện) = ảnh đầu
        imageIds: productForm.imageIds.map(Number),
        proImg: productForm.imageIds.length > 0 ? Number(productForm.imageIds[0]) : null,
        categoryId: productForm.categoryId ? Number(productForm.categoryId) : null,
      };

      if (isEditingProduct && productForm.id) {
        await productService.updateProduct(productForm.id, payload);
        setSuccessMsg(t('seller.updated'));
      } else {
        await productService.createProduct(payload);
        setSuccessMsg(t('seller.created'));
      }

      setShowProductFormModal(false);
      await loadSellerProducts();
    } catch (err) {
      setFieldErrors(err?.fields || {});
      setErrorMsg(err?.message || t('common.actionFailed'));
    } finally {
      setActionLoading(false);
    }
  };

  // Xóa sản phẩm của người bán
  const handleDeleteProduct = async (prodId) => {
    if (!window.confirm(t('seller.deleteConfirm'))) {
      return;
    }
    clearMessages();
    setActionLoading(true);
    try {
      await productService.deleteProduct(prodId);
      setSuccessMsg(t('seller.deleted'));
      await loadSellerProducts();
    } catch (err) {
      setErrorMsg(err?.message || t('seller.deleteFailed'));
    } finally {
      setActionLoading(false);
    }
  };

  const getCategoryName = (catId) => {
    const found = categories.find((c) => String(c.id) === String(catId));
    return found ? productService.getCategoryLabel(found, locale) : t('ground.categoryFallback', { id: catId });
  };

  if (!isAuthenticated || !isSeller) {
    return (
      <div className="seller-page-wrapper">
        <AppNavbar
          currentPage="seller"
          onNavigateGround={onBackToGround}
          onNavigateLogin={onNavigateLogin}
        />

        <div className="seller-container">
          <div className="seller-permission-warning">
            <span className="warning-icon">🔒</span>
            <h2>{t('common.forbiddenTitle')}</h2>
            <p>{t('seller.sellerOnly')}</p>
            {!isAuthenticated ? (
              <button type="button" className="btn-primary" onClick={onNavigateLogin}>
                {t('nav.login')}
              </button>
            ) : (
              <button type="button" className="btn-secondary" onClick={onBackToGround}>
                {t('cart.home')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="seller-page-wrapper">
      <AppNavbar
        currentPage="seller"
        onNavigateGround={onBackToGround}
        onNavigateLogin={onNavigateLogin}
      />

      <main className="seller-container">
        <div className="seller-header-banner">
          <div className="seller-title-group">
            <div className="seller-title-icon">📦</div>
            <div>
              <h2>{t('seller.title', { count: total })}</h2>
            </div>
          </div>

          <div className="seller-toolbar-right">
            <button
              type="button"
              className="btn-primary"
              onClick={() => handleOpenAddProduct(selectedCategoryFilter)}
              disabled={categories.length === 0}
            >
              {t('seller.addNew')}
            </button>
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => loadSellerProducts(page)}
              disabled={loadingProducts}
            >
              {t('common.refresh')}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="seller-alert seller-alert-error" role="alert">
            <span>⚠️ {errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="seller-alert seller-alert-success" role="alert">
            <span>✅ {successMsg}</span>
          </div>
        )}

        <div className="seller-products-layout">
          {/* Custom dropdown chọn danh mục có animation mũi tên mượt */}
          <div className="seller-products-toolbar">
            <div className="seller-toolbar-left">
              <span className="filter-label">{t('ground.categoryLabel')}</span>
              <div className="custom-cat-dropdown" ref={catDropdownRef}>
                <button
                  type="button"
                  className={`custom-cat-trigger ${catDropdownOpen ? 'open' : ''}`}
                  onClick={() => setCatDropdownOpen((prev) => !prev)}
                  aria-expanded={catDropdownOpen}
                >
                  <span className="custom-cat-trigger-content">
                    {selectedCategoryFilter ? (
                      (() => {
                        const sel = categories.find(
                          (c) => String(c.id) === String(selectedCategoryFilter)
                        );
                        const selImg = sel
                          ? productService.getImageUrl(sel.cateImg, sel.cateImgUrl)
                          : null;
                        return (
                          <>
                            {selImg ? (
                              <img src={selImg} alt={productService.getCategoryLabel(sel, locale)} className="cat-opt-img" loading="lazy" />
                            ) : (
                              <span className="cat-opt-img-empty" />
                            )}
                            <span>{sel ? productService.getCategoryLabel(sel, locale) : t('ground.categoryFallback', { id: selectedCategoryFilter })}</span>
                          </>
                        );
                      })()
                    ) : (
                      <span>{t('seller.allCategories')}</span>
                    )}
                  </span>
                  <span className={`custom-cat-arrow ${catDropdownOpen ? 'open' : ''}`}>
                    ›
                  </span>
                </button>

                {catDropdownOpen && (
                  <div className="custom-cat-menu" role="listbox">
                    <button
                      type="button"
                      className={`custom-cat-option ${selectedCategoryFilter === '' ? 'selected' : ''}`}
                      onClick={() => handleSelectCategoryFilter('')}
                    >
                      <span>{t('seller.allCategories')}</span>
                    </button>
                    {categories.map((c) => {
                      const cImg = productService.getImageUrl(c.cateImg, c.cateImgUrl);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`custom-cat-option ${
                            String(selectedCategoryFilter) === String(c.id) ? 'selected' : ''
                          }`}
                          onClick={() => handleSelectCategoryFilter(String(c.id))}
                        >
                          <span className="custom-cat-option-left">
                            {cImg ? (
                              <img src={cImg} alt={productService.getCategoryLabel(c, locale)} className="cat-opt-img" loading="lazy" />
                            ) : (
                              <span className="cat-opt-img-empty" />
                            )}
                            <span>{productService.getCategoryLabel(c, locale)}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {categories.length === 0 && (
            <div className="seller-alert seller-alert-info">
              {t('seller.noCategories')}
            </div>
          )}

          {loadingProducts ? (
            <div className="seller-loading">{t('common.loading')}</div>
          ) : products.length === 0 ? (
            <div className="seller-empty-state">
              <span className="empty-icon">📦</span>
              <p>{t('seller.empty')}</p>
              {categories.length > 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleOpenAddProduct(selectedCategoryFilter)}
                >
                  {t('seller.add')}
                </button>
              )}
            </div>
          ) : (
            <div className="seller-products-grid">
              {products.map((p) => {
                return (
                  <div key={p.id} className="seller-product-card">
                    <div
                      className="seller-product-img-wrap clickable-area"
                      onClick={() => setDetailProduct(p)}
                    >
                      <ProductImageCarousel
                        images={productService.getProductImageUrls(p)}
                        alt={p.proName}
                      >
                        <span className="seller-product-stock-tag">
                          {t('cart.stock', { stock: p.proStock })}
                        </span>
                      </ProductImageCarousel>
                    </div>

                    <div className="seller-product-info">
                      <span className="seller-product-cat">
                        {getCategoryName(p.categoryId)}
                      </span>
                      <h4
                        className="seller-product-title clickable-area"
                        title={p.proName}
                        onClick={() => setDetailProduct(p)}
                      >
                        {p.proName}
                      </h4>
                      <p className="seller-product-desc">{p.proDes}</p>
                      <div className="seller-product-price-row">
                        <div className="seller-product-price">
                          {formatVnd(p.proPrice)}
                        </div>
                        <button
                          type="button"
                          className="btn-link"
                          onClick={() => setDetailProduct(p)}
                        >
                          {t('ground.detail')}
                        </button>
                      </div>
                    </div>

                    <div className="seller-product-actions">
                      <button
                        type="button"
                        className="btn-edit-sm"
                        onClick={() => handleOpenEditProduct(p)}
                      >
                        {t('category.edit')}
                      </button>
                      <button
                        type="button"
                        className="btn-delete-sm"
                        onClick={() => handleDeleteProduct(p.id)}
                      >
                        {t('seller.delete')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <Pagination
            page={page}
            pageSize={SELLER_PAGE_SIZE}
            total={total}
            disabled={loadingProducts}
            onChange={(next) => loadSellerProducts(next)}
          />
        </div>

        {/* Popup thêm / sửa sản phẩm (inputs kéo dài 100%) */}
        <Presence show={showProductFormModal}>
          <div className="sub-modal-backdrop" onClick={() => setShowProductFormModal(false)}>
            <div className="sub-modal-container" onClick={(e) => e.stopPropagation()}>
              <div className="sub-modal-header">
                <h4>{isEditingProduct ? t('seller.editTitle') : t('seller.addNew')}</h4>
                <button
                  type="button"
                  className="sub-modal-close"
                  onClick={() => setShowProductFormModal(false)}
                  aria-label={t('common.close')}
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveProduct} className="sub-modal-form auth-form">
                <div className="form-group">
                  <label>{t('seller.name')} *</label>
                  <input
                    type="text"
                    placeholder={t('seller.namePlaceholder')}
                    value={productForm.proName}
                    onChange={(e) =>
                      setProductForm({ ...productForm, proName: e.target.value })
                    }
                    required
                    disabled={actionLoading}
                  />
                  <FieldError name="proName" errors={fieldErrors} />
                </div>

                <div className="form-group">
                  <label>{t('category.name')} *</label>
                  <select
                    value={productForm.categoryId}
                    onChange={(e) =>
                      setProductForm({ ...productForm, categoryId: e.target.value })
                    }
                    required
                    disabled={actionLoading}
                  >
                    <option value="">{t('seller.chooseCategory')}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {productService.getCategoryLabel(c, locale)} ({c.cateCode})
                      </option>
                    ))}
                  </select>
                  <FieldError name="categoryId" errors={fieldErrors} />
                </div>

                <div className="form-group">
                  <label>{t('seller.price')} *</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    placeholder={t('seller.pricePlaceholder')}
                    value={productForm.proPrice}
                    onChange={(e) =>
                      setProductForm({ ...productForm, proPrice: e.target.value })
                    }
                    required
                    disabled={actionLoading}
                  />
                  <FieldError name="proPrice" errors={fieldErrors} />
                </div>

                <div className="form-group">
                  <label>{t('seller.stock')} *</label>
                  <input
                    type="number"
                    min="0"
                    placeholder={t('seller.stockPlaceholder')}
                    value={productForm.proStock}
                    onChange={(e) =>
                      setProductForm({ ...productForm, proStock: e.target.value })
                    }
                    required
                    disabled={actionLoading}
                  />
                  <FieldError name="proStock" errors={fieldErrors} />
                </div>

                <div className="form-group">
                  <label>{t('seller.image')}</label>
                  {/* Bộ ảnh sản phẩm: chọn nhiều ảnh, sắp xếp thứ tự, ảnh đầu là ảnh đại diện */}
                  <div className="pim">
                    <div className="pim-grid">
                      {productForm.imageIds.map((imgId, idx) => {
                        const isCover = idx === 0;
                        const lastIdx = productForm.imageIds.length - 1;
                        return (
                          <div key={imgId} className={`pim-item ${isCover ? 'is-cover' : ''}`}>
                            <img
                              src={productService.getImageUrl(imgId)}
                              alt={t('category.preview')}
                              loading="lazy"
                            />
                            {isCover ? (
                              <span className="pim-cover-badge">{t('seller.coverImage')}</span>
                            ) : (
                              <span className="pim-index">{idx + 1}</span>
                            )}
                            <div className="pim-actions">
                              <button
                                type="button"
                                className="pim-btn"
                                onClick={() => moveImage(idx, idx - 1)}
                                disabled={actionLoading || idx === 0}
                                title={t('seller.moveLeft')}
                                aria-label={t('seller.moveLeft')}
                              >
                                ‹
                              </button>
                              {!isCover && (
                                <button
                                  type="button"
                                  className="pim-btn"
                                  onClick={() => moveImage(idx, 0)}
                                  disabled={actionLoading}
                                  title={t('seller.setCover')}
                                  aria-label={t('seller.setCover')}
                                >
                                  ★
                                </button>
                              )}
                              <button
                                type="button"
                                className="pim-btn"
                                onClick={() => moveImage(idx, idx + 1)}
                                disabled={actionLoading || idx === lastIdx}
                                title={t('seller.moveRight')}
                                aria-label={t('seller.moveRight')}
                              >
                                ›
                              </button>
                              <button
                                type="button"
                                className="pim-btn is-danger"
                                onClick={() => removeImage(idx)}
                                disabled={actionLoading}
                                title={t('seller.removeImage')}
                                aria-label={t('seller.removeImage')}
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {productForm.imageIds.length < MAX_PRODUCT_IMAGES && (
                        <label
                          className={`pim-add ${actionLoading || uploadingImg ? 'is-disabled' : ''}`}
                        >
                          <span className="pim-add-icon" aria-hidden="true">
                            {uploadingImg ? '⏳' : '＋'}
                          </span>
                          <span>
                            {uploadingImg
                              ? t('seller.uploadingImages', { count: uploadingCount })
                              : t('seller.addImages')}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleImageFilesChange}
                            disabled={actionLoading || uploadingImg}
                          />
                        </label>
                      )}
                    </div>
                    <span className="text-muted">
                      {t('seller.imagesHint', {
                        count: productForm.imageIds.length,
                        max: MAX_PRODUCT_IMAGES,
                      })}
                    </span>
                    <FieldError name="imageIds" errors={fieldErrors} />
                    <FieldError name="proImg" errors={fieldErrors} />
                  </div>
                </div>

                <div className="form-group">
                  <label>{t('category.description')}</label>
                  <textarea
                    rows="3"
                    placeholder={t('seller.descriptionPlaceholder')}
                    value={productForm.proDes}
                    onChange={(e) =>
                      setProductForm({ ...productForm, proDes: e.target.value })
                    }
                    disabled={actionLoading}
                  />
                  <FieldError name="proDes" errors={fieldErrors} />
                </div>

                <div className="sub-modal-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShowProductFormModal(false)}
                    disabled={actionLoading}
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={actionLoading || uploadingImg}
                  >
                    {actionLoading
                      ? t('common.saving')
                      : isEditingProduct
                      ? t('seller.saveChanges')
                      : t('seller.publish')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </Presence>

        {/* Popup xem chi tiết sản phẩm đầy đủ (giữ nguyên định dạng xuống dòng của mô tả) */}
        <Presence show={Boolean(detailProduct)}>
        {detailProduct && (
          <div className="modal-backdrop" onClick={() => setDetailProduct(null)}>
            <div
              className="modal-panel modal-detail-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <span className="text-muted">{t('ground.detailTitle')}</span>
                  <h3>{detailProduct.proName}</h3>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setDetailProduct(null)}
                  aria-label={t('common.close')}
                >
                  ✕
                </button>
              </div>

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
                    {formatVnd(detailProduct.proPrice)}
                  </div>
                  <div className="detail-badges">
                    <span
                      className={`stock-badge-inline ${
                        detailProduct.proStock <= 0 ? 'stock-out' : 'stock-ok'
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
                  className="btn-secondary"
                  onClick={() => setDetailProduct(null)}
                >
                  {t('common.close')}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    const target = detailProduct;
                    setDetailProduct(null);
                    handleOpenEditProduct(target);
                  }}
                >
                  {t('seller.edit')}
                </button>
              </div>
            </div>
          </div>
        )}
        </Presence>
      </main>
    </div>
  );
}
