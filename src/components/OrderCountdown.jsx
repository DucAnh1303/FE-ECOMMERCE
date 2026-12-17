import { useEffect, useState } from 'react';
import { useT } from '../i18n';

/** Số giây còn lại đến mốc ISO `until` (null nếu không có mốc), cập nhật mỗi giây. */
export function useCountdown(until) {
  const target = until ? Date.parse(until) : null;
  const calc = () => (target ? Math.max(0, Math.floor((target - Date.now()) / 1000)) : null);
  const [left, setLeft] = useState(calc);

  useEffect(() => {
    setLeft(calc());
    if (!target) return undefined;
    const timer = setInterval(() => {
      const next = calc();
      setLeft(next);
      if (next === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return left;
}

const pad = (n) => String(n).padStart(2, '0');

/** Đồng hồ đếm ngược thời gian giữ hàng. Gọi onExpire một lần khi về 0. */
export function OrderCountdown({ until, onExpire }) {
  const t = useT();
  const left = useCountdown(until);

  useEffect(() => {
    if (left === 0 && onExpire) onExpire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left === 0]);

  if (left === null) return null;
  const urgent = left <= 60;
  return (
    <span className={`order-countdown${urgent ? ' is-urgent' : ''}${left === 0 ? ' is-over' : ''}`}>
      {left === 0
        ? t('order.countdownOver')
        : t('order.countdown', { time: `${pad(Math.floor(left / 60))}:${pad(left % 60)}` })}
    </span>
  );
}
