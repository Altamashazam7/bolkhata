drop index if exists public.customers_user_name_key;
drop index if exists public.customers_user_normalized_name_key;

drop index if exists public.customer_aliases_user_alias_key;
create unique index customer_aliases_user_customer_alias_key
  on public.customer_aliases (user_id, customer_id, normalized_alias);

create table if not exists public.customer_identity_migration_risks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  risk_type text not null check (
    risk_type in ('duplicate_customer_name', 'ambiguous_message_name', 'unknown_message_name')
  ),
  normalized_name text,
  customer_ids uuid[] not null default '{}'::uuid[],
  message_id uuid,
  created_at timestamptz not null default now()
);

alter table public.customer_identity_migration_risks enable row level security;

drop policy if exists customer_identity_migration_risks_owner_read
  on public.customer_identity_migration_risks;
create policy customer_identity_migration_risks_owner_read
  on public.customer_identity_migration_risks
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.customer_identity_migration_risks from public, anon;
grant select on table public.customer_identity_migration_risks to authenticated;

truncate table public.customer_identity_migration_risks;

insert into public.customer_identity_migration_risks (
  user_id,
  risk_type,
  normalized_name,
  customer_ids
)
select
  user_id,
  'duplicate_customer_name',
  lower(btrim(name)),
  array_agg(id order by created_at, id)
from public.customers
group by user_id, lower(btrim(name))
having count(*) > 1;

insert into public.customer_identity_migration_risks (
  user_id,
  risk_type,
  normalized_name,
  customer_ids,
  message_id
)
select
  conflict.user_id,
  case conflict.reason
    when 'ambiguous_customer_name' then 'ambiguous_message_name'
    else 'unknown_message_name'
  end,
  lower(btrim(coalesce(
    conflict_message.content ->> 'contact',
    conflict_message.content -> 'balance' ->> 'contact'
  ))),
  conflict.candidate_customer_ids,
  conflict.message_id
from public.customer_identity_migration_conflicts conflict
join public.messages conflict_message
  on conflict_message.id = conflict.message_id
where conflict.reason in ('ambiguous_customer_name', 'unknown_customer_name');
