import React from 'react';
import { useT } from '../i18n';

/** Dãy số trang rút gọn: 1 … 4 5 6 … 20 */
function pageItems(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const items = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...items].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const result = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push(`gap-${p}`);
    result.push(p);
  });
  return result;
}

/**
 * Phân trang dùng chung cho bảng (admin, người bán, đơn hàng).
 * page bắt đầu từ 1, total là tổng số bản ghi (PageResponse.total của BE).
 */
export function Pagination({ page, pageSize, total, onChange, disabled = false, pageSizeOptions, onPageSizeChange }) {
  const t = useT();
  const totalPages = Math.max(1, Math.ceil((total || 0) / Math.max(1, pageSize)));
  if (total <= 0) return null;

  const go = (next) => {
    if (next >= 1 && next <= totalPages && next !== page && !disabled) onChange(next);
  };

  return (
    <nav className="pager" aria-label={t('pagination.label')}>
      <div className="pager-controls">
        <button type="button" className="pager-btn" onClick={() => go(page - 1)}
          disabled={disabled || page <= 1} aria-label={t('pagination.prev')}>
          ‹
        </button>
        {pageItems(page, totalPages).map((item) =>
          typeof item === 'string' ? (
            <span key={item} className="pager-gap" aria-hidden="true">…</span>
          ) : (
            <button key={item} type="button"
              className={`pager-btn${item === page ? ' is-active' : ''}`}
              onClick={() => go(item)} disabled={disabled}
              aria-current={item === page ? 'page' : undefined}>
              {item}
            </button>
          )
        )}
        <button type="button" className="pager-btn" onClick={() => go(page + 1)}
          disabled={disabled || page >= totalPages} aria-label={t('pagination.next')}>
          ›
        </button>
      </div>
      {pageSizeOptions && onPageSizeChange && (
        <label className="pager-size">
          {t('pagination.pageSize')}
          <select value={pageSize} onChange={(e) => onPageSizeChange(Number(e.target.value))} disabled={disabled}>
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
      )}
    </nav>
  );
}
