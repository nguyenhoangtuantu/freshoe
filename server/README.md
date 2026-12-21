# Backend — Website Bán Giày

Express + Prisma + Supabase (PostgreSQL). Xây theo đặc tả v3.2.

## 1. Cài đặt

```bash
cd server
npm install
```

## 2. Cấu hình `.env`

File `.env` đã được tạo sẵn từ `.env.example`. Cần điền 3 giá trị bắt buộc:

| Biến | Lấy ở đâu |
|------|-----------|
| `DATABASE_URL` | Supabase → Project Settings → Database → Connection string → **Transaction** (port **6543**), thêm `?pgbouncer=true` |
| `DIRECT_URL` | Cũng ở đó nhưng chọn **Session** (port **5432**) |
| `JWT_SECRET` | Tự sinh: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |

Sau đó đổi `ADMIN_SEED_PASSWORD` thành mật khẩu thật (tối thiểu 8 ký tự).

> Server **từ chối khởi động** nếu thiếu `DATABASE_URL`/`JWT_SECRET`, nếu `JWT_SECRET` ngắn hơn 32 ký tự, còn để giá trị mặc định, hoặc nếu `COOKIE_SAMESITE=none` mà `COOKIE_SECURE` không phải `true`.

## 3. Tạo bảng + seed dữ liệu

```bash
npx prisma db push
npm run seed
```

Seed tạo: 220 sản phẩm (đổi thương hiệu `Allbirds` → `BRAND_NAME`), ~10 danh mục theo silhouette, 1062 ảnh, biến thể size với tồn kho ổn định (seed lại vẫn ra cùng số), 4 mã giảm giá, và 1 tài khoản admin.

## 4. Chạy

```bash
npm run dev      # nodemon, http://localhost:5000
```

Kiểm tra nhanh: `GET http://localhost:5000/api/health`

---

## Chạy test

Backend có sẵn bộ test tích hợp chạy thật qua HTTP với Postgres thật — xem [tests/README.md](tests/README.md). Kết quả hiện tại: **141 + 13 kiểm tra pass, 0 fail**.

---

## Danh sách API

### Auth — `/api/auth`
| Method | Path | Auth | Ghi chú |
|--------|------|------|---------|
| POST | `/register` | – | 5 req/15 phút/IP. Trả `{user}`, token nằm trong cookie |
| POST | `/forgot-password` | – | Yêu cầu mã đặt lại mật khẩu theo email. |
| POST | `/verify-reset-otp` | – | `{email, otp}` → `resetToken` dùng một lần trong 10 phút |
| POST | `/reset-password` | – | `{email, resetToken, newPassword}` |
| POST | `/login` | – | 10 req/15 phút/IP (lần đăng nhập đúng không bị tính) |
| GET | `/me` | ✔ | Dùng cho `fetchProfile()` lúc app khởi động |
| POST | `/logout` | – | Xoá cả `token` lẫn `csrf_token` |
| PUT | `/profile` | ✔ | `{name?, phone?, address?}` |

### Products — `/api/products`
| Method | Path | Ghi chú |
|--------|------|---------|
| GET | `/` | Query: `page, limit, gender, material, hue, minPrice, maxPrice, sort, category, featured, q` |
| GET | `/filters/options` | Giá trị filter có thật trong DB + khoảng giá, để dựng sidebar |
| GET | `/:handle` | Chi tiết + `variants` + tất cả ảnh + 4 sản phẩm liên quan |

`gender`, `material`, `hue` nhận **nhiều giá trị** ngăn cách bằng dấu phẩy: `?gender=mens,womens&hue=black,grey`.

`sort`: `price_asc | price_desc | newest | oldest | rating | featured`.

### Categories — `/api/categories`
| GET | `/` | Kèm `_count.products` (chỉ đếm sản phẩm đang bán) |

