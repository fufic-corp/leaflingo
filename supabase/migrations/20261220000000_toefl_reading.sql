-- ============================================================
-- TOEFL Reading: тексты с пропущенными буквами (Complete the Words).
--
-- Задание — строка tasks: skill = 'reading', type = 'complete_words',
-- task_text — заголовок, content как у fill_blank:
--   { "text": "They mo{1} south.", "blanks": [{ "accept": ["ve"] }] }
-- Балл даётся за каждое слово, поэтому одного correct попытке мало:
-- добавляются score / max_score (8 из 10). У остальных вопросов они
-- пустые — это 1 балл за верный ответ, как и раньше.
--
-- Тексты с вопросами новых колонок не требуют: materials + tasks.
-- Применять после 20261216010000_writing_homework.sql.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Новый тип задания
-- ------------------------------------------------------------
alter table public.tasks drop constraint if exists tasks_type_check;
alter table public.tasks
  add constraint tasks_type_check
  check (type in ('single_choice', 'multiple_choice', 'fill_blank', 'writing', 'complete_words'));

-- ------------------------------------------------------------
-- 2. Баллы попытки. correct = true, только если верны все слова.
-- ------------------------------------------------------------
alter table public.task_attempts
  add column if not exists score     smallint,
  add column if not exists max_score smallint;

alter table public.task_attempts
  drop constraint if exists task_attempts_score_check;
alter table public.task_attempts
  add constraint task_attempts_score_check check (
    (score is null and max_score is null)
    or (
      correct is not null and score is not null and max_score is not null
      and max_score between 1 and 100
      and score between 0 and max_score
      and correct = (score = max_score)
    )
  );

-- ------------------------------------------------------------
-- 3. Сводка по домашке: tasks_graded и tasks_correct теперь в баллах —
--    вопрос даёт 1, текст с пропущенными буквами — по баллу за слово.
--    Набор колонок прежний, поэтому функция просто заменяется.
-- ------------------------------------------------------------
create or replace function public.assignment_progress(p_assignment_id bigint)
returns table (
  student_id     uuid,
  username       text,
  avatar_url     text,
  tasks_total    integer,
  tasks_done     integer,
  tasks_graded   integer,
  tasks_correct  integer,
  last_activity  timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  with a as (
    select id, class_id, student_id
    from public.assignments
    where id = p_assignment_id
  ),
  total as (
    select count(*)::integer as n
    from public.assignment_tasks
    where assignment_id = p_assignment_id
  ),
  targets as (
    select m.student_id
    from public.class_members m
    join a on m.class_id = a.class_id
    where a.student_id is null or m.student_id = a.student_id
  ),
  last_attempts as (
    select distinct on (t.user_id, t.task_id)
           t.user_id, t.task_id, t.answered_at,
           -- writing (correct is null) баллов не даёт
           case when t.correct is null then 0
                else coalesce(t.max_score, 1) end as points_max,
           case when t.correct is null then 0
                else coalesce(t.score, t.correct::integer) end as points
    from public.task_attempts t
    join public.assignment_tasks at
      on at.assignment_id = p_assignment_id and at.task_id = t.task_id
    where t.assignment_id = p_assignment_id
    order by t.user_id, t.task_id, t.answered_at desc
  )
  select
    s.student_id,
    p.username,
    p.avatar_url,
    total.n,
    count(la.task_id)::integer,
    coalesce(sum(la.points_max), 0)::integer,
    coalesce(sum(la.points), 0)::integer,
    max(la.answered_at)
  from targets s
  cross join total
  left join public.profiles p   on p.id = s.student_id
  left join last_attempts   la  on la.user_id = s.student_id
  group by s.student_id, p.username, p.avatar_url, total.n
  order by p.username;
$$;

revoke execute on function public.assignment_progress(bigint) from public, anon;
grant  execute on function public.assignment_progress(bigint) to authenticated;
