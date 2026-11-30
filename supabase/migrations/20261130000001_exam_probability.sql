-- Ben Smyrk Question Probability Chart 2024 metadata on questions
alter table public.questions
  add column if not exists exam_probability integer
    check (exam_probability is null or (exam_probability >= 0 and exam_probability <= 100)),
  add column if not exists is_trending boolean not null default false,
  add column if not exists probability_topic text;

create index if not exists idx_questions_status_probability
  on public.questions (status, exam_probability desc nulls last, is_trending desc);
