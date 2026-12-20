-- ============================================================
-- Одноразовые приглашения в класс.
--
-- Поток:
--   1. Викладач: create_class_invite(class_id) -> токен (64 hex).
--      В базе хранится только sha256(токен), сам токен возвращается
--      один раз и превращается в ссылку /join/<token>.
--   2. Ученик открывает ссылку: invite_preview(token) -> класс,
--      викладач и статус (valid / used / expired / own_class /
--      already_member). Пустой результат = ссылка неверная.
--   3. Ученик жмёт "Присоединиться": accept_class_invite(token) —
--      атомарно гасит приглашение и добавляет в class_members.
--
-- Прямых insert / update с клиента нет: только через функции.
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------
-- 1. Таблица
-- ------------------------------------------------------------
create table if not exists public.class_invites (
  id         bigint generated always as identity primary key,
  class_id   bigint not null references public.classes(id) on delete cascade,
  token_hash text   not null unique,      -- hex(sha256(token))
  created_by uuid   default auth.uid()
             references public.profiles(id) on delete set null,
  expires_at timestamptz not null,
  used_at    timestamptz,
  used_by    uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists class_invites_class_id_idx
  on public.class_invites(class_id, created_at desc);

alter table public.class_invites enable row level security;

drop policy if exists "class_invites_select_tutor"        on public.class_invites;
drop policy if exists "class_invites_delete_tutor_unused" on public.class_invites;

-- Викладач видит приглашения своего класса (активные и использованные).
create policy "class_invites_select_tutor" on public.class_invites
  for select to authenticated
  using (public.is_class_tutor(class_id));

-- Отозвать можно только ещё не использованное приглашение.
create policy "class_invites_delete_tutor_unused" on public.class_invites
  for delete to authenticated
  using (public.is_class_tutor(class_id) and used_at is null);

-- ------------------------------------------------------------
-- 2. Хеш токена (sha256 встроен в Postgres 11+)
-- ------------------------------------------------------------
create or replace function public.class_invite_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

-- ------------------------------------------------------------
-- 3. Создание приглашения (викладач)
-- ------------------------------------------------------------
create or replace function public.create_class_invite(
  p_class_id bigint,
  p_ttl      interval default interval '7 days'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token text;
begin
  if not public.is_class_tutor(p_class_id) then
    raise exception 'not_class_tutor';
  end if;
  if p_ttl <= interval '0' or p_ttl > interval '30 days' then
    raise exception 'invalid_ttl';
  end if;

  -- 32 случайных байта = 256 бит, перебором не угадать.
  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.class_invites (class_id, token_hash, created_by, expires_at)
  values (p_class_id, public.class_invite_hash(v_token), auth.uid(), now() + p_ttl);

  return v_token;
end;
$$;

-- ------------------------------------------------------------
-- 4. Предпросмотр приглашения (ученик, до нажатия "Присоединиться")
-- ------------------------------------------------------------
create or replace function public.invite_preview(p_token text)
returns table (
  class_id         bigint,
  class_name       text,
  exam             text,
  tutor_username   text,
  tutor_avatar_url text,
  status           text
)
language sql
security definer
stable
set search_path = public
as $$
  select
    c.id,
    c.name,
    c.exam,
    p.username,
    p.avatar_url,
    case
      when exists (
        select 1 from public.class_members m
        where m.class_id = c.id and m.student_id = (select auth.uid())
      )                                   then 'already_member'
      when c.tutor_id = (select auth.uid()) then 'own_class'
      when i.used_at is not null           then 'used'
      when i.expires_at <= now()           then 'expired'
      else 'valid'
    end
  from public.class_invites i
  join public.classes  c on c.id = i.class_id
  join public.profiles p on p.id = c.tutor_id
  where i.token_hash = public.class_invite_hash(p_token);
$$;

-- ------------------------------------------------------------
-- 5. Принятие приглашения (ученик)
-- ------------------------------------------------------------
create or replace function public.accept_class_invite(p_token text)
returns bigint            -- id класса
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_hash     text := public.class_invite_hash(p_token);
  v_class_id bigint;
  v_tutor_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select i.class_id, c.tutor_id
  into v_class_id, v_tutor_id
  from public.class_invites i
  join public.classes c on c.id = i.class_id
  where i.token_hash = v_hash;

  if v_class_id is null then
    raise exception 'invite_invalid';
  end if;
  if v_tutor_id = v_uid then
    raise exception 'invite_own_class';
  end if;

  -- Уже в классе: приглашение не тратим, оно остаётся для другого.
  if exists (
    select 1 from public.class_members
    where class_id = v_class_id and student_id = v_uid
  ) then
    return v_class_id;
  end if;

  -- Атомарное "погашение". Если два запроса пришли одновременно,
  -- второй ждёт блокировку строки, затем Postgres перепроверяет
  -- условие used_at is null на обновлённой версии — и строка уже
  -- не подходит. Поэтому пройдёт ровно один.
  update public.class_invites
  set used_at = now(), used_by = v_uid
  where token_hash = v_hash
    and used_at is null
    and expires_at > now();

  if not found then
    raise exception 'invite_used_or_expired';
  end if;

  insert into public.class_members (class_id, student_id)
  values (v_class_id, v_uid)
  on conflict do nothing;

  return v_class_id;
end;
$$;

-- ------------------------------------------------------------
-- 6. Права на функции: только залогиненным
-- ------------------------------------------------------------
revoke execute on function public.create_class_invite(bigint, interval) from public, anon;
revoke execute on function public.invite_preview(text)                  from public, anon;
revoke execute on function public.accept_class_invite(text)             from public, anon;
grant  execute on function public.create_class_invite(bigint, interval) to authenticated;
grant  execute on function public.invite_preview(text)                  to authenticated;
grant  execute on function public.accept_class_invite(text)             to authenticated;
