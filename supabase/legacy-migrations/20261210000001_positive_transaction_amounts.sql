do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'transactions_amount_positive_check'
      and conrelid = 'public.transactions'::regclass
  ) then
    alter table public.transactions
      add constraint transactions_amount_positive_check
      check (amount is not null and amount > 0)
      not valid;
  end if;
end
$$;
