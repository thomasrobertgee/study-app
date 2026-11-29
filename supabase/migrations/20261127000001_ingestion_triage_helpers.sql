-- FRV Station Officer Stage 1 Study PWA — Ingestion & Triage Helpers
-- Adds duplicate-link tracking, fact-check citation metadata, and match_questions RPC.

alter table public.questions
  add column if not exists duplicate_of_id uuid null references public.questions(id) on delete set null,
  add column if not exists duplicate_similarity float null,
  add column if not exists fact_check_citations jsonb not null default '[]'::jsonb;

create index if not exists idx_questions_duplicate_of_id
  on public.questions (duplicate_of_id)
  where duplicate_of_id is not null;

-- ============================================================================
-- Cosine Similarity RPC: match_questions (Semantic Deduplication)
-- ============================================================================
create or replace function public.match_questions(
  query_embedding vector(768),
  match_threshold float default 0.88,
  match_count int default 5,
  exclude_statuses text[] default array['archived']
)
returns table (
  id uuid,
  type text,
  prompt text,
  options jsonb,
  model_answer text,
  max_marks integer,
  source_reference text,
  status text,
  similarity float
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    q.id,
    q.type,
    q.prompt,
    q.options,
    q.model_answer,
    q.max_marks,
    q.source_reference,
    q.status,
    (1 - (q.embedding <=> query_embedding))::float as similarity
  from public.questions q
  where q.embedding is not null
    and not (q.status = any(exclude_statuses))
    and (1 - (q.embedding <=> query_embedding)) > match_threshold
  order by q.embedding <=> query_embedding asc
  limit greatest(match_count, 1);
$$;

revoke all on function public.match_questions(vector(768), float, int, text[]) from public, anon;
grant execute on function public.match_questions(vector(768), float, int, text[]) to authenticated;
