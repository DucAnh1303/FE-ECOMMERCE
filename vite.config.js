import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tất cả request đều đi qua Gateway ở port 8080
const GATEWAY_TARGET = process.env.VITE_GATEWAY_URL || 'http://localhost:8080';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        secure: false,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            // Xoá header Origin khi chuyển tiếp qua Gateway :8080 để Spring Security /
            // DefaultCorsProcessor ở các service (8089, 8088, 8087) không trả về 403 Invalid CORS request
            proxyReq.removeHeader('origin');
            proxyReq.removeHeader('Origin');
          });
        },
      },
      '/ws': {
        target: GATEWAY_TARGET,
        ws: true,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.removeHeader('origin');
            proxyReq.removeHeader('Origin');
          });
        },
      },
    },
  },
});
