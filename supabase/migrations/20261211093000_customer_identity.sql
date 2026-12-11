alter table public.customers
  add column normalized_name text,
  add column display_name text;

update public.customers
set
  normalized_name = lower(btrim(name)),
  display_name = name
where normalized_name is null or display_name is null;

alter table public.customers
  alter column normalized_name set not null,
  alter column display_name set not null;

create function public.sync_customer_display_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.display_name := new.name;
  return new;
end;
$$;

create trigger customers_sync_display_name
  before insert or update of name on public.customers
  for each row execute function public.sync_customer_display_name();

create unique index customers_user_normalized_name_key
  on public.customers (user_id, normalized_name);

create table public.customer_aliases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  customer_id uuid not null,
  alias text not null check (btrim(alias) <> ''),
  normalized_alias text not null check (btrim(normalized_alias) <> ''),
  source_language text not null default 'unknown',
  confirmed boolean not null default false,
  usage_count integer not null default 0 check (usage_count >= 0),
  last_used_at timestamptz,
  last_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint customer_aliases_user_customer_fkey
    foreign key (user_id, customer_id)
    references public.customers (user_id, id)
    on delete cascade
);

create unique index customer_aliases_user_alias_key
  on public.customer_aliases (user_id, normalized_alias);

create index customer_aliases_user_customer_idx
  on public.customer_aliases (user_id, customer_id);

create table public.customer_match_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  original_input text not null,
  matched_customer_id uuid,
  confidence numeric(5, 2) not null check (confidence between 0 and 100),
  match_method text not null check (
    match_method in (
      'learned_alias',
      'phone',
      'exact_normalized',
      'transliteration',
      'phonetic',
      'fuzzy',
      'not_found'
    )
  ),
  created_at timestamptz not null default now(),
  constraint customer_match_audit_user_customer_fkey
    foreign key (user_id, matched_customer_id)
    references public.customers (user_id, id)
    on delete set null
);

create index customer_match_audit_user_created_at_idx
  on public.customer_match_audit (user_id, created_at desc);

alter table public.customer_aliases enable row level security;
alter table public.customer_match_audit enable row level security;

revoke all on table public.customer_aliases, public.customer_match_audit
from public, anon;

grant select, insert, update, delete on table
  public.customer_aliases,
  public.customer_match_audit
to authenticated;

create policy customer_aliases_owner_access
  on public.customer_aliases
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy customer_match_audit_owner_access
  on public.customer_match_audit
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
