import React, { useState, useEffect } from 'react';
import { useAuth } from '../../authLogin';
import { AppNavbar } from '../../components/AppNavbar';
import { productService } from '../../services/productService';

// Trang quản lý danh mục sản phẩm dành riêng cho ADMIN
export function CategoryManagePage({ onBackToGround, onNavigateLogin }) {
  const { user, isAuthenticated } = useAuth();

  const isAdmin =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'ADMIN' || r === 'ROLE_ADMIN');

  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [categoryForm, setCategoryForm] = useState({
    id: null,
    cateName: '',
    cateCode: '',
    cateDes: '',
    cateImg: null,
  });
  const [isEditingCategory, setIsEditingCategory] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Tải toàn bộ danh mục hệ thống
  const loadCategories = async () => {
    setLoadingCategories(true);
    try {
      const data = await productService.getAllCategories();
      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải danh mục.');
    } finally {
      setLoadingCategories(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && isAdmin) {
      loadCategories();
    }
  }, [isAuthenticated, isAdmin]);

  const clearMessages = () => {
    setErrorMsg('');
    setSuccessMsg('');
  };

  // Upload ảnh danh mục lên BE (trả về imageId)
  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    clearMessages();
    setUploadingImg(true);
    try {
      const uploaded = await productService.uploadImage(file);
      if (uploaded?.id != null) {
        setCategoryForm((prev) => ({ ...prev, cateImg: uploaded.id }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Upload ảnh danh mục thất bại.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  // Tạo hoặc cập nhật danh mục (chỉ ADMIN)
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    clearMessages();

    if (!categoryForm.cateName.trim()) {
      setErrorMsg('Vui lòng nhập tên danh mục.');
      return;
    }
    if (!categoryForm.cateCode.trim()) {
      setErrorMsg('Vui lòng nhập mã danh mục.');
      return;
    }

    setActionLoading(true);
    try {
      const payload = {
        cateName: categoryForm.cateName.trim(),
        cateCode: categoryForm.cateCode.trim().toUpperCase(),
        cateDes: categoryForm.cateDes?.trim() || '',
        cateImg: categoryForm.cateImg != null ? Number(categoryForm.cateImg) : null,
      };

      if (isEditingCategory && categoryForm.id) {
        await productService.updateCategory(categoryForm.id, payload);
        setSuccessMsg('Cập nhật danh mục thành công!');
      } else {
        await productService.createCategory(payload);
        setSuccessMsg('Tạo danh mục mới thành công!');
      }

      setCategoryForm({ id: null, cateName: '', cateCode: '', cateDes: '', cateImg: null });
      setIsEditingCategory(false);
      await loadCategories();
    } catch (err) {
      setErrorMsg(err?.message || 'Thao tác danh mục thất bại.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEditClick = (cat) => {
    clearMessages();
    setIsEditingCategory(true);
    setCategoryForm({
      id: cat.id,
      cateName: cat.cateName || '',
      cateCode: cat.cateCode || '',
      cateDes: cat.cateDes || '',
      cateImg: cat.cateImg ?? null,
    });
  };

  const handleCancelEdit = () => {
    clearMessages();
    setIsEditingCategory(false);
    setCategoryForm({ id: null, cateName: '', cateCode: '', cateDes: '', cateImg: null });
  };

  const handleDeleteCategory = async (catId) => {
    if (!window.confirm('Bạn có chắc chắn muốn xoá danh mục này không?')) {
      return;
    }
    clearMessages();
    setActionLoading(true);
    try {
      await productService.deleteCategory(catId);
      setSuccessMsg('Đã xoá danh mục thành công!');
      await loadCategories();
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể xoá danh mục.');
    } finally {
      setActionLoading(false);
    }
  };

  if (!isAuthenticated || !isAdmin) {
    return (
      <div className="seller-page-wrapper">
        <AppNavbar
          currentPage="admin_categories"
          onNavigateGround={onBackToGround}
          onNavigateLogin={onNavigateLogin}
        />

        <div className="seller-container">
          <div className="seller-permission-warning">
            <span className="warning-icon">🔒</span>
            <h2>Không có quyền truy cập</h2>
            <p>Chỉ tài khoản ADMIN mới được phép quản lý danh mục.</p>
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
        currentPage="admin_categories"
        onNavigateGround={onBackToGround}
        onNavigateLogin={onNavigateLogin}
      />

      <main className="seller-container">
        <div className="seller-header-banner">
          <div className="seller-title-group">
            <div className="cart-title-icon">📁</div>
            <div>
              <h2>Quản lý Danh mục ({categories.length})</h2>
            </div>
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

        <div className="seller-category-layout">
          <div className="seller-form-card">
            <h4>{isEditingCategory ? '✏️ Sửa Danh mục' : '➕ Tạo Danh mục'}</h4>
            <form onSubmit={handleSaveCategory} className="auth-form">
              <div className="form-group">
                <label>Tên danh mục *</label>
                <input
                  type="text"
                  placeholder="Nhập tên danh mục..."
                  value={categoryForm.cateName}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, cateName: e.target.value })
                  }
                  required
                  disabled={actionLoading}
                />
              </div>

              <div className="form-group">
                <label>Mã danh mục *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: ELECTRONICS"
                  value={categoryForm.cateCode}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, cateCode: e.target.value.toUpperCase() })
                  }
                  required
                  disabled={actionLoading}
                />
              </div>

              <div className="form-group">
                <label>Ảnh danh mục (tuỳ chọn)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  disabled={actionLoading || uploadingImg}
                />
                {uploadingImg && <span className="text-muted">Đang tải ảnh lên...</span>}
                {categoryForm.cateImg != null && (
                  <div className="upload-preview-row">
                    <img
                      src={productService.getImageUrl(categoryForm.cateImg)}
                      alt="Preview"
                      className="upload-preview-thumb"
                    />
                    <button
                      type="button"
                      className="btn-outline-sm"
                      onClick={() => setCategoryForm((prev) => ({ ...prev, cateImg: null }))}
                    >
                      Xoá ảnh
                    </button>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>Mô tả</label>
                <textarea
                  rows="3"
                  placeholder="Nhập mô tả..."
                  value={categoryForm.cateDes}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, cateDes: e.target.value })
                  }
                  disabled={actionLoading}
                />
              </div>

              <div className="seller-form-actions">
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={actionLoading || uploadingImg}
                >
                  {actionLoading ? 'Đang lưu...' : isEditingCategory ? 'Lưu' : 'Tạo danh mục'}
                </button>
                {isEditingCategory && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleCancelEdit}
                    disabled={actionLoading}
                  >
                    Huỷ
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="seller-list-card">
            <div className="seller-list-header">
              <h4>Danh sách Danh mục</h4>
              <button
                type="button"
                className="btn-outline-sm"
                onClick={loadCategories}
                disabled={loadingCategories}
              >
                🔄 Làm mới
              </button>
            </div>

            {loadingCategories ? (
              <div className="seller-loading">Đang tải...</div>
            ) : categories.length === 0 ? (
              <div className="seller-empty-state">
                <span className="empty-icon">📁</span>
                <p>Chưa có danh mục nào.</p>
              </div>
            ) : (
              <div className="seller-categories-table-wrap">
                <table className="seller-table">
                  <thead>
                    <tr>
                      <th>Ảnh</th>
                      <th>Tên danh mục</th>
                      <th>Mã Code</th>
                      <th>Mô tả</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((cat) => {
                      const cateImgUrl = productService.getImageUrl(cat.cateImg, cat.cateImgUrl);
                      return (
                        <tr key={cat.id}>
                          <td>
                            {cateImgUrl ? (
                              <img src={cateImgUrl} alt={cat.cateName} className="table-thumb-img" />
                            ) : (
                              <div className="table-thumb-empty" />
                            )}
                          </td>
                          <td>
                            <strong>{cat.cateName}</strong>
                          </td>
                          <td>
                            <span className="code-pill">{cat.cateCode}</span>
                          </td>
                          <td>
                            <span className="desc-preview">{cat.cateDes || '—'}</span>
                          </td>
                          <td>
                            <div className="table-actions">
                              <button
                                type="button"
                                className="btn-action-edit"
                                onClick={() => handleEditClick(cat)}
                              >
                                ✏️ Sửa
                              </button>
                              <button
                                type="button"
                                className="btn-action-delete"
                                onClick={() => handleDeleteCategory(cat.id)}
                              >
                                🗑️
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
