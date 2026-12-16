create extension if not exists pg_trgm with schema extensions;

create index messages_text_search_trgm_idx
  on public.messages
  using gin ((content ->> 'text') extensions.gin_trgm_ops);
