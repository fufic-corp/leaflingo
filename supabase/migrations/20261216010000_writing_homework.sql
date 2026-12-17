-- ============================================================
-- Writing в домашках.
-- До этого попытка хранила только correct, а письменное задание так
-- не оценить. Теперь строка task_attempts — одно из двух:
--   квиз    — correct (true / false), answer и review пустые;
--   writing — answer (текст ученика) и review (разбор: ошибки и
--             примерный уровень), correct = null.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Колонки
-- ------------------------------------------------------------
alter table public.task_attempts
  alter column correct drop not null,
  add column if not exists answer text,
  add column if not exists review jsonb;

alter table public.task_attempts
  drop constraint if exists task_attempts_result_check;
alter table public.task_attempts
  add constraint task_attempts_result_check check (
    (correct is not null and answer is null and review is null)
    or (correct is null and answer is not null and review is not null)
  );

-- ------------------------------------------------------------
-- 2. RLS: ученик сам записывает только ответы квиза. Текст с разбором
--    пишет сервер (service_role) после проверки — иначе ученик мог бы
--    прислать викладачу придуманную оценку. Читать попытки можно по
--    прежним политикам: свои и (викладачу) по домашкам его классов.
-- ------------------------------------------------------------
drop policy if exists "task_attempts_insert_own" on public.task_attempts;
create policy "task_attempts_insert_own" on public.task_attempts
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and correct is not null
    and (
      assignment_id is null
      or public.can_do_assignment_task(assignment_id, task_id)
    )
  );

-- ------------------------------------------------------------
-- 3. Сводка по домашке: + tasks_graded — сколько сделанных заданий
--    оцениваются как верно / неверно. Процент верных считается от них,
--    а не от tasks_done: writing его не занижает.
--    Набор колонок меняется, поэтому drop + create.
-- ------------------------------------------------------------
drop function if exists public.assignment_progress(bigint);
create function public.assignment_progress(p_assignment_id bigint)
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
           t.user_id, t.task_id, t.correct, t.answered_at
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
    count(la.correct)::integer,
    (count(*) filter (where la.correct))::integer,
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
