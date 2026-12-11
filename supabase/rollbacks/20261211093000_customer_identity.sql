drop table if exists public.customer_match_audit;
drop table if exists public.customer_aliases;

drop index if exists public.customers_user_normalized_name_key;

drop trigger if exists customers_sync_display_name on public.customers;
drop function if exists public.sync_customer_display_name();

alter table public.customers
  drop column if exists normalized_name,
  drop column if exists display_name;
