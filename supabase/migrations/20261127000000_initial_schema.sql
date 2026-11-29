-- FRV Station Officer Stage 1 Study PWA — Initial Schema
-- Requires Supabase PostgreSQL with pgcrypto and pgvector extensions.

create extension if not exists pgcrypto;
create extension if not exists vector;

-- ============================================================================
-- 1. Doctrine Documents
-- ============================================================================
create table if not exists public.doctrine_docs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  -- Expected categories include: 'OMS', 'SEMP', 'HAZMAT', 'Fact Sheet', 'SOP', 'Other'
  category text not null,
  file_path text not null unique,
  uploaded_at timestamptz not null default now()
);

create index if not exists idx_doctrine_docs_category
  on public.doctrine_docs (category);

-- ============================================================================
-- 2. Doctrine Chunks (768-dim Gemini embeddings for semantic search)
-- ============================================================================
create table if not exists public.doctrine_chunks (
  id uuid primary key default gen_random_uuid(),
  doc_id uuid not null references public.doctrine_docs(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  content text not null,
  embedding vector(768) not null
);

create index if not exists idx_doctrine_chunks_doc_page
  on public.doctrine_chunks (doc_id, page_number);

create index if not exists idx_doctrine_chunks_embedding_hnsw
  on public.doctrine_chunks
  using hnsw (embedding vector_cosine_ops);

-- ============================================================================
-- 3. Questions Bank (FSRS scheduling + triage workflow)
-- ============================================================================
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('mcq', 'fill_gap', 'short_answer')),
  prompt text not null,
  options jsonb null,
  model_answer text not null,
  max_marks integer not null default 1 check (max_marks >= 1),
  source_doc_id uuid null references public.doctrine_docs(id) on delete set null,
  source_reference text not null default '',
  status text not null default 'unverified'
    check (status in ('verified', 'outdated', 'unverified', 'duplicate_review', 'archived')),
  fact_check_notes text not null default '',
  suggested_rewrite jsonb null,
  embedding vector(768) null,
  fsrs_state jsonb not null default '{}'::jsonb,
  due_date timestamptz not null default now(),
  lapse_count integer not null default 0 check (lapse_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_questions_status_due_date
  on public.questions (status, due_date);

create index if not exists idx_questions_source_doc_id
  on public.questions (source_doc_id);

create index if not exists idx_questions_embedding_hnsw
  on public.questions
  using hnsw (embedding vector_cosine_ops)
  where embedding is not null;

-- ============================================================================
-- 4. Study Attempts (Audit log, AI feedback & blind-spot tracking)
-- ============================================================================
create table if not exists public.study_attempts (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  user_answer text not null,
  score_awarded numeric(5,2) not null check (score_awarded >= 0),
  max_marks integer not null check (max_marks >= 1),
  confidence text not null check (confidence in ('confident', 'guessed', 'unsure')),
  ai_feedback text not null default '',
  blind_spot_tags text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_study_attempts_question_created
  on public.study_attempts (question_id, created_at desc);

create index if not exists idx_study_attempts_blind_spot_tags
  on public.study_attempts using gin (blind_spot_tags);

-- ============================================================================
-- 5. Updated-At Trigger on Questions
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_questions_set_updated_at on public.questions;
create trigger trg_questions_set_updated_at
  before update on public.questions
  for each row
  execute function public.set_updated_at();

-- ============================================================================
-- 6. Cosine Similarity RPC: match_doctrine_chunks
-- ============================================================================
create or replace function public.match_doctrine_chunks(
  query_embedding vector(768),
  match_threshold float default 0.5,
  match_count int default 10,
  filter_category text default null
)
returns table (
  id uuid,
  doc_id uuid,
  doc_title text,
  doc_category text,
  page_number integer,
  content text,
  similarity float
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    dc.id,
    dc.doc_id,
    dd.title as doc_title,
    dd.category as doc_category,
    dc.page_number,
    dc.content,
    (1 - (dc.embedding <=> query_embedding))::float as similarity
  from public.doctrine_chunks dc
  inner join public.doctrine_docs dd on dd.id = dc.doc_id
  where (filter_category is null or dd.category = filter_category)
    and (1 - (dc.embedding <=> query_embedding)) >= match_threshold
  order by dc.embedding <=> query_embedding asc
  limit greatest(match_count, 1);
$$;

revoke all on function public.match_doctrine_chunks(vector(768), float, int, text) from public, anon;
grant execute on function public.match_doctrine_chunks(vector(768), float, int, text) to authenticated;

-- ============================================================================
-- 7. Row Level Security (Single Personal Account via Supabase Auth)
-- ============================================================================
-- NOTE: Disable public signups in Supabase Dashboard -> Authentication -> Providers -> Email.
-- Optionally, tighten these policies further by adding:
--   and auth.jwt() ->> 'email' = 'your-personal-email@example.com'

alter table public.doctrine_docs enable row level security;
alter table public.doctrine_chunks enable row level security;
alter table public.questions enable row level security;
alter table public.study_attempts enable row level security;

drop policy if exists "Authenticated full access to doctrine_docs" on public.doctrine_docs;
create policy "Authenticated full access to doctrine_docs"
  on public.doctrine_docs
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated full access to doctrine_chunks" on public.doctrine_chunks;
create policy "Authenticated full access to doctrine_chunks"
  on public.doctrine_chunks
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated full access to questions" on public.questions;
create policy "Authenticated full access to questions"
  on public.questions
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated full access to study_attempts" on public.study_attempts;
create policy "Authenticated full access to study_attempts"
  on public.study_attempts
  for all
  to authenticated
  using (true)
  with check (true);

-- ============================================================================
-- 8. Private Storage Bucket for Doctrine PDFs
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('doctrine-pdfs', 'doctrine-pdfs', false)
on conflict (id) do update set public = false;

drop policy if exists "Authenticated read doctrine-pdfs" on storage.objects;
create policy "Authenticated read doctrine-pdfs"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'doctrine-pdfs');

drop policy if exists "Authenticated insert doctrine-pdfs" on storage.objects;
create policy "Authenticated insert doctrine-pdfs"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'doctrine-pdfs');

drop policy if exists "Authenticated update doctrine-pdfs" on storage.objects;
create policy "Authenticated update doctrine-pdfs"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'doctrine-pdfs')
  with check (bucket_id = 'doctrine-pdfs');

drop policy if exists "Authenticated delete doctrine-pdfs" on storage.objects;
create policy "Authenticated delete doctrine-pdfs"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'doctrine-pdfs');
