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
- `productService`: `/api/v1/product/**` (tìm kiếm phân trang, danh mục, sản phẩm của seller, upload ảnh qua `FormData`, tạo URL ảnh). Response phân trang của BE là `PageResponse { total, page, pageSize, totalPages, items }`, `page` bắt đầu từ 1, `size` tối đa 100.
  - `getAllProducts({ keyword, categoryId, page, size })`; `searchCategories({ page, size })` (bảng admin) và `getAllCategories()` (lấy tối đa 100 cho dropdown/chip).
  - `getSellerProducts({ page, size, categoryId })` → `GET /api/v1/product/me` (lọc danh mục ở server). Trường sản phẩm theo tên của backend: `proName`, `proPrice`, `proStock`, `proImg`/`proImgUrl`. Chi tiết sản phẩm được cache trong một `Map` ở cấp module.
- `orderService`: `/api/v1/order/**` (`POST /api/v1/order`, `getMyOrders({ page, size })` → `GET /order/me` trả trang). Tạo đơn sẽ khởi động Saga ở backend (giữ hàng); được thanh toán khi đơn ở trạng thái `STOCK_RESERVED`; huỷ đơn sẽ hoàn kho.
- `userService`: `/api/v1/user/**` (`/me` cho chính mình, đổi mật khẩu cần `currentPassword`; `uploadMyAvatar(file)` → `PUT /me/avatar`, chỉ ở chế độ "Cập nhật" của "Thông tin tài khoản"; ADMIN chỉ `getUserDetail`, `resetUserPassword` → `PUT /{userId}/password`, `deleteUser` → `DELETE /{userId}`). Ảnh đại diện hiển thị qua `components/UserAvatar.jsx` (chỉ nhận URL `/api/v1/user/...`, còn lại dùng chữ cái đầu). Duyệt vendor (chỉ ADMIN):
  - `getVendorApprovals({ status, page, size })` → `GET /vendor-approvals`
  - `approveVendor(id)` → `POST /{id}/approve`
  - `rejectVendor(id, reason)` → `POST /{id}/reject`
- `noticeSocket`: client STOMP dùng chung (`@stomp/stompjs`) tới `/ws/notice` qua gateway (dev đi qua Vite proxy `/ws`), gửi Bearer token trong header CONNECT (lấy token mới nhất mỗi lần reconnect). `subscribe(dest, cb)` trả về hàm huỷ đăng ký; hết người nghe hoặc khi `shopda:auth-cleared` thì socket tự đóng.

### Giao diện
- Các trang nằm trong `src/pages/<tính-năng>/`, modal và navbar dùng chung nằm trong `src/components/`. `AppNavbar` được dùng lại ở mọi trang và chứa modal quản lý user của admin.
- Với ADMIN, `AppNavbar` subscribe `/user/queue/vendor-approval`:
  - hiện badge số tài khoản chờ duyệt (lấy qua REST `getVendorApprovals`),
  - hiện toast realtime có nút "Xem & duyệt",
  - có menu "Duyệt người bán" mở `VendorApprovalModal` (tab Chờ duyệt / Đã từ chối / Đã duyệt, chấp nhận hoặc từ chối kèm lý do).
- **Text tĩnh (i18n)** — tự viết, không dùng thư viện:
  - Từ điển ở `src/i18n/{vi,en}/<namespace>.js` (common, pagination, roles, auth, nav, order, checkout, cart, ground, category, seller, user, vendor), gộp trong `src/i18n/vi.js`, `en.js`. **Hai ngôn ngữ phải cùng tập key.**
  - Dùng `const { t, locale } = useI18n()` (hoặc `useT()`), tham số dạng `t('cart.title', { count })` với `{count}` trong chuỗi. Thiếu key thì fallback sang `vi`, rồi trả về chính key (dev có `console.warn`).
  - Ngôn ngữ lưu localStorage `shopda_lang` (mặc định `vi`), nút EN/VI ở `AppNavbar`; `gatewayClient` gửi cùng giá trị qua `Accept-Language`. Đổi ngôn ngữ **không tải lại trang** (tải lại khởi động lại luồng validate/refresh token, có thể làm mất phiên): `App` bọc các trang trong `RemountOnLanguageChange` (key = lang, nằm trong `AuthProvider`) để trang dựng lại và gọi lại API; tab khác đổi theo qua sự kiện `storage`.
  - Phân vai: lỗi do BE trả về thì hiển thị `err.message` (BE đã dịch); lỗi validation theo ô lấy `err.fields` và hiển thị bằng `<FieldError name errors />` (`components/FieldError.jsx`). FE chỉ dùng `err.error` để rẽ nhánh luồng. Không viết thông báo lỗi tiếng Việt cứng trong component.
  - Tiền tệ, ngày giờ: `formatMoney(amount, locale)` (`services/orderStatus.js`), `toLocaleString(locale)`.
- **Danh sách**:
  - `GroundPage`: cuộn vô hạn (`hooks/useInfiniteScroll.js`, `IntersectionObserver` trên sentinel), skeleton khi tải, nút "Tải thêm" dự phòng/thử lại khi lỗi; đổi bộ lọc thì tải lại từ trang 1.
  - Bảng/lưới quản trị (danh mục, sản phẩm seller, user, duyệt vendor) và "Đơn hàng của tôi": `components/Pagination.jsx` (`page`, `pageSize`, `total`, `onChange`), phân trang ở server. Xoá phần tử cuối của trang thì tự lùi một trang.
- **CSS** (file thường, không dùng CSS Modules để giữ nguyên tên class): `src/styles/index.css` import theo thứ tự `tokens.css` (màu, spacing, radius, shadow, thời lượng animation; dark mode qua `:root[data-theme='dark']`), `base.css` (reset, keyframes, `.presence`, `.skeleton`, `prefers-reduced-motion`) rồi các file theo tính năng. Màu luôn dùng biến token, không viết hex mới trong file tính năng.
  - Dark mode: `ThemeProvider` đặt `data-theme` trên `<html>`, lưu localStorage `shopda_theme` (mặc định theo hệ điều hành), nút 🌙/☀️ ở `AppNavbar`.
  - Animation 150–250ms, chỉ `transform`/`opacity`. Modal bọc trong `<Presence show={...}>` (`components/Presence.jsx`) để có animation đóng; toast có `.is-closing`.
  - Ảnh danh sách dùng `loading="lazy"`.
  - Class của tính năng duyệt vendor có prefix `vendor-*` và `notice-toast*`; phân trang dùng `pager-*` (`pagination-bar` là class cũ).
- `App.jsx` bọc `ThemeProvider` > `I18nProvider` > `AuthProvider`.
