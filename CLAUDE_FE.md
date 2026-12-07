# CLAUDE.md

File này hướng dẫn Claude Code (claude.ai/code) khi làm việc với code trong repository này.

## Tổng quan

Frontend ShopDA: ứng dụng single-page React 18 + Vite 6 (JavaScript/JSX thuần, không TypeScript, không thư viện router, không thư viện quản lý state, không CSS framework). Ứng dụng chỉ giao tiếp với Spring Cloud API Gateway (mặc định `http://localhost:8080`), gateway sẽ định tuyến tới các microservice backend (`be_service_auth`, `be_service_product`, `be_service_order`, `be_service_notice`). Text giao diện và comment trong code bằng tiếng Việt. Backend có hướng dẫn riêng ở `../BE/CLAUDE.md`.

## Lệnh thường dùng

```bash
npm install
npm run dev       # Vite dev server ở http://localhost:5173 (proxy /api và /ws tới gateway)
npm run build     # build production ra dist/
npm run preview   # chạy thử dist/ ở http://localhost:4173 (cùng proxy /api, /ws như dev)
```

Chưa cấu hình test runner, linter hay formatter.

File `.env` đặt `VITE_GATEWAY_URL`. Biến này là đích proxy của Vite và được dùng để hiển thị trong thông báo lỗi; request **không** gọi thẳng URL này. Gateway backend phải đang chạy thì app mới hoạt động.

**Jenkins (job `fe_shopDA`, `Jenkinsfile`):**
- Các bước: `npm ci` → `npm run build` → build image nginx (`Dockerfile`, `deploy/nginx/default.conf.template`) → chạy container `shopda-fe` ở `http://localhost:3000` → smoke test `/`, `/api`, `/ws`.
- Tham số job: `FE_PORT`, `GATEWAY_UPSTREAM` (mặc định `host.docker.internal:8080`), `DEPLOY`.

Dependency ngoài React: `@stomp/stompjs` (client STOMP cho thông báo realtime).

## Kiến trúc

### Truy cập gateway và CORS (`vite.config.js`, `src/api/gatewayClient.js`)
- Request **luôn** dùng đường dẫn tương đối, cùng origin với trang: `/api/...`, và WebSocket `/ws/notice`. Dev và `preview` đi qua Vite proxy; production đi qua nginx trong container `shopda-fe`. Cả hai proxy đều **xoá header `Origin`** để bộ xử lý CORS của Spring Security ở các service backend không trả về 403.
- Không gọi thẳng `http://localhost:8080` từ code. Chỉ đặt `VITE_API_BASE_URL` khi FE được host ở nơi không có reverse proxy (khi đó gọi thẳng gateway và phụ thuộc CORS).
- **Mọi lời gọi HTTP phải đi qua `gatewayFetch(path, options, retry)`**. Hàm này:
  - gắn `Authorization: Bearer <accessToken>` (trừ `/api/v1/auth/login` và `/refresh`),
  - đặt `Content-Type` JSON, trừ khi body là `FormData`,
  - khi gặp 401 thì refresh token một lần (dùng chung một promise để không gọi trùng) rồi gọi lại,
  - parse response JSON hoặc text, và với status không phải 2xx thì ném `Error` có `.status` và `.data` (`.data` là nguyên body lỗi của backend, gồm `error`, `message`, `data`…).

### Xác thực (`src/authLogin/`)
- Token và thông tin user được cache trong `localStorage` (`shopda_access_token`, `shopda_refresh_token`, `shopda_user_info`).
- Access token là JWT RS256 với claim `{ sub: userName, uid: userId, roles: [...], exp, ... }`. `authService.fetchCurrentUser` gọi `POST /api/v1/auth/validate` để lấy `UserDTO`, nếu lỗi thì dùng claim giải mã từ JWT.
- `AuthProvider` khôi phục phiên khi khởi động, chủ động refresh 60s trước khi token hết hạn, và cung cấp `useAuth()` (`user`, `isAuthenticated`, `login`, `logout`, `pendingPurchase`, `authNotice`, ...).
- Đồng bộ giữa các module dùng `CustomEvent` trên window: `shopda:token-updated` (do `saveTokens` phát) và `shopda:auth-cleared` (do `clearTokens` phát; `AuthContext` reset user, `App` xoá giỏ hàng, `noticeSocket` đóng kết nối).
- Role: `USER`, `SELLER_VENDOR`, `ADMIN` (có thể có hoặc không có prefix `ROLE_`, nên kiểm tra cả hai dạng như `AppNavbar`). Việc ẩn/hiện menu theo role nằm trong `components/AppNavbar.jsx`.
- **Duyệt tài khoản người bán** (`LoginPage.jsx`):
  - Khi đăng ký `SELLER_VENDOR`, form có ô tuỳ chọn "Quản trị viên duyệt", gửi lên dưới dạng `approverUserName`.
  - Nếu response tạo tài khoản có `status === 'PENDING_APPROVAL'`, trang hiện hộp vàng báo đang chờ xác nhận thay vì báo thành công.
  - Khi đăng nhập, lỗi có `err.data.error` là `ACCOUNT_PENDING_APPROVAL` hiện hộp vàng (đang chờ xác nhận); `ACCOUNT_REJECTED` hiện hộp đỏ kèm `err.data.data.rejectReason` và `supportContact` (liên hệ admin).

