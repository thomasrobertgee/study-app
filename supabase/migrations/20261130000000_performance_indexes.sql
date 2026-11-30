-- Composite indexes to speed up verified pool filtering and per-user due-date scheduling queries.
create index if not exists idx_questions_status_type
  on public.questions (status, type);

create index if not exists idx_user_question_progress_user_due
  on public.user_question_progress (user_id, due_date);
