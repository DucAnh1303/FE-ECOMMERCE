import React, { useState } from 'react';
import { useAuth } from './AuthContext';
import { userService } from '../services/userService';

// Màn hình Đăng nhập và Đăng ký tài khoản (chọn mục đích USER hoặc SELLER_VENDOR)
export function LoginPage({ onBackToGround, onLoginSuccess }) {
  const { login, pendingPurchase, setAuthNotice } = useAuth();

  const [mode, setMode] = useState('login');

  // Form đăng nhập
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Form đăng ký
  const [regUserName, setRegUserName] = useState('');
  const [regNickName, setRegNickName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regRole, setRegRole] = useState('USER');
  const [regApproverUserName, setRegApproverUserName] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  // Trạng thái duyệt tài khoản vendor trả về khi login bị chặn:
  // { kind: 'PENDING' | 'REJECTED', message, rejectReason, supportContact, userName }
  const [approvalNotice, setApprovalNotice] = useState(null);

  // Xử lý đăng nhập
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setApprovalNotice(null);

    if (!userName.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập (userName)');
      return;
    }
    if (!password) {
      setErrorMsg('Vui lòng nhập mật khẩu (password)');
      return;
    }

    setSubmitting(true);
    try {
      const result = await login({ userName, password });
      if (onLoginSuccess) {
        onLoginSuccess(result);
      }
    } catch (err) {
      const code = err?.data?.error;
      if (code === 'ACCOUNT_PENDING_APPROVAL' || code === 'ACCOUNT_REJECTED') {
        // Tài khoản vendor chưa được ADMIN duyệt / đã bị từ chối → hiển thị trạng thái riêng
        setApprovalNotice({
          kind: code === 'ACCOUNT_PENDING_APPROVAL' ? 'PENDING' : 'REJECTED',
          message: err.message,
          rejectReason: err.data?.data?.rejectReason || '',
          supportContact: err.data?.data?.supportContact || '',
          userName: err.data?.data?.userName || userName.trim(),
        });
        return;
      }
      setErrorMsg(
        err?.message ||
          'Đăng nhập thất bại. Vui lòng kiểm tra tài khoản/mật khẩu hoặc kết nối Gateway :8080.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Xử lý đăng ký tài khoản mới
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setApprovalNotice(null);

    if (!regUserName.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập');
      return;
    }
    if (!regEmail.trim()) {
      setErrorMsg('Vui lòng nhập địa chỉ email');
      return;
    }
    if (!regPhone.trim()) {
      setErrorMsg('Vui lòng nhập số điện thoại');
      return;
    }
    if (!regPassword) {
      setErrorMsg('Vui lòng nhập mật khẩu');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp');
      return;
    }

    setSubmitting(true);
    try {
      const created = await userService.createUser({
        userName: regUserName.trim(),
        nickName: regNickName.trim() || regUserName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
        confirmPassword: regConfirmPassword,
        role: regRole,
        ...(regRole === 'SELLER_VENDOR' && regApproverUserName.trim()
          ? { approverUserName: regApproverUserName.trim() }
          : {}),
      });

      setUserName(regUserName.trim());
      setPassword('');
      setMode('login');
      if (created?.status === 'PENDING_APPROVAL') {
        // Vendor tự đăng ký → chờ ADMIN xác nhận, chưa đăng nhập được
        setSuccessMsg('');
        setApprovalNotice({
          kind: 'PENDING',
          justRegistered: true,
          message:
            'Đăng ký tài khoản Người bán hàng (SELLER_VENDOR) thành công! Yêu cầu đã được gửi tới quản trị viên. ' +
            'Bạn có thể đăng nhập sau khi tài khoản được xác nhận.',
          userName: regUserName.trim(),
        });
      } else {
        setSuccessMsg(
          `Đăng ký tài khoản thành công với vai trò ${
            regRole === 'SELLER_VENDOR' ? 'Người bán hàng (SELLER_VENDOR)' : 'Người mua hàng (USER)'
          }! Vui lòng đăng nhập.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err?.message || 'Đăng ký tài khoản thất bại. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-login-wrapper">
      <div className="auth-login-card">
        <div className="auth-login-center">
          <div className="auth-tab-switch">
            <button
              type="button"
              className={`auth-tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setSuccessMsg('');
                setApprovalNotice(null);
              }}
            >
              🔐 Đăng nhập
            </button>
            <button
              type="button"
              className={`auth-tab-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setErrorMsg('');
                setSuccessMsg('');
                setApprovalNotice(null);
              }}
            >
              📝 Đăng ký tài khoản
            </button>
          </div>

          <div className="auth-card-header">
            <h2>{mode === 'login' ? 'Đăng nhập ShopDA' : 'Tạo tài khoản mới'}</h2>
            <p className="auth-subtitle">
              {mode === 'login'
                ? 'Vui lòng đăng nhập tài khoản để tiếp tục'
                : 'Đăng ký tài khoản theo mục đích sử dụng (Người mua hoặc Người bán)'}
            </p>
          </div>

          {errorMsg && (
            <div className="auth-error-box" role="alert">
              <span>⚠️ {errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="auth-success-box" role="alert">
              <span>✅ {successMsg}</span>
            </div>
          )}

          {approvalNotice && (
            <div
              className={`vendor-approval-box ${
                approvalNotice.kind === 'REJECTED' ? 'rejected' : 'pending'
              }`}
              role="alert"
            >
              <strong>
                {approvalNotice.kind === 'REJECTED'
                  ? '⛔ Tài khoản người bán đã bị từ chối'
                  : '⏳ Tài khoản đang chờ xác nhận'}
                {approvalNotice.userName ? ` – ${approvalNotice.userName}` : ''}
              </strong>
              <p>{approvalNotice.message}</p>
              {approvalNotice.kind === 'REJECTED' && approvalNotice.rejectReason && (
                <p>
                  <b>Lý do:</b> {approvalNotice.rejectReason}
                </p>
              )}
              {approvalNotice.kind === 'REJECTED' && (
                <p>
                  Vui lòng liên hệ quản trị viên để được xác nhận lại
                  {approvalNotice.supportContact ? (
                    <>
                      : <b>{approvalNotice.supportContact}</b>
                    </>
                  ) : (
                    '.'
                  )}
                </p>
              )}
              {approvalNotice.kind === 'PENDING' && !approvalNotice.justRegistered && (
                <p className="vendor-approval-hint">
                  Quản trị viên đã nhận được thông báo. Vui lòng thử đăng nhập lại sau khi được duyệt
                  {approvalNotice.supportContact ? ` hoặc liên hệ ${approvalNotice.supportContact}` : ''}.
                </p>
              )}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="auth-form">
              <div className="form-group">
                <label htmlFor="userName">Tên đăng nhập (userName)</label>
                <input
                  id="userName"
                  type="text"
                  placeholder="Nhập userName của bạn..."
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Mật khẩu (password)</label>
                <div className="password-input-wrap">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Nhập mật khẩu..."
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="btn-toggle-pw"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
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

              <button type="submit" className="btn-primary btn-full" disabled={submitting}>
                {submitting
                  ? 'Đang xác thực qua Gateway :8080...'
                  : pendingPurchase
                    ? 'Đăng nhập & Tiếp tục mua hàng →'
                    : 'Đăng nhập & Về trang Ground →'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="auth-form">
              <div className="form-group">
                <label className="form-label-bold">🎯 Mục đích sử dụng tài khoản</label>
                <div className="role-selection-grid">
                  <label
                    className={`role-option-card ${
                      regRole === 'USER' ? 'selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="accountRole"
                      value="USER"
                      checked={regRole === 'USER'}
                      onChange={() => setRegRole('USER')}
                    />
                    <div className="role-card-content">
                      <div className="role-card-header">
                        <span className="role-card-icon">🛍️</span>
                        <strong>Người mua hàng (USER)</strong>
                      </div>
                      <p className="role-card-desc">
                        Tìm kiếm, xem sản phẩm từ tất cả người bán và đặt mua hàng.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`role-option-card ${
                      regRole === 'SELLER_VENDOR' ? 'selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="accountRole"
                      value="SELLER_VENDOR"
                      checked={regRole === 'SELLER_VENDOR'}
                      onChange={() => setRegRole('SELLER_VENDOR')}
                    />
                    <div className="role-card-content">
                      <div className="role-card-header">
                        <span className="role-card-icon">🏪</span>
                        <strong>Người bán hàng (SELLER_VENDOR)</strong>
                      </div>
                      <p className="role-card-desc">
                        Mở gian hàng riêng, tạo danh mục & quản lý sản phẩm đăng bán.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {regRole === 'SELLER_VENDOR' && (
                <div className="form-group">
                  <label htmlFor="regApprover">Quản trị viên duyệt (tuỳ chọn)</label>
                  <input
                    id="regApprover"
                    type="text"
                    placeholder="userName của ADMIN nhận yêu cầu – bỏ trống để gửi mặc định"
                    value={regApproverUserName}
                    onChange={(e) => setRegApproverUserName(e.target.value)}
                    disabled={submitting}
                  />
                  <small className="form-hint">
                    Tài khoản người bán cần được quản trị viên xác nhận trước khi đăng nhập.
                  </small>
                </div>
              )}

              <div className="form-group">
                <label htmlFor="regUserName">Tên đăng nhập *</label>
                <input
                  id="regUserName"
                  type="text"
                  placeholder="ví dụ: seller_shop1"
                  value={regUserName}
                  onChange={(e) => setRegUserName(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label htmlFor="regNickName">Họ và tên / Gian hàng</label>
                <input
                  id="regNickName"
                  type="text"
                  placeholder="ví dụ: Shop Công Nghệ"
                  value={regNickName}
                  onChange={(e) => setRegNickName(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label htmlFor="regEmail">Email *</label>
                <input
                  id="regEmail"
                  type="email"
                  placeholder="example@mail.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label htmlFor="regPhone">Số điện thoại *</label>
                <input
                  id="regPhone"
                  type="tel"
                  placeholder="0912345678"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label htmlFor="regPassword">Mật khẩu *</label>
                <div className="password-input-wrap">
                  <input
                    id="regPassword"
                    type={showRegPassword ? 'text' : 'password'}
                    placeholder="Tối thiểu 6 ký tự..."
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    required
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="btn-toggle-pw"
                    onClick={() => setShowRegPassword((prev) => !prev)}
                    aria-label={showRegPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    title={showRegPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    tabIndex={-1}
                  >
                    <img
                      src={showRegPassword ? '/icons/eye-on.png' : '/icons/eye-off.png'}
                      alt={showRegPassword ? 'Hiện' : 'Ẩn'}
                      className="pw-eye-icon"
                    />
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="regConfirmPassword">Xác nhận mật khẩu *</label>
                <div className="password-input-wrap">
                  <input
                    id="regConfirmPassword"
                    type={showRegConfirmPassword ? 'text' : 'password'}
                    placeholder="Nhập lại mật khẩu..."
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    required
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="btn-toggle-pw"
                    onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                    aria-label={showRegConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                    title={showRegConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    tabIndex={-1}
                  >
                    <img
                      src={showRegConfirmPassword ? '/icons/eye-on.png' : '/icons/eye-off.png'}
                      alt={showRegConfirmPassword ? 'Hiện' : 'Ẩn'}
                      className="pw-eye-icon"
                    />
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary btn-full" disabled={submitting}>
                {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký tài khoản →'}
              </button>
            </form>
          )}

          <div className="auth-footer-actions">
            <button
              type="button"
              className="btn-secondary btn-full"
              onClick={() => {
                setAuthNotice('');
                if (onBackToGround) onBackToGround();
              }}
              disabled={submitting}
            >
              ← Quay lại Ground (Xem danh sách sản phẩm không cần đăng nhập)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
