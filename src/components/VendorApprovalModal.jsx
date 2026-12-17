import React, { useCallback, useEffect, useState } from 'react';
import { userService } from '../services/userService';
import { Pagination } from './Pagination';
import { useI18n } from '../i18n';

const STATUS_TABS = [
  { key: 'PENDING_APPROVAL', icon: '⏳' },
  { key: 'REJECTED', icon: '⛔' },
  { key: 'ACTIVE', icon: '✅' },
];

function formatTime(value, locale) {
  if (!value) return '-';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString(locale);
}

/**
 * Modal ADMIN duyệt tài khoản SELLER_VENDOR:
 * - GET  /api/v1/user/vendor-approvals?status=...
 * - POST /api/v1/user/{id}/approve
 * - POST /api/v1/user/{id}/reject  { reason }
 *
 * @param {number} refreshKey  tăng lên khi có thông báo realtime mới → tự tải lại danh sách
 * @param {() => void} onChanged  gọi sau khi approve/reject để navbar cập nhật badge
 */
export function VendorApprovalModal({ onClose, refreshKey = 0, onChanged }) {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState('PENDING_APPROVAL');
  const [page, setPage] = useState(1);
  const [size] = useState(20);
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [actingId, setActingId] = useState(null);
  // Vendor đang được nhập lý do từ chối
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await userService.getVendorApprovals({ status, page, size });
      setData(res);
    } catch (err) {
      setError(err?.message || t('vendor.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [status, page, size]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const handleApprove = async (vendor) => {
    setActingId(vendor.userId);
    setError('');
    setSuccessMsg('');
    try {
      await userService.approveVendor(vendor.userId);
      setSuccessMsg(t('vendor.approved', { user: vendor.userName }));
      await load();
      onChanged?.();
    } catch (err) {
      setError(err?.message || t('vendor.approveFailed'));
    } finally {
      setActingId(null);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setActingId(rejectTarget.userId);
    setError('');
    setSuccessMsg('');
    try {
      await userService.rejectVendor(rejectTarget.userId, rejectReason);
      setSuccessMsg(t('vendor.rejected', { user: rejectTarget.userName }));
      setRejectTarget(null);
      setRejectReason('');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err?.message || t('vendor.rejectFailed'));
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel modal-user-manage-tall" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{t('vendor.title')}</h3>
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

        <div className="vendor-approval-tabs">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`auth-tab-btn ${status === tab.key ? 'active' : ''}`}
              onClick={() => {
                setStatus(tab.key);
                setPage(1);
                setRejectTarget(null);
              }}
            >
              {tab.icon} {t(`vendor.status.${tab.key}`)}
            </button>
          ))}
        </div>

        {rejectTarget && (
          <form className="vendor-reject-form fade-in" onSubmit={handleConfirmReject}>
            <label htmlFor="rejectReason">
              {t('vendor.rejectReasonFor')} <strong>{rejectTarget.userName}</strong> {t('vendor.rejectReasonHint')}
            </label>
            <textarea
              id="rejectReason"
              rows={3}
              maxLength={500}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={t('vendor.rejectPlaceholder')}
              autoFocus
            />
            <div className="vendor-reject-actions">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason('');
                }}
              >
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn-danger btn-sm" disabled={actingId != null}>
                {t('vendor.confirmReject')}
              </button>
            </div>
          </form>
        )}

        <div className="user-manage-middle">
          <div className="user-table-wrap">
            <table className="user-manage-table">
              <thead>
                <tr>
                  <th>{t('user.col.userName')}</th>
                  <th>{t('vendor.shop')}</th>
                  <th>{t('user.col.email')}</th>
                  <th>{t('user.col.phone')}</th>
                  <th>{t('vendor.registeredAt')}</th>
                  <th>{t('vendor.statusCol')}</th>
                  <th>{t('user.col.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="user-table-empty-cell">
                      {t('common.loading')}
                    </td>
                  </tr>
                ) : data.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="user-table-empty-cell">
                      {t('vendor.empty')}
                    </td>
                  </tr>
                ) : (
                  data.items.map((v) => (
                    <tr key={v.userId}>
                      <td>
                        <strong>{v.userName}</strong>
                      </td>
                      <td>{v.nickName || '-'}</td>
                      <td>{v.email || '-'}</td>
                      <td>{v.phone || '-'}</td>
                      <td>{formatTime(v.createTime, locale)}</td>
                      <td>
                        <span className={`vendor-status-pill ${String(v.status || '').toLowerCase()}`}>
                          {t(`vendor.status.${v.status}`)}
                        </span>
                        {v.status === 'REJECTED' && v.rejectReason && (
                          <div className="vendor-reject-reason" title={v.rejectReason}>
                            {v.rejectReason}
                          </div>
                        )}
                      </td>
                      <td className="user-row-actions">
                        {(v.status === 'PENDING_APPROVAL' || v.status === 'REJECTED') && (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            disabled={actingId != null}
                            onClick={() => handleApprove(v)}
                          >
                            {actingId === v.userId ? '...' : t('vendor.approve')}
                          </button>
                        )}
                        {v.status === 'PENDING_APPROVAL' && (
                          <button
                            type="button"
                            className="btn-danger btn-sm"
                            disabled={actingId != null}
                            onClick={() => {
                              setRejectTarget(v);
                              setRejectReason('');
                            }}
                          >
                            {t('vendor.reject')}
                          </button>
                        )}
                        {v.status === 'ACTIVE' && <span className="pagination-info">{formatTime(v.reviewedAt, locale)}</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <Pagination page={page} pageSize={size} total={data.total} onChange={setPage} disabled={loading} />
      </div>
    </div>
  );
}
