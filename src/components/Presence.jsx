import React, { useEffect, useRef, useState } from 'react';

// Khớp --duration-exit trong styles/tokens.css
const EXIT_MS = 260;

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Giữ nội dung thêm một nhịp sau khi `show` chuyển false để chạy animation đóng
 * (.presence.is-closing trong styles/base.css), rồi mới gỡ khỏi DOM.
 * Dùng: <Presence show={open}><MyModal onClose={() => setOpen(false)} /></Presence>
 */
export function Presence({ show, children }) {
  const [mounted, setMounted] = useState(show);
  const [closing, setClosing] = useState(false);
  const lastChildren = useRef(children);

  if (show) lastChildren.current = children;

  useEffect(() => {
    if (show) {
      setMounted(true);
      setClosing(false);
      return undefined;
    }
    if (!mounted) return undefined;
    if (prefersReducedMotion()) {
      setMounted(false);
      return undefined;
    }
    setClosing(true);
    const timer = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, EXIT_MS);
    return () => clearTimeout(timer);
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mounted) return null;
  return (
    <div className={`presence${closing ? ' is-closing' : ''}`} aria-hidden={closing || undefined}>
      {show ? children : lastChildren.current}
    </div>
  );
}
