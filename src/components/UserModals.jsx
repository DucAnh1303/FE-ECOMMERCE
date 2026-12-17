import React, { useCallback, useEffect, useState } from 'react';
import { userService } from '../services/userService';
import { FieldError } from './FieldError';
import { UserAvatar } from './UserAvatar';
import { Pagination } from './Pagination';
import { useI18n } from '../i18n';

// Bộ ký tự cho mật khẩu ngẫu nhiên (bỏ ký tự dễ nhầm: I l 1 O 0)
const PW_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PW_LOWER = 'abcdefghijkmnopqrstuvwxyz';
const PW_DIGIT = '23456789';
const PW_SPECIAL = '!@#$%&*?';

function randomInt(max) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

/**
 * Mật khẩu ngẫu nhiên đáp ứng PASSWORD_REGEX của BE (6–20 ký tự, ≥1 chữ hoa, ≥1 ký tự đặc biệt):
 * luôn có đủ chữ hoa, chữ thường, số, ký tự đặc biệt rồi trộn ngẫu nhiên.
 */
function generateRandomPassword(length = 8) {
  const all = PW_UPPER + PW_LOWER + PW_DIGIT + PW_SPECIAL;
  const chars = [PW_UPPER, PW_LOWER, PW_DIGIT, PW_SPECIAL].map((set) => set[randomInt(set.length)]);
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const USER_PAGE_SIZE = 20;

/**
 * Popup Detail & Update / Create cho tài khoản
 */
export function AccountDetailModal({
  currentUser,
  isAdmin,
  onClose,
  onOpenUserManage,
  onUserUpdated,
}) {
  const { t } = useI18n();
  const [fieldErrors, setFieldErrors] = useState({});
  const [detail, setDetail] = useState(currentUser || null);
  const [ error, setError] = useState('');
  const [mode, setMode] = useState('DETAIL'); // 'DETAIL' | 'UPDATE' | 'CREATE'
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [formData, setFormData] = useState({
    userName: '',
    nickName: '',
    email: '',
    phone: '',
    currentPassword: '',
    password: '',
    confirmPassword: '',
  });

  const fetchDetail = useCallback(async () => {
    setError('');
    try {
      const data = await userService.getMyProfile();
      if (data) {
        setDetail(data);
        setFormData({
          userName: data.userName || '',
          nickName: data.nickName || '',
          email: data.email || '',
          phone: data.phone || '',
          currentPassword: '',
          password: '',
          confirmPassword: '',
        });
      }
    } catch (err) {
      setError(err?.message || t('user.loadProfileFailed'));
    }
  }, [currentUser?.userId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleOpenUpdate = () => {
    setError('');
    setFieldErrors({});
    setSuccessMsg('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormData({
      userName: detail?.userName || '',
      nickName: detail?.nickName || '',
      email: detail?.email || '',
      phone: detail?.phone || '',
      currentPassword: '',
      password: '',
      confirmPassword: '',
    });
    setMode('UPDATE');
  };

  const handleOpenCreate = () => {
    setError('');
    setFieldErrors({});
    setSuccessMsg('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormData({
      userName: '',
      nickName: '',
      email: '',
      phone: '',
      currentPassword: '',
      password: '',
      confirmPassword: '',
    });
    setMode('CREATE');
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setSuccessMsg('');
    setSaving(true);
    try {
      if (mode === 'UPDATE') {
        const updated = await userService.updateMyProfile(formData);
        setDetail(updated);
        setSuccessMsg(t('user.updated', { user: updated.userName }));
        setMode('DETAIL');
        if (onUserUpdated) onUserUpdated(updated);
      } else if (mode === 'CREATE') {
        const created = await userService.createUser(formData);
        setSuccessMsg(t('user.created', { user: created.userName }));
        setMode('DETAIL');
      }
    } catch (err) {
      setFieldErrors(err?.fields || {});
      setError(err?.message || t('common.actionFailed'));
    } finally {
      setSaving(false);
    }
  };

  // Chọn ảnh là upload ngay (API riêng, không đi cùng nút "Cập nhật" của form)
  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setSuccessMsg('');
    setUploadingAvatar(true);
    try {
      const updated = await userService.uploadMyAvatar(file);
      setDetail(updated);
      setSuccessMsg(t('user.avatarUpdated'));
      if (onUserUpdated) onUserUpdated(updated);
    } catch (err) {
      setError(err?.message || t('common.actionFailed'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const rolesText = Array.isArray(detail?.roles)
    ? detail.roles.join(', ')
    : 'USER';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel modal-user-detail-tall"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3>{t(`user.mode.${mode}`)}</h3>
          <button type="button" className="btn-close" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        {error && (
          <div className="auth-error-box">
            <span>⚠️ {error}</span>
          </div>
        )}

        {successMsg && (
          <div className="user-success-box">
            <span>✅ {successMsg}</span>
          </div>
        )}

        {mode === 'DETAIL' ? (
          <>
            {/* Phần thông tin Detail sắp xếp theo hàng dọc (1 cột), đã bỏ ID */}
            <div className="user-detail-row-list">
              <div className="account-avatar-row">
                <UserAvatar user={detail} className="account-avatar" />
              </div>

              <div className="form-group">
                <label>{t('user.field.userName')}</label>
                <input
                  type="text"
                  value={detail?.userName ?? ''}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>{t('user.field.nickName')}</label>
                <input
                  type="text"
                  value={detail?.nickName || t('user.notSet')}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>{t('user.field.email')}</label>
                <input
                  type="text"
                  value={detail?.email || t('user.notSet')}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>{t('user.field.phone')}</label>
                <input
                  type="text"
                  value={detail?.phone || t('user.notSet')}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>{t('user.field.roles')}</label>
                <input
                  type="text"
                  value={rolesText}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

            </div>

            <div className={`user-detail-actions ${!isAdmin ? 'user-detail-actions-right' : ''}`}>
              <button
                type="button"
                className="btn-outline"
                onClick={handleOpenUpdate}
              >
                {t('user.nav.Update')}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={handleOpenCreate}
                >
                  {t('user.nav.Create')}
                </button>
              )}
            </div>

            {isAdmin && (
              <div className="user-manage-trigger-box">
                <button
                  type="button"
                  className="btn-primary btn-full btn-user-manage"
                  onClick={onOpenUserManage}
                >
                  {t('user.nav.UserManage')}
                </button>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={handleSubmitForm} className="user-detail-row-list">
            {mode === 'UPDATE' && (
              <div className="account-avatar-row">
                <UserAvatar user={detail} className="account-avatar" />
                <div className="account-avatar-actions">
                  <label className={`btn-outline btn-sm${uploadingAvatar || saving ? ' is-disabled' : ''}`}>
                    {uploadingAvatar ? t('user.uploadingAvatar') : t('user.changeAvatar')}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarChange}
                      disabled={uploadingAvatar || saving}
                      hidden
                    />
                  </label>
                  <span className="text-muted">{t('user.avatarHint')}</span>
                </div>
              </div>
            )}

            <div className="form-group">
              <label>{t('user.field.userName')} *</label>
              <input
                type="text"
                value={formData.userName}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, userName: e.target.value }))
                }
                aria-invalid={Boolean(fieldErrors.userName)}
                disabled={mode === 'UPDATE' || saving}
                className={mode === 'UPDATE' ? 'input-fixed-readonly' : ''}
                placeholder={t('user.ph.userName')}
                required
              />
              <FieldError name="userName" errors={fieldErrors} />
            </div>

            <div className="form-group">
              <label>{t('user.field.nickName')}</label>
              <input
                type="text"
                value={formData.nickName}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, nickName: e.target.value }))
                }
                aria-invalid={Boolean(fieldErrors.nickName)}
                disabled={saving}
                placeholder={t('user.ph.nickName')}
              />
              <FieldError name="nickName" errors={fieldErrors} />
            </div>

            <div className="form-group">
              <label>{t('user.field.email')} *</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, email: e.target.value }))
                }
                aria-invalid={Boolean(fieldErrors.email)}
                disabled={saving}
                placeholder="example@domain.com"
                required
              />
              <FieldError name="email" errors={fieldErrors} />
            </div>

            <div className="form-group">
              <label>{t('user.field.phone')} *</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, phone: e.target.value }))
                }
                aria-invalid={Boolean(fieldErrors.phone)}
                disabled={saving}
                placeholder="09xxxxxxxx"
                required
              />
              <FieldError name="phone" errors={fieldErrors} />
            </div>


            {mode === 'UPDATE' && formData.password && (
              <div className="form-group">
                <label>{t('user.field.currentPassword')} *</label>
                <input
                  type="password"
                  value={formData.currentPassword}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, currentPassword: e.target.value }))
                  }
                  aria-invalid={Boolean(fieldErrors.currentPassword)}
                  disabled={saving}
                  autoComplete="current-password"
                  required
                />
                <FieldError name="currentPassword" errors={fieldErrors} />
              </div>
            )}

            <div className="form-group">
              <label>{t('user.field.password')} {mode === 'CREATE' ? '*' : ''}</label>
              <div className="password-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, password: e.target.value }))
                  }
                aria-invalid={Boolean(fieldErrors.password)}
                  disabled={saving}
                  placeholder={
                    mode === 'CREATE'
                      ? t('user.ph.password')
                      : t('user.ph.passwordKeep')
                  }
                  required={mode === 'CREATE'}
                />
                <button
                  type="button"
                  className="btn-toggle-pw"
                  onClick={() => setShowPassword((prev) => !prev)}
                  tabIndex={-1}
                >
                  <img
                    src={showPassword ? '/icons/eye-on.png' : '/icons/eye-off.png'}
                    alt={showPassword ? t('common.hidePassword') : t('common.showPassword')}
                    className="pw-eye-icon"
                  />
                </button>
              </div>
              <FieldError name="password" errors={fieldErrors} />
            </div>

            <div className="form-group">
              <label>{t('user.field.confirmPassword')} {mode === 'CREATE' ? '*' : ''}</label>
              <div className="password-input-wrap">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  disabled={saving}
                  placeholder={t('user.ph.confirmPassword')}
                  required={mode === 'CREATE' || Boolean(formData.password)}
                />
                <button
                  type="button"
                  className="btn-toggle-pw"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  tabIndex={-1}
                >
                  <img
                    src={
                      showConfirmPassword ? '/icons/eye-on.png' : '/icons/eye-off.png'
                    }
                    alt={showConfirmPassword ? t('common.hidePassword') : t('common.showPassword')}
                    className="pw-eye-icon"
                  />
                </button>
              </div>
              <FieldError name="confirmPassword" errors={fieldErrors} />
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setError('');
                  setMode('DETAIL');
                }}
                disabled={saving}
              >
                {t('user.nav.Detail')}
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? t('common.saving') : t(`user.action.${mode}`)}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

