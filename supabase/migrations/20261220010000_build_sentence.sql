-- ============================================================
-- TOEFL Writing: Build a Sentence — сложить реплику диалога из частей.
--
-- Задание — строка tasks: skill = 'writing', type = 'build_sentence',
-- task_text — первая реплика диалога, content:
--   { "speaker": "Anna",                                  -- необязательно
--     "text": "{1} know {2} {3} {4}?",                    -- ответ, {n} — место
--     "chunks": ["do you", "if", "the topics were", "useful"], -- верный порядок
--     "extra": ["did"],                                   -- лишние части
--     "also": ["..."] }                                   -- другие верные ответы
-- Ответ — верно / неверно (task_attempts.correct), новых колонок не нужно:
-- меняется только список типов.
-- ============================================================
alter table public.tasks drop constraint if exists tasks_type_check;
alter table public.tasks
  add constraint tasks_type_check
  check (type in (
    'single_choice', 'multiple_choice', 'fill_blank', 'writing',
    'complete_words', 'build_sentence'
  ));
