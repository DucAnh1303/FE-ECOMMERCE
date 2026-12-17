import React, { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';

const SWIPE_THRESHOLD = 40;

/**
 * Ảnh sản phẩm.
 * - variant="card" (thẻ sản phẩm ở danh sách): chỉ hiện ảnh bìa (ảnh đầu), không lướt ảnh —
 *   muốn xem các ảnh khác thì mở popup chi tiết.
 * - variant="stage" (popup chi tiết): ảnh hiện đủ (không cắt) trên nền mờ của chính nó nên khung luôn kín, nút ‹ › trên ảnh, vuốt trên cảm ứng,
 *   phím ← → khi đang focus, dải ảnh nhỏ bên dưới khi showThumbs (không có thì hiện chấm vị trí).
 */
export function ProductImageCarousel({
  images = [],
  alt = '',
  variant = 'card',
  showThumbs = false,
  imgClassName = '',
  children,
}) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const touchStartX = useRef(null);
  // Thẻ sản phẩm chỉ hiện ảnh bìa; bộ ảnh đầy đủ chỉ lướt được trong popup chi tiết
  const browsable = variant !== 'card';
  const count = browsable ? images.length : Math.min(images.length, 1);
  const hasMany = browsable && count > 1;

  // Bộ ảnh đổi (sản phẩm khác, dữ liệu mới) → quay về ảnh đầu
  const imagesKey = images.join('|');
  useEffect(() => {
    setIndex(0);
  }, [imagesKey]);

  const safeIndex = Math.min(index, Math.max(0, count - 1));
  const go = (next) => setIndex(((next % count) + count) % count);

  const handleNav = (e, delta) => {
    e.stopPropagation();
    e.preventDefault();
    go(safeIndex + delta);
  };

  const handleKeyDown = (e) => {
    if (!hasMany) return;
    if (e.key === 'ArrowLeft') handleNav(e, -1);
    else if (e.key === 'ArrowRight') handleNav(e, 1);
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (!hasMany || touchStartX.current == null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) >= SWIPE_THRESHOLD) go(safeIndex + (dx < 0 ? 1 : -1));
  };

  return (
    <div className={`pic pic--${variant}`}>
      <div
        className="pic-stage"
        tabIndex={hasMany ? 0 : undefined}
        onKeyDown={handleKeyDown}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        aria-roledescription={hasMany ? 'carousel' : undefined}
      >
        {count > 0 ? (
          <div className="pic-frame">
            {/* Popup chi tiết: chính ảnh đó phóng to + làm mờ phía sau, lấp phần trống quanh ảnh
                để khung luôn kín mà ảnh vẫn hiện đủ toàn bộ sản phẩm (không cắt) */}
            {browsable && (
              <div
                key={`bg-${images[safeIndex]}`}
                className="pic-backdrop"
                style={{ backgroundImage: `url(${JSON.stringify(images[safeIndex])})` }}
                aria-hidden="true"
              />
            )}
            <img
              key={images[safeIndex]}
              src={images[safeIndex]}
              alt={hasMany ? `${alt} (${safeIndex + 1}/${count})` : alt}
              className={`pic-img ${imgClassName}`}
              loading={variant === 'card' ? 'lazy' : undefined}
              decoding="async"
              draggable={false}
            />
            {hasMany && (
              <>
                <button
                  type="button"
                  className="pic-nav pic-prev"
                  onClick={(e) => handleNav(e, -1)}
                  aria-label={t('ground.prevImage')}
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="pic-nav pic-next"
                  onClick={(e) => handleNav(e, 1)}
                  aria-label={t('ground.nextImage')}
                >
                  ›
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="empty-img-placeholder" />
        )}

        {hasMany && !showThumbs && (
          <div className="pic-dots" onClick={(e) => e.stopPropagation()}>
            {images.map((url, i) => (
              <button
                key={`${url}-${i}`}
                type="button"
                className={`pic-dot ${i === safeIndex ? 'is-active' : ''}`}
                onClick={(e) => handleNav(e, i - safeIndex)}
                aria-label={t('ground.goToImage', { index: i + 1 })}
                aria-current={i === safeIndex ? 'true' : undefined}
              />
            ))}
          </div>
        )}

        {/* Nội dung phủ lên ảnh (badge tồn kho...) */}
        {children}
      </div>

      {/* Popup chi tiết luôn có dải ảnh nhỏ (kể cả khi chỉ 1 ảnh) để mọi sản phẩm cùng một form */}
      {showThumbs && count > 0 && (
        <div className="pic-thumbs">
          {images.map((url, i) => (
            <button
              key={`${url}-${i}`}
              type="button"
              className={`pic-thumb ${i === safeIndex ? 'is-active' : ''}`}
              onClick={() => go(i)}
              aria-label={t('ground.goToImage', { index: i + 1 })}
              aria-current={i === safeIndex ? 'true' : undefined}
            >
              <img src={url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
