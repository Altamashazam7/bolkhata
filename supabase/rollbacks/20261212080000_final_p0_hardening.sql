drop function if exists public.record_customer_match(text, uuid, numeric, text);

revoke insert, update, delete on table public.customer_match_audit
from authenticated;
grant insert, update, delete on table public.customer_match_audit
to authenticated;

drop policy customer_match_audit_owner_read on public.customer_match_audit;

create policy customer_match_audit_owner_access
  on public.customer_match_audit
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy transaction_actions_owner_read on public.transaction_actions;

create policy transaction_actions_owner_access
  on public.transaction_actions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant insert, update, delete on table public.transaction_actions
to authenticated;

drop function if exists public.get_customer_balance(uuid);
drop function if exists public.create_transaction(uuid, text, numeric, text);

grant insert, update, delete on table public.transactions
to authenticated;

drop index if exists public.transactions_user_idempotency_key_key;

alter table public.transactions
  drop column if exists idempotency_key;
