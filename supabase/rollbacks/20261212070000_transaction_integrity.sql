revoke all on function public.edit_transaction(uuid, uuid, text, numeric) from authenticated;
revoke all on function public.reverse_transaction(uuid) from authenticated;
revoke all on function public.delete_transaction(uuid) from authenticated;
revoke all on function public.undo_transaction(uuid) from authenticated;

drop function if exists public.edit_transaction(uuid, uuid, text, numeric);
drop function if exists public.reverse_transaction(uuid);
drop function if exists public.delete_transaction(uuid);
drop function if exists public.undo_transaction(uuid);

drop policy if exists transaction_actions_owner_access on public.transaction_actions;
revoke select on table public.transaction_actions from authenticated;
drop table if exists public.transaction_actions;

alter table public.transactions
  drop column if exists reversed_at,
  drop column if exists deleted_at;

alter table public.customer_match_audit
  drop constraint if exists customer_match_audit_match_method_check,
  add constraint customer_match_audit_match_method_check
    check (
      match_method in (
        'learned_alias',
        'phone',
        'exact_normalized',
        'transliteration',
        'phonetic',
        'fuzzy',
        'not_found'
      )
    );
