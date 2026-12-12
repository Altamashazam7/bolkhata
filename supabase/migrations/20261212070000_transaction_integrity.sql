alter table public.transactions
  add column reversed_at timestamptz,
  add column deleted_at timestamptz;

create unique index transactions_user_id_id_key
  on public.transactions (user_id, id);

alter table public.customer_match_audit
  drop constraint customer_match_audit_match_method_check,
  add constraint customer_match_audit_match_method_check
    check (
      match_method in (
        'learned_alias',
        'phone',
        'exact_normalized',
        'transliteration',
        'phonetic',
        'fuzzy',
        'user_selection',
        'not_found'
      )
    );

create table public.transaction_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  transaction_id uuid not null,
  action text not null check (action in ('edit', 'reverse', 'delete', 'undo')),
  before_state jsonb not null,
  after_state jsonb not null,
  created_at timestamptz not null default now(),
  constraint transaction_actions_user_transaction_fkey
    foreign key (user_id, transaction_id)
    references public.transactions (user_id, id)
    on delete restrict
);

create index transaction_actions_user_created_at_idx
  on public.transaction_actions (user_id, created_at desc);

create index transaction_actions_user_transaction_idx
  on public.transaction_actions (user_id, transaction_id);

alter table public.transaction_actions enable row level security;

revoke all on table public.transaction_actions from public, anon;

grant select on table public.transaction_actions to authenticated;

create policy transaction_actions_owner_access
  on public.transaction_actions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function public.edit_transaction(
  p_transaction_id uuid,
  p_customer_id uuid,
  p_type text,
  p_amount numeric
)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_transaction public.transactions;
  updated_transaction public.transactions;
begin
  if p_type not in ('udhaar', 'jama') then
    raise exception 'Unsupported transaction type.';
  end if;
  if p_amount <= 0 then
    raise exception 'Transaction amount must be greater than zero.';
  end if;

  select *
  into current_transaction
  from public.transactions
  where id = p_transaction_id
    and user_id = (select auth.uid())
    and deleted_at is null
    and reversed_at is null
  for update;

  if current_transaction.id is null then
    raise exception 'Active transaction not found.';
  end if;

  if not exists (
    select 1
    from public.customers
    where id = p_customer_id
      and user_id = (select auth.uid())
  ) then
    raise exception 'Customer not found.';
  end if;

  update public.transactions
  set customer_id = p_customer_id,
      type = p_type,
      amount = p_amount
  where id = p_transaction_id
  returning * into updated_transaction;

  insert into public.transaction_actions (
    user_id,
    transaction_id,
    action,
    before_state,
    after_state
  ) values (
    (select auth.uid()),
    p_transaction_id,
    'edit',
    to_jsonb(current_transaction),
    to_jsonb(updated_transaction)
  );

  return updated_transaction;
end;
$$;

create function public.reverse_transaction(p_transaction_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_transaction public.transactions;
  updated_transaction public.transactions;
begin
  select *
  into current_transaction
  from public.transactions
  where id = p_transaction_id
    and user_id = (select auth.uid())
    and deleted_at is null
    and reversed_at is null
  for update;

  if current_transaction.id is null then
    raise exception 'Active transaction not found.';
  end if;

  update public.transactions
  set reversed_at = now()
  where id = p_transaction_id
  returning * into updated_transaction;

  insert into public.transaction_actions (
    user_id,
    transaction_id,
    action,
    before_state,
    after_state
  ) values (
    (select auth.uid()),
    p_transaction_id,
    'reverse',
    to_jsonb(current_transaction),
    to_jsonb(updated_transaction)
  );

  return updated_transaction;
end;
$$;

create function public.delete_transaction(p_transaction_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_transaction public.transactions;
  updated_transaction public.transactions;
begin
  select *
  into current_transaction
  from public.transactions
  where id = p_transaction_id
    and user_id = (select auth.uid())
    and deleted_at is null
  for update;

  if current_transaction.id is null then
    raise exception 'Active transaction not found.';
  end if;

  update public.transactions
  set deleted_at = now()
  where id = p_transaction_id
  returning * into updated_transaction;

  insert into public.transaction_actions (
    user_id,
    transaction_id,
    action,
    before_state,
    after_state
  ) values (
    (select auth.uid()),
    p_transaction_id,
    'delete',
    to_jsonb(current_transaction),
    to_jsonb(updated_transaction)
  );

  return updated_transaction;
end;
$$;

create function public.undo_transaction(p_transaction_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_transaction public.transactions;
  updated_transaction public.transactions;
begin
  select *
  into current_transaction
  from public.transactions
  where id = p_transaction_id
    and user_id = (select auth.uid())
    and deleted_at is null
    and reversed_at is null
    and created_at > (now() - interval '30 seconds')
  for update;

  if current_transaction.id is null then
    raise exception 'The undo window has ended or the transaction is unavailable.';
  end if;

  update public.transactions
  set deleted_at = now()
  where id = p_transaction_id
  returning * into updated_transaction;

  insert into public.transaction_actions (
    user_id,
    transaction_id,
    action,
    before_state,
    after_state
  ) values (
    (select auth.uid()),
    p_transaction_id,
    'undo',
    to_jsonb(current_transaction),
    to_jsonb(updated_transaction)
  );

  return updated_transaction;
end;
$$;

revoke all on function public.edit_transaction(uuid, uuid, text, numeric) from public, anon;
revoke all on function public.reverse_transaction(uuid) from public, anon;
revoke all on function public.delete_transaction(uuid) from public, anon;
revoke all on function public.undo_transaction(uuid) from public, anon;

grant execute on function public.edit_transaction(uuid, uuid, text, numeric) to authenticated;
grant execute on function public.reverse_transaction(uuid) to authenticated;
grant execute on function public.delete_transaction(uuid) to authenticated;
grant execute on function public.undo_transaction(uuid) to authenticated;
