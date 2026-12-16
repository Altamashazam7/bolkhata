do $$
begin
  if exists (
    select 1
    from public.customers
    group by user_id, lower(btrim(name))
    having count(*) > 1
  ) then
    raise exception
      'Cannot enforce unique customer names until existing duplicate names are resolved.';
  end if;
end;
$$;

create unique index if not exists customers_user_name_key
  on public.customers (user_id, lower(btrim(name)));
