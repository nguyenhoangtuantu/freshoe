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
| `guest.test.js` | Chặn đặt hàng khi chưa đăng nhập, tra cứu và chuyển đổi tài khoản khách cũ qua OTP |
| `guest-race.test.js` | Hai yêu cầu đồng thời đều bị từ chối, không tạo tài khoản hay đơn hàng |
| `inventory-dos.test.js` | Khách chưa đăng nhập không thể giữ hàng |
| `coupon-harvesting.test.js` | Kiểm tra lượt dùng mã trước và sau đăng nhập |
| `checkout-auth.test.js` | Kiểm tra middleware cho cả hai đường dẫn đặt hàng |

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
