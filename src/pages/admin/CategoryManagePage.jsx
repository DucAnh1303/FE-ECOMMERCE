import React, { useState, useEffect } from 'react';
import { useAuth } from '../../authLogin';
import { AppNavbar } from '../../components/AppNavbar';
import { productService } from '../../services/productService';
import { FieldError } from '../../components/FieldError';
import { Pagination } from '../../components/Pagination';
import { useI18n } from '../../i18n';

const CATEGORY_PAGE_SIZE = 10;
const EMPTY_FORM = { id: null, cateName: '', cateNameEn: '', cateCode: '', cateDes: '', cateDesEn: '', cateImg: null };

// Trang quản lý danh mục sản phẩm dành riêng cho ADMIN
export function CategoryManagePage({ onBackToGround, onNavigateLogin }) {
  const { user, isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const isEn = lang === 'en';

  const isAdmin =
    Array.isArray(user?.roles) &&
    user.roles.some((r) => r === 'ADMIN' || r === 'ROLE_ADMIN');

  const [categories, setCategories] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [categoryForm, setCategoryForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [isEditingCategory, setIsEditingCategory] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Tải một trang danh mục (phân trang ở server)
  const loadCategories = async (pg = page) => {
    setLoadingCategories(true);
    try {
      const res = await productService.searchCategories({ page: pg, size: CATEGORY_PAGE_SIZE });
      // Trang hiện tại trống (vd. vừa xoá phần tử cuối) → lùi một trang
      if (res.items.length === 0 && pg > 1 && res.total > 0) {
        await loadCategories(pg - 1);
        return;
      }
      setCategories(res.items);
      setTotal(res.total);
      setPage(pg);
    } catch (err) {
      setErrorMsg(err?.message || t('category.loadFailed'));
    } finally {
      setLoadingCategories(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && isAdmin) {
      loadCategories(1);
    }
  }, [isAuthenticated, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearMessages = () => {
    setErrorMsg('');
    setSuccessMsg('');
    setFieldErrors({});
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
      setErrorMsg(err?.message || t('category.uploadFailed'));
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  // Tạo hoặc cập nhật danh mục (chỉ ADMIN)
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    clearMessages();

    setActionLoading(true);
    try {
      const payload = {
        cateName: categoryForm.cateName.trim(),
        cateNameEn: categoryForm.cateNameEn?.trim() || null,
        cateCode: categoryForm.cateCode.trim().toUpperCase(),
        cateDes: categoryForm.cateDes?.trim() || '',
        cateDesEn: categoryForm.cateDesEn?.trim() || null,
        cateImg: categoryForm.cateImg != null ? Number(categoryForm.cateImg) : null,
      };

      if (isEditingCategory && categoryForm.id) {
        await productService.updateCategory(categoryForm.id, payload);
        setSuccessMsg(t('category.updated'));
      } else {
        await productService.createCategory(payload);
        setSuccessMsg(t('category.created'));
      }

      setCategoryForm(EMPTY_FORM);
      setIsEditingCategory(false);
      await loadCategories();
    } catch (err) {
      setFieldErrors(err?.fields || {});
      setErrorMsg(err?.message || t('common.actionFailed'));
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
      cateNameEn: cat.cateNameEn || '',
      cateCode: cat.cateCode || '',
      cateDes: cat.cateDes || '',
      cateDesEn: cat.cateDesEn || '',
      cateImg: cat.cateImg ?? null,
    });
  };

  const handleCancelEdit = () => {
    clearMessages();
    setIsEditingCategory(false);
    setCategoryForm(EMPTY_FORM);
  };

  const handleDeleteCategory = async (catId) => {
    if (!window.confirm(t('category.deleteConfirm'))) {
      return;
    }
    clearMessages();
    setActionLoading(true);
    try {
      await productService.deleteCategory(catId);
      setSuccessMsg(t('category.deleted'));
      await loadCategories();
    } catch (err) {
      setErrorMsg(err?.message || t('category.deleteFailed'));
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
            <h2>{t('common.forbiddenTitle')}</h2>
            <p>{t('category.adminOnly')}</p>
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
        currentPage="admin_categories"
        onNavigateGround={onBackToGround}
        onNavigateLogin={onNavigateLogin}
      />

      <main className="seller-container">
        <div className="seller-header-banner">
          <div className="seller-title-group">
            <div className="cart-title-icon">📁</div>
            <div>
              <h2>{t('category.title', { count: total })}</h2>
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
            <h4>{isEditingCategory ? t('category.editTitle') : t('category.createTitle')}</h4>
            <form onSubmit={handleSaveCategory} className="auth-form">
              <div className="form-group">
                <label>{t('category.name')} *</label>
                <input
                  type="text"
                  placeholder={t('category.namePlaceholder')}
                  value={categoryForm.cateName}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, cateName: e.target.value })
                  }
                  required
                  disabled={actionLoading}
                />
                <FieldError name="cateName" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label>{t('category.nameEn')}</label>
                <input
                  type="text"
                  placeholder={t('category.nameEnPlaceholder')}
                  value={categoryForm.cateNameEn}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, cateNameEn: e.target.value })
                  }
                  maxLength={255}
                  disabled={actionLoading}
                />
                <FieldError name="cateNameEn" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label>{t('category.code')} *</label>
                <input
                  type="text"
                  placeholder={t('category.codePlaceholder')}
                  value={categoryForm.cateCode}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, cateCode: e.target.value.toUpperCase() })
                  }
                  required
                  disabled={actionLoading}
                />
                <FieldError name="cateCode" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label>{t('category.image')}</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  disabled={actionLoading || uploadingImg}
                />
                {uploadingImg && <span className="text-muted">{t('category.uploading')}</span>}
                {categoryForm.cateImg != null && (
                  <div className="upload-preview-row">
                    <img
                      src={productService.getImageUrl(categoryForm.cateImg)}
                      alt={t('category.preview')}
                      className="upload-preview-thumb"
                    />
                    <button
                      type="button"
                      className="btn-outline-sm"
                      onClick={() => setCategoryForm((prev) => ({ ...prev, cateImg: null }))}
                    >
                      {t('category.removeImage')}
                    </button>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>{t('category.description')}</label>
                <textarea
                  rows="3"
                  placeholder={t('category.descriptionPlaceholder')}
                  value={categoryForm.cateDes}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, cateDes: e.target.value })
                  }
                  disabled={actionLoading}
                />
                <FieldError name="cateDes" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label>{t('category.descriptionEn')}</label>
                <textarea
                  rows="3"
                  placeholder={t('category.descriptionEnPlaceholder')}
                  value={categoryForm.cateDesEn}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, cateDesEn: e.target.value })
                  }
                  maxLength={255}
                  disabled={actionLoading}
                />
                <FieldError name="cateDesEn" errors={fieldErrors} />
              </div>

              <div className="seller-form-actions">
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={actionLoading || uploadingImg}
                >
                  {actionLoading ? t('common.saving') : isEditingCategory ? t('common.save') : t('category.create')}
                </button>
                {isEditingCategory && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleCancelEdit}
                    disabled={actionLoading}
                  >
                    {t('common.cancel')}
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="seller-list-card">
            <div className="seller-list-header">
              <h4>{t('category.list')}</h4>
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => loadCategories(page)}
                disabled={loadingCategories}
              >
                {t('common.refresh')}
              </button>
            </div>

            {loadingCategories ? (
              <div className="seller-loading">{t('common.loading')}</div>
            ) : categories.length === 0 ? (
              <div className="seller-empty-state">
                <span className="empty-icon">📁</span>
                <p>{t('category.empty')}</p>
              </div>
            ) : (
              <div className="seller-categories-table-wrap">
                <table className="seller-table">
                  <thead>
                    <tr>
                      <th>{t('category.col.image')}</th>
                      <th>{t('category.name')}</th>
                      <th>{t('category.code')}</th>
                      <th>{t('category.description')}</th>
                      <th>{t('user.col.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((cat) => {
                      const cateImgUrl = productService.getImageUrl(cat.cateImg, cat.cateImgUrl);
                      return (
                        <tr key={cat.id}>
                          <td>
                            {cateImgUrl ? (
                              <img src={cateImgUrl} alt={productService.getCategoryLabel(cat, lang)} className="table-thumb-img" loading="lazy" />
                            ) : (
                              <div className="table-thumb-empty" />
                            )}
                          </td>
                          <td>
                            {/* Tên theo ngôn ngữ đang chọn in đậm, tên ngôn ngữ còn lại mờ bên dưới */}
                            <strong>{productService.getCategoryLabel(cat, lang)}</strong>
                            {(isEn ? cat.cateNameEn && cat.cateName : cat.cateNameEn) && (
                              <div className="text-muted">{isEn ? cat.cateName : cat.cateNameEn}</div>
                            )}
                          </td>
                          <td>
                            <span className="code-pill">{cat.cateCode}</span>
                          </td>
                          <td>
                            <span className="desc-preview">
                              {productService.getCategoryDescription(cat, lang) || '—'}
                            </span>
                            {(isEn ? cat.cateDesEn && cat.cateDes : cat.cateDesEn) && (
                              <div className="desc-preview text-muted">{isEn ? cat.cateDes : cat.cateDesEn}</div>
                            )}
                          </td>
                          <td>
                            <div className="table-actions">
                              <button
                                type="button"
                                className="btn-action-edit"
                                onClick={() => handleEditClick(cat)}
                              >
                                {t('category.edit')}
                              </button>
                              <button
                                type="button"
                                className="btn-action-delete"
                                onClick={() => handleDeleteCategory(cat.id)}
                                aria-label={t('common.delete')}
                                title={t('common.delete')}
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

            <Pagination
              page={page}
              pageSize={CATEGORY_PAGE_SIZE}
              total={total}
              disabled={loadingCategories}
              onChange={loadCategories}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
