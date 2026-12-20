-- ============================================================
-- Заявки на статус викладача (tutor).
-- Студент подаёт заявку -> админ видит её и одобряет / отклоняет.
--
-- Роль меняется ТОЛЬКО внутри approve_tutor_request (security
-- definer, владелец postgres): триггер prevent_role_change блокирует
-- смену role лишь для current_user = authenticated/anon, поэтому
-- прямой update profiles.role с клиента по-прежнему запрещён.
-- ============================================================

-- (необязательно) Ограничение значений role. Обычный пользователь
-- на удалённой базе — 'user' (default). Перед включением проверь:
--   select role, count(*) from public.profiles group by role;
-- alter table public.profiles
--   add constraint profiles_role_check
--   check (role in ('user', 'tutor', 'admin'));

-- ------------------------------------------------------------
-- 1. Хелпер: является ли текущий пользователь викладачем
-- ------------------------------------------------------------
create or replace function public.is_tutor()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'tutor'
  );
$$;

-- ------------------------------------------------------------
-- 2. Таблица заявок
-- ------------------------------------------------------------
create table if not exists public.tutor_requests (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid()
              references public.profiles(id) on delete cascade,
  message     text check (message is null or char_length(message) <= 2000),
  status      text not null default 'pending'
              check (status in ('pending', 'approved', 'rejected')),
  review_note text,        -- комментарий админа (например, причина отказа)
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at  timestamptz not null default now()
);

-- Не больше одной активной заявки на пользователя.
create unique index if not exists tutor_requests_one_pending_idx
  on public.tutor_requests(user_id) where status = 'pending';
-- Список для админки: сначала pending, по дате.
create index if not exists tutor_requests_status_idx
  on public.tutor_requests(status, created_at);

alter table public.tutor_requests enable row level security;

drop policy if exists "tutor_requests_insert_own"          on public.tutor_requests;
drop policy if exists "tutor_requests_select"              on public.tutor_requests;
drop policy if exists "tutor_requests_delete_own_pending"  on public.tutor_requests;

-- Подать: только от своего имени, только как pending и только если
-- пользователь ещё не tutor / admin.
create policy "tutor_requests_insert_own" on public.tutor_requests
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and review_note is null
    and not public.is_tutor()
    and not public.is_admin()
  );

-- Читать: свои заявки (статус в профиле) или все — админ.
create policy "tutor_requests_select" on public.tutor_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- Отозвать свою заявку, пока она на рассмотрении.
create policy "tutor_requests_delete_own_pending" on public.tutor_requests
  for delete to authenticated
  using (user_id = (select auth.uid()) and status = 'pending');

-- update-политики нет намеренно: статус меняют только функции ниже.

-- ------------------------------------------------------------
-- 3. Рассмотрение заявки админом
-- ------------------------------------------------------------
create or replace function public.approve_tutor_request(
  p_request_id bigint,
  p_note       text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  if not public.is_admin() then
    raise exception 'only admin can review tutor requests';
  end if;

  update public.tutor_requests
  set status      = 'approved',
      review_note = p_note,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_request_id and status = 'pending'
  returning user_id into v_user_id;

  if v_user_id is null then
    raise exception 'tutor request not found or already reviewed';
  end if;

  -- role <> 'admin': не понижаем админа, если он успел им стать
  -- после подачи заявки.
  update public.profiles
  set role = 'tutor'
  where id = v_user_id and role is distinct from 'admin';
end;
$$;

create or replace function public.reject_tutor_request(
  p_request_id bigint,
  p_note       text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'only admin can review tutor requests';
  end if;

  update public.tutor_requests
  set status      = 'rejected',
      review_note = p_note,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_request_id and status = 'pending';

  if not found then
    raise exception 'tutor request not found or already reviewed';
  end if;
end;
$$;

revoke execute on function public.approve_tutor_request(bigint, text) from public, anon;
revoke execute on function public.reject_tutor_request(bigint, text)  from public, anon;
grant  execute on function public.approve_tutor_request(bigint, text) to authenticated;
grant  execute on function public.reject_tutor_request(bigint, text)  to authenticated;