### Định tuyến và state (`src/App.jsx`)
- Định tuyến tự viết: state `view` suy ra từ `window.location.pathname`, `history.pushState` trong các helper `navigateTo*`, và một listener `popstate`. Các route: `/` (GroundPage – trang cửa hàng), `/login`, `/cart`, `/seller`, `/admin/categories`. Để thêm trang, cập nhật cả phần so khớp path ở state khởi tạo và ở `popstate`, thêm helper `navigateTo*`, và export trang từ `src/pages/index.js`.
- State giỏ hàng nằm trong `App` (lưu vào `localStorage` key `shopda_cart_items`) và được truyền xuống các trang qua props cùng các callback điều hướng. Số lượng bị giới hạn bởi `proStock`.

### Services (`src/services/`)
Các wrapper mỏng quanh `gatewayFetch`, mỗi file ứng với một service backend; JSDoc của từng hàm ghi rõ endpoint.
- `productService`: `/api/v1/product/**` (tìm kiếm phân trang, danh mục, sản phẩm của seller, upload ảnh qua `FormData`, tạo URL ảnh). Response phân trang được chuẩn hoá từ `PageResponseDto { total, page, pageSize, items }`; client gửi `page` bắt đầu từ 1. Trường sản phẩm theo tên của backend: `proName`, `proPrice`, `proStock`, `proImg`/`proImgUrl`. Chi tiết sản phẩm được cache trong một `Map` ở cấp module.
- `orderService`: `/api/v1/order/**`. Tạo đơn sẽ khởi động Saga ở backend (giữ hàng); được thanh toán khi đơn ở trạng thái `STOCK_RESERVED`; huỷ đơn sẽ hoàn kho.
- `userService`: gọi `/api/v1/user/**`, nếu 404 thì fallback sang `/api/v1/auth/user/**` (cho gateway chưa có route user). Các hàm duyệt vendor (chỉ ADMIN):
  - `getVendorApprovals({ status, page, size })` → `GET /vendor-approvals`
  - `approveVendor(id)` → `PUT /{id}/approve`
  - `rejectVendor(id, reason)` → `PUT /{id}/reject`
- `noticeSocket`: client STOMP dùng chung (`@stomp/stompjs`) tới `/ws/notice` qua gateway (dev đi qua Vite proxy `/ws`), gửi Bearer token trong header CONNECT (lấy token mới nhất mỗi lần reconnect). `subscribe(dest, cb)` trả về hàm huỷ đăng ký; hết người nghe hoặc khi `shopda:auth-cleared` thì socket tự đóng.

### Giao diện
- Các trang nằm trong `src/pages/<tính-năng>/`, modal và navbar dùng chung nằm trong `src/components/`. `AppNavbar` được dùng lại ở mọi trang và chứa modal quản lý user của admin.
- Với ADMIN, `AppNavbar` subscribe `/user/queue/vendor-approval`:
  - hiện badge số tài khoản chờ duyệt (lấy qua REST `getVendorApprovals`),
  - hiện toast realtime có nút "Xem & duyệt",
  - có menu "Duyệt người bán" mở `VendorApprovalModal` (tab Chờ duyệt / Đã từ chối / Đã duyệt, chấp nhận hoặc từ chối kèm lý do).
- Toàn bộ style nằm trong một stylesheet global là `src/index.css`, dùng biến CSS khai báo trên `:root`. Class của tính năng duyệt vendor có prefix `vendor-*` và `notice-toast*`.
