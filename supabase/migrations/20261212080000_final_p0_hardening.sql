alter table public.transactions
  add column idempotency_key text
    not null
    default gen_random_uuid()::text;

create unique index transactions_user_idempotency_key_key
  on public.transactions (user_id, idempotency_key);

revoke insert, update, delete on table public.transactions
from authenticated;

create function public.create_transaction(
  p_customer_id uuid,
  p_type text,
  p_amount numeric,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_transaction_id uuid;
  inserted_transaction_id uuid;
begin
  if p_type not in ('udhaar', 'jama') then
    raise exception 'Unsupported transaction type.';
  end if;
  if p_amount <= 0 then
    raise exception 'Transaction amount must be greater than zero.';
  end if;
  if p_idempotency_key is null or btrim(p_idempotency_key) = '' or
    length(p_idempotency_key) > 64 then
    raise exception 'A valid idempotency key is required.';
  end if;

  select id
  into existing_transaction_id
  from public.transactions
  where user_id = (select auth.uid())
    and idempotency_key = p_idempotency_key;

  if existing_transaction_id is not null then
    return existing_transaction_id;
  end if;

  insert into public.transactions (
    user_id,
    customer_id,
    type,
    amount,
    idempotency_key
  )
  values (
    (select auth.uid()),
    p_customer_id,
    p_type,
    p_amount,
    p_idempotency_key
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into inserted_transaction_id;

  if inserted_transaction_id is not null then
    return inserted_transaction_id;
  end if;

  select id
  into existing_transaction_id
  from public.transactions
  where user_id = (select auth.uid())
    and idempotency_key = p_idempotency_key;

  if existing_transaction_id is null then
    raise exception 'Transaction idempotency conflict could not be resolved.';
  end if;

  return existing_transaction_id;
end;
$$;

create function public.get_customer_balance(p_customer_id uuid)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    sum(
      case
        when type = 'udhaar' then amount
        when type = 'jama' then -amount
        else 0
      end
    ),
    0
  )
  from public.transactions
  where user_id = (select auth.uid())
    and customer_id = p_customer_id
    and deleted_at is null
    and reversed_at is null;
$$;

drop policy transaction_actions_owner_access on public.transaction_actions;

create policy transaction_actions_owner_read
  on public.transaction_actions
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update, delete on table public.transaction_actions
from authenticated;

drop policy customer_match_audit_owner_access on public.customer_match_audit;

create policy customer_match_audit_owner_read
  on public.customer_match_audit
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update, delete on table public.customer_match_audit
from authenticated;

create function public.record_customer_match(
  p_original_input text,
  p_matched_customer_id uuid,
  p_confidence numeric,
  p_match_method text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_matched_customer_id is not null and not exists (
    select 1
    from public.customers
    where id = p_matched_customer_id
      and user_id = (select auth.uid())
  ) then
    raise exception 'Matched customer not found.';
  end if;

  if p_match_method not in (
    'learned_alias',
    'phone',
    'exact_normalized',
    'transliteration',
    'phonetic',
    'fuzzy',
    'user_selection',
    'not_found'
  ) then
    raise exception 'Unsupported customer match method.';
  end if;

  if p_confidence not between 0 and 100 then
    raise exception 'Customer match confidence must be between 0 and 100.';
  end if;

  insert into public.customer_match_audit (
    user_id,
    original_input,
    matched_customer_id,
    confidence,
    match_method
  ) values (
    (select auth.uid()),
    p_original_input,
    p_matched_customer_id,
    p_confidence,
    p_match_method
  );
end;
$$;

revoke all on function public.create_transaction(uuid, text, numeric, text) from public, anon;
revoke all on function public.get_customer_balance(uuid) from public, anon;
revoke all on function public.record_customer_match(text, uuid, numeric, text) from public, anon;

grant execute on function public.create_transaction(uuid, text, numeric, text) to authenticated;
grant execute on function public.get_customer_balance(uuid) to authenticated;
grant execute on function public.record_customer_match(text, uuid, numeric, text) to authenticated;
