create table public.messages (
  sequence bigint generated always as identity unique,
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('user', 'assistant')),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  created_at timestamptz not null default now()
);

alter table public.messages enable row level security;

grant select, insert, update, delete on public.messages to anon, authenticated;

create policy "Allow public conversation access"
  on public.messages
  for all
  to anon, authenticated
  using (true)
  with check (true);
