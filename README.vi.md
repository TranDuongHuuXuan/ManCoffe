# Mộc: gọi món và báo cáo doanh thu

Ứng dụng Node.js/Express lưu đơn qua Supabase. Chỉ điện thoại có `ACCESS_KEY` mới truy cập được; giá đơn luôn được xác định từ menu trong PostgreSQL.

## 1. Tạo cơ sở dữ liệu Supabase

1. Tạo project Supabase, mở **SQL Editor → New query**.
2. Dán toàn bộ nội dung trong [`supabase/schema.sql`](supabase/schema.sql) rồi bấm **Run**. Script tạo bốn bảng, index, RPC `create_order` và bật RLS không có policy. Sau đó chạy tiếp [`supabase/menu.sql`](supabase/menu.sql) để nạp menu thật (4 danh mục, 22 món), rồi chạy `node upload-images.js` để upload ảnh trong thư mục `image/` lên bucket `images` và tự điền URL ảnh cho từng món.
3. Trong **Storage**, tạo bucket tên `images` và bật **Public bucket**. Upload ảnh, mở file, chọn **Copy URL** (public object URL), rồi điền URL đó vào cột `image` tương ứng trong Table Editor. Bucket public chỉ công khai ảnh, không cấp quyền đọc bảng.
4. Thêm/sửa menu trong **Table Editor**: nhập danh mục vào `categories`, rồi sản phẩm vào `products` với `category_id` tương ứng. Cột `sizes` phải là JSON array hợp lệ, ví dụ:

   ```json
   [{"size":"S","price":20000},{"size":"M","price":25000}]
   ```

   `price` là số nguyên VNĐ, không đặt dấu chấm/phẩy hay ký hiệu tiền vào JSON. Mỗi size cần có tên duy nhất trong một sản phẩm. Để đổi giá, sửa `sizes`; đơn đã lưu vẫn giữ giá cũ trong `order_details.price`.
5. Lấy `Project URL` và `service_role` key (hoặc secret key tương đương) ở **Project Settings → API**. Dùng key bí mật chỉ cho backend và GitHub Actions. Không đặt key này trong HTML, JavaScript frontend, GitHub Pages hay repository.

### Cấu trúc SQL

Schema đầy đủ nằm trong [`supabase/schema.sql`](supabase/schema.sql). `create_order(items jsonb)` kiểm tra mảng, tự tra giá từ `products.sizes`, tạo order và các detail trong cùng transaction; sản phẩm/size không tồn tại sẽ làm toàn bộ thao tác thất bại. Hàm chỉ được cấp quyền execute cho `service_role`.

## 2. Chuẩn bị môi trường

Node.js 20 trở lên (nodemailer 10 yêu cầu Node ≥ 20; Render và workflow đều dùng Node 20+). Cài dependency bằng `npm install`, build CSS bằng `npm run build`, rồi chạy local bằng `npm start` sau khi tạo `.env` từ [`.env.example`](.env.example). Thay mọi giá trị mẫu bằng thông tin thật; không commit `.env`.

Các biến cần có:

| Biến | Dùng cho |
| --- | --- |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_KEY` | service_role/secret key, chỉ backend và Actions |
| `ACCESS_KEY` | Mật khẩu truy cập trang gọi món |
| `GMAIL_USER` | Gmail gửi báo cáo |
| `GMAIL_PASS` | App Password Gmail 16 ký tự |
| `REPORT_TO` | Email chủ quán nhận báo cáo |
| `PORT` | Port local; Render tự cấp |

Trang gọi món: `http://localhost:3000/?key=YOUR_ACCESS_KEY`. Trang thống kê hôm nay (biểu đồ, bảng): `http://localhost:3000/thong-ke?key=YOUR_ACCESS_KEY`. Giao diện hai trang nằm trong `views/order.html` và `views/dashboard.html`. API gồm `GET /menu`, `POST /order`, `GET /stats`, và `GET /health`; mọi route đều yêu cầu key qua query `key` hoặc header `x-access-key`. `/stats` mặc định trả số liệu hôm nay theo UTC+7 (tổng quan, gộp theo sản phẩm/size, đơn có chi tiết); thêm `?range=day|week|month&date=YYYY-MM-DD` để xem theo ngày, tuần (Thứ Hai – Chủ nhật) hoặc tháng chứa ngày đó, kèm `series` theo giờ/ngày và `previous` để so sánh với cùng kỳ trước.

