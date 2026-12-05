require('dotenv').config();

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const requiredEnvironment = ['SUPABASE_URL', 'SUPABASE_KEY', 'ACCESS_KEY'];
const missingEnvironment = requiredEnvironment.filter((name) => !process.env[name]);

if (missingEnvironment.length > 0) {
  console.error('Missing required environment variables: ' + missingEnvironment.join(', '));
  process.exit(1);
}

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const app = express();
const port = Number(process.env.PORT) || 3000;

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

// CSS do Tailwind build ra (npm run build:css). Đặt TRƯỚC middleware kiểm tra key
// vì trình duyệt tải file CSS mà không gửi kèm key; thư mục public/ chỉ chứa tài nguyên tĩnh, không có dữ liệu.
const publicDirectory = path.join(__dirname, 'public');
const tailwindCssFile = path.join(publicDirectory, 'css', 'app.css');
if (!fs.existsSync(tailwindCssFile)) {
  console.warn('Chưa có public/css/app.css: hãy chạy "npm run build" trước "npm start".');
}
// ?v=<thời điểm sửa file> để trình duyệt tải CSS mới ngay sau mỗi lần build, dù có cache 7 ngày.
function tailwindLink() {
  try {
    return '<link rel="stylesheet" href="/css/app.css?v=' + Math.floor(fs.statSync(tailwindCssFile).mtimeMs).toString(36) + '">';
  } catch {
    return '';
  }
}
app.use(express.static(publicDirectory, { maxAge: '7d', index: false }));
// Thư viện biểu đồ cho trang Thống kê, phục vụ thẳng từ node_modules (không cần CDN).
const chartJsFile = path.join(__dirname, 'node_modules', 'chart.js', 'dist', 'chart.umd.min.js');
app.get('/vendor/chart.umd.min.js', (req, res) => res.sendFile(chartJsFile, { maxAge: '7d' }));

// Giao diện các trang nằm trong views/; đọc mỗi lần request để sửa HTML không cần khởi động lại server.
function renderView(fileName) {
  return fs.readFileSync(path.join(__dirname, 'views', fileName), 'utf8').replace('<!--tailwind-->', tailwindLink());
}

app.use((req, res, next) => {
  const providedKey = req.get('x-access-key') || req.query.key;
  if (typeof providedKey !== 'string' || !safeEqual(providedKey, process.env.ACCESS_KEY)) {
    return res.status(403).json({ ok: false, error: 'Không có quyền truy cập.' });
  }
  next();
});

app.use(express.json({ limit: '32kb' }));

const tailwindDemoPage = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Tailwind demo | Mộc</title>
  <!--tailwind-->
</head>
<body class="min-h-screen bg-moc-cream font-sans text-moc-ink antialiased">
  <main class="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
    <p class="text-xs font-semibold uppercase tracking-[0.2em] text-moc-green">Mộc · Kiểm tra giao diện</p>
    <h1 class="mt-2 font-serif text-3xl font-medium sm:text-4xl">Tailwind CSS đang hoạt động</h1>
    <p class="mt-3 max-w-2xl text-sm leading-6 text-moc-muted sm:text-base">Nếu trang này có màu nền kem, chữ xanh rêu, các thẻ chia cột theo độ rộng màn hình và đổi màu khi rê chuột, thì Tailwind đã được build và phục vụ đúng.</p>

    <section class="mt-6 inline-flex items-center gap-2 rounded-full border border-moc-line bg-moc-paper px-4 py-2 text-sm font-semibold">
      <span>Màn hình hiện tại:</span>
      <span class="text-moc-orange sm:hidden">di động (&lt; 640px)</span>
      <span class="hidden text-moc-orange sm:inline lg:hidden">máy tính bảng (sm / md)</span>
      <span class="hidden text-moc-orange lg:inline">máy tính (lg+)</span>
    </section>

    <section class="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Bảng màu">
      <div class="rounded-lg bg-moc-green p-4 text-white transition hover:-translate-y-1 hover:shadow-lg">moc-green</div>
      <div class="rounded-lg bg-moc-orange p-4 text-white transition hover:-translate-y-1 hover:shadow-lg">moc-orange</div>
      <div class="rounded-lg border border-moc-line bg-moc-paper p-4 transition hover:-translate-y-1 hover:shadow-lg">moc-paper</div>
      <div class="rounded-lg bg-moc-ink p-4 text-moc-cream transition hover:-translate-y-1 hover:shadow-lg">moc-ink</div>
    </section>

    <section class="mt-8 rounded-xl border border-moc-line bg-white p-5 shadow-sm sm:p-8">
      <h2 class="text-lg font-semibold">Typography và spacing</h2>
      <p class="mt-2 text-sm text-moc-muted">text-sm · <span class="text-base">text-base</span> · <span class="text-xl font-bold">text-xl bold</span> · <span class="italic">italic</span> · <span class="underline decoration-moc-orange decoration-2 underline-offset-4">underline</span></p>
      <div class="mt-6 flex flex-col gap-3 sm:flex-row">
        <button type="button" class="rounded-md bg-moc-green px-5 py-3 text-sm font-bold text-white transition hover:bg-moc-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moc-orange active:translate-y-px">Nút chính (hover)</button>
        <button type="button" class="rounded-md border border-moc-green px-5 py-3 text-sm font-bold text-moc-green transition hover:bg-moc-green hover:text-white">Nút viền (hover)</button>
      </div>
    </section>
  </main>
</body>
</html>`;

function getVietnamDateParts(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, Number(part.value)]));
}

app.get('/', (req, res) => res.type('html').send(renderView('order.html')));

// Trang Thống kê: chỉ hiển thị, lấy số liệu từ API /stats và /menu có sẵn.
app.get('/thong-ke', (req, res) => res.type('html').send(renderView('dashboard.html')));

// Trang demo kiểm tra Tailwind CSS (cũng cần key như mọi route khác).
app.get('/tailwind-demo', (req, res) => res.type('html').send(tailwindDemoPage.replace('<!--tailwind-->', tailwindLink())));

app.get('/health', (req, res) => res.json({ ok: true }));

app.get('/menu', async (req, res) => {
  const { data, error } = await supabase
    .from('categories')
    .select('id,name,image,products(id,name,image,sizes)')
    .order('id', { ascending: true })
    .order('id', { referencedTable: 'products', ascending: true });
  if (error) {
    console.error('Menu query failed:', error.message);
    return res.status(503).json({ ok: false, error: 'Không tải được thực đơn.' });
  }
  res.json((data || []).map((category) => ({ ...category, products: category.products || [] })));
});

app.post('/order', async (req, res) => {
  const items = req.body && req.body.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    return res.status(400).json({ ok: false, error: 'Đơn hàng phải có từ 1 đến 100 dòng món.' });
  }
  const validItems = items.every((item) => item && Number.isSafeInteger(item.product_id) && item.product_id > 0
    && typeof item.size === 'string' && item.size.trim().length > 0 && item.size.length <= 30
    && Number.isSafeInteger(item.quantity) && item.quantity > 0);
  if (!validItems) {
    return res.status(400).json({ ok: false, error: 'Thông tin món, size hoặc số lượng không hợp lệ.' });
  }

  const { data: orderId, error: createError } = await supabase.rpc('create_order', { items });
  if (createError) {
    console.error('Order creation failed:', createError.code, createError.message);
    if (createError.code === 'P0002') return res.status(422).json({ ok: false, error: 'Sản phẩm hoặc size không tồn tại.' });
    if (createError.code === '22023' || createError.code === '23514') return res.status(400).json({ ok: false, error: 'Thông tin đơn hàng không hợp lệ.' });
    return res.status(503).json({ ok: false, error: 'Không thể lưu đơn lúc này. Giỏ hàng vẫn được giữ.' });
  }

  const { data: order, error: totalError } = await supabase.from('orders').select('total_price').eq('id', orderId).single();
  if (totalError) console.error('Order saved but total lookup failed:', totalError.message);
  res.status(201).json({ ok: true, order_id: orderId, total_price: order ? Number(order.total_price) : null });
});

app.get('/stats', async (req, res) => {
  const today = getVietnamDateParts(new Date());
  const start = new Date(Date.UTC(today.year, today.month - 1, today.day) - 7 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const date = String(today.year) + '-' + String(today.month).padStart(2, '0') + '-' + String(today.day).padStart(2, '0');
  const { data: orders, error } = await supabase
    .from('orders')
    .select('id,total_price,created_at,order_details(id,product_id,size,quantity,price,products(name))')
    .gte('created_at', start.toISOString())
    .lt('created_at', end.toISOString())
    .order('created_at', { ascending: false });
  if (error) {
    console.error('Stats query failed:', error.message);
    return res.status(503).json({ ok: false, error: 'Không tải được số liệu.' });
  }

  const grouped = new Map();
  let totalCups = 0;
  for (const order of orders || []) {
    for (const detail of order.order_details || []) {
      totalCups += detail.quantity;
      const productName = detail.products ? detail.products.name : 'Sản phẩm đã xóa';
      const key = String(detail.product_id) + ':' + detail.size;
      const item = grouped.get(key) || { product_id: detail.product_id, product_name: productName, size: detail.size, cups: 0, revenue: 0 };
      item.cups += detail.quantity;
      item.revenue += Number(detail.price) * detail.quantity;
      grouped.set(key, item);
    }
  }
  res.json({
    date,
    total_orders: (orders || []).length,
    total_cups: totalCups,
    total_revenue: (orders || []).reduce((sum, order) => sum + Number(order.total_price), 0),
    by_product_size: Array.from(grouped.values()).sort((left, right) => right.cups - left.cups || left.product_name.localeCompare(right.product_name, 'vi')),
    orders: orders || [],
  });
});

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ ok: false, error: 'JSON không hợp lệ.' });
  }
  console.error('Unhandled request error:', error);
  res.status(500).json({ ok: false, error: 'Đã xảy ra lỗi máy chủ.' });
});

app.listen(port, () => console.log('Ordering app listening on port ' + port));