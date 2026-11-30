import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../authLogin';
import { AppNavbar } from '../../components/AppNavbar';
import { productService } from '../../services/productService';

// Trang quản lý sản phẩm của Người bán (SELLER_VENDOR)
export function SellerProductPage({ onBackToGround, onNavigateLogin }) {
  const { user, isAuthenticated } = useAuth();

  const isSeller =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'SELLER_VENDOR' || r === 'ROLE_SELLER_VENDOR');

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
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
    proImg: null,
    categoryId: '',
  });
  const [isEditingProduct, setIsEditingProduct] = useState(false);
  const [showProductFormModal, setShowProductFormModal] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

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

  // Tải danh sách sản phẩm thuộc người bán hiện tại
  const loadSellerProducts = async () => {
    if (!isAuthenticated || !isSeller) return;
    setLoadingProducts(true);
    try {
      const data = await productService.getSellerProducts();
      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải danh sách sản phẩm.');
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && isSeller) {
      loadCategories();
      loadSellerProducts();
    }
  }, [isAuthenticated, isSeller]);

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
  };

  const formatVnd = (price) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(
      price || 0
    );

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
      proImg: null,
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
      proImg: prod.proImg ?? null,
      categoryId: prod.categoryId ? String(prod.categoryId) : '',
    });
    setShowProductFormModal(true);
  };

  // Upload ảnh sản phẩm qua UploadImgUtil và lưu imageId vào form
  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploadingImg(true);
    try {
      const uploaded = await productService.uploadImage(file);
      if (uploaded?.id != null) {
        setProductForm((prev) => ({ ...prev, proImg: uploaded.id }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Upload ảnh thất bại.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  // Lưu sản phẩm (tạo mới hoặc cập nhật)
  const handleSaveProduct = async (e) => {
    e.preventDefault();
    clearMessages();

    if (!productForm.proName.trim()) {
      setErrorMsg('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (!productForm.categoryId) {
      setErrorMsg('Vui lòng chọn danh mục.');
      return;
    }
    const priceNum = Number(productForm.proPrice);
    if (isNaN(priceNum) || priceNum < 0) {
      setErrorMsg('Giá sản phẩm không hợp lệ.');
      return;
    }
    const stockNum = Number(productForm.proStock);
    if (isNaN(stockNum) || stockNum < 0) {
      setErrorMsg('Số lượng tồn kho không hợp lệ.');
      return;
    }

    setActionLoading(true);
    try {
      const payload = {
        proName: productForm.proName.trim(),
        proPrice: priceNum,
        proStock: stockNum,
        proDes: productForm.proDes.trim() || productForm.proName.trim(),
        proImg: productForm.proImg != null ? Number(productForm.proImg) : null,
        categoryId: Number(productForm.categoryId),
      };

      if (isEditingProduct && productForm.id) {
        await productService.updateProduct(productForm.id, payload);
        setSuccessMsg('Cập nhật sản phẩm thành công!');
      } else {
        await productService.createProduct(payload);
        setSuccessMsg('Thêm sản phẩm thành công!');
      }

      setShowProductFormModal(false);
      await loadSellerProducts();
    } catch (err) {
      setErrorMsg(err?.message || 'Thao tác sản phẩm thất bại.');
    } finally {
      setActionLoading(false);
    }
  };

  // Xóa sản phẩm của người bán
  const handleDeleteProduct = async (prodId) => {
    if (!window.confirm('Bạn có chắc chắn muốn xoá sản phẩm này?')) {
      return;
    }
    clearMessages();
    setActionLoading(true);
    try {
      await productService.deleteProduct(prodId);
      setSuccessMsg('Đã xoá sản phẩm thành công!');
      await loadSellerProducts();
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xoá sản phẩm này.');
    } finally {
      setActionLoading(false);
    }
  };

  const filteredProducts = selectedCategoryFilter
    ? products.filter((p) => String(p.categoryId) === String(selectedCategoryFilter))
    : products;

  const getCategoryName = (catId) => {
    const found = categories.find((c) => String(c.id) === String(catId));
    return found ? found.cateName : `Danh mục #${catId}`;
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
            <h2>Không có quyền truy cập</h2>
            <p>Chỉ tài khoản SELLER_VENDOR mới được phép truy cập.</p>
            {!isAuthenticated ? (
              <button type="button" className="btn-primary" onClick={onNavigateLogin}>
                Đăng nhập
              </button>
            ) : (
              <button type="button" className="btn-secondary" onClick={onBackToGround}>
                ← Trang chủ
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
              <h2>Quản lý Sản phẩm ({products.length})</h2>
            </div>
          </div>

          <div className="seller-toolbar-right">
            <button
              type="button"
              className="btn-primary"
              onClick={() => handleOpenAddProduct(selectedCategoryFilter)}
              disabled={categories.length === 0}
            >
              ➕ Thêm sản phẩm mới
            </button>
            <button
              type="button"
              className="btn-outline-sm"
              onClick={loadSellerProducts}
              disabled={loadingProducts}
            >
              🔄 Làm mới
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
              <span className="filter-label">Danh mục:</span>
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
                              <img src={selImg} alt={sel?.cateName} className="cat-opt-img" />
                            ) : (
                              <span className="cat-opt-img-empty" />
                            )}
                            <span>{sel ? sel.cateName : `Danh mục #${selectedCategoryFilter}`}</span>
                          </>
                        );
                      })()
                    ) : (
                      <span>Tất cả danh mục ({products.length})</span>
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
                      onClick={() => {
                        setSelectedCategoryFilter('');
                        setCatDropdownOpen(false);
                      }}
                    >
                      <span>Tất cả danh mục</span>
                      <span className="cat-opt-count">{products.length}</span>
                    </button>
                    {categories.map((c) => {
                      const cImg = productService.getImageUrl(c.cateImg, c.cateImgUrl);
                      const count = products.filter(
                        (p) => String(p.categoryId) === String(c.id)
                      ).length;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`custom-cat-option ${
                            String(selectedCategoryFilter) === String(c.id) ? 'selected' : ''
                          }`}
                          onClick={() => {
                            setSelectedCategoryFilter(String(c.id));
                            setCatDropdownOpen(false);
                          }}
                        >
                          <span className="custom-cat-option-left">
                            {cImg ? (
                              <img src={cImg} alt={c.cateName} className="cat-opt-img" />
                            ) : (
                              <span className="cat-opt-img-empty" />
                            )}
                            <span>{c.cateName}</span>
                          </span>
                          <span className="cat-opt-count">{count}</span>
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
              ℹ️ Chưa có danh mục nào từ ADMIN.
            </div>
          )}

          {loadingProducts ? (
            <div className="seller-loading">Đang tải sản phẩm...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="seller-empty-state">
              <span className="empty-icon">📦</span>
              <p>Chưa có sản phẩm nào.</p>
              {categories.length > 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleOpenAddProduct(selectedCategoryFilter)}
                >
                  ➕ Thêm sản phẩm
                </button>
              )}
            </div>
          ) : (
            <div className="seller-products-grid">
              {filteredProducts.map((p) => {
                const imgUrl = productService.getImageUrl(p.proImg, p.proImgUrl);
                return (
                  <div key={p.id} className="seller-product-card">
                    <div
                      className="seller-product-img-wrap clickable-area"
                      onClick={() => setDetailProduct(p)}
                    >
                      {imgUrl ? (
                        <img src={imgUrl} alt={p.proName} />
                      ) : (
                        <div className="empty-img-placeholder" />
                      )}
                      <span className="seller-product-stock-tag">
                        Kho: {p.proStock}
                      </span>
                    </div>

                    <div className="seller-product-info">
                      <span className="seller-product-cat">
                        {getCategoryName(p.categoryId)}
                      </span>
                      <h4
                        className="seller-product-title clickable-area"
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
                          Chi tiết
                        </button>
                      </div>
                    </div>

                    <div className="seller-product-actions">
                      <button
                        type="button"
                        className="btn-edit-sm"
                        onClick={() => handleOpenEditProduct(p)}
                      >
                        ✏️ Sửa
                      </button>
                      <button
                        type="button"
                        className="btn-delete-sm"
                        onClick={() => handleDeleteProduct(p.id)}
                      >
                        🗑️ Xoá
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Popup thêm / sửa sản phẩm (inputs kéo dài 100%) */}
        {showProductFormModal && (
          <div className="sub-modal-backdrop" onClick={() => setShowProductFormModal(false)}>
            <div className="sub-modal-container" onClick={(e) => e.stopPropagation()}>
              <div className="sub-modal-header">
                <h4>{isEditingProduct ? '✏️ Chỉnh sửa sản phẩm' : '➕ Thêm sản phẩm mới'}</h4>
                <button
                  type="button"
                  className="sub-modal-close"
                  onClick={() => setShowProductFormModal(false)}
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveProduct} className="sub-modal-form auth-form">
                <div className="form-group">
                  <label>Tên sản phẩm *</label>
                  <input
                    type="text"
                    placeholder="Nhập tên sản phẩm..."
                    value={productForm.proName}
                    onChange={(e) =>
                      setProductForm({ ...productForm, proName: e.target.value })
                    }
                    required
                    disabled={actionLoading}
                  />
                </div>

                <div className="form-group">
                  <label>Danh mục *</label>
                  <select
                    value={productForm.categoryId}
                    onChange={(e) =>
                      setProductForm({ ...productForm, categoryId: e.target.value })
                    }
                    required
                    disabled={actionLoading}
                  >
                    <option value="">-- Chọn danh mục --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.cateName} ({c.cateCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Giá bán (VND) *</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    placeholder="Nhập giá bán..."
                    value={productForm.proPrice}
                    onChange={(e) =>
                      setProductForm({ ...productForm, proPrice: e.target.value })
                    }
                    required
                    disabled={actionLoading}
                  />
                </div>

                <div className="form-group">
                  <label>Số lượng tồn kho *</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Nhập số lượng..."
                    value={productForm.proStock}
                    onChange={(e) =>
                      setProductForm({ ...productForm, proStock: e.target.value })
                    }
                    required
                    disabled={actionLoading}
                  />
                </div>

                <div className="form-group">
                  <label>Ảnh sản phẩm (để trống nếu chưa có ảnh)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileChange}
                    disabled={actionLoading || uploadingImg}
                  />
                  {uploadingImg && <span className="text-muted">Đang nén & tải ảnh lên...</span>}
                  {productForm.proImg != null && (
                    <div className="upload-preview-row">
                      <img
                        src={productService.getImageUrl(productForm.proImg)}
                        alt="Preview"
                        className="upload-preview-thumb"
                      />
                      <button
                        type="button"
                        className="btn-outline-sm"
                        onClick={() => setProductForm((prev) => ({ ...prev, proImg: null }))}
                      >
                        Xoá ảnh
                      </button>
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label>Mô tả chi tiết</label>
                  <textarea
                    rows="3"
                    placeholder="Nhập mô tả sản phẩm..."
                    value={productForm.proDes}
                    onChange={(e) =>
                      setProductForm({ ...productForm, proDes: e.target.value })
                    }
                    disabled={actionLoading}
                  />
                </div>

                <div className="sub-modal-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShowProductFormModal(false)}
                    disabled={actionLoading}
                  >
                    Huỷ
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={actionLoading || uploadingImg}
                  >
                    {actionLoading
                      ? 'Đang lưu...'
                      : isEditingProduct
                      ? 'Lưu thay đổi'
                      : 'Đăng sản phẩm'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Popup xem chi tiết sản phẩm đầy đủ (giữ nguyên định dạng xuống dòng của mô tả) */}
        {detailProduct && (
          <div className="modal-backdrop" onClick={() => setDetailProduct(null)}>
            <div
              className="modal-panel modal-detail-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <span className="text-muted">Chi tiết sản phẩm</span>
                  <h3>{detailProduct.proName}</h3>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setDetailProduct(null)}
                >
                  ✕
                </button>
              </div>

              <div className="detail-gallery-section">
                <div className="detail-gallery-stage">
                  {productService.getImageUrl(detailProduct.proImg, detailProduct.proImgUrl) ? (
                    <img
                      src={productService.getImageUrl(detailProduct.proImg, detailProduct.proImgUrl)}
                      alt={detailProduct.proName}
                      className="detail-gallery-main-img"
                    />
                  ) : (
                    <div className="empty-img-placeholder" />
                  )}
                </div>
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
                  className="btn-secondary"
                  onClick={() => setDetailProduct(null)}
                >
                  Đóng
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
                  ✏️ Chỉnh sửa
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
