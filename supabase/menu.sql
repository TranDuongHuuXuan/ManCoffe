-- MENU THẬT CỦA QUÁN
-- Chạy trong Supabase → SQL Editor → New query → dán toàn bộ file → Run.
-- Chạy SAU schema.sql.
--
-- CẢNH BÁO: Lệnh truncate bên dưới XÓA SẠCH danh mục, sản phẩm VÀ TOÀN BỘ ĐƠN HÀNG,
-- rồi đánh số lại id từ 1. Chỉ chạy khi quán chưa bán thật (đang thiết lập ban đầu).
-- Khi quán đã hoạt động, muốn thêm/sửa món thì dùng Table Editor, KHÔNG chạy lại file này.

begin;

truncate table public.order_details, public.orders, public.products, public.categories restart identity;

insert into public.categories (name) values
  ('Cà phê'),
  ('Matcha – Cacao – Khoai môn'),
  ('Nước ép'),
  ('Sữa chua');

insert into public.products (category_id, name, sizes)
select category.id, item.name, item.sizes::jsonb
-- row_number + order by: id được cấp đúng theo thứ tự liệt kê bên dưới (cũng là thứ tự hiển thị).
from (select listed.*, row_number() over () as position from (values
  ('Cà phê', 'Cà phê đen máy/phin',      '[{"size":"M","price":15000},{"size":"L","price":20000}]'),
  ('Cà phê', 'Cà phê sữa máy/phin',      '[{"size":"M","price":17000},{"size":"L","price":22000}]'),
  ('Cà phê', 'Cà phê sữa tươi',          '[{"size":"M","price":20000},{"size":"L","price":22000}]'),
  ('Cà phê', 'Cà phê muối',              '[{"size":"M","price":20000},{"size":"L","price":25000}]'),
  ('Cà phê', 'Bạc xỉu',                  '[{"size":"M","price":20000},{"size":"L","price":25000}]'),
  ('Cà phê', 'Bạc xỉu muối',             '[{"size":"M","price":22000},{"size":"L","price":27000}]'),

  ('Matcha – Cacao – Khoai môn', 'Matcha Latte',             '[{"size":"M","price":20000},{"size":"L","price":25000}]'),
  ('Matcha – Cacao – Khoai môn', 'Matcha Latte kem muối',    '[{"size":"M","price":22000},{"size":"L","price":27000}]'),
  ('Matcha – Cacao – Khoai môn', 'Cacao đá',                 '[{"size":"M","price":20000},{"size":"L","price":25000}]'),
  ('Matcha – Cacao – Khoai môn', 'Cacao Latte',              '[{"size":"M","price":20000},{"size":"L","price":25000}]'),
  ('Matcha – Cacao – Khoai môn', 'Cacao Latte kem muối',     '[{"size":"M","price":22000},{"size":"L","price":27000}]'),
  ('Matcha – Cacao – Khoai môn', 'Khoai môn Latte',          '[{"size":"M","price":20000},{"size":"L","price":25000}]'),
  ('Matcha – Cacao – Khoai môn', 'Khoai môn Latte kem muối', '[{"size":"M","price":22000},{"size":"L","price":25000}]'),

  ('Nước ép', 'Nước ép cam',    '[{"size":"M","price":15000},{"size":"L","price":20000}]'),
  ('Nước ép', 'Nước ép ổi',     '[{"size":"M","price":15000},{"size":"L","price":20000}]'),
  ('Nước ép', 'Nước ép chanh',  '[{"size":"M","price":15000},{"size":"L","price":20000}]'),
  ('Nước ép', 'Nước ép thơm',   '[{"size":"M","price":15000},{"size":"L","price":20000}]'),
  ('Nước ép', 'Nước ép cà rốt', '[{"size":"M","price":15000},{"size":"L","price":20000}]'),
  ('Nước ép', 'Nước ép cóc',    '[{"size":"M","price":15000},{"size":"L","price":20000}]'),

  ('Sữa chua', 'Sữa chua đá',        '[{"size":"M","price":20000},{"size":"L","price":25000}]'),
  ('Sữa chua', 'Sữa chua việt quất', '[{"size":"M","price":22000},{"size":"L","price":25000}]'),
  ('Sữa chua', 'Sữa chua dâu tây',   '[{"size":"M","price":22000},{"size":"L","price":25000}]')
) as listed(category_name, name, sizes)) as item
join public.categories as category on category.name = item.category_name
order by item.position;

commit;

-- Kiểm tra: phải ra 4 danh mục, 22 món.
select c.name as danh_muc, count(p.id) as so_mon
from public.categories c left join public.products p on p.category_id = c.id
group by c.id, c.name order by c.id;