### Giao diện với Tailwind CSS

Dự án dùng Tailwind CSS v4 (cấu hình ngay trong CSS, không có `tailwind.config.js`).

| File / lệnh | Vai trò |
| --- | --- |
| [`styles/tailwind.css`](styles/tailwind.css) | File đầu vào: `@import "tailwindcss"`, danh sách file được quét (`@source`) và màu thương hiệu (`@theme`, dùng như `bg-moc-green`, `text-moc-ink`) |
| `public/css/app.css` | File đầu ra do Tailwind sinh, Express phục vụ tại `/css/app.css`. Không sửa tay, không commit (đã có trong `.gitignore`) |
| `npm run build` | Build CSS bản nén (production, Render) |
| `npm run dev:css` | Tự build lại mỗi khi sửa class; chạy ở một terminal riêng, song song với `npm start` |

Khi thêm HTML ở file mới, thêm một dòng `@source "../duong-dan-file";` vào `styles/tailwind.css` để Tailwind quét class trong file đó. Trang `/tailwind-demo?key=...` dùng để kiểm tra nhanh Tailwind có hoạt động không.

## 3. Tạo Gmail App Password

Trong tài khoản Google bật **2-Step Verification**, sau đó vào **Google Account → Security → 2-Step Verification → App passwords**. Tạo mật khẩu ứng dụng cho ứng dụng phù hợp, sao chép 16 ký tự vào `GMAIL_PASS` (bỏ khoảng trắng nếu Google hiển thị nhóm ký tự). Tài khoản có Advanced Protection hoặc một số loại tài khoản Workspace có thể không cung cấp App Password. Không gửi App Password cho nhân viên hoặc đưa vào mã nguồn.

## 4. Triển khai Web Service trên Render

1. Đẩy repository lên GitHub, vào Render chọn **New → Web Service**, kết nối repository.
2. Chọn Runtime **Node**, Build Command `npm install && npm run build` (bắt buộc có `npm run build` để tạo file CSS Tailwind), Start Command `npm start`, Instance Type **Free**. Không đặt biến `NODE_ENV=production` trong Environment, vì khi đó `npm install` bỏ qua devDependencies và bước build CSS sẽ lỗi.
3. Trong **Environment**, thêm `SUPABASE_URL`, `SUPABASE_KEY`, `ACCESS_KEY`, `GMAIL_USER`, `GMAIL_PASS`, `REPORT_TO`. Tạo `ACCESS_KEY` dài, ngẫu nhiên, không dùng mật khẩu cá nhân.
4. Deploy. Dùng `https://YOUR-SERVICE.onrender.com/?key=YOUR_ACCESS_KEY` trên ba điện thoại được phép.

> Render Free thường đưa service vào trạng thái ngủ sau khoảng 15 phút không hoạt động; request đầu sau đó có thể mất khoảng 30–50 giây. Giới hạn sử dụng miễn phí thường là 750 giờ instance/tháng cho workspace, có thể thay đổi theo chính sách Render và được chia sẻ với các service khác.

Để giữ ấm trong giờ quán mở, thêm GitHub Actions Secret `RENDER_URL` (URL gốc, không có `/`) và `ACCESS_KEY`. Workflow [`.github/workflows/keep-alive.yml`](.github/workflows/keep-alive.yml) ping `/health` qua header mỗi 10 phút từ 08:00 đến 22:50 giờ Việt Nam. Nó chỉ dùng GitHub Actions free allowance theo hạn mức tài khoản; việc giữ service chạy cũng tiêu thụ giờ Render, nên đừng ping cả ngày nếu không cần. Không đặt key trong URL của workflow.

## 5. Thiết lập báo cáo tự động qua GitHub Actions

