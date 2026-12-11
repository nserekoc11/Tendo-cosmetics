-- Tendo Cosmetics shared catalog, authenticated orders, and transactional inventory.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.customer_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'customer' check (role in ('customer', 'owner')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create or replace function public.create_customer_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.customer_profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', '')) on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users for each row execute function public.create_customer_profile();
insert into public.customer_profiles (id, full_name)
select id, coalesce(raw_user_meta_data ->> 'full_name', '')
from auth.users
on conflict (id) do nothing;
revoke all on function public.create_customer_profile() from public, anon, authenticated;

create or replace function public.is_store_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.customer_profiles where id = (select auth.uid()) and role = 'owner');
$$;
revoke all on function public.is_store_owner() from public, anon, authenticated;
grant execute on function public.is_store_owner() to authenticated;

create table if not exists public.products (
  id text primary key, name text not null check (length(trim(name)) > 0), description text not null default '',
  category_id text not null check (category_id in ('skincare','makeup','lipsticks','perfumes','hair-care','body-care','beauty-accessories')),
  selling_price integer not null check (selling_price > 0), stock_quantity integer not null default 0 check (stock_quantity >= 0),
  image_url text not null default '', expiry_date date, is_active boolean not null default true,
  is_archived boolean not null default false, is_sample boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Customer queries cannot read this separate owner-only table.
create table if not exists public.product_costs (
  product_id text primary key references public.products(id) on delete cascade,
  cost_price integer not null default 0 check (cost_price >= 0), updated_at timestamptz not null default now()
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.customer_profiles(id),
  checkout_token text not null, customer_name text not null, phone text not null, address text not null, area text not null,
  instructions text not null default '', subtotal bigint not null check (subtotal >= 0),
  delivery_fee integer not null default 5000 check (delivery_fee = 5000), total bigint not null check (total = subtotal + delivery_fee),
  payment_method text not null check (payment_method in ('cash_on_delivery','mobile_money')),
  payment_status text not null check (payment_status in ('pending','unpaid','paid')),
  status text not null default 'pending' check (status in ('pending','confirmed','preparing','out_for_delivery','delivered','cancelled')),
  delivery_handler text not null default 'store_owner' check (delivery_handler = 'store_owner'),
  stock_restored boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (customer_id, checkout_token)
);
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
  product_id text not null,
  product_name text not null, category_id text not null, selling_price integer not null check (selling_price > 0),
  image_url text not null default '', quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now()
);
create index if not exists orders_customer_created_idx on public.orders (customer_id, created_at desc);
create index if not exists order_items_order_idx on public.order_items (order_id);

alter table public.customer_profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_costs enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
drop policy if exists "profiles read self or owner" on public.customer_profiles;
create policy "profiles read self or owner" on public.customer_profiles for select to authenticated using (id = (select auth.uid()) or (select public.is_store_owner()));
drop policy if exists "owners manage products" on public.products;
create policy "owners manage products" on public.products for all to authenticated using ((select public.is_store_owner())) with check ((select public.is_store_owner()));
drop policy if exists "public read available products" on public.products;
create policy "public read available products" on public.products for select to anon, authenticated
  using (is_active and not is_archived and (expiry_date is null or expiry_date >= (now() at time zone 'Africa/Kampala')::date));
drop policy if exists "owners manage product costs" on public.product_costs;
create policy "owners manage product costs" on public.product_costs for all to authenticated using ((select public.is_store_owner())) with check ((select public.is_store_owner()));
drop policy if exists "customers read own orders and owners read all" on public.orders;
create policy "customers read own orders and owners read all" on public.orders for select to authenticated using (customer_id = (select auth.uid()) or (select public.is_store_owner()));
drop policy if exists "customers read own order items and owners read all" on public.order_items;
create policy "customers read own order items and owners read all" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = (select auth.uid()) or (select public.is_store_owner()))));
-- Remove project default grants from the API roles before granting only app-required access.
revoke all privileges on table public.customer_profiles, public.products, public.product_costs, public.orders, public.order_items
  from public, anon, authenticated;
grant select on public.customer_profiles to authenticated;
-- The public catalog view runs as its caller, so its source table must be readable; RLS limits rows.
grant select on public.products to anon, authenticated;
grant select on public.product_costs to authenticated;
grant select on public.orders, public.order_items to authenticated;

-- Public projection contains no cost data and hides unavailable/expired products.
create or replace view public.customer_products with (security_barrier = true, security_invoker = true) as
select id,name,description,category_id,selling_price,stock_quantity,image_url,expiry_date,is_active,is_archived,is_sample,created_at,updated_at
from public.products where is_active and not is_archived and (expiry_date is null or expiry_date >= (now() at time zone 'Africa/Kampala')::date);
revoke all privileges on table public.customer_products from public, anon, authenticated;
grant select on public.customer_products to anon, authenticated;

