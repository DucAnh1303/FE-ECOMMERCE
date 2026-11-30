import React, { useCallback, useEffect, useState } from 'react';
import { userService } from '../services/userService';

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
  const [detail, setDetail] = useState(currentUser || null);
  const [ error, setError] = useState('');
  const [mode, setMode] = useState('DETAIL'); // 'DETAIL' | 'UPDATE' | 'CREATE'
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [formData, setFormData] = useState({
    userName: '',
    nickName: '',
    email: '',
    phone: '',
    avatarUrl: '',
    password: '',
    confirmPassword: '',
  });

  const fetchDetail = useCallback(async () => {
    setError('');
    try {
      const data = await userService.getUserDetail(currentUser?.userId);
      if (data) {
        setDetail(data);
        setFormData({
          userName: data.userName || '',
          nickName: data.nickName || '',
          email: data.email || '',
          phone: data.phone || '',
          avatarUrl: data.avatar || '',
          password: '',
          confirmPassword: '',
        });
      }
    } catch (err) {
      setError(err?.message || 'Không thể tải thông tin tài khoản');
    }
  }, [currentUser?.userId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleOpenUpdate = () => {
    setError('');
    setSuccessMsg('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormData({
      userName: detail?.userName || '',
      nickName: detail?.nickName || '',
      email: detail?.email || '',
      phone: detail?.phone || '',
      avatarUrl: detail?.avatar || '',
      password: '',
      confirmPassword: '',
    });
    setMode('UPDATE');
  };

  const handleOpenCreate = () => {
    setError('');
    setSuccessMsg('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormData({
      userName: '',
      nickName: '',
      email: '',
      phone: '',
      avatarUrl: '',
      password: '',
      confirmPassword: '',
    });
    setMode('CREATE');
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      if (mode === 'UPDATE') {
        const updated = await userService.updateUser(detail.userId, formData);
        setDetail(updated);
        setSuccessMsg('Cập nhật thành công!');
        setMode('DETAIL');
        if (onUserUpdated) onUserUpdated(updated);
      } else if (mode === 'CREATE') {
        const created = await userService.createUser(formData);
        setSuccessMsg(`Tạo tài khoản "${created.userName}" thành công!`);
        setMode('DETAIL');
      }
    } catch (err) {
      const fieldErrors = err?.data?.fields
        ? Object.values(err.data.fields).join(' | ')
        : '';
      setError(fieldErrors || err?.message || 'Thao tác thất bại');
    } finally {
      setSaving(false);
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
          <h3>{mode === 'DETAIL' ? 'Detail' : mode === 'UPDATE' ? 'Update' : 'Create'}</h3>
          <button type="button" className="btn-close" onClick={onClose}>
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
              <div className="form-group">
                <label>Tên đăng nhập</label>
                <input
                  type="text"
                  value={detail?.userName ?? ''}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>Biệt danh</label>
                <input
                  type="text"
                  value={detail?.nickName || 'Chưa cập nhật'}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>Email</label>
                <input
                  type="text"
                  value={detail?.email || 'Chưa cập nhật'}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>Số điện thoại</label>
                <input
                  type="text"
                  value={detail?.phone || 'Chưa cập nhật'}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>Quyền hạn</label>
                <input
                  type="text"
                  value={rolesText}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>

              <div className="form-group">
                <label>Ảnh đại diện</label>
                <input
                  type="text"
                  value={detail?.avatar || 'Mặc định'}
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
                Update
              </button>
              {isAdmin && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={handleOpenCreate}
                >
                  Create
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
                  UserManage
                </button>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={handleSubmitForm} className="user-detail-row-list">
            <div className="form-group">
              <label>Tên đăng nhập *</label>
              <input
                type="text"
                value={formData.userName}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, userName: e.target.value }))
                }
                disabled={mode === 'UPDATE' || saving}
                className={mode === 'UPDATE' ? 'input-fixed-readonly' : ''}
                placeholder="Nhập tên đăng nhập..."
                required
              />
            </div>

            <div className="form-group">
              <label>Biệt danh</label>
              <input
                type="text"
                value={formData.nickName}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, nickName: e.target.value }))
                }
                disabled={saving}
                placeholder="Nhập biệt danh..."
              />
            </div>

            <div className="form-group">
              <label>Email *</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, email: e.target.value }))
                }
                disabled={saving}
                placeholder="example@domain.com"
                required
              />
            </div>

            <div className="form-group">
              <label>Số điện thoại *</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, phone: e.target.value }))
                }
                disabled={saving}
                placeholder="09xxxxxxxx"
                required
              />
            </div>

            <div className="form-group">
              <label>Ảnh đại diện</label>
              <input
                type="text"
                value={formData.avatarUrl}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, avatarUrl: e.target.value }))
                }
                disabled={saving}
                placeholder="https://..."
              />
            </div>

            <div className="form-group">
              <label>Mật khẩu {mode === 'CREATE' ? '*' : ''}</label>
              <div className="password-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, password: e.target.value }))
                  }
                  disabled={saving}
                  placeholder={
                    mode === 'CREATE'
                      ? 'Nhập mật khẩu...'
                      : 'Để trống nếu không đổi mật khẩu'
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
                    alt={showPassword ? 'Hiện' : 'Ẩn'}
                    className="pw-eye-icon"
                  />
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Xác nhận mật khẩu {mode === 'CREATE' ? '*' : ''}</label>
              <div className="password-input-wrap">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                  disabled={saving}
                  placeholder="Nhập lại mật khẩu..."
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
                    alt={showConfirmPassword ? 'Hiện' : 'Ẩn'}
                    className="pw-eye-icon"
                  />
                </button>
              </div>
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
                Detail
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Đang lưu...' : mode === 'UPDATE' ? 'Update' : 'Create'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/**
 * Popup UserManage (Chỉ dành cho ADMIN)
 */
export function UserManageModal({ onClose }) {
  const [users, setUsers] = useState([]);
  const [pageMeta, setPageMeta] = useState({ total: 0, page: 0, pageSize: 20 });
  const [page, setPage] = useState(1);
  const [size] = useState(20);
  const [searchForm, setSearchForm] = useState({
    username: '',
    email: '',
    phone: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [activeAction, setActiveAction] = useState('LIST'); // 'LIST' | 'VIEW_DETAIL' | 'CREATE' | 'UPDATE'
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [formData, setFormData] = useState({
    userName: '',
    nickName: '',
    email: '',
    phone: '',
    avatarUrl: '',
    password: '',
    confirmPassword: '',
  });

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
        setPageMeta({
          total: res.total,
          page: res.page,
          pageSize: res.pageSize,
        });
      } catch (err) {
        setError(err?.message || 'Không thể tải danh sách người dùng.');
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

  const handleStartCreate = () => {
    setError('');
    setSuccessMsg('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormData({
      userName: '',
      nickName: '',
      email: '',
      phone: '',
      avatarUrl: '',
      password: '',
      confirmPassword: '',
    });
    setActiveAction('CREATE');
  };

  const handleStartUpdate = (u) => {
    setError('');
    setSuccessMsg('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setSelectedUserDetail(u);
    setFormData({
      userName: u.userName || '',
      nickName: u.nickName || '',
      email: u.email || '',
      phone: u.phone || '',
      avatarUrl: u.avatar || '',
      password: '',
      confirmPassword: '',
    });
    setActiveAction('UPDATE');
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      if (activeAction === 'CREATE') {
        const created = await userService.createUser(formData);
        setSuccessMsg(`Đã tạo tài khoản "${created.userName}" thành công!`);
        setActiveAction('LIST');
        loadUserList(page, searchForm);
      } else if (activeAction === 'UPDATE' && selectedUserDetail) {
        const updated = await userService.updateUser(
          selectedUserDetail.userId,
          formData
        );
        setSuccessMsg(`Đã cập nhật tài khoản "${updated.userName}" thành công!`);
        setActiveAction('LIST');
        loadUserList(page, searchForm);
      }
    } catch (err) {
      const fieldErrors = err?.data?.fields
        ? Object.values(err.data.fields).join(' | ')
        : '';
      setError(fieldErrors || err?.message || 'Không thể lưu thông tin người dùng');
    } finally {
      setSaving(false);
    }
  };

  const headerTitle =
    activeAction === 'LIST'
      ? 'Manage'
      : activeAction === 'VIEW_DETAIL'
        ? 'Detail'
        : activeAction === 'CREATE'
          ? 'Create'
          : 'Update';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel modal-user-manage-tall"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3>{headerTitle}</h3>
          <button type="button" className="btn-close" onClick={onClose}>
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
                placeholder="Username..."
                value={searchForm.username}
                onChange={(e) =>
                  setSearchForm((p) => ({ ...p, username: e.target.value }))
                }
              />
              <input
                type="text"
                placeholder="Email..."
                value={searchForm.email}
                onChange={(e) =>
                  setSearchForm((p) => ({ ...p, email: e.target.value }))
                }
              />
              <input
                type="text"
                placeholder="Số điện thoại..."
                value={searchForm.phone}
                onChange={(e) =>
                  setSearchForm((p) => ({ ...p, phone: e.target.value }))
                }
              />
              <button type="submit" className="btn-primary">
                Tìm kiếm
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={handleStartCreate}
              >
                Create
              </button>
            </form>

            <div className="user-manage-middle">
              <div className="user-table-wrap">
                <table className="user-manage-table">
                  <thead>
                    <tr>
                      <th>Username</th>
                      <th>NickName</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Roles</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="user-table-empty-cell">
                          Đang tải...
                        </td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="user-table-empty-cell">
                          Chưa có tài khoản nào.
                        </td>
                      </tr>
                    ) : (
                      users.map((u, idx) => (
                        <tr key={u.userName || idx}>
                          <td>
                            <strong>{u.userName}</strong>
                          </td>
                          <td>{u.nickName || '-'}</td>
                          <td>{u.email || '-'}</td>
                          <td>{u.phone || '-'}</td>
                          <td>
                            <span className="category-badge-inline">
                              {Array.isArray(u.roles) ? u.roles.join(', ') : 'USER'}
                            </span>
                          </td>
                          <td className="user-row-actions">
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => handleViewUserDetail(u)}
                            >
                              Detail
                            </button>
                            <button
                              type="button"
                              className="btn-outline btn-sm"
                              disabled={u.userId === 1}
                              onClick={() => handleStartUpdate(u)}
                            >
                              Update
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="pagination-bar user-manage-pagination">
              <span className="pagination-info">
                Tổng: <strong>{users.length}</strong> (Trang {page} • size{' '}
                {pageMeta.pageSize})
              </span>
              <div className="pagination-controls">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={page <= 1 || loading}
                  onClick={() => {
                    const prev = page - 1;
                    setPage(prev);
                    loadUserList(prev, searchForm);
                  }}
                >
                  ← Trang trước
                </button>
                <span className="page-indicator">Trang {page}</span>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={users.length < size || loading}
                  onClick={() => {
                    const next = page + 1;
                    setPage(next);
                    loadUserList(next, searchForm);
                  }}
                >
                  Trang sau →
                </button>
              </div>
            </div>
          </div>
        )}

        {activeAction === 'VIEW_DETAIL' && selectedUserDetail && (
          <div>
            <div className="user-detail-row-list">
              <div className="form-group">
                <label>Tên đăng nhập</label>
                <input
                  type="text"
                  value={selectedUserDetail.userName ?? ''}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
              <div className="form-group">
                <label>Biệt danh</label>
                <input
                  type="text"
                  value={selectedUserDetail.nickName || 'Chưa cập nhật'}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input
                  type="text"
                  value={selectedUserDetail.email || 'Chưa cập nhật'}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
              <div className="form-group">
                <label>Số điện thoại</label>
                <input
                  type="text"
                  value={selectedUserDetail.phone || 'Chưa cập nhật'}
                  readOnly
                  disabled
                  className="input-fixed-readonly"
                />
              </div>
              <div className="form-group">
                <label>Quyền hạn</label>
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
                Manage
              </button>
              {selectedUserDetail.userId !== 1 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleStartUpdate(selectedUserDetail)}
                >
                  Update
                </button>
              )}
            </div>
          </div>
        )}

        {(activeAction === 'CREATE' || activeAction === 'UPDATE') && (
          <form onSubmit={handleSaveUser} className="user-detail-row-list">
            <div className="form-group">
              <label>Tên đăng nhập *</label>
              <input
                type="text"
                value={formData.userName}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, userName: e.target.value }))
                }
                disabled={activeAction === 'UPDATE' || saving}
                className={activeAction === 'UPDATE' ? 'input-fixed-readonly' : ''}
                placeholder="Nhập tên đăng nhập..."
                required
              />
            </div>

            <div className="form-group">
              <label>Biệt danh</label>
              <input
                type="text"
                value={formData.nickName}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, nickName: e.target.value }))
                }
                disabled={saving}
                placeholder="Nhập biệt danh..."
              />
            </div>

            <div className="form-group">
              <label>Email *</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, email: e.target.value }))
                }
                disabled={saving}
                placeholder="example@domain.com"
                required
              />
            </div>

            <div className="form-group">
              <label>Số điện thoại *</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, phone: e.target.value }))
                }
                disabled={saving}
                placeholder="09xxxxxxxx"
                required
              />
            </div>

            <div className="form-group">
              <label>Mật khẩu {activeAction === 'CREATE' ? '*' : ''}</label>
              <div className="password-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, password: e.target.value }))
                  }
                  disabled={saving}
                  placeholder={
                    activeAction === 'CREATE'
                      ? 'Nhập mật khẩu...'
                      : 'Để trống nếu không đổi mật khẩu'
                  }
                  required={activeAction === 'CREATE'}
                />
                <button
                  type="button"
                  className="btn-toggle-pw"
                  onClick={() => setShowPassword((prev) => !prev)}
                  tabIndex={-1}
                >
                  <img
                    src={showPassword ? '/icons/eye-on.png' : '/icons/eye-off.png'}
                    alt={showPassword ? 'Hiện' : 'Ẩn'}
                    className="pw-eye-icon"
                  />
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Xác nhận mật khẩu {activeAction === 'CREATE' ? '*' : ''}</label>
              <div className="password-input-wrap">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                  disabled={saving}
                  placeholder="Nhập lại mật khẩu..."
                  required={activeAction === 'CREATE' || Boolean(formData.password)}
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
                    alt={showConfirmPassword ? 'Hiện' : 'Ẩn'}
                    className="pw-eye-icon"
                  />
                </button>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setActiveAction('LIST')}
                disabled={saving}
              >
                Manage
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving
                  ? 'Đang lưu...'
                  : activeAction === 'CREATE'
                    ? 'Create'
                    : 'Update'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
