create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  name text not null,
  phone text,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index customers_user_id_id_key
  on public.customers (user_id, id);

create unique index customers_user_name_key
  on public.customers (user_id, lower(btrim(name)));

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  customer_id uuid not null,
  type text not null check (type in ('udhaar', 'jama')),
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now(),
  constraint transactions_user_customer_fkey
    foreign key (user_id, customer_id)
    references public.customers (user_id, id)
    on delete cascade
);

create index transactions_user_created_at_idx
  on public.transactions (user_id, created_at);

create index transactions_user_customer_idx
  on public.transactions (user_id, customer_id);

create table public.messages (
  sequence bigint generated always as identity unique,
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  role text not null check (role in ('user', 'assistant')),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  created_at timestamptz not null default now()
);

create index messages_user_customer_sequence_idx
  on public.messages (user_id, customer_id, sequence desc);

create table public.shop_profile (
  user_id uuid primary key default auth.uid()
    references auth.users(id) on delete cascade,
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

revoke all on table
  public.customers,
  public.transactions,
  public.messages,
  public.shop_profile
from public, anon;

grant usage on schema public to authenticated;

grant select, insert, update, delete on table
  public.customers,
  public.transactions,
  public.messages,
  public.shop_profile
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
  using (
    user_id = (select auth.uid())
    and (
      customer_id is null
      or exists (
        select 1
        from public.customers
        where customers.id = messages.customer_id
          and customers.user_id = (select auth.uid())
      )
    )
  )
  with check (
    user_id = (select auth.uid())
    and (
      customer_id is null
      or exists (
        select 1
        from public.customers
        where customers.id = messages.customer_id
          and customers.user_id = (select auth.uid())
      )
    )
  );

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
    execute format(
      'grant usage, select on sequence %s to authenticated',
      messages_sequence
    );
  end if;
end
$$;
