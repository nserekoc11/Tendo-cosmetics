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
  begin
    insert into public.categories (id, name)
    values (v_id, v_name);
  exception when unique_violation then
    if exists (select 1 from public.categories c where lower(btrim(c.name)) = lower(v_name)) then
      raise exception 'A category with this name already exists.';
    end if;
    raise;
  end;
  return query select c.id, c.name from public.categories c where c.id = v_id;
end;
$$;

revoke all on function public.owner_create_category(text) from public, anon, authenticated;
grant execute on function public.owner_create_category(text) to authenticated;
