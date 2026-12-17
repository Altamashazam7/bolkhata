alter table public.customer_match_audit
  drop constraint customer_match_audit_match_method_check,
  add constraint customer_match_audit_match_method_check
    check (
      match_method in (
        'learned_alias',
        'phone',
        'exact_normalized',
        'transliteration',
        'partial_name',
        'phonetic',
        'fuzzy',
        'user_selection',
        'not_found'
      )
    );

create or replace function public.record_customer_match(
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
    'partial_name',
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

revoke all on function public.record_customer_match(text, uuid, numeric, text)
from public, anon;
grant execute on function public.record_customer_match(text, uuid, numeric, text)
to authenticated;
