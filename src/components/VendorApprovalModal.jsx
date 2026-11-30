import React, { useCallback, useEffect, useState } from 'react';
import { userService } from '../services/userService';

const STATUS_TABS = [
  { key: 'PENDING_APPROVAL', label: '⏳ Chờ duyệt' },
  { key: 'REJECTED', label: '⛔ Đã từ chối' },
  { key: 'ACTIVE', label: '✅ Đã duyệt' },
];

const STATUS_LABEL = {
  PENDING_APPROVAL: 'Chờ duyệt',
  REJECTED: 'Đã từ chối',
  ACTIVE: 'Đã duyệt',
};

function formatTime(value) {
  if (!value) return '-';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString('vi-VN');
}

/**
 * Modal ADMIN duyệt tài khoản SELLER_VENDOR:
 * - GET  /api/v1/user/vendor-approvals?status=...
 * - PUT  /api/v1/user/{id}/approve
 * - PUT  /api/v1/user/{id}/reject  { reason }
 *
 * @param {number} refreshKey  tăng lên khi có thông báo realtime mới → tự tải lại danh sách
 * @param {() => void} onChanged  gọi sau khi approve/reject để navbar cập nhật badge
 */
export function VendorApprovalModal({ onClose, refreshKey = 0, onChanged }) {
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
      setError(err?.message || 'Không tải được danh sách tài khoản người bán');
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
      setSuccessMsg(`Đã chấp nhận tài khoản "${vendor.userName}". Người bán có thể đăng nhập.`);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err?.message || 'Chấp nhận thất bại');
    } finally {
      setActingId(null);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectReason.length > 500) {
      setError('Lý do từ chối tối đa 500 ký tự');
      return;
    }
    setActingId(rejectTarget.userId);
    setError('');
    setSuccessMsg('');
    try {
      await userService.rejectVendor(rejectTarget.userId, rejectReason);
      setSuccessMsg(`Đã từ chối tài khoản "${rejectTarget.userName}".`);
      setRejectTarget(null);
      setRejectReason('');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err?.message || 'Từ chối thất bại');
    } finally {
      setActingId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil((data.total || 0) / size));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel modal-user-manage-tall" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>🔔 Duyệt tài khoản người bán</h3>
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

        <div className="vendor-approval-tabs">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`auth-tab-btn ${status === t.key ? 'active' : ''}`}
              onClick={() => {
                setStatus(t.key);
                setPage(1);
                setRejectTarget(null);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {rejectTarget && (
          <form className="vendor-reject-form" onSubmit={handleConfirmReject}>
            <label htmlFor="rejectReason">
              Lý do từ chối <strong>{rejectTarget.userName}</strong> (tuỳ chọn – người bán sẽ thấy khi đăng nhập)
            </label>
            <textarea
              id="rejectReason"
              rows={3}
              maxLength={500}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ví dụ: Thông tin gian hàng chưa đầy đủ..."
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
                Huỷ
              </button>
              <button type="submit" className="btn-danger btn-sm" disabled={actingId != null}>
                Xác nhận từ chối
              </button>
            </div>
          </form>
        )}

        <div className="user-manage-middle">
          <div className="user-table-wrap">
            <table className="user-manage-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Gian hàng</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Đăng ký lúc</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="user-table-empty-cell">
                      Đang tải...
                    </td>
                  </tr>
                ) : data.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="user-table-empty-cell">
                      Không có tài khoản nào.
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
                      <td>{formatTime(v.createTime)}</td>
                      <td>
                        <span className={`vendor-status-pill ${String(v.status || '').toLowerCase()}`}>
                          {STATUS_LABEL[v.status] || v.status}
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
                            {actingId === v.userId ? '...' : 'Chấp nhận'}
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
                            Từ chối
                          </button>
                        )}
                        {v.status === 'ACTIVE' && <span className="pagination-info">{formatTime(v.reviewedAt)}</span>}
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
            Tổng: <strong>{data.total}</strong> (Trang {page}/{totalPages})
          </span>
          <div className="pagination-controls">
            <button
              type="button"
              className="btn-secondary"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => p - 1)}
            >
              ← Trước
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Sau →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
