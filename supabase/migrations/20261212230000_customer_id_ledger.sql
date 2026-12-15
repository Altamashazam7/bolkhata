create table public.customer_identity_migration_conflicts (
  message_id uuid primary key references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (
    reason in (
      'invalid_customer_id',
      'ambiguous_customer_name',
      'unknown_customer_name'
    )
  ),
  candidate_customer_ids uuid[] not null default '{}'::uuid[],
  created_at timestamptz not null default now()
);

alter table public.customer_identity_migration_conflicts enable row level security;

create policy customer_identity_migration_conflicts_owner_read
  on public.customer_identity_migration_conflicts
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.customer_identity_migration_conflicts from public, anon;
grant select on table public.customer_identity_migration_conflicts to authenticated;

with message_transaction_links as (
  select
    message.id as message_id,
    transaction.customer_id
  from public.messages message
  join public.transactions transaction
    on transaction.user_id = message.user_id
    and transaction.id::text = coalesce(
      message.content ->> 'transactionId',
      message.content ->> 'transaction_id'
    )
  where message.customer_id is null
)
update public.messages message
set customer_id = link.customer_id
from message_transaction_links link
where message.id = link.message_id;

update public.messages user_message
set customer_id = assistant_message.customer_id
from public.messages assistant_message
where user_message.customer_id is null
  and assistant_message.customer_id is not null
  and assistant_message.user_id = user_message.user_id
  and assistant_message.content ->> 'sourceMessageId' = user_message.id::text;

with explicit_customer_ids as (
  select
    message.id as message_id,
    message.user_id,
    coalesce(
      message.content ->> 'customerId',
      message.content ->> 'customer_id',
      message.content -> 'balance' ->> 'customerId',
      message.content -> 'balance' ->> 'customer_id'
    ) as customer_id_text
  from public.messages message
  where message.customer_id is null
),
valid_customer_ids as (
  select
    explicit.message_id,
    customer.id as customer_id
  from explicit_customer_ids explicit
  join public.customers customer
    on customer.user_id = explicit.user_id
    and customer.id = case
      when explicit.customer_id_text ~*
        '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then explicit.customer_id_text::uuid
      else null
    end
)
update public.messages message
set customer_id = valid.customer_id
from valid_customer_ids valid
where message.id = valid.message_id;

with legacy_customer_names as (
  select
    message.id as message_id,
    message.user_id,
    coalesce(
      message.content ->> 'contact',
      message.content -> 'balance' ->> 'contact'
    ) as customer_name
  from public.messages message
  where message.customer_id is null
    and coalesce(
      message.content ->> 'customerId',
      message.content ->> 'customer_id',
      message.content -> 'balance' ->> 'customerId',
      message.content -> 'balance' ->> 'customer_id'
    ) is null
),
unique_customer_names as (
  select
    legacy.message_id,
    min(customer.id::text)::uuid as customer_id
  from legacy_customer_names legacy
  join public.customers customer
    on customer.user_id = legacy.user_id
    and lower(btrim(customer.name)) = lower(btrim(legacy.customer_name))
  where legacy.customer_name is not null
  group by legacy.message_id
  having count(*) = 1
)
update public.messages message
set customer_id = unique_name.customer_id
from unique_customer_names unique_name
where message.id = unique_name.message_id;

with legacy_customer_names as (
  select
    message.id as message_id,
    message.user_id,
    coalesce(
      message.content ->> 'customerId',
      message.content ->> 'customer_id',
      message.content -> 'balance' ->> 'customerId',
      message.content -> 'balance' ->> 'customer_id'
    ) as customer_id_text,
    coalesce(
      message.content ->> 'contact',
      message.content -> 'balance' ->> 'contact'
    ) as customer_name
  from public.messages message
  where message.customer_id is null
    and (
      message.content ->> 'customerId' is not null
      or message.content ->> 'customer_id' is not null
      or message.content -> 'balance' ->> 'customerId' is not null
      or message.content -> 'balance' ->> 'customer_id' is not null
      or message.content ->> 'contact' is not null
      or message.content -> 'balance' ->> 'contact' is not null
    )
),
name_candidates as (
  select
    legacy.message_id,
    legacy.user_id,
    legacy.customer_id_text,
    legacy.customer_name,
    coalesce(array_agg(customer.id order by customer.created_at, customer.id)
      filter (where customer.id is not null), '{}'::uuid[]) as candidate_customer_ids
  from legacy_customer_names legacy
  left join public.customers customer
    on customer.user_id = legacy.user_id
    and legacy.customer_name is not null
    and lower(btrim(customer.name)) = lower(btrim(legacy.customer_name))
  group by
    legacy.message_id,
    legacy.user_id,
    legacy.customer_id_text,
    legacy.customer_name
)
insert into public.customer_identity_migration_conflicts (
  message_id,
  user_id,
  reason,
  candidate_customer_ids
)
select
  candidate.message_id,
  candidate.user_id,
  case
    when candidate.customer_id_text is not null then 'invalid_customer_id'
    when cardinality(candidate.candidate_customer_ids) > 1 then 'ambiguous_customer_name'
    else 'unknown_customer_name'
  end,
  candidate.candidate_customer_ids
from name_candidates candidate
on conflict (message_id) do update
set reason = excluded.reason,
    candidate_customer_ids = excluded.candidate_customer_ids;
