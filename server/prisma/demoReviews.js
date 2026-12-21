// Run from server with node prisma/demoReviews.js --apply. No mail, payments or stock changes.
require('dotenv').config();
const { randomUUID, randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const refreshReviewStats = require('../utils/reviewStats');
const { shippingFeeFor } = require('../utils/money');

const prefix = 'DEMO-R26-';
const names = [
  'Mai Anh', 'Minh Khang', 'Bảo Ngọc', 'Quốc Huy', 'Thu Hà',
  'Đức Anh', 'Khánh Linh', 'Gia Bảo', 'Phương Thảo', 'Hoàng Nam',
  'Ngọc Hân', 'Trọng Nghĩa', 'Tú Uyên', 'Nhật Minh', 'Hải Yến',
  'Thanh Tùng', 'Lan Chi', 'Tuấn Kiệt', 'Quỳnh Như', 'Anh Duy',
];
const samples = {
  'azure-pace-blue': [
    [5, 'Màu xanh nhạt ở đế lên chân rất đẹp. Mình mang đi bộ buổi sáng thấy nhẹ chân.'],
    [4, 'Đế êm, phần mũi vừa vặn. Dây hơi dài nên mình phải thắt hai vòng.'],
    [3, 'Giày đẹp nhưng lòng bàn chân mình bè, đi lâu hơi bó ở hai bên.'],
    [5, 'Mình thích nhất phần gót ôm chân, chạy chậm quanh công viên không bị tuột.'],
    [4, 'Phối với quần jean rất hợp. Phần vải trắng dễ dính bụi một chút.'],
    [2, 'Mình mang đúng size thường dùng mà vẫn bị cấn ngón út. Shop tư vấn đổi size giúp mình nhé.'],
    [5, 'Đôi này nhẹ hơn đôi mình mang trước đó. Màu xanh giống ảnh trên web.'],
    [4, 'Đi làm cả ngày khá thoải mái, mình chỉ mong có thêm màu đế tối hơn.'],
  ],
  'grove-runner-green': [
    [4, 'Xanh trầm khá dễ phối đồ, phần đế trắng cần lau thường xuyên.'],
    [5, 'Mang đi du lịch ba ngày liên tiếp mà không bị rát gót. Rất vừa chân.'],
    [5, 'Mình đặt theo bảng size của shop, đi cùng tất mỏng là vừa đẹp.'],
    [3, 'Màu thực tế đậm hơn lúc xem trên điện thoại. Form ổn nhưng đế hơi cứng với mình.'],
    [4, 'Đi bộ nhanh thấy chắc chân. Lúc mới mang phải nới dây ở phần mu bàn chân.'],
    [5, 'Đôi xanh này đi cùng quần kaki màu be rất hợp. Hộp giao đến còn nguyên.'],
    [4, 'Phần thân giày thoáng, đi làm cả buổi sáng không thấy bí chân.'],
    [5, 'Mình mua tặng bố để đi dạo, bố thích vì nhẹ và dễ xỏ.'],
  ],
  'cherry-drift-white': [
    [5, 'Màu đỏ nổi bật trên nền trắng, phối cùng váy ngắn nhìn rất xinh.'],
    [4, 'Mũi giày đủ rộng để cử động ngón chân. Mình thích form này.'],
    [3, 'Đi tất dày thì hơi chật, lần sau mình sẽ chọn lớn hơn một chút.'],
    [5, 'Mang đi học từ sáng tới chiều vẫn êm. Chi tiết đỏ nhìn ngoài đẹp hơn ảnh.'],
    [1, 'Đôi mình nhận bị lem màu ở phần vải trắng. Nhờ shop hỗ trợ kiểm tra giúp.'],
    [4, 'Giày lên chân gọn, đi cầu thang thoải mái. Có điều màu trắng dễ bám bẩn.'],
    [5, 'Đặt tặng em gái, bạn ấy rất thích màu này và mang vừa ngay lần đầu.'],
    [4, 'Gót hơi cứng ngày đầu, sau hai lần đi thì mềm hơn nhiều.'],
  ],
  'terra-dash-brown': [
    [5, 'Nâu đất đúng màu mình thích. Dây và đế cùng tông nên nhìn rất gọn.'],
    [3, 'Form khá ôm, mình cần nới dây nhiều mới thoải mái ở phần mu chân.'],
    [4, 'Màu này dễ giữ sạch hơn đôi trắng cũ. Đi bộ hằng ngày rất tiện.'],
    [5, 'Mình đứng bán hàng cả ca, đôi này đỡ mỏi gót hơn đôi trước.'],
    [4, 'Hộp hơi móp khi nhận nhưng giày bên trong vẫn đẹp, không bị xước.'],
    [5, 'Đã thử đi đường dài cuối tuần, phần đệm dưới gót rất vừa ý.'],
    [2, 'Phần cổ giày hơi cao với mình, đi một lúc thì cọ vào mắt cá chân.'],
    [4, 'Mình hay mặc đồ trung tính nên đôi nâu này phối được với hầu hết quần áo.'],
  ],
  'mens-dasher-nz-anthracite': [
    [4, 'Màu xám than nhìn lịch sự, mình dùng đi làm lẫn đi bộ sau giờ tan ca.'],
    [5, 'Chạy nhẹ khoảng 3 km thấy đế bám tốt trên đường khô. Gót không bị xê dịch.'],
    [3, 'Thân giày ôm vừa nhưng mình thích phần đệm mềm hơn một chút.'],
    [5, 'Mình chọn tăng nửa size để mang tất thể thao, vừa chân và không cấn mũi.'],
    [4, 'Đế tối màu nên ít lộ vết bẩn, hợp với người đi xe máy mỗi ngày như mình.'],
    [5, 'Mình thích kiểu dáng đơn giản, mang với quần tây đi làm cũng ổn.'],
    [4, 'Đi bộ nhanh thấy nhẹ và chắc chân, dây giày hơi khó chỉnh lúc đầu.'],
    [5, 'Đã dùng gần một tuần, phần vải ở mũi khá thoáng và không bị gập cứng.'],
  ],
};

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Development data only');
  const handles = Object.keys(samples);
  const products = await db.product.findMany({
    where: { handle: { in: handles }, isActive: true },
    include: { variants: { where: { stock: { gt: 0 } }, orderBy: { id: 'asc' } },
      images: { orderBy: { position: 'asc' }, take: 1 } },
  });
  if (products.length !== handles.length || products.some(p => !p.variants.length || !p.images.length)) {
    throw new Error('Expected five active products with images and available sizes');
  }
  const count = () => db.order.count({ where: { orderNumber: { startsWith: prefix } } });
  if (await count()) return verify();
  const day = 86400000;
  const now = Date.now();
  const users = names.map((name, i) => ({
    id: randomUUID(), name, email: 'freshshoe-r26-' + (i + 1) + '@example.invalid',
    password: bcrypt.hashSync(randomBytes(32).toString('hex'), 10),
    createdAt: new Date(now - (125 - i) * day),
  }));
  const orders = [], items = [], reviews = [];
  for (let i = 0; i < 40; i++) {
    const round = Math.floor(i / 20);
    const user = users[i % 20];
    const handle = handles[(i + round * 2) % handles.length];
    const p = products.find(product => product.handle === handle);
    const [rating, comment] = samples[handle][Math.floor(i / handles.length)];
    const size = p.variants[(Math.floor(i / handles.length) + p.id) % p.variants.length].size;
    const createdAt = new Date(now - (105 - i * 2.5) * day);
    const updatedAt = new Date(+createdAt + 3 * day);
    const orderNumber = prefix + String(i + 1).padStart(3, '0');
    const shippingFee = shippingFeeFor(p.price);
    orders.push({ orderNumber, userId: user.id, status: 'delivered', createdAt, updatedAt,
      subtotal: p.price, shippingFee, total: p.price.plus(shippingFee), note: 'Đơn mô phỏng cho đồ án',
      shippingAddress: JSON.stringify({ name: user.name, street: 'Địa chỉ mô phỏng ' + (i % 20 + 1),
        city: ['Hà Nội', 'Đà Nẵng', 'TP. Hồ Chí Minh', 'Cần Thơ'][i % 4] }) });
    items.push({ productId: p.id, productTitle: p.title, productImage: p.images[0].url, size, quantity: 1, price: p.price });
    reviews.push({ userId: user.id, productId: p.id, rating, comment, createdAt: new Date(+updatedAt + (1 + i % 4) * day) });
  }
  if (!process.argv.includes('--apply')) return console.log('Preview', users.length, orders.length, reviews.length);
  await db.$transaction(async tx => {
    await tx.user.createMany({ data: users });
    const inserted = await tx.order.createManyAndReturn({ data: orders, select: { id: true, orderNumber: true } });
    const ids = new Map(inserted.map(o => [o.orderNumber, o.id]));
    await tx.orderItem.createMany({ data: items.map((item, i) => ({ ...item, orderId: ids.get(orders[i].orderNumber) })) });
    await tx.review.createMany({ data: reviews });
    for (const p of products.sort((a, b) => a.id - b.id)) await refreshReviewStats(tx, p.id);
  }, { timeout: 30000 });
  await verify();
}

async function verify() {
  const orders = await db.order.findMany({ where: { orderNumber: { startsWith: prefix } },
    include: { items: true, user: { select: { reviews: true } } } });
  const matched = orders.filter(o => o.status === 'delivered' && o.user.reviews.some(r =>
    r.productId === o.items[0].productId && r.createdAt > o.updatedAt && r.comment));
  console.log({ users: new Set(orders.map(o => o.userId)).size, orders: orders.length,
    matched: matched.length, demoRevenue: orders.reduce((s, o) => s + Number(o.total), 0),
    totalOrders: await db.order.count(), totalReviews: await db.review.count() });
  if (orders.length !== 40 || matched.length !== 40) throw new Error('Unexpected demo counts');
}
main().catch(e => { console.error(e.code || e.name, e.name === 'Error' ? e.message : 'Check database connection and schema'); process.exitCode = 1; })
  .finally(() => db.$disconnect());
