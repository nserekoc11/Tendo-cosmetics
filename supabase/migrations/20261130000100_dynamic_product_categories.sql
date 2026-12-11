-- Replace the fixed product category check with owner-managed shared categories.
-- Existing category IDs are preserved, so all current product assignments remain valid.
create table public.categories (
  id text primary key,
  name text not null check (length(btrim(name)) between 2 and 40),
  blurb text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index categories_name_ci_unique on public.categories (lower(btrim(name)));

insert into public.categories (id, name, blurb) values
  ('skincare', 'Skincare', 'Cleansers, moisturisers, and sunscreen'),
  ('makeup', 'Makeup', 'Face and eye colour'),
  ('lipsticks', 'Lipsticks', 'Lip colour and balm'),
  ('perfumes', 'Perfumes', 'Fragrance for the day'),
  ('hair-care', 'Hair Care', 'Moisture, oils, and kits'),
  ('body-care', 'Body Care', 'Lotions and cream bars'),
  ('beauty-accessories', 'Beauty Accessories', 'Brushes and clips')
on conflict (id) do nothing;

alter table public.products drop constraint if exists products_category_id_check;
alter table public.products
  add constraint products_category_id_fkey foreign key (category_id)
  references public.categories(id) on update cascade on delete restrict;
create index products_category_id_idx on public.products (category_id);

alter table public.categories enable row level security;
drop policy if exists "anyone read categories" on public.categories;
create policy "anyone read categories" on public.categories for select to anon, authenticated using (true);
revoke all privileges on table public.categories from public, anon, authenticated;
grant select on table public.categories to anon, authenticated;

create or replace function public.owner_create_category(p_name text)
returns table(id text, name text)
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_id text;
begin
  if not public.is_store_owner() then raise exception 'Only an authorized owner can manage product categories.'; end if;
  if length(v_name) < 2 or length(v_name) > 40 or v_name !~ '^[[:alnum:]][[:alnum:] &-]*[[:alnum:]]$' then
    raise exception 'Use 2 to 40 characters, starting and ending with a letter or number.';
  end if;
  if exists (select 1 from public.categories c where lower(btrim(c.name)) = lower(v_name)) then
    raise exception 'A category with this name already exists.';
  end if;
  v_id := 'category-' || replace(gen_random_uuid()::text, '-', '');
  insert into public.categories as current_category (id, name)
  values (v_id, v_name)
  on conflict (lower(btrim(name))) do nothing;
  if not found then raise exception 'A category with this name already exists.'; end if;
  return query select c.id, c.name from public.categories c where c.id = v_id;
end;
$$;

create or replace function public.owner_rename_category(p_category_id text, p_name text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text := btrim(coalesce(p_name, ''));
begin
  if not public.is_store_owner() then raise exception 'Only an authorized owner can manage product categories.'; end if;
  if length(v_name) < 2 or length(v_name) > 40 or v_name !~ '^[[:alnum:]][[:alnum:] &-]*[[:alnum:]]$' then
    raise exception 'Use 2 to 40 characters, starting and ending with a letter or number.';
  end if;
  if exists (select 1 from public.categories c where c.id <> p_category_id and lower(btrim(c.name)) = lower(v_name)) then
    raise exception 'A category with this name already exists.';
  end if;
  update public.categories set name = v_name, updated_at = now() where id = p_category_id;
  if not found then raise exception 'This category could not be found.'; end if;
exception when unique_violation then
  raise exception 'A category with this name already exists.';
end;
$$;

create or replace function public.owner_delete_category(p_category_id text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text; v_product_count integer;
begin
  if not public.is_store_owner() then raise exception 'Only an authorized owner can manage product categories.'; end if;
  select c.name into v_name from public.categories c where c.id = p_category_id for update;
  if not found then raise exception 'This category could not be found.'; end if;
  select count(*) into v_product_count from public.products p where p.category_id = p_category_id;
  if v_product_count > 0 then
    raise exception 'Cannot delete "%": % product(s) still use this category. Reassign those products first.', v_name, v_product_count;
  end if;
  delete from public.categories where id = p_category_id;
end;
$$;

revoke all on function public.owner_create_category(text) from public, anon, authenticated;
revoke all on function public.owner_rename_category(text, text) from public, anon, authenticated;
revoke all on function public.owner_delete_category(text) from public, anon, authenticated;
grant execute on function public.owner_create_category(text) to authenticated;
grant execute on function public.owner_rename_category(text, text) to authenticated;
grant execute on function public.owner_delete_category(text) to authenticated;