### Cart — `/api/cart` (đều cần đăng nhập)
| Method | Path | Body |
|--------|------|------|
| GET | `/` | – |
| POST | `/add` | `{productId, size, quantity?}` |
| PUT | `/update` | `{cartItemId, quantity}` — `quantity=0` là xoá |
| DELETE | `/remove/:cartItemId` | – |
| DELETE | `/clear` | – |
| POST | `/merge` | `{items: [{productId, size, quantity}]}` |

Response giỏ hàng kèm `subtotal`, `shippingFee`, `itemCount`, `hasUnavailableItems`, và mỗi dòng có `stock` + `available` để hiện cảnh báo.

### Orders — `/api/orders`
| Method | Path | Auth | Ghi chú |
|--------|------|------|---------|
| POST | `/guest` | – | **[Guest checkout]** `{items: [{productId,size,quantity}], contact: {name,email,phone}, shippingAddress, paymentMethod?, couponCode?, note?}` |
| GET | `/lookup` | – | **[Guest checkout]** `?orderNumber=...&email=...` — tra cứu 1 đơn không cần đăng nhập |
| POST | `/` | ✔ | `{shippingAddress, paymentMethod?, couponCode?, note?}` |
| GET | `/` | ✔ | Đơn của chính mình, mới nhất trước |
| GET | `/:id` | ✔ | Chỉ xem được đơn của mình |
| PUT | `/:id/cancel` | ✔ | Chỉ huỷ được khi `status = pending`; hoàn lại tồn kho |

### Reviews — `/api/reviews`
| GET | `/:productId` | Kèm `averageRating`, `totalReviews`, `ratingBreakdown` |
| POST | `/` | ✔ auth. `{productId, rating, comment?}` |

### Coupons — `/api/coupons`
| POST | `/validate` | optionalAuth. `{code, cartTotal}` |

### Admin — `/api/admin` (auth + `role === 'admin'`)
```
GET    /dashboard
GET    /products              POST   /products
GET    /products/:id          PUT    /products/:id
DELETE /products/:id          PUT    /products/:id/stock
DELETE /products/:id/permanent
GET    /orders                GET    /orders/:id
PUT    /orders/:id/status
GET    /users
GET    /coupons               POST   /coupons
PUT    /coupons/:id           DELETE /coupons/:id
```

Luồng trạng thái đơn hợp lệ:
```
pending ──> confirmed ──> shipping ──> delivered
   │            │
   └────────────┴──> cancelled   (tự động hoàn tồn kho)
```

---

## Mã lỗi trả về

Mọi lỗi có dạng `{ error: "thông báo", code: "MÃ_LỖI" }`.

| HTTP | code | Ý nghĩa |
|------|------|---------|
| 401 | `NO_TOKEN`, `INVALID_TOKEN` | Chưa đăng nhập / hết phiên |
| 403 | `NOT_ADMIN`, `CSRF_INVALID`, `CORS_BLOCKED` | Không đủ quyền |
| 409 | `EMAIL_TAKEN`, `ALREADY_REVIEWED`, `TX_CONFLICT` | Xung đột dữ liệu |
| 422 | `VALIDATION_ERROR` | Kèm mảng `errors: [{field, message}]` |
| 400 | `OUT_OF_STOCK`, `EMPTY_CART`, `COUPON_EXPIRED`, `COUPON_EXHAUSTED`, `COUPON_PER_USER_LIMIT`, `MIN_ORDER_NOT_MET`, `ORDER_NOT_CANCELLABLE`, `INVALID_TRANSITION` | Lỗi nghiệp vụ |
| 503 | `DB_UNAVAILABLE` | Mất kết nối database |

FE dùng `code` để xử lý, `error` để hiển thị cho người dùng.

---

## Ghi chú kỹ thuật

**Token nằm trong httpOnly cookie**, không bao giờ có trong response body. FE chỉ cần `withCredentials: true`.

**CSRF** tự bật/tắt theo `COOKIE_SAMESITE`: `lax` (cùng domain) thì tắt vì trình duyệt đã chặn cross-site; `none` (khác domain) thì bật double-submit cookie — FE đọc cookie `csrf_token` rồi gắn vào header `X-CSRF-Token`.

