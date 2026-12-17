import { useCallback, useEffect, useRef } from 'react';

/**
 * Gọi onLoadMore khi phần tử canh (sentinel) lọt vào vùng nhìn thấy (cách đáy rootMargin).
 * Trả về callback ref gắn vào sentinel. Không có IntersectionObserver → không làm gì
 * (màn hình vẫn có nút "Tải thêm" dự phòng).
 */
export function useInfiniteScroll(onLoadMore, { enabled = true, rootMargin = '400px 0px' } = {}) {
  const callbackRef = useRef(onLoadMore);
  const observerRef = useRef(null);
  const nodeRef = useRef(null);

  callbackRef.current = onLoadMore;

  const disconnect = () => {
    observerRef.current?.disconnect();
    observerRef.current = null;
  };

  const observe = useCallback(() => {
    disconnect();
    if (!enabled || !nodeRef.current || typeof IntersectionObserver === 'undefined') return;
    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) callbackRef.current();
      },
      { rootMargin }
    );
    observerRef.current.observe(nodeRef.current);
  }, [enabled, rootMargin]);

  useEffect(() => {
    observe();
    return disconnect;
  }, [observe]);

  return useCallback(
    (node) => {
      nodeRef.current = node;
      observe();
    },
    [observe]
  );
}
