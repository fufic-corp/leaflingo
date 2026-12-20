-- ============================================================
-- Классы викладача и их участники.
-- Один викладач — сколько угодно классов; экзамен задаётся на классе.
-- Ученик попадает в класс ТОЛЬКО через accept_class_invite
-- (см. 20261213000300_class_invites.sql), поэтому insert-политики
-- на class_members нет.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Таблицы
-- ------------------------------------------------------------
create table if not exists public.classes (
  id         bigint generated always as identity primary key,
  tutor_id   uuid not null default auth.uid()
             references public.profiles(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 100),
  exam       text not null check (exam in ('ielts', 'testdaf', 'toefl')),
  created_at timestamptz not null default now()
);

create index if not exists classes_tutor_id_idx on public.classes(tutor_id);

create table if not exists public.class_members (
  class_id   bigint not null references public.classes(id)  on delete cascade,
  student_id uuid   not null references public.profiles(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (class_id, student_id)
);

-- "в каких классах я состою" — по student_id (PK покрывает class_id).
create index if not exists class_members_student_id_idx
  on public.class_members(student_id);

-- ------------------------------------------------------------
-- 2. Хелперы для политик.
--    security definer => читают таблицы в обход RLS, поэтому
--    политики classes / class_members / profiles не рекурсируют.
-- ------------------------------------------------------------

-- Текущий пользователь — викладач этого класса.
create or replace function public.is_class_tutor(p_class_id bigint)
returns boolean
language sql security definer stable set search_path = public
as $$
  select exists (
    select 1 from public.classes
    where id = p_class_id and tutor_id = (select auth.uid())
  );
$$;

-- Текущий пользователь — ученик этого класса.
create or replace function public.is_class_member(p_class_id bigint)
returns boolean
language sql security definer stable set search_path = public
as $$
  select exists (
    select 1 from public.class_members
    where class_id = p_class_id and student_id = (select auth.uid())
  );
$$;

-- p_student_id учится хотя бы в одном классе текущего викладача.
create or replace function public.is_tutor_of(p_student_id uuid)
returns boolean
language sql security definer stable set search_path = public
as $$
  select exists (
    select 1
    from public.class_members m
    join public.classes c on c.id = m.class_id
    where m.student_id = p_student_id
      and c.tutor_id = (select auth.uid())
  );
$$;

-- p_tutor_id — викладач хотя бы одного класса текущего ученика.
create or replace function public.is_student_of(p_tutor_id uuid)
returns boolean
language sql security definer stable set search_path = public
as $$
  select exists (
    select 1
    from public.class_members m
    join public.classes c on c.id = m.class_id
    where c.tutor_id = p_tutor_id
      and m.student_id = (select auth.uid())
  );
$$;

-- ------------------------------------------------------------
-- 3. RLS: classes
-- ------------------------------------------------------------
alter table public.classes enable row level security;

drop policy if exists "classes_select"       on public.classes;
drop policy if exists "classes_insert_tutor" on public.classes;
drop policy if exists "classes_update_tutor" on public.classes;
drop policy if exists "classes_delete_tutor" on public.classes;

-- Видят: свой викладач и ученики класса.
create policy "classes_select" on public.classes
  for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_class_member(id));

-- Создать класс может только пользователь с ролью tutor и только на себя.
create policy "classes_insert_tutor" on public.classes
  for insert to authenticated
  with check (tutor_id = (select auth.uid()) and public.is_tutor());

-- Менять / удалять — только свой класс (передать класс другому нельзя).
create policy "classes_update_tutor" on public.classes
  for update to authenticated
  using      (tutor_id = (select auth.uid()))
  with check (tutor_id = (select auth.uid()));

create policy "classes_delete_tutor" on public.classes
  for delete to authenticated
  using (tutor_id = (select auth.uid()));

-- ------------------------------------------------------------
-- 4. RLS: class_members
-- ------------------------------------------------------------
alter table public.class_members enable row level security;

drop policy if exists "class_members_select" on public.class_members;
drop policy if exists "class_members_delete" on public.class_members;

-- Викладач видит весь состав своего класса, ученик — только свою строку
-- (одноклассников ученик не видит).
create policy "class_members_select" on public.class_members
  for select to authenticated
  using (student_id = (select auth.uid()) or public.is_class_tutor(class_id));

-- Викладач может исключить ученика, ученик — выйти сам.
create policy "class_members_delete" on public.class_members
  for delete to authenticated
  using (student_id = (select auth.uid()) or public.is_class_tutor(class_id));

-- ------------------------------------------------------------
-- 5. profiles: видимость связанных пользователей.
--    Сейчас профиль виден только владельцу. Добавляем:
--      - викладачу — профили его учеников,
--      - ученику  — профили его викладачей,
--      - админу   — все профили (нужно для списка заявок).
--    ВНИМАНИЕ: RLS работает по строкам, поэтому видна вся строка,
--    включая email.
-- ------------------------------------------------------------
drop policy if exists "profiles_select_related" on public.profiles;
create policy "profiles_select_related" on public.profiles
  for select to authenticated
  using (
    public.is_tutor_of(id)
    or public.is_student_of(id)
    or public.is_admin()
  );
