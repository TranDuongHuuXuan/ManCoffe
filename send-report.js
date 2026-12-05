require('dotenv').config();

const nodemailer = require('nodemailer');
const { createClient } = require('@supabase/supabase-js');

function requireEnvironment(names) {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length) throw new Error('Missing required environment variables: ' + missing.join(', '));
}

function vietnamYesterdayRange(now) {
  const vietnamNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const year = vietnamNow.getUTCFullYear();
  const month = vietnamNow.getUTCMonth();
  const day = vietnamNow.getUTCDate() - 1;
  const start = new Date(Date.UTC(year, month, day) - 7 * 60 * 60 * 1000);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function formatVnd(value) {
  return new Intl.NumberFormat('vi-VN').format(Number(value) || 0) + 'đ';
}

async function main() {
  requireEnvironment(['SUPABASE_URL', 'SUPABASE_KEY', 'GMAIL_USER', 'GMAIL_PASS', 'REPORT_TO']);
  const range = vietnamYesterdayRange(new Date());
  const dateText = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(new Date(range.start.getTime() + 12 * 60 * 60 * 1000));
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: orders, error } = await supabase
    .from('orders')
    .select('id,total_price,created_at,order_details(quantity,price,size,product_id,products(name))')
    .gte('created_at', range.start.toISOString())
    .lt('created_at', range.end.toISOString())
    .order('created_at', { ascending: true });
  if (error) throw new Error('Không truy vấn được đơn hàng: ' + error.message);

  const grouped = new Map();
  let totalCups = 0;
  for (const order of orders || []) {
    for (const detail of order.order_details || []) {
      totalCups += detail.quantity;
      const name = detail.products ? detail.products.name : 'Sản phẩm đã xóa';
      const key = String(detail.product_id) + ':' + detail.size;
      const summary = grouped.get(key) || { name, size: detail.size, cups: 0, revenue: 0 };
      summary.cups += detail.quantity;
      summary.revenue += Number(detail.price) * detail.quantity;
      grouped.set(key, summary);
    }
  }
  const totalRevenue = (orders || []).reduce((sum, order) => sum + Number(order.total_price), 0);
  const rows = Array.from(grouped.values()).sort((left, right) => right.cups - left.cups || left.name.localeCompare(right.name, 'vi'));
  const detailRows = rows.map((row) => '<tr><td>' + escapeHtml(row.name) + '</td><td>' + escapeHtml(row.size)
    + '</td><td style="text-align:right">' + row.cups + '</td><td style="text-align:right">' + formatVnd(row.revenue) + '</td></tr>').join('');
  const emptyRow = '<tr><td colspan="4" style="padding:18px;text-align:center;color:#667064">Không có đơn hàng</td></tr>';
  const html = '<!doctype html><html lang="vi"><body style="margin:0;background:#f2f4ee;padding:24px;font-family:Arial,sans-serif;color:#26342b">'
    + '<table role="presentation" style="max-width:680px;width:100%;margin:auto;background:#fff;border-collapse:collapse">'
    + '<tr><td style="padding:28px 30px;background:#365b46;color:#fff"><div style="font-size:12px;letter-spacing:2px;text-transform:uppercase">Mộc · Báo cáo vận hành</div>'
    + '<h1 style="font-size:24px;font-weight:600;margin:12px 0 0">Doanh thu ngày ' + escapeHtml(dateText) + '</h1></td></tr>'
    + '<tr><td style="padding:24px 30px"><table role="presentation" style="width:100%;border-collapse:collapse"><tr>'
    + '<td style="padding:12px;background:#f3f5ef"><div style="color:#687167;font-size:12px">Số đơn</div><strong style="font-size:21px">' + (orders || []).length + '</strong></td>'
    + '<td style="padding:12px;background:#f3f5ef"><div style="color:#687167;font-size:12px">Số ly</div><strong style="font-size:21px">' + totalCups + '</strong></td>'
    + '<td style="padding:12px;background:#f3f5ef"><div style="color:#687167;font-size:12px">Doanh thu</div><strong style="font-size:19px">' + formatVnd(totalRevenue) + '</strong></td>'
    + '</tr></table><h2 style="font-size:16px;margin:26px 0 10px">Chi tiết theo món và size</h2>'
    + '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#e9eee6;text-align:left"><th style="padding:10px">Sản phẩm</th><th style="padding:10px">Size</th><th style="padding:10px;text-align:right">Số ly</th><th style="padding:10px;text-align:right">Doanh thu</th></tr></thead>'
    + '<tbody>' + (detailRows || emptyRow) + '</tbody></table><p style="margin:22px 0 0;color:#7a8178;font-size:12px">Báo cáo tự động theo giờ Việt Nam (UTC+7).</p></td></tr></table></body></html>';
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 587, secure: false,
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_PASS },
  });
  const subject = 'Báo cáo doanh thu ngày ' + dateText + ' - ' + totalCups + ' ly';
  await transporter.sendMail({ from: process.env.GMAIL_USER, to: process.env.REPORT_TO, subject, html });
  console.log('Đã gửi báo cáo ngày ' + dateText + ': ' + (orders || []).length + ' đơn, ' + totalCups + ' ly, ' + formatVnd(totalRevenue));
}

main().catch((error) => {
  console.error('Gửi báo cáo thất bại:', error.message);
  process.exit(1);
});