-- ============================================================
-- Изучение слов: словарь и случайная выборка слов для тестов.
-- Хранилище повторения (SM-2) — таблица "SM_2_words", создана
-- через дашборд Supabase.
-- ============================================================

-- 1. Словарь. Таблица уже могла быть создана через дашборд —
--    фиксируем её схему в миграциях для воспроизводимости.
create table if not exists public.words (
  id          bigint generated always as identity primary key,
  word        text   not null,
  translation jsonb  not null default '{}'::jsonb,
  description text,
  topic       text,
  exam        text   not null default 'ielts',
  created_by  uuid   references public.profiles(id) on delete set null
              default auth.uid(),
  created_at  timestamptz not null default now()
);

alter table public.words enable row level security;

-- Читать может любой залогиненный, писать — только админ.
drop policy if exists "words_select"      on public.words;
drop policy if exists "words_admin_write" on public.words;
create policy "words_select" on public.words
  for select to authenticated using (true);
create policy "words_admin_write" on public.words
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create index if not exists words_exam_topic_idx on public.words(exam, topic);

-- 2. Случайные слова с описанием (PostgREST не умеет order by random()).
--    p_topic = null — любая тема; p_exclude — уже выбранные id.
create or replace function public.random_words(
  p_exam    text,
  p_limit   integer,
  p_topic   text     default null,
  p_exclude bigint[] default '{}'
)
returns setof public.words
language sql
stable
security invoker
set search_path = public
as $$
  select *
  from public.words w
  where w.exam = p_exam
    and coalesce(btrim(w.description), '') <> ''
    and (p_topic is null or w.topic = p_topic)
    and not (w.id = any(coalesce(p_exclude, '{}')))
  order by random()
  limit greatest(p_limit, 0);
$$;

grant execute on function public.random_words(text, integer, text, bigint[])
  to authenticated;

-- 3. Темы для будущего выбора темы изучения.
create or replace function public.word_topics(p_exam text)
returns table (topic text, words_count bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select w.topic, count(*)
  from public.words w
  where w.exam = p_exam
    and w.topic is not null
    and coalesce(btrim(w.description), '') <> ''
  group by w.topic
  order by w.topic;
$$;

grant execute on function public.word_topics(text) to authenticated;
