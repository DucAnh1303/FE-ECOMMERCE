import React, { useState } from 'react';
import { useAuth } from './AuthContext';
import { userService } from '../services/userService';
import { FieldError, fieldErrorProps } from '../components/FieldError';
import { useT } from '../i18n';

function PasswordInput({ id, value, onChange, placeholder, autoComplete, disabled, errors, name }) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-input-wrap">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        disabled={disabled}
        {...fieldErrorProps(name, errors)}
      />
      <button
        type="button"
        className="btn-toggle-pw"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? t('common.hidePassword') : t('common.showPassword')}
        title={visible ? t('common.hidePassword') : t('common.showPassword')}
        tabIndex={-1}
      >
        <img
          src={visible ? '/icons/eye-on.png' : '/icons/eye-off.png'}
          alt={visible ? t('common.shown') : t('common.hidden')}
          className="pw-eye-icon"
        />
      </button>
    </div>
  );
}

// Màn hình Đăng nhập và Đăng ký tài khoản (chọn mục đích USER hoặc SELLER_VENDOR)
export function LoginPage({ onBackToGround, onLoginSuccess }) {
  const t = useT();
  const { login, pendingPurchase, authNotice, setAuthNotice } = useAuth();

  const [mode, setMode] = useState('login');

  // Form đăng nhập
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');

  // Form đăng ký
  const [regUserName, setRegUserName] = useState('');
  const [regNickName, setRegNickName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regRole, setRegRole] = useState('USER');
  const [regApproverUserName, setRegApproverUserName] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  // Lỗi validation theo từng ô (ApiError.fields, BE đã dịch)
  const [fieldErrors, setFieldErrors] = useState({});
  // Trạng thái duyệt tài khoản vendor trả về khi login bị chặn:
  // { kind: 'PENDING' | 'REJECTED', message, rejectReason, supportContact, userName, justRegistered }
  const [approvalNotice, setApprovalNotice] = useState(null);

  const resetMessages = () => {
    setErrorMsg('');
    setSuccessMsg('');
    setFieldErrors({});
    setApprovalNotice(null);
  };

  const switchMode = (next) => {
    setMode(next);
    resetMessages();
  };

  const showApiError = (err, fallbackKey) => {
    if (err?.fields) {
      setFieldErrors(err.fields);
    }
    // Lỗi validation: thông báo chung + lỗi cạnh từng ô; lỗi khác: message của BE
    setErrorMsg(err?.message || t(fallbackKey));
  };

  // Xử lý đăng nhập
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      const result = await login({ userName, password });
      if (onLoginSuccess) {
        onLoginSuccess(result);
      }
    } catch (err) {
      const code = err?.error;
      if (code === 'ACCOUNT_PENDING_APPROVAL' || code === 'ACCOUNT_REJECTED') {
        // Tài khoản vendor chưa được ADMIN duyệt / đã bị từ chối → hiển thị trạng thái riêng
        const info = err.data?.data || {};
        setApprovalNotice({
          kind: code === 'ACCOUNT_PENDING_APPROVAL' ? 'PENDING' : 'REJECTED',
          message: err.message,
          rejectReason: info.rejectReason || '',
          supportContact: info.supportContact || '',
          userName: info.userName || userName.trim(),
        });
        return;
      }
      showApiError(err, 'auth.loginFailed');
    } finally {
      setSubmitting(false);
    }
  };

  // Xử lý đăng ký tài khoản mới (định dạng từng ô do BE kiểm tra và trả về theo field)
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    resetMessages();
    if (regPassword !== regConfirmPassword) {
      setFieldErrors({ confirmPassword: t('auth.passwordMismatch') });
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
        setApprovalNotice({
          kind: 'PENDING',
          justRegistered: true,
          message: t('auth.vendorRegistered'),
          userName: regUserName.trim(),
        });
      } else {
        setSuccessMsg(t('auth.registerSuccess', { role: t(`roles.${regRole}`) }));
      }
    } catch (err) {
      showApiError(err, 'auth.registerFailed');
    } finally {
      setSubmitting(false);
    }
  };

  const roleCard = (role, icon) => (
    <label className={`role-option-card ${regRole === role ? 'selected' : ''}`}>
      <input
        type="radio"
        name="accountRole"
        value={role}
        checked={regRole === role}
        onChange={() => setRegRole(role)}
      />
      <div className="role-card-content">
        <div className="role-card-header">
          <span className="role-card-icon">{icon}</span>
          <strong>{role === 'USER' ? t('auth.buyerTitle') : t('auth.sellerTitle')}</strong>
        </div>
        <p className="role-card-desc">{role === 'USER' ? t('auth.buyerDesc') : t('auth.sellerDesc')}</p>
      </div>
    </label>
  );

  return (
    <div className="auth-login-wrapper">
      <div className="auth-login-card slide-up-in">
        <div className="auth-login-center">
          <div className="auth-tab-switch">
            <button
              type="button"
              className={`auth-tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => switchMode('login')}
            >
              {t('auth.tabLogin')}
            </button>
            <button
              type="button"
              className={`auth-tab-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => switchMode('register')}
            >
              {t('auth.tabRegister')}
            </button>
          </div>

          <div className="auth-card-header">
            <h2>{mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}</h2>
            <p className="auth-subtitle">
              {mode === 'login' ? t('auth.loginSubtitle') : t('auth.registerSubtitle')}
            </p>
          </div>

          {authNotice && !errorMsg && (
            <div className="auth-error-box" role="status">
              <span>🔒 {t(authNotice)}</span>
            </div>
          )}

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
              className={`vendor-approval-box ${approvalNotice.kind === 'REJECTED' ? 'rejected' : 'pending'}`}
              role="alert"
            >
              <strong>
                {approvalNotice.kind === 'REJECTED' ? t('auth.vendorRejectedTitle') : t('auth.vendorPendingTitle')}
                {approvalNotice.userName ? ` – ${approvalNotice.userName}` : ''}
              </strong>
              <p>{approvalNotice.message}</p>
              {approvalNotice.kind === 'REJECTED' && approvalNotice.rejectReason && (
                <p>
                  <b>{t('auth.rejectReason')}</b> {approvalNotice.rejectReason}
                </p>
              )}
              {approvalNotice.kind === 'REJECTED' && (
                <p>
                  {t('auth.contactAdmin')}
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
                  {t('auth.pendingHint')}
                  {approvalNotice.supportContact
                    ? t('auth.pendingHintContact', { contact: approvalNotice.supportContact })
                    : ''}
                  .
                </p>
              )}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="auth-form">
              <div className="form-group">
                <label htmlFor="userName">{t('auth.userName')}</label>
                <input
                  id="userName"
                  type="text"
                  placeholder={t('auth.userNamePlaceholder')}
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  required
                  disabled={submitting}
                  {...fieldErrorProps('userName', fieldErrors)}
                />
                <FieldError name="userName" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label htmlFor="password">{t('auth.password')}</label>
                <PasswordInput
                  id="password"
                  name="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth.passwordPlaceholder')}
                  autoComplete="current-password"
                  disabled={submitting}
                  errors={fieldErrors}
                />
                <FieldError name="password" errors={fieldErrors} />
              </div>

              <button type="submit" className="btn-primary btn-full" disabled={submitting}>
                {submitting
                  ? t('auth.loggingIn')
                  : pendingPurchase
                    ? t('auth.loginAndContinue')
                    : t('auth.loginAndBack')}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="auth-form" noValidate>
              <div className="form-group">
                <label className="form-label-bold">{t('auth.purpose')}</label>
                <div className="role-selection-grid">
                  {roleCard('USER', '🛍️')}
                  {roleCard('SELLER_VENDOR', '🏪')}
                </div>
              </div>

              {regRole === 'SELLER_VENDOR' && (
                <div className="form-group fade-in">
                  <label htmlFor="regApprover">{t('auth.approver')}</label>
                  <input
                    id="regApprover"
                    type="text"
                    placeholder={t('auth.approverPlaceholder')}
                    value={regApproverUserName}
                    onChange={(e) => setRegApproverUserName(e.target.value)}
                    disabled={submitting}
                    {...fieldErrorProps('approverUserName', fieldErrors)}
                  />
                  <FieldError name="approverUserName" errors={fieldErrors} />
                  <small className="form-hint">{t('auth.approverHint')}</small>
                </div>
              )}

              <div className="form-group">
                <label htmlFor="regUserName">{t('auth.regUserName')}</label>
                <input
                  id="regUserName"
                  type="text"
                  placeholder={t('auth.regUserNamePlaceholder')}
                  value={regUserName}
                  onChange={(e) => setRegUserName(e.target.value)}
                  autoComplete="username"
                  disabled={submitting}
                  {...fieldErrorProps('userName', fieldErrors)}
                />
                <FieldError name="userName" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label htmlFor="regNickName">{t('auth.nickName')}</label>
                <input
                  id="regNickName"
                  type="text"
                  placeholder={t('auth.nickNamePlaceholder')}
                  value={regNickName}
                  onChange={(e) => setRegNickName(e.target.value)}
                  disabled={submitting}
                  {...fieldErrorProps('nickName', fieldErrors)}
                />
                <FieldError name="nickName" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label htmlFor="regEmail">{t('auth.email')}</label>
                <input
                  id="regEmail"
                  type="email"
                  placeholder="example@mail.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  autoComplete="email"
                  disabled={submitting}
                  {...fieldErrorProps('email', fieldErrors)}
                />
                <FieldError name="email" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label htmlFor="regPhone">{t('auth.phone')}</label>
                <input
                  id="regPhone"
                  type="tel"
                  placeholder="0912345678"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  autoComplete="tel"
                  disabled={submitting}
                  {...fieldErrorProps('phone', fieldErrors)}
                />
                <FieldError name="phone" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label htmlFor="regPassword">{t('auth.regPassword')}</label>
                <PasswordInput
                  id="regPassword"
                  name="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder={t('auth.regPasswordPlaceholder')}
                  autoComplete="new-password"
                  disabled={submitting}
                  errors={fieldErrors}
                />
                <FieldError name="password" errors={fieldErrors} />
              </div>

              <div className="form-group">
                <label htmlFor="regConfirmPassword">{t('auth.confirmPassword')}</label>
                <PasswordInput
                  id="regConfirmPassword"
                  name="confirmPassword"
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder={t('auth.confirmPasswordPlaceholder')}
                  autoComplete="new-password"
                  disabled={submitting}
                  errors={fieldErrors}
                />
                <FieldError name="confirmPassword" errors={fieldErrors} />
              </div>

              <button type="submit" className="btn-primary btn-full" disabled={submitting}>
                {submitting ? t('auth.registering') : t('auth.registerSubmit')}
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
              {t('auth.backToGround')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
