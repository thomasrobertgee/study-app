-- FRV Station Officer Stage 1 Study PWA — Multi-User, Per-User FSRS & Feedback Migration

-- ============================================================================
-- 1. Per-User Question Progress (ts-fsrs state isolated per user)
-- ============================================================================
create table if not exists public.user_question_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  fsrs_state jsonb not null default '{}'::jsonb,
  due_date timestamptz not null default now(),
  lapse_count integer not null default 0 check (lapse_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, question_id)
);

create index if not exists idx_user_question_progress_user_due
  on public.user_question_progress (user_id, due_date);

create index if not exists idx_user_question_progress_user_lapse
  on public.user_question_progress (user_id, lapse_count);

drop trigger if exists trg_user_question_progress_set_updated_at on public.user_question_progress;
create trigger trg_user_question_progress_set_updated_at
  before update on public.user_question_progress
  for each row
  execute function public.set_updated_at();

-- ============================================================================
-- 2. Add user_id to study_attempts
-- ============================================================================
alter table public.study_attempts
  add column if not exists user_id uuid null references auth.users(id) on delete cascade;

create index if not exists idx_study_attempts_user_id
  on public.study_attempts (user_id);

create index if not exists idx_study_attempts_user_created
  on public.study_attempts (user_id, created_at desc);

-- ============================================================================
-- 3. Feedback & Feature Requests Table
-- ============================================================================
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null,
  type text not null check (type in ('bug', 'question_issue', 'feature_request', 'other')),
  question_id uuid null references public.questions(id) on delete set null,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_feedback_user_created
  on public.feedback (user_id, created_at desc);

-- ============================================================================
-- 4. Row Level Security (RLS) Updates
-- ============================================================================
-- Shared knowledge base: SELECT for all authenticated users; writes strictly admin/service_role only.
alter table public.doctrine_docs enable row level security;
alter table public.doctrine_chunks enable row level security;
alter table public.questions enable row level security;

drop policy if exists "Authenticated full access to doctrine_docs" on public.doctrine_docs;
drop policy if exists "Authenticated read doctrine_docs" on public.doctrine_docs;
create policy "Authenticated read doctrine_docs"
  on public.doctrine_docs
  for select
  to authenticated
  using (true);

drop policy if exists "Authenticated full access to doctrine_chunks" on public.doctrine_chunks;
drop policy if exists "Authenticated read doctrine_chunks" on public.doctrine_chunks;
create policy "Authenticated read doctrine_chunks"
  on public.doctrine_chunks
  for select
  to authenticated
  using (true);

drop policy if exists "Authenticated full access to questions" on public.questions;
drop policy if exists "Authenticated read questions" on public.questions;
create policy "Authenticated read questions"
  on public.questions
  for select
  to authenticated
  using (true);

-- Storage bucket: authenticated read-only; writes strictly service_role (scripts/ingest.ts / admin).
drop policy if exists "Authenticated insert doctrine-pdfs" on storage.objects;
drop policy if exists "Authenticated update doctrine-pdfs" on storage.objects;
drop policy if exists "Authenticated delete doctrine-pdfs" on storage.objects;

-- Per-user FSRS progress & attempts: strict owner-only access.
alter table public.user_question_progress enable row level security;
alter table public.study_attempts enable row level security;

drop policy if exists "Users manage own user_question_progress" on public.user_question_progress;
create policy "Users manage own user_question_progress"
  on public.user_question_progress
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Authenticated full access to study_attempts" on public.study_attempts;
drop policy if exists "Users manage own study_attempts" on public.study_attempts;
create policy "Users manage own study_attempts"
  on public.study_attempts
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Feedback: authenticated users can insert (and read) their own submissions.
alter table public.feedback enable row level security;

drop policy if exists "Users insert own feedback" on public.feedback;
create policy "Users insert own feedback"
  on public.feedback
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users read own feedback" on public.feedback;
create policy "Users read own feedback"
  on public.feedback
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