const EMPTY_MANAGE_FORM = {
  userName: '',
  nickName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
};

/** ADMIN gốc (seed) — BE không cho đặt lại mật khẩu hay xoá */
const ROOT_ADMIN_ID = 1;

/**
 * Popup UserManage (Chỉ dành cho ADMIN): xem, tạo tài khoản, đặt lại mật khẩu, xoá.
 * ADMIN không sửa hồ sơ/ảnh đại diện của người khác (chỉ chính chủ sửa qua "Thông tin tài khoản").
 */
export function UserManageModal({ currentUserId, onClose }) {
  const { t } = useI18n();
  const [fieldErrors, setFieldErrors] = useState({});
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const size = USER_PAGE_SIZE;
  const [searchForm, setSearchForm] = useState({
    username: '',
    email: '',
    phone: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [activeAction, setActiveAction] = useState('LIST'); // 'LIST' | 'VIEW_DETAIL' | 'CREATE' | 'PASSWORD'
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordCopied, setPasswordCopied] = useState(false);

  const [formData, setFormData] = useState(EMPTY_MANAGE_FORM);

  const loadUserList = useCallback(
    async (pg = page, filters = searchForm) => {
      setLoading(true);
      setError('');
      try {
        const res = await userService.getListUser({
          page: pg,
          size,
          username: filters.username,
          email: filters.email,
          phone: filters.phone,
        });
        setUsers(res.items);
        setTotal(res.total);
        setPage(pg);
      } catch (err) {
        setError(err?.message || t('user.loadListFailed'));
      } finally {
        setLoading(false);
      }
    },
    [page, size, searchForm]
  );

  useEffect(() => {
    loadUserList(1, searchForm);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    loadUserList(1, searchForm);
  };

  const handleViewUserDetail = async (u) => {
    setError('');
    setSuccessMsg('');
    setSelectedUserDetail(u);
    setActiveAction('VIEW_DETAIL');
    try {
      const fresh = await userService.getUserDetail(u.userId);
      if (fresh) setSelectedUserDetail(fresh);
    } catch {
      // Giữ thông tin hiện tại nếu lỗi mạng
    }
  };

  const openForm = (action, form) => {
    setError('');
    setFieldErrors({});
    setSuccessMsg('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormData(form);
    setActiveAction(action);
  };

  const handleStartCreate = () => openForm('CREATE', EMPTY_MANAGE_FORM);

  // Đặt lại mật khẩu: tự tạo sẵn mật khẩu ngẫu nhiên 8 ký tự (điền cả ô xác nhận) và hiện ra
  // để ADMIN xem/sao chép; vẫn sửa tay được, nút 👁 để ẩn/hiện
  const fillGeneratedPassword = () => {
    const pw = generateRandomPassword(8);
    setFormData((p) => ({ ...p, password: pw, confirmPassword: pw }));
    setShowPassword(true);
    setShowConfirmPassword(true);
    setPasswordCopied(false);
  };

  const handleStartResetPassword = (u) => {
    setSelectedUserDetail(u);
    openForm('PASSWORD', { ...EMPTY_MANAGE_FORM, userName: u.userName || '' });
    fillGeneratedPassword();
  };

  const handleCopyPassword = async () => {
    try {
      await navigator.clipboard.writeText(formData.password);
      setPasswordCopied(true);
      setTimeout(() => setPasswordCopied(false), 2000);
    } catch {
      // Clipboard bị chặn (http không phải localhost...) → ADMIN tự bôi đen sao chép
    }
  };

  const canResetPassword = (u) => u.userId !== ROOT_ADMIN_ID;
  const canDelete = (u) => u.userId !== ROOT_ADMIN_ID && u.userId !== currentUserId;

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setSuccessMsg('');
    setSaving(true);
    try {
      if (activeAction === 'CREATE') {
        const created = await userService.createUser(formData);
        setSuccessMsg(t('user.created', { user: created.userName }));
      } else if (activeAction === 'PASSWORD' && selectedUserDetail) {
        await userService.resetUserPassword(selectedUserDetail.userId, formData);
        setSuccessMsg(t('user.passwordReset', { user: selectedUserDetail.userName }));
      }
      setActiveAction('LIST');
      loadUserList(page, searchForm);
    } catch (err) {
      setFieldErrors(err?.fields || {});
      setError(err?.message || t('common.actionFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(t('user.deleteConfirm', { user: u.userName }))) return;
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      await userService.deleteUser(u.userId);
      setSuccessMsg(t('user.deleted', { user: u.userName }));
      setActiveAction('LIST');
      // Xoá phần tử cuối của trang → lùi một trang
      const nextPage = users.length === 1 && page > 1 ? page - 1 : page;
      loadUserList(nextPage, searchForm);
    } catch (err) {
      setError(err?.message || t('common.actionFailed'));
    } finally {
      setSaving(false);
    }
  };

  const headerTitle = t(`user.mode.${activeAction}`);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel modal-user-manage-tall"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3>{headerTitle}</h3>
          <button type="button" className="btn-close" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        {error && (
          <div className="auth-error-box">
            <span>⚠️ {error}</span>
          </div>
        )}

        {successMsg && (
          <div className="user-success-box">
            <span>✅ {successMsg}</span>
          </div>
        )}

        {activeAction === 'LIST' && (
          <div className="user-manage-list-layout">
            <form onSubmit={handleSearchSubmit} className="user-search-bar">
              <input
                type="text"
                placeholder={t('user.ph.searchUserName')}
                value={searchForm.username}
                onChange={(e) =>
                  setSearchForm((p) => ({ ...p, username: e.target.value }))
                }
              />
              <input
                type="text"
                placeholder={t('user.ph.searchEmail')}
                value={searchForm.email}
                onChange={(e) =>
                  setSearchForm((p) => ({ ...p, email: e.target.value }))
                }
              />
              <input
                type="text"
                placeholder={t('user.ph.searchPhone')}
                value={searchForm.phone}
                onChange={(e) =>
                  setSearchForm((p) => ({ ...p, phone: e.target.value }))
                }
              />
              <button type="submit" className="btn-primary">
                {t('common.search')}
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={handleStartCreate}
              >
                {t('user.nav.Create')}
              </button>
            </form>

            <div className="user-manage-middle">
              <div className="user-table-wrap">
                <table className="user-manage-table">
                  <thead>
                    <tr>
                      <th>{t('user.col.userName')}</th>
                      <th>{t('user.col.nickName')}</th>
                      <th>{t('user.col.email')}</th>
                      <th>{t('user.col.phone')}</th>
                      <th>{t('user.col.roles')}</th>
                      <th className="user-row-actions">{t('user.col.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="user-table-empty-cell">
                          {t('common.loading')}
                        </td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="user-table-empty-cell">
                          {t('user.empty')}
                        </td>
                      </tr>
                    ) : (
                      users.map((u, idx) => (
                        <tr key={u.userName || idx}>
                          <td>
                            <strong>{u.userName}</strong>
                          </td>
                          <td className="user-cell-wrap">{u.nickName || '-'}</td>
                          <td className="user-cell-wrap">{u.email || '-'}</td>
                          <td>{u.phone || '-'}</td>
                          <td>
                            <span className="category-badge-inline">
                              {Array.isArray(u.roles) ? u.roles.join(', ') : 'USER'}
                            </span>
                          </td>
                          <td className="user-row-actions">
                            <div className="user-row-actions-inner">
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => handleViewUserDetail(u)}
                            >
                              {t('user.nav.Detail')}
                            </button>
                            <button
                              type="button"
                              className="btn-outline btn-sm"
                              disabled={!canResetPassword(u) || saving}
                              onClick={() => handleStartResetPassword(u)}
                            >
                              {t('user.nav.ResetPassword')}
                            </button>
                            <button
                              type="button"
                              className="btn-danger btn-sm"
                              disabled={!canDelete(u) || saving}
                              onClick={() => handleDeleteUser(u)}
                            >
                              {t('user.nav.Delete')}
                            </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <Pagination
              page={page}
              pageSize={size}
              total={total}
              disabled={loading}
              onChange={(next) => loadUserList(next, searchForm)}
            />
          </div>
        )}

        {activeAction === 'VIEW_DETAIL' && selectedUserDetail && (
          <div>
            <div className="user-detail-row-list">
              <div className="form-group">
                <label>{t('user.field.userName')}</label>
                <input
                  type="text"
                  value={selectedUserDetail.userName ?? ''}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
              <div className="form-group">
                <label>{t('user.field.nickName')}</label>
                <input
                  type="text"
                  value={selectedUserDetail.nickName || t('user.notSet')}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
              <div className="form-group">
                <label>{t('user.field.email')}</label>
                <input
                  type="text"
                  value={selectedUserDetail.email || t('user.notSet')}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
              <div className="form-group">
                <label>{t('user.field.phone')}</label>
                <input
                  type="text"
                  value={selectedUserDetail.phone || t('user.notSet')}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
              <div className="form-group">
                <label>{t('user.field.roles')}</label>
                <input
                  type="text"
                  value={
                    Array.isArray(selectedUserDetail.roles)
                      ? selectedUserDetail.roles.join(', ')
                      : 'USER'
                  }
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setActiveAction('LIST')}
              >
                {t('user.nav.Manage')}
              </button>
              {canDelete(selectedUserDetail) && (
                <button
                  type="button"
                  className="btn-danger"
                  disabled={saving}
                  onClick={() => handleDeleteUser(selectedUserDetail)}
                >
                  {t('user.nav.Delete')}
                </button>
              )}
              {canResetPassword(selectedUserDetail) && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleStartResetPassword(selectedUserDetail)}
                >
                  {t('user.nav.ResetPassword')}
                </button>
              )}
            </div>
          </div>
        )}

        {(activeAction === 'CREATE' || activeAction === 'PASSWORD') && (
          <form onSubmit={handleSaveUser} className="user-detail-row-list">
            <div className="form-group">
              <label>{t('user.field.userName')} *</label>
              <input
                type="text"
                value={formData.userName}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, userName: e.target.value }))
                }
                aria-invalid={Boolean(fieldErrors.userName)}
                disabled={activeAction === 'PASSWORD' || saving}
                className={activeAction === 'PASSWORD' ? 'input-fixed-readonly' : ''}
                placeholder={t('user.ph.userName')}
                required
              />
              <FieldError name="userName" errors={fieldErrors} />
            </div>

            {activeAction === 'CREATE' && (
              <>
                <div className="form-group">
                  <label>{t('user.field.nickName')}</label>
                  <input
                    type="text"
                    value={formData.nickName}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, nickName: e.target.value }))
                    }
                    aria-invalid={Boolean(fieldErrors.nickName)}
                    disabled={saving}
                    placeholder={t('user.ph.nickName')}
                  />
                  <FieldError name="nickName" errors={fieldErrors} />
                </div>

                <div className="form-group">
                  <label>{t('user.field.email')} *</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, email: e.target.value }))
                    }
                    aria-invalid={Boolean(fieldErrors.email)}
                    disabled={saving}
                    placeholder="example@domain.com"
                    required
                  />
                  <FieldError name="email" errors={fieldErrors} />
                </div>

                <div className="form-group">
                  <label>{t('user.field.phone')} *</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, phone: e.target.value }))
                    }
                    aria-invalid={Boolean(fieldErrors.phone)}
                    disabled={saving}
                    placeholder="09xxxxxxxx"
                    required
                  />
                  <FieldError name="phone" errors={fieldErrors} />
                </div>
              </>
            )}

            <div className="form-group">
              <label>{t(activeAction === 'PASSWORD' ? 'user.field.newPassword' : 'user.field.password')} *</label>
              <div className="password-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, password: e.target.value }))
                  }
                aria-invalid={Boolean(fieldErrors.password)}
                  disabled={saving}
                  placeholder={t('user.ph.password')}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="btn-toggle-pw"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t('common.hidePassword') : t('common.showPassword')}
                  title={showPassword ? t('common.hidePassword') : t('common.showPassword')}
                >
                  <img
                    src={showPassword ? '/icons/eye-on.png' : '/icons/eye-off.png'}
                    alt=""
                    className="pw-eye-icon"
                  />
                </button>
              </div>
              <FieldError name="password" errors={fieldErrors} />
              {activeAction === 'PASSWORD' && (
                <>
                  <div className="pw-generate-actions">
                    <button
                      type="button"
                      className="btn-outline btn-sm"
                      onClick={fillGeneratedPassword}
                      disabled={saving}
                    >
                      🎲 {t('user.generatePassword')}
                    </button>
                    <button
                      type="button"
                      className="btn-outline btn-sm"
                      onClick={handleCopyPassword}
                      disabled={saving || !formData.password}
                    >
                      {passwordCopied ? `✓ ${t('user.passwordCopied')}` : `📋 ${t('user.copyPassword')}`}
                    </button>
                  </div>
                  <small className="text-muted">{t('user.generatedPasswordHint')}</small>
                </>
              )}
            </div>

            <div className="form-group">
              <label>{t('user.field.confirmPassword')} *</label>
              <div className="password-input-wrap">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  disabled={saving}
                  placeholder={t('user.ph.confirmPassword')}
                  required
                />
                <button
                  type="button"
                  className="btn-toggle-pw"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  tabIndex={-1}
                >
                  <img
                    src={
                      showConfirmPassword ? '/icons/eye-on.png' : '/icons/eye-off.png'
                    }
                    alt={showConfirmPassword ? t('common.hidePassword') : t('common.showPassword')}
                    className="pw-eye-icon"
                  />
                </button>
              </div>
              <FieldError name="confirmPassword" errors={fieldErrors} />
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setActiveAction('LIST')}
                disabled={saving}
              >
                {t('user.nav.Manage')}
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? t('common.saving') : t(`user.action.${activeAction}`)}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
