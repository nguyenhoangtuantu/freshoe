# Test tích hợp

Chạy thật qua HTTP với một database Postgres thật. Không dùng mock.

## Cách chạy

Cần một Postgres trống (đừng trỏ vào database đang có dữ liệu thật — test sẽ ghi/xoá dữ liệu):

```bash
docker run -d --name shoestore-test-db -e POSTGRES_PASSWORD=testpass -e POSTGRES_DB=shoestore -p 5434:5432 postgres:16-alpine
```

Tạo file `tests/test.env`:

```env
DATABASE_URL=postgresql://postgres:testpass@127.0.0.1:5434/shoestore
DIRECT_URL=postgresql://postgres:testpass@127.0.0.1:5434/shoestore
JWT_SECRET=test-secret-key-for-integration-testing-only-48chars
PORT=5077
NODE_ENV=test
COOKIE_SAMESITE=lax
COOKIE_SECURE=false
FREE_SHIPPING_THRESHOLD=75
SHIPPING_FEE=5
ADMIN_SEED_EMAIL=admin@store.com
ADMIN_SEED_PASSWORD=admin-test-password-123
BRAND_NAME=Terravia
```

Rồi:

```bash
export $(grep -v '^#' tests/test.env | xargs -d '\n')
npx prisma db push --force-reset --accept-data-loss
node prisma/seed.js
node server.js &
TEST_BASE=http://127.0.0.1:5077 node tests/api.test.js
```

## Các file

| File | Nội dung |
|------|----------|
| `helpers.js` | Client HTTP tự giữ cookie (mô phỏng trình duyệt) + hàm assert |
| `api.test.js` | 141 kiểm tra: auth, products, cart, merge guest cart, coupon, đặt hàng, race condition, review, admin |
| `stock.test.js` | 13 kiểm tra riêng về giới hạn tồn kho và cách merge cắt bớt số lượng |
| `concurrency.test.js` | Stress: 12 người mua đồng thời khi kho chỉ còn 1–3 đôi, lặp 12 vòng |
| `guest.test.js` | 37 kiểm tra: đặt hàng khách vãng lai, gộp lịch sử theo email, chặn chiếm tài khoản thật, tra cứu đơn, nâng cấp khách → tài khoản thật |
| `guest-race.test.js` | 2 khách checkout đồng thời với cùng 1 email hoàn toàn mới — chỉ tạo đúng 1 User, không nhân đôi |

`concurrency.test.js` cần nới rate limit, chạy server với `RATE_LIMIT_MAX=100000 LOGIN_RATE_LIMIT_MAX=1000`. `guest.test.js` gọi `POST /api/auth/register` vài lần nên cũng nên nới `REGISTER_RATE_LIMIT_MAX`.

## Đối chiếu checklist mục 11 của đặc tả

| Mục checklist | Test |
|---------------|------|
| Guest thêm giỏ → merge vào DB khi đăng nhập | `api.test.js` — nhóm "Merge guest cart" |
| Checkout → tạo đơn → trừ stock → xoá giỏ | nhóm "Dat hang" |
| 2 tab cùng mua đôi cuối → 1 thành công, 1 báo hết hàng | nhóm "Race condition: doi giay cuoi cung" + `concurrency.test.js` |
| Mã giảm giá (percent, fixed, hết hạn, hết lượt) | nhóm "Coupon validate" + "Race condition: coupon con 1 luot" |
| Admin CRUD sản phẩm (soft delete) | nhóm "Admin - san pham" |
| Admin đổi status đơn hàng | nhóm "Admin - don hang & coupon" |
| Huỷ đơn → hoàn lại stock | nhóm "Dat hang" (user huỷ) + "Admin - don hang" (admin huỷ) |

Các mục còn lại trong checklist (responsive, hover đổi ảnh, header sticky, cart drawer) thuộc frontend.

## Guest checkout

Xem giải thích đầy đủ trong [README.md](../README.md#guest-checkout). Tóm tắt luồng test:

1. Khách đặt hàng qua `POST /api/orders/guest` (không cookie, không token) → hệ thống tự tạo `User` với `password: null, isGuest: true`
2. Khách quay lại mua tiếp bằng **cùng email** → đơn mới gộp vào đúng `User` đó (không tạo bản ghi mới) → lịch sử tích luỹ dần
3. Ai đó thử checkout-khách bằng email của một **tài khoản thật đã có mật khẩu** → bị chặn `409 EMAIL_HAS_ACCOUNT`, không đơn nào bị gán nhầm
4. Khách muốn xem lại 1 đơn cụ thể mà không đăng nhập → `GET /api/orders/lookup?orderNumber=...&email=...`
5. Khách sau này đăng ký thật bằng đúng email đã mua → `User` cũ được "nâng cấp" tại chỗ (`isGuest: false`, có mật khẩu) — **giữ nguyên id**, nên toàn bộ đơn hàng khách trước đó tự động hiện ra trong `GET /api/orders` bình thường
