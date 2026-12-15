drop index if exists public.customers_user_name_key;
drop index if exists public.customers_user_normalized_name_key;

create index if not exists customers_user_phone_lookup_idx
  on public.customers (user_id, phone);

create function public.prevent_duplicate_customer_phone()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  normalized_phone text;
begin
  normalized_phone := pg_catalog.regexp_replace(
    coalesce(new.phone, ''),
    '[^0-9]',
    '',
    'g'
  );
  if normalized_phone = '' then
    return new;
  end if;

  if pg_catalog.length(normalized_phone) = 12 and
    pg_catalog.left(normalized_phone, 2) = '91' then
    normalized_phone := pg_catalog.right(normalized_phone, 10);
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text || ':' || normalized_phone, 0)
  );

  if exists (
    select 1
    from public.customers existing
    where existing.user_id = new.user_id
      and existing.id is distinct from new.id
      and (
        case
          when pg_catalog.length(pg_catalog.regexp_replace(
            coalesce(existing.phone, ''),
            '[^0-9]',
            '',
            'g'
          )) = 12 and pg_catalog.left(pg_catalog.regexp_replace(
            coalesce(existing.phone, ''),
            '[^0-9]',
            '',
            'g'
          ), 2) = '91'
          then pg_catalog.right(pg_catalog.regexp_replace(
            coalesce(existing.phone, ''),
            '[^0-9]',
            '',
            'g'
          ), 10)
          else pg_catalog.regexp_replace(
            coalesce(existing.phone, ''),
            '[^0-9]',
            '',
            'g'
          )
        end
      ) = normalized_phone
  ) then
    raise unique_violation
      using message = 'A customer with this phone number already exists.',
        constraint = 'customers_user_phone_key';
  end if;

  return new;
end;
$$;

create trigger customers_prevent_duplicate_phone
  before insert or update of phone on public.customers
  for each row
  execute function public.prevent_duplicate_customer_phone();

revoke all on function public.prevent_duplicate_customer_phone() from public, anon, authenticated;
