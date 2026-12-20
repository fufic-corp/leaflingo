-- ============================================================
-- Результаты и анализ работы пользователя.
-- Одна строка = сводка пользователя по одному экзамену:
--   *_level     — примерный уровень по разделу (CEFR, A1–C2);
--                 null = данных для оценки ещё нет
--   *_completed — сколько заданий/тестов раздела пройдено
--
-- Почему строка на экзамен, а не на пользователя: ielts/toefl —
-- английский, testdaf — немецкий, общий уровень для них не имеет
-- смысла. CEFR — шкала, единая для всех трёх экзаменов.
-- ============================================================
create table if not exists public.user_stats (
  user_id             uuid not null
                      references public.profiles(id) on delete cascade,
  exam                text not null
                      check (exam in ('ielts', 'testdaf', 'toefl')),

  reading_level       text check (reading_level   in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  listening_level     text check (listening_level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  writing_level       text check (writing_level   in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  speaking_level      text check (speaking_level  in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),

  reading_completed   integer not null default 0 check (reading_completed   >= 0),
  listening_completed integer not null default 0 check (listening_completed >= 0),
  writing_completed   integer not null default 0 check (writing_completed   >= 0),
  speaking_completed  integer not null default 0 check (speaking_completed  >= 0),

  updated_at          timestamptz not null default now(),

  -- Индекс ключа покрывает и выборку по user_id.
  primary key (user_id, exam)
);

-- ------------------------------------------------------------
-- RLS: пользователь только читает свою сводку.
-- Политик на запись нет намеренно: иначе уровень и счётчики можно
-- было бы выставить себе из браузера. Пишет сервер (service_role,
-- он обходит RLS).
-- ------------------------------------------------------------
alter table public.user_stats enable row level security;

drop policy if exists "user_stats_select_own" on public.user_stats;
create policy "user_stats_select_own" on public.user_stats
  for select to authenticated
  using (user_id = (select auth.uid()));