Trong GitHub repository vào **Settings → Secrets and variables → Actions → New repository secret**, thêm `SUPABASE_URL`, `SUPABASE_KEY`, `GMAIL_USER`, `GMAIL_PASS`, `REPORT_TO`. Workflow [`.github/workflows/daily-report.yml`](.github/workflows/daily-report.yml) cài Node 20, chạy `npm ci` rồi `node send-report.js`; bấm **Actions → Daily sales report → Run workflow** để thử thủ công.

Cron `0 17 * * *` là 17:00 UTC, tức 00:00 hôm sau theo giờ Việt Nam. Script luôn truy vấn ngày vừa kết thúc theo UTC+7, kể cả khi chạy thủ công ở giờ khác. Đổi giờ bằng cách sửa phút/giờ trong biểu thức cron (cron GitHub dùng UTC). Actions có thể trễ vài phút hoặc vài chục phút lúc cao điểm; workflow định kỳ trong repository công khai có thể tự bị vô hiệu hóa sau 60 ngày không có hoạt động repository. GitHub Actions có mức dùng miễn phí tùy loại repository/tài khoản; cách này thường miễn phí cho repo public và nằm trong hạn mức phút miễn phí của repo private.

## 6. Phương án Render Cron Job

Nếu muốn chạy báo cáo tại Render, tạo **New → Cron Job** từ cùng repository, Build Command `npm install`, Start Command `node send-report.js`, schedule `0 17 * * *`, và cấu hình cùng năm biến môi trường Supabase/Gmail/Report như Web Service. Cron của Render dùng UTC. Render Cron Job không thuộc lựa chọn miễn phí: mức tối thiểu thường khoảng 1 USD/tháng, giá có thể thay đổi; kiểm tra bảng giá hiện tại trước khi tạo. Dùng GitHub Actions thường rẻ hơn.

## 7. Bảo mật và vận hành

- `SUPABASE_KEY` là secret có quyền cao. Chỉ lưu trong Environment của Render và GitHub Actions Secrets; tuyệt đối không gửi xuống frontend, commit vào Git, hoặc chia sẻ trong ảnh/log. RLS bật và không có policy nên anon key không thể đọc/ghi các bảng qua API; backend dùng service-role/secret key để bỏ qua RLS. Bucket ảnh public là riêng và chỉ làm ảnh đọc công khai.
- Giá không được nhận từ client: API chỉ gửi `product_id`, `size`, `quantity`, còn RPC lấy giá ở database. `order_details.price` là snapshot để lịch sử không đổi khi sửa menu.
- URL `?key=...` có thể lưu trong lịch sử trình duyệt, log hoặc bị chia sẻ nhầm. Chỉ gửi link cho đúng ba điện thoại, khóa màn hình thiết bị, không đăng URL lên nhóm công khai. Giao diện gửi key cho API qua header nhưng truy cập trang ban đầu vẫn cần query key. Nếu lộ, đổi `ACCESS_KEY` đồng thời trên Render và GitHub Secret, sau đó cấp URL mới cho ba máy.
- Không chia sẻ `GMAIL_PASS` (App Password). Khi nghi ngờ bị lộ, thu hồi App Password trong tài khoản Google và tạo một password mới.
- `.gitignore` loại `.env` khỏi Git; kiểm tra `git status` trước khi push và không bật log các biến bí mật.

### Thứ tự triển khai 1–7

1. Tạo Supabase project, chạy `supabase/schema.sql`, tạo bucket `images` public.
2. Lấy Project URL và secret/service-role key; thêm ảnh và chỉnh menu trong Table Editor.
3. Tạo Gmail App Password; điền biến local trong `.env`, chạy `npm run build` rồi thử `npm start`.
4. Push code lên GitHub, thêm GitHub Secrets cho báo cáo (và `RENDER_URL`, `ACCESS_KEY` nếu dùng keep-alive).
5. Tạo Render Web Service Free, cấu hình build/start và sáu biến môi trường, deploy.
6. Gửi URL có key cho đúng ba điện thoại; thử đặt đơn và kiểm tra `/stats`.
7. Bật `daily-report.yml`, chạy thử bằng `workflow_dispatch`, rồi kiểm tra email; bật keep-alive nếu cần và theo dõi hạn mức Render/GitHub.