// Upload ảnh trong thư mục image/ lên Supabase Storage (bucket public "images")
// rồi điền URL ảnh vào cột image của bảng products và categories.
// Chạy: node upload-images.js   (sau khi đã chạy supabase/schema.sql và supabase/menu.sql)
// Chạy lại nhiều lần cũng an toàn: ảnh trùng tên sẽ được ghi đè.
require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');

const BUCKET = 'images';
const IMAGE_DIR = path.join(__dirname, 'image');

// Tên file ảnh → tên món trong bảng products (phải viết đúng như cột name).
// Món mới: thêm 1 dòng vào đây, hoặc đặt tên file trùng tên món thì script tự khớp.
const PRODUCT_IMAGES = {
  'Cà Phê đen máy.jpg': 'Cà phê đen máy/phin',
  'Cà phê sữa máy.png': 'Cà phê sữa máy/phin',
  'Cà phê sữa tươi.jpg': 'Cà phê sữa tươi',
  'Cà phê muối.jpg': 'Cà phê muối',
  'Bạc Xỉu.jpg': 'Bạc xỉu',
  'Bạc xỉu muối.jpg': 'Bạc xỉu muối',
  'Matcha Latte.jpg': 'Matcha Latte',
  'Matcha Latte Kem muối.jpg': 'Matcha Latte kem muối',
  'Cacao đá.jpg': 'Cacao đá',
  'Cacao Latte.jpg': 'Cacao Latte',
  'Cacao latte kem muối.jpg': 'Cacao Latte kem muối',
  'Khoai Môn latte.jpg': 'Khoai môn Latte',
  'Khoai môn latte kem muối.jpg': 'Khoai môn Latte kem muối',
  'Nước ép cam.jpg': 'Nước ép cam',
  'Nước ép ổi.jpg': 'Nước ép ổi',
  'Nước ép chanh.jpg': 'Nước ép chanh',
  'Nước ép thơm.jpg': 'Nước ép thơm',
  'Nước ép cà rốt.jpg': 'Nước ép cà rốt',
  'nước ép cóc.jpg': 'Nước ép cóc',
  'sữa chua đá.jpg': 'Sữa chua đá',
  'Sữa chua việt quất.jpg': 'Sữa chua việt quất',
  'sữa chua dâu tây.jpg': 'Sữa chua dâu tây',
};

// Ảnh đại diện cho từng danh mục (hiện ở thanh tab trên cùng).
const CATEGORY_IMAGES = {
  'Cà phê': 'Cà phê sữa máy.png',
  'Matcha – Cacao – Khoai môn': 'Matcha Latte.jpg',
  'Nước ép': 'Nước ép cam.jpg',
  'Sữa chua': 'Sữa chua việt quất.jpg',
};

const CONTENT_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

// "Cà phê muối.jpg" → "ca-phe-muoi.jpg" (Supabase Storage không nhận tên có dấu).
function toSlug(fileName) {
  const extension = path.extname(fileName).toLowerCase();
  const base = path.basename(fileName, path.extname(fileName))
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return base + extension;
}

function sameName(left, right) {
  return toSlug(left + '.x') === toSlug(right + '.x');
}

async function main() {
  const missing = ['SUPABASE_URL', 'SUPABASE_KEY'].filter((name) => !process.env[name]);
  if (missing.length) throw new Error('Thiếu biến môi trường: ' + missing.join(', '));
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: bucket } = await supabase.storage.getBucket(BUCKET);
  if (!bucket) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: true });
    if (error) throw new Error('Không tạo được bucket "' + BUCKET + '": ' + error.message);
    console.log('Đã tạo bucket public "' + BUCKET + '".');
  } else if (!bucket.public) {
    throw new Error('Bucket "' + BUCKET + '" đang để private. Vào Storage → bucket → Edit bucket → bật Public bucket rồi chạy lại.');
  }

  const files = fs.readdirSync(IMAGE_DIR)
    .map((name) => name.normalize('NFC'))
    .filter((name) => CONTENT_TYPES[path.extname(name).toLowerCase()]);
  const urls = {};
  for (const fileName of files) {
    const objectName = toSlug(fileName);
    const { error } = await supabase.storage.from(BUCKET).upload(objectName, fs.readFileSync(path.join(IMAGE_DIR, fileName)), {
      contentType: CONTENT_TYPES[path.extname(fileName).toLowerCase()], upsert: true, cacheControl: '604800',
    });
    if (error) throw new Error('Upload "' + fileName + '" thất bại: ' + error.message);
    urls[fileName] = supabase.storage.from(BUCKET).getPublicUrl(objectName).data.publicUrl;
    console.log('Đã upload  ' + fileName + '  →  ' + objectName);
  }

  const { data: products, error: productError } = await supabase.from('products').select('id,name');
  if (productError) throw new Error('Không đọc được bảng products: ' + productError.message);
  const used = new Set();
  const productsWithoutImage = [];
  for (const product of products) {
    const fileName = Object.keys(PRODUCT_IMAGES).find((file) => PRODUCT_IMAGES[file] === product.name && urls[file])
      || files.find((file) => sameName(path.basename(file, path.extname(file)), product.name));
    if (!fileName) { productsWithoutImage.push(product.name); continue; }
    const { error } = await supabase.from('products').update({ image: urls[fileName] }).eq('id', product.id);
    if (error) throw new Error('Không cập nhật được ảnh cho "' + product.name + '": ' + error.message);
    used.add(fileName);
  }

  const { data: categories, error: categoryError } = await supabase.from('categories').select('id,name');
  if (categoryError) throw new Error('Không đọc được bảng categories: ' + categoryError.message);
  for (const category of categories) {
    const fileName = CATEGORY_IMAGES[category.name];
    if (!fileName || !urls[fileName]) continue;
    const { error } = await supabase.from('categories').update({ image: urls[fileName] }).eq('id', category.id);
    if (error) throw new Error('Không cập nhật được ảnh cho danh mục "' + category.name + '": ' + error.message);
  }

  console.log('\nĐã gắn ảnh cho ' + (products.length - productsWithoutImage.length) + '/' + products.length + ' món.');
  if (productsWithoutImage.length) console.log('Món CHƯA có ảnh: ' + productsWithoutImage.join(', '));
  const unused = files.filter((file) => !used.has(file) && !Object.values(CATEGORY_IMAGES).includes(file));
  if (unused.length) console.log('Ảnh chưa khớp với món nào: ' + unused.join(', '));
}

main().catch((error) => {
  console.error('Lỗi:', error.message);
  process.exit(1);
});
