import { Client } from '@stomp/stompjs';
import { REQUEST_BASE_URL, getAccessToken } from '../api/gatewayClient';

/**
 * Kết nối realtime tới be_service_notice (STOMP over WebSocket) qua Gateway: /ws/notice
 *
 * - Mặc định nối cùng origin với trang (/ws/notice): dev đi qua Vite proxy, production qua nginx.
 *   Nếu đặt VITE_API_BASE_URL thì nối thẳng tới đó.
 * - CONNECT gửi header Authorization: Bearer <accessToken> (lấy mới mỗi lần reconnect).
 * - Kênh cá nhân dạng /user/queue/** (vd: /user/queue/vendor-approval chỉ ADMIN được subscribe).
 *
 * Dùng: const off = noticeSocket.subscribe('/user/queue/vendor-approval', (msg) => ...); off();
 */
function resolveWsUrl() {
  if (REQUEST_BASE_URL) {
    return `${REQUEST_BASE_URL.replace(/^http/, 'ws')}/ws/notice`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}/ws/notice`;
}

let client = null;
// destination -> Set<callback>
const listeners = new Map();
// destination -> StompSubscription đang active trên kết nối hiện tại
const activeSubs = new Map();

function subscribeOnClient(destination) {
  if (!client?.connected || activeSubs.has(destination)) return;
  const sub = client.subscribe(destination, (frame) => {
    let payload;
    try {
      payload = JSON.parse(frame.body);
    } catch {
      payload = { content: frame.body };
    }
    (listeners.get(destination) || []).forEach((cb) => {
      try {
        cb(payload);
      } catch (err) {
        console.error('[noticeSocket] listener lỗi', err);
      }
    });
  });
  activeSubs.set(destination, sub);
}

function ensureClient() {
  if (client) return client;
  client = new Client({
    brokerURL: resolveWsUrl(),
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    // Lấy token mới nhất trước mỗi lần (re)connect – token có thể đã được refresh
    beforeConnect: () => {
      const token = getAccessToken();
      client.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    },
    onConnect: () => {
      activeSubs.clear();
      listeners.forEach((_, destination) => subscribeOnClient(destination));
    },
    onWebSocketClose: () => {
      activeSubs.clear();
    },
    onStompError: (frame) => {
      console.warn('[noticeSocket] STOMP error:', frame.headers?.message || frame.body);
    },
  });
  client.activate();
  return client;
}

export const noticeSocket = {
  /**
   * Đăng ký nhận message tại destination. Tự kết nối nếu chưa có.
   * @returns {() => void} hàm huỷ đăng ký
   */
  subscribe(destination, callback) {
    if (!getAccessToken()) return () => {};
    if (!listeners.has(destination)) listeners.set(destination, new Set());
    listeners.get(destination).add(callback);
    ensureClient();
    subscribeOnClient(destination);

    return () => {
      const set = listeners.get(destination);
      if (!set) return;
      set.delete(callback);
      if (set.size === 0) {
        listeners.delete(destination);
        activeSubs.get(destination)?.unsubscribe();
        activeSubs.delete(destination);
      }
      if (listeners.size === 0) this.disconnect();
    };
  },

  /** Ngắt kết nối (khi logout / không còn ai nghe). */
  disconnect() {
    if (!client) return;
    const c = client;
    client = null;
    activeSubs.clear();
    c.deactivate();
  },
};

// Đăng xuất / hết phiên → đóng socket và xoá toàn bộ listener
window.addEventListener('shopda:auth-cleared', () => {
  listeners.clear();
  noticeSocket.disconnect();
});
