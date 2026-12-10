alter table public.messages
  add column if not exists customer_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'messages_customer_id_fkey'
      and conrelid = 'public.messages'::regclass
  ) then
    alter table public.messages
      add constraint messages_customer_id_fkey
      foreign key (customer_id)
      references public.customers(id)
      on delete set null;
  end if;
end
$$;

create index if not exists messages_customer_sequence_idx
  on public.messages (customer_id, sequence desc);

update public.messages as message
set customer_id = customer.id
from public.customers as customer
where message.customer_id is null
  and message.user_id = customer.user_id
  and coalesce(
    message.content->>'contact',
    message.content #>> '{balance,contact}'
  ) is not null
  and lower(btrim(customer.name)) = lower(btrim(coalesce(
    message.content->>'contact',
    message.content #>> '{balance,contact}'
  )));

drop policy if exists messages_owner_access on public.messages;

create policy messages_owner_access
  on public.messages
  for all to authenticated
  using (user_id = (select auth.uid()))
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
