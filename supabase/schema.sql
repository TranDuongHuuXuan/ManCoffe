create table if not exists public.categories (
  id bigint generated always as identity primary key,
  name text not null,
  image text
);

create table if not exists public.products (
  id bigint generated always as identity primary key,
  category_id bigint not null references public.categories(id),
  name text not null,
  image text,
  sizes jsonb not null default '[]'::jsonb
);

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  total_price numeric(12,0) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.order_details (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  product_id bigint not null references public.products(id),
  size text not null,
  quantity int not null check (quantity > 0),
  price numeric(12,0) not null
);

create index if not exists orders_created_at_idx on public.orders (created_at);
create index if not exists order_details_order_id_idx on public.order_details (order_id);

create or replace function public.create_order(items jsonb)
returns bigint
language plpgsql
set search_path = public, pg_temp
as $$
declare
  item jsonb;
  size_option jsonb;
  product_id bigint;
  item_quantity integer;
  item_size text;
  item_price numeric;
  computed_total numeric := 0;
  new_order_id bigint;
begin
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'items must be a non-empty array';
  end if;
  if jsonb_array_length(items) = 0 then
    raise exception using errcode = '22023', message = 'items must be a non-empty array';
  end if;

  for item in select value from jsonb_array_elements(items) as entry(value) loop
    if jsonb_typeof(item) is distinct from 'object'
      or jsonb_typeof(item->'product_id') is distinct from 'number'
      or coalesce(item->>'product_id', '') !~ '^[1-9][0-9]*$'
      or jsonb_typeof(item->'quantity') is distinct from 'number'
      or coalesce(item->>'quantity', '') !~ '^[1-9][0-9]*$'
      or jsonb_typeof(item->'size') is distinct from 'string'
      or length(coalesce(item->>'size', '')) = 0 then
      raise exception using errcode = '22023', message = 'invalid order item';
    end if;

    begin
      product_id := (item->>'product_id')::bigint;
      item_quantity := (item->>'quantity')::integer;
    exception when numeric_value_out_of_range or invalid_text_representation then
      raise exception using errcode = '22023', message = 'product_id or quantity out of range';
    end;
    item_size := item->>'size';

    if not exists (select 1 from public.products where id = product_id) then
      raise exception using errcode = 'P0002', message = 'product does not exist';
    end if;

    select option.value into size_option
    from public.products as product
    cross join lateral jsonb_array_elements(product.sizes) as option(value)
    where product.id = product_id and option.value->>'size' = item_size
    limit 1;
    if not found then
      raise exception using errcode = 'P0002', message = 'product size does not exist';
    end if;
    if jsonb_typeof(size_option->'price') is distinct from 'number'
      or coalesce(size_option->>'price', '') !~ '^[0-9]+$' then
      raise exception using errcode = '22023', message = 'product size price must be a non-negative integer';
    end if;
    item_price := (size_option->>'price')::numeric;
    computed_total := computed_total + item_price * item_quantity;
  end loop;

  insert into public.orders (total_price) values (computed_total) returning id into new_order_id;

  for item in select value from jsonb_array_elements(items) as entry(value) loop
    product_id := (item->>'product_id')::bigint;
    item_quantity := (item->>'quantity')::integer;
    item_size := item->>'size';
    select (option.value->>'price')::numeric into item_price
    from public.products as product
    cross join lateral jsonb_array_elements(product.sizes) as option(value)
    where product.id = product_id and option.value->>'size' = item_size
    limit 1;
    insert into public.order_details (order_id, product_id, size, quantity, price)
    values (new_order_id, product_id, item_size, item_quantity, item_price);
  end loop;

  return new_order_id;
end;
$$;

revoke all on function public.create_order(jsonb) from public, anon, authenticated;
grant execute on function public.create_order(jsonb) to service_role;

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_details enable row level security;

-- Chỉ backend (service_role / secret key) được đọc-ghi bảng. KHÔNG cấp cho anon/authenticated.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.categories, public.products, public.orders, public.order_details to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Dữ liệu menu thật nằm trong supabase/menu.sql (chạy sau file này).
