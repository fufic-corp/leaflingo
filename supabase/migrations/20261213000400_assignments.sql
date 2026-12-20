-- ============================================================
-- Домашние задания викладача.
--   assignments       — само задание: всему классу (student_id null)
--                       или одному ученику (student_id задан).
--   assignment_tasks  — какие задания из банка tasks в него входят.
--   task_attempts     + assignment_id: попытки, сделанные в рамках
--                       домашки. Это и есть результаты для викладача.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Таблицы
-- ------------------------------------------------------------
create table if not exists public.assignments (
  id          bigint generated always as identity primary key,
  class_id    bigint not null references public.classes(id) on delete cascade,
  student_id  uuid,     -- null = всему классу
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  description text,
  due_at      timestamptz,
  created_by  uuid default auth.uid()
              references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),

  -- Личное задание можно дать только ученику этого класса.
  -- Если ученик уходит из класса, его личные задания удаляются вместе
  -- с членством. При student_id = null (MATCH SIMPLE) ключ не проверяется.
  constraint assignments_member_fkey
    foreign key (class_id, student_id)
    references public.class_members(class_id, student_id)
    on delete cascade
);

create index if not exists assignments_class_idx
  on public.assignments(class_id, created_at desc);
create index if not exists assignments_student_idx
  on public.assignments(student_id) where student_id is not null;

create table if not exists public.assignment_tasks (
  assignment_id bigint  not null references public.assignments(id) on delete cascade,
  task_id       bigint  not null references public.tasks(id)       on delete cascade,
  position      integer not null default 0,     -- порядок в задании
  primary key (assignment_id, task_id)
);

create index if not exists assignment_tasks_task_id_idx
  on public.assignment_tasks(task_id);

alter table public.task_attempts
  add column if not exists assignment_id bigint
    references public.assignments(id) on delete set null;

create index if not exists task_attempts_assignment_idx
  on public.task_attempts(assignment_id, user_id, task_id)
  where assignment_id is not null;

-- ------------------------------------------------------------
-- 2. Хелперы (security definer — без рекурсии в политиках)
-- ------------------------------------------------------------

-- Текущий пользователь — викладач класса, которому принадлежит задание.
create or replace function public.is_assignment_tutor(p_assignment_id bigint)
returns boolean
language sql security definer stable set search_path = public
as $$
  select exists (
    select 1
    from public.assignments a
    join public.classes c on c.id = a.class_id
    where a.id = p_assignment_id
      and c.tutor_id = (select auth.uid())
  );
$$;

-- Текущий пользователь видит задание: он викладач класса или ученик,
-- которому оно адресовано (весь класс или лично он).
create or replace function public.can_see_assignment(p_assignment_id bigint)
returns boolean
language sql security definer stable set search_path = public
as $$
  select exists (
    select 1
    from public.assignments a
    join public.classes c on c.id = a.class_id
    where a.id = p_assignment_id
      and (
        c.tutor_id = (select auth.uid())
        or (
          (a.student_id is null or a.student_id = (select auth.uid()))
          and exists (
            select 1 from public.class_members m
            where m.class_id = a.class_id
              and m.student_id = (select auth.uid())
          )
        )
      )
  );
$$;

-- Текущий пользователь может записать попытку по заданию p_task_id
-- в рамках домашки p_assignment_id: задание входит в домашку, а сам
-- он — ученик, которому она адресована.
create or replace function public.can_do_assignment_task(
  p_assignment_id bigint,
  p_task_id       bigint
)
returns boolean
language sql security definer stable set search_path = public
as $$
  select exists (
    select 1
    from public.assignment_tasks at
    join public.assignments   a on a.id = at.assignment_id
    join public.class_members m on m.class_id = a.class_id
                               and m.student_id = (select auth.uid())
    where at.assignment_id = p_assignment_id
      and at.task_id = p_task_id
      and (a.student_id is null or a.student_id = (select auth.uid()))
  );
$$;

-- Текущий викладач видит попытку ученика p_user_id по домашке
-- p_assignment_id: домашка из его класса и ученик всё ещё в этом классе.
create or replace function public.tutor_can_view_attempt(
  p_assignment_id bigint,
  p_user_id       uuid
)
returns boolean
language sql security definer stable set search_path = public
as $$
  select exists (
    select 1
    from public.assignments   a
    join public.classes       c on c.id = a.class_id
    join public.class_members m on m.class_id = a.class_id
                               and m.student_id = p_user_id
    where a.id = p_assignment_id
      and c.tutor_id = (select auth.uid())
  );
$$;

-- ------------------------------------------------------------
-- 3. RLS: assignments
-- ------------------------------------------------------------
alter table public.assignments enable row level security;

drop policy if exists "assignments_select"      on public.assignments;
drop policy if exists "assignments_tutor_write" on public.assignments;

create policy "assignments_select" on public.assignments
  for select to authenticated
  using (
    public.is_class_tutor(class_id)
    or (
      public.is_class_member(class_id)
      and (student_id is null or student_id = (select auth.uid()))
    )
  );

create policy "assignments_tutor_write" on public.assignments
  for all to authenticated
  using      (public.is_class_tutor(class_id))
  with check (public.is_class_tutor(class_id));

-- ------------------------------------------------------------
-- 4. RLS: assignment_tasks
-- ------------------------------------------------------------
alter table public.assignment_tasks enable row level security;

drop policy if exists "assignment_tasks_select"      on public.assignment_tasks;
drop policy if exists "assignment_tasks_tutor_write" on public.assignment_tasks;

create policy "assignment_tasks_select" on public.assignment_tasks
  for select to authenticated
  using (public.can_see_assignment(assignment_id));

create policy "assignment_tasks_tutor_write" on public.assignment_tasks
  for all to authenticated
  using      (public.is_assignment_tutor(assignment_id))
  with check (public.is_assignment_tutor(assignment_id));

-- ------------------------------------------------------------
-- 5. RLS: task_attempts
--    - insert: как раньше "только свои", плюс если указан
--      assignment_id — задание обязано входить в домашку ученика;
--    - select: к "своим" добавляется доступ викладача к попыткам
--      по домашкам его классов (общая практика ученика ему не видна).
-- ------------------------------------------------------------
drop policy if exists "task_attempts_insert_own"    on public.task_attempts;
drop policy if exists "task_attempts_select_tutor"  on public.task_attempts;

create policy "task_attempts_insert_own" on public.task_attempts
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      assignment_id is null
      or public.can_do_assignment_task(assignment_id, task_id)
    )
  );

create policy "task_attempts_select_tutor" on public.task_attempts
  for select to authenticated
  using (
    assignment_id is not null
    and public.tutor_can_view_attempt(assignment_id, user_id)
  );

-- ------------------------------------------------------------
-- 6. Сводка по домашке: по строке на ученика-адресата.
--    security invoker — работает через RLS, поэтому:
--      викладач видит всех адресатов, ученик — только себя.
--    Засчитывается ПОСЛЕДНЯЯ попытка ученика по каждому заданию.
-- ------------------------------------------------------------
create or replace function public.assignment_progress(p_assignment_id bigint)
returns table (
  student_id     uuid,
  username       text,
  avatar_url     text,
  tasks_total    integer,
  tasks_done     integer,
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
