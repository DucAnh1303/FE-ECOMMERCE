# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

ShopDA frontend: a React 18 + Vite 6 single-page app (plain JavaScript/JSX, no TypeScript, no router library, no state library, no CSS framework). It talks only to a Spring Cloud API Gateway (default `http://localhost:8080`), which routes to the backend microservices (`be_service_auth`, `be_service_product`, `be_service_order`, user service). UI text and code comments are in Vietnamese.

## Commands

```bash
npm install
npm run dev       # Vite dev server on http://localhost:5173 (proxies /api and /ws to the gateway)
npm run build     # production build to dist/
npm run preview   # serve the built dist/
```

There is no test runner, linter, or formatter configured.

`.env` sets `VITE_GATEWAY_URL` (gateway base URL). The backend gateway must be running for the app to work.

## Architecture

### Gateway access and CORS (`vite.config.js`, `src/api/gatewayClient.js`)
- In dev (`import.meta.env.DEV`), requests use relative paths (`/api/...`) and go through the Vite proxy, which **strips the `Origin` header** so the backend services' Spring Security CORS processor doesn't reject them with 403. In production builds, requests go directly to `VITE_GATEWAY_URL`.
- **All HTTP calls must go through `gatewayFetch(path, options, retry)`**. It:
  - attaches `Authorization: Bearer <accessToken>` (except for `/api/v1/auth/login` and `/refresh`),
  - sets JSON `Content-Type` unless the body is `FormData`,
  - on 401 refreshes the token once (deduplicated via a shared promise) and retries,
  - parses JSON or text responses and throws an `Error` with `.status` and `.data` on non-2xx.

### Auth (`src/authLogin/`)
- Tokens and cached user live in `localStorage` (`shopda_access_token`, `shopda_refresh_token`, `shopda_user_info`).
- Access tokens are RS256 JWTs with claims `{ sub: userName, uid: userId, roles: [...], exp, ... }`. `authService.fetchCurrentUser` calls `POST /api/v1/auth/validate` for the `UserDTO` and falls back to decoded JWT claims if that fails.
- `AuthProvider` restores the session on startup, refreshes proactively 60s before expiry, and exposes `useAuth()` (`user`, `isAuthenticated`, `login`, `logout`, `pendingPurchase`, `authNotice`, ...).
- Cross-module sync uses window `CustomEvent`s: `shopda:token-updated` (fired by `saveTokens`) and `shopda:auth-cleared` (fired by `clearTokens`; `AuthContext` resets the user and `App` clears the cart).
- Roles: `USER`, `SELLER_VENDOR`, `ADMIN` (the `ROLE_` prefix may or may not be present, so check both forms, as `AppNavbar` does). Role-based menu gating lives in `components/AppNavbar.jsx`.

### Routing and state (`src/App.jsx`)
- Routing is hand-rolled: a `view` state derived from `window.location.pathname`, `history.pushState` in `navigateTo*` helpers, and a `popstate` listener. Routes: `/` (GroundPage, the storefront), `/login`, `/cart`, `/seller`, `/admin/categories`. To add a page, update both the initial-state and `popstate` path matching, add a `navigateTo*` helper, and export the page from `src/pages/index.js`.
- Cart state lives in `App` (persisted to `localStorage` key `shopda_cart_items`) and is passed to pages as props along with navigation callbacks. Quantities are capped at `proStock`.

### Services (`src/services/`)
Thin wrappers around `gatewayFetch`, one per backend service; each method's JSDoc documents its endpoint.
- `productService`: `/api/v1/product/**` (paged search, categories, seller products, image upload via `FormData`, image URL builder). Paged responses are normalized from `PageResponseDto { total, page, pageSize, items }`; the client sends 1-based `page`. Product fields use the backend naming `proName`, `proPrice`, `proStock`, `proImg`/`proImgUrl`. Product details are cached in a module-level `Map`.
- `orderService`: `/api/v1/order/**`. Order creation starts a backend Saga (stock reservation); payment is allowed when the order status is `STOCK_RESERVED`; cancel releases stock.
- `noticeSocket`: shared STOMP client (`@stomp/stompjs`) to `/ws/notice` with the Bearer token; `subscribe(dest, cb)` returns an unsubscribe function and the socket closes on `shopda:auth-cleared`. `AppNavbar` uses it for ADMINs on `/user/queue/vendor-approval` (badge + toast + `VendorApprovalModal`).
- `userService`: calls `/api/v1/user/**` and falls back to `/api/v1/auth/user/**` on 404 (for gateways without the user route).

### UI
- Pages in `src/pages/<feature>/`, shared modals/navbar in `src/components/` (`AppNavbar` is reused across pages and hosts the admin user-management modal).
- All styling is in one global stylesheet, `src/index.css`, using CSS variables defined on `:root`.