create or replace function public.owner_save_product(p_id text, p_product jsonb, p_stock_delta integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cost integer;
begin
  if not public.is_store_owner() then raise exception 'Only an authorized owner can manage products.'; end if;
  v_cost := coalesce((p_product ->> 'cost_price')::integer, 0);
  if v_cost < 0 or (p_product ->> 'selling_price')::integer < 1 or (p_product ->> 'stock_quantity')::integer < 0 then raise exception 'Enter valid prices and stock quantity.'; end if;
  insert into public.products as current_product (id,name,description,category_id,selling_price,stock_quantity,image_url,expiry_date,is_active,is_sample)
  values (p_id,p_product ->> 'name',coalesce(p_product ->> 'description',''),p_product ->> 'category_id',(p_product ->> 'selling_price')::integer,
    (p_product ->> 'stock_quantity')::integer,coalesce(p_product ->> 'image_url',''),nullif(p_product ->> 'expiry_date','')::date,coalesce((p_product ->> 'is_active')::boolean,true),false)
  on conflict (id) do update set name=excluded.name,description=excluded.description,category_id=excluded.category_id,selling_price=excluded.selling_price,
    stock_quantity=current_product.stock_quantity+coalesce(p_stock_delta,0),image_url=excluded.image_url,expiry_date=excluded.expiry_date,is_active=excluded.is_active,is_sample=false,updated_at=now();
  insert into public.product_costs (product_id,cost_price,updated_at) values (p_id,v_cost,now())
  on conflict (product_id) do update set cost_price=excluded.cost_price,updated_at=now();
end;
$$;

create or replace function public.owner_adjust_inventory(p_product_id text,p_delta integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_product_id text;
begin
  if not public.is_store_owner() then raise exception 'Only an authorized owner can update inventory.'; end if;
  if p_delta is null or p_delta=0 then raise exception 'Choose a non-zero stock adjustment.'; end if;
  update public.products set stock_quantity=stock_quantity+p_delta,updated_at=now()
  where id=p_product_id and stock_quantity+p_delta>=0 returning id into v_product_id;
  if v_product_id is null then raise exception 'The product could not be found or stock cannot go below zero.'; end if;
end;
$$;

create or replace function public.place_order(p_checkout_token text,p_customer_name text,p_phone text,p_address text,p_area text,p_instructions text,p_payment_method text,p_items jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_customer uuid:=auth.uid(); v_existing uuid; v_order uuid:=gen_random_uuid(); v_item record; v_product public.products%rowtype; v_subtotal bigint:=0;
begin
  if v_customer is null then raise exception 'Sign in before placing an order.'; end if;
  if p_payment_method not in ('cash_on_delivery','mobile_money') then raise exception 'Choose a valid payment method.'; end if;
  if length(trim(coalesce(p_customer_name,'')))=0 or length(regexp_replace(coalesce(p_phone,''),'\D','','g'))<7 or length(trim(coalesce(p_address,'')))=0 or length(trim(coalesce(p_area,'')))=0 then raise exception 'Complete your contact and delivery details.'; end if;
  if coalesce(jsonb_typeof(p_items),'')<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Your bag is empty.'; end if;
  if length(trim(coalesce(p_checkout_token,'')))=0 then raise exception 'Checkout session expired. Review your cart and try again.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_customer::text||':'||p_checkout_token,0));
  select id into v_existing from public.orders where customer_id=v_customer and checkout_token=p_checkout_token;
  if v_existing is not null then return v_existing; end if;
  -- Acquire row locks in a stable order, validate the whole cart, then deduct in this transaction.
  for v_item in select value->>'product_id' product_id,sum((value->>'quantity')::integer)::integer quantity from jsonb_array_elements(p_items)
    group by value->>'product_id' order by value->>'product_id' loop
    if v_item.product_id is null or v_item.quantity<1 then raise exception 'Choose valid product quantities.'; end if;
    select * into v_product from public.products where id=v_item.product_id for update;
    if not found then raise exception 'A product is no longer available.'; end if;
    if not v_product.is_active or v_product.is_archived or (v_product.expiry_date is not null and v_product.expiry_date<(now() at time zone 'Africa/Kampala')::date) then raise exception '% is no longer available.',v_product.name; end if;
    if v_product.stock_quantity<v_item.quantity then raise exception 'Only % of % are available.',v_product.stock_quantity,v_product.name; end if;
    v_subtotal:=v_subtotal+v_product.selling_price::bigint*v_item.quantity;
  end loop;
  if not exists (select 1 from public.customer_profiles where id=v_customer) then raise exception 'Customer profile is missing.'; end if;
  insert into public.orders (id,customer_id,checkout_token,customer_name,phone,address,area,instructions,subtotal,delivery_fee,total,payment_method,payment_status)
  values (v_order,v_customer,p_checkout_token,trim(p_customer_name),trim(p_phone),trim(p_address),trim(p_area),trim(coalesce(p_instructions,'')),v_subtotal,5000,v_subtotal+5000,p_payment_method,case when p_payment_method='mobile_money' then 'pending' else 'unpaid' end);
  for v_item in select value->>'product_id' product_id,sum((value->>'quantity')::integer)::integer quantity from jsonb_array_elements(p_items)
    group by value->>'product_id' order by value->>'product_id' loop
    select * into v_product from public.products where id=v_item.product_id for update;
    update public.products set stock_quantity=stock_quantity-v_item.quantity,updated_at=now() where id=v_item.product_id;
    insert into public.order_items (order_id,product_id,product_name,category_id,selling_price,image_url,quantity)
    values (v_order,v_product.id,v_product.name,v_product.category_id,v_product.selling_price,v_product.image_url,v_item.quantity);
  end loop;
  return v_order;
end;
$$;

create or replace function public.owner_transition_order(p_order_id uuid,p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_item record; v_allowed boolean;
begin
  if not public.is_store_owner() then raise exception 'Only an authorized owner can update orders.'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'This order could not be found.'; end if;
  if p_status='cancelled' and v_order.payment_status='paid' then
    raise exception 'Paid orders require a refund workflow before cancellation.';
  end if;
  v_allowed:=case v_order.status when 'pending' then p_status in ('confirmed','cancelled') when 'confirmed' then p_status in ('preparing','cancelled') when 'preparing' then p_status in ('out_for_delivery','cancelled') when 'out_for_delivery' then p_status in ('delivered','cancelled') else false end;
  if not v_allowed then raise exception 'This order cannot move from % to %.',v_order.status,p_status; end if;
  if p_status='cancelled' and not v_order.stock_restored then
    for v_item in select product_id,quantity from public.order_items where order_id=p_order_id order by product_id loop
      update public.products set stock_quantity=stock_quantity+v_item.quantity,updated_at=now() where id=v_item.product_id;
    end loop;
    update public.orders set status=p_status,stock_restored=true,updated_at=now() where id=p_order_id;
  else update public.orders set status=p_status,updated_at=now() where id=p_order_id; end if;
end;
$$;
create or replace function public.owner_record_payment(p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype;
begin
  if not public.is_store_owner() then raise exception 'Only an authorized owner can confirm payment.'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'This order could not be found.'; end if;
  if v_order.status='cancelled' then raise exception 'Payment cannot be recorded for a cancelled order.'; end if;
  if v_order.payment_status='paid' then raise exception 'Payment has already been recorded.'; end if;
  update public.orders set payment_status='paid',updated_at=now() where id=p_order_id;
end;
$$;
revoke all on function public.owner_save_product(text,jsonb,integer) from public, anon, authenticated;
revoke all on function public.owner_adjust_inventory(text,integer) from public, anon, authenticated;
revoke all on function public.place_order(text,text,text,text,text,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.owner_transition_order(uuid,text) from public, anon, authenticated;
revoke all on function public.owner_record_payment(uuid) from public, anon, authenticated;
grant execute on function public.owner_save_product(text,jsonb,integer),public.owner_adjust_inventory(text,integer),public.owner_transition_order(uuid,text),public.owner_record_payment(uuid) to authenticated;
grant execute on function public.place_order(text,text,text,text,text,text,text,jsonb) to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "owners upload product images" on storage.objects;
create policy "owners upload product images" on storage.objects for insert to authenticated with check (bucket_id='product-images' and (select public.is_store_owner()));
drop policy if exists "owners read product images" on storage.objects;
create policy "owners read product images" on storage.objects for select to authenticated using (bucket_id='product-images' and (select public.is_store_owner()));
drop policy if exists "owners update product images" on storage.objects;
create policy "owners update product images" on storage.objects for update to authenticated using (bucket_id='product-images' and (select public.is_store_owner())) with check (bucket_id='product-images' and (select public.is_store_owner()));
drop policy if exists "owners delete product images" on storage.objects;
create policy "owners delete product images" on storage.objects for delete to authenticated using (bucket_id='product-images' and (select public.is_store_owner()));
do $$ begin alter publication supabase_realtime add table public.products; exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.orders; exception when duplicate_object then null; when undefined_object then null; end $$;
