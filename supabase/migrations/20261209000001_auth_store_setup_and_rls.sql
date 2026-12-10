do $$
begin
  if not exists (
    select 1
    from auth.users
    where id = '0695243f-aa2e-4afb-96f6-fad88b86b0a6'::uuid
  ) then
    raise exception 'The configured legacy-data owner does not exist in auth.users.';
  end if;
end
$$;

lock table public.customers, public.transactions, public.messages
  in access exclusive mode;

alter table public.customers
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.transactions
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.messages
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

update public.customers
set user_id = '0695243f-aa2e-4afb-96f6-fad88b86b0a6'::uuid
where user_id is null;

update public.transactions as transaction_row
set user_id = customer.user_id
from public.customers as customer
where transaction_row.customer_id = customer.id
  and transaction_row.user_id is null;

update public.transactions
set user_id = '0695243f-aa2e-4afb-96f6-fad88b86b0a6'::uuid
where user_id is null;

update public.messages
set user_id = '0695243f-aa2e-4afb-96f6-fad88b86b0a6'::uuid
where user_id is null;

alter table public.customers
  alter column user_id set default auth.uid(),
  alter column user_id set not null;

alter table public.transactions
  alter column user_id set default auth.uid(),
  alter column user_id set not null;

alter table public.messages
  alter column user_id set default auth.uid(),
  alter column user_id set not null;

do $$
declare
  unique_name_constraint record;
begin
  for unique_name_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.customers'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (name)'
  loop
    execute format(
      'alter table public.customers drop constraint %I',
      unique_name_constraint.conname
    );
  end loop;
end
$$;

create unique index if not exists customers_user_id_id_key
  on public.customers (user_id, id);

create unique index if not exists customers_user_name_key
  on public.customers (user_id, lower(btrim(name)));

create index if not exists transactions_user_id_idx
  on public.transactions (user_id);

create index if not exists messages_user_id_idx
  on public.messages (user_id);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'transactions_user_customer_fkey'
      and conrelid = 'public.transactions'::regclass
  ) then
    alter table public.transactions
      add constraint transactions_user_customer_fkey
      foreign key (user_id, customer_id)
      references public.customers (user_id, id)
      on delete cascade;
  end if;
end
$$;

create table if not exists public.shop_profile (
  user_id uuid primary key references auth.users(id) on delete cascade,
  shop_name text not null,
  owner_name text not null,
  phone text,
  upi_id text,
  created_at timestamptz not null default now()
);

alter table public.customers enable row level security;
alter table public.transactions enable row level security;
alter table public.messages enable row level security;
alter table public.shop_profile enable row level security;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('customers', 'transactions', 'messages', 'shop_profile')
  loop
    execute format(
      'drop policy %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end
$$;

revoke all on table public.customers, public.transactions, public.messages, public.shop_profile
  from anon, public;
grant select, insert, update, delete
  on table public.customers, public.transactions, public.messages, public.shop_profile
  to authenticated;

create policy customers_owner_access
  on public.customers
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy transactions_owner_access
  on public.transactions
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.customers
      where customers.id = transactions.customer_id
        and customers.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.customers
      where customers.id = transactions.customer_id
        and customers.user_id = (select auth.uid())
    )
  );

create policy messages_owner_access
  on public.messages
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy shop_profile_owner_access
  on public.shop_profile
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

do $$
declare
  messages_sequence text := pg_get_serial_sequence('public.messages', 'sequence');
begin
  if messages_sequence is not null then
    execute format('revoke all on sequence %s from anon, public', messages_sequence);
    execute format('grant usage, select on sequence %s to authenticated', messages_sequence);
  end if;
end
$$;