**Chống race condition khi trừ kho**: `updateMany WHERE stock >= quantity` + `decrement` trong cùng một câu SQL, bọc trong transaction `Serializable`. Nếu `count === 0` nghĩa là hết hàng → rollback toàn bộ.

Với `Serializable`, khi nhiều đơn cùng tranh một dòng tồn kho, Postgres sẽ chủ động huỷ bớt transaction (lỗi 40001 → Prisma `P2034`). Đó là cơ chế bình thường, không phải lỗi dữ liệu. Server retry tối đa 6 lần với backoff luỹ thừa + jitter; nếu vẫn không qua, nó đọc lại tồn kho để trả **đúng lý do** (`OUT_OF_STOCK`) thay vì báo chung chung "hệ thống đang bận". Đã kiểm chứng bằng `tests/concurrency.test.js`: 12 người mua đồng thời khi kho còn 1–3 đôi, lặp 12 vòng — luôn đúng số đơn thành công, kho không bao giờ âm, và mọi người thua cuộc đều nhận `OUT_OF_STOCK`.

> **Phát hiện khi test trên Supabase (không xảy ra với Postgres local):** dưới tải cao qua pgbouncer transaction-mode pooler, Postgres đôi khi huỷ transaction bằng lỗi **deadlock** (`40P01`) thay vì serialization failure (`40001`). Cả hai đều là cơ chế bình thường của `Serializable` và Postgres [khuyến nghị retry cả hai](https://www.postgresql.org/docs/current/mvcc-serialization-failure-handling.html) — nhưng Prisma 5.22 chỉ bọc `40001` thành `PrismaClientKnownRequestError { code: 'P2034' }`; `40P01` bị bọc thành `PrismaClientUnknownRequestError` (không có `code` field), nên logic retry ban đầu (chỉ check `code === 'P2034'`) bỏ sót nó. Kết quả: một số request nhận lỗi `500` với message lỗi Postgres thô bị lộ ra ngoài. Đã sửa bằng cách đọc thẳng SQLSTATE từ message khi Prisma không phân loại được — xem [`utils/pgErrors.js`](utils/pgErrors.js). Sau khi sửa: chạy lại 3 lần × 12 vòng × 12 người mua đồng thời (432 lượt đặt hàng qua network thật tới Singapore) không còn lỗi nào lọt ra ngoài.

**Coupon** trừ lượt atomic ở 2 tầng: tổng (`usedCount < usageLimit`) và per-user (`CouponUsage.usedCount < usagePerUser`), lần đầu dùng thì dựa vào unique constraint chặn 2 request đồng thời.

**Tính tiền bằng `Prisma.Decimal`**, không dùng float.

**Soft delete**: `DELETE /api/admin/products/:id` chỉ set `isActive = false` và dọn sản phẩm đó khỏi giỏ hàng của mọi người.

Bán lại bằng `PUT /api/admin/products/:id` với `{"isActive":true}`. Xóa vĩnh viễn bằng `DELETE /api/admin/products/:id/permanent`. Đơn hàng cũ giữ thông tin tại thời điểm mua.

## Guest checkout

Khách có thể đặt hàng qua `POST /api/orders/guest` mà **không cần đăng ký/đăng nhập** — không cookie, không token. Đây là câu trả lời cho câu hỏi "user không đăng nhập thì hệ thống lưu lịch sử mua ở đâu": hệ thống vẫn tạo một bản ghi `User` cho khách (`password: null, isGuest: true`), chỉ là không bắt gõ mật khẩu trước. Đơn hàng vẫn gắn `userId` bình thường như luồng có tài khoản — không phải cách nào khác.

**Luồng hoạt động:**

1. Khách gửi `{items, contact: {name,email,phone}, shippingAddress, ...}` trực tiếp — không đọc giỏ hàng từ DB (khách không có `Cart`, giỏ nằm ở localStorage phía FE).
2. Hệ thống tìm `User` theo email: đã có sẵn dạng khách → dùng lại (đơn mới **gộp chung** vào cùng lịch sử với các lần mua khách trước bằng email đó); chưa có → tạo mới; **đã là tài khoản thật (có mật khẩu)** → từ chối bằng `409 EMAIL_HAS_ACCOUNT`, không cho "mượn" đơn vào tài khoản người khác.
3. Từ bước trừ kho trở đi, guest checkout chạy **chung một hàm transaction** đã test kỹ với luồng đăng nhập (`createOrderTransaction` trong [`orderController.js`](controllers/orderController.js)) — cùng cơ chế atomic, cùng retry khi deadlock, không viết lại logic rủi ro cao này lần thứ hai.
4. Khách xem lại **một đơn cụ thể** mà không đăng nhập: `GET /api/orders/lookup?orderNumber=...&email=...`. Cố tình chỉ trả 1 đơn (không phải toàn bộ lịch sử) — giống cách Amazon/FedEx cho "track đơn không cần đăng nhập" — tránh việc chỉ cần biết 1 email là xem được mọi đơn hàng của người ta.
5. Khách sau này **đăng ký thật** bằng đúng email đã mua → `POST /api/auth/register` nhận diện email đó đang là tài khoản khách (`isGuest: true, password: null`) và **nâng cấp tại chỗ** (giữ nguyên `id`, đặt mật khẩu, `isGuest: false`) thay vì báo `EMAIL_TAKEN`. Vì `Order.userId` đã trỏ sẵn vào `id` đó từ trước, `GET /api/orders` sau khi đăng nhập tự động hiện ra toàn bộ đơn hàng khách cũ — không cần gán lại gì.

**Giới hạn bảo mật có chủ đích:** dự án không có xác thực email (không gửi OTP/magic link), nên bước 5 chấp nhận đánh đổi — ai gõ đúng email của một khách đã từng mua đều "nâng cấp" được và thấy lịch sử mua của người đó. Đây là đánh đổi phổ biến ở các hệ thống guest-checkout không có email verification (mức độ giống hệt bước 4: email đóng vai trò "chìa khoá nhẹ", không thay thế đăng nhập thật). Triển khai thật nên thêm bước xác thực email trước khi cho nâng cấp theo cách này.

Đã kiểm chứng bằng `tests/guest.test.js` (37 test) và `tests/guest-race.test.js` (2 khách checkout đồng thời cùng 1 email mới → chỉ tạo đúng 1 `User`, không nhân đôi).

**Khác đặc tả (có chủ đích):**
- Toàn bộ dùng CommonJS (`require`) cho thống nhất — đặc tả trộn `require` ở `server.js` và `import` ở `rateLimiter.js`.
- Route `POST /cart/merge` nằm trong `cartRoutes.js` chứ không tách file `guestCartRoutes.js`, đúng như phần mount ở mục 5.0 của đặc tả (`cart + merge đều ở đây`).
- Danh mục sinh từ `silhouette` có thật trong file JSON (runner, dasher, lounger, breezer, dweller, piper, skipper, topper, zeffer, runner up) thay vì danh sách phỏng đoán trong đặc tả.
- Biến thể size lấy từ `sizes[]` thật của từng sản phẩm (kể cả size trẻ em và size unisex `W8.5/M7`) thay vì cứng 5–14.
- `compare_at_price` trong file gốc đều là `0.00` nên seed tự tạo giá gốc cho ~1/7 sản phẩm để test được badge giảm giá.
- Huỷ đơn hoàn tồn kho nhưng **không** hoàn lượt coupon (đặc tả mục 5.5 chỉ yêu cầu hoàn kho). Chỗ cần sửa nếu muốn đổi đã ghi chú sẵn trong `orderController.js`.
- `User.password` đổi thành nullable + thêm `User.isGuest` — đặc tả gốc bắt buộc đăng nhập mới checkout được (`/checkout` có `requiresAuth`), không có khái niệm khách vãng lai đặt hàng. Đây là thay đổi kiến trúc theo yêu cầu bổ sung sau, xem mục **Guest checkout** ở trên.
