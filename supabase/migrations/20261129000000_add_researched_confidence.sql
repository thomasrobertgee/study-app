-- Allow 'researched' confidence level on study_attempts
do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname
    from pg_constraint
    where conrelid = 'public.study_attempts'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%confidence%'
  loop
    execute format('alter table public.study_attempts drop constraint %I', constraint_name);
  end loop;

  alter table public.study_attempts
    add constraint study_attempts_confidence_check
    check (confidence in ('confident', 'guessed', 'unsure', 'researched'));
end $$;
