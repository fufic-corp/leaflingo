-- ============================================================
-- Темы writing — обычные задания в общей таблице tasks:
--   skill       = 'writing'
--   type        = 'writing'   <- новый тип, его и разрешает миграция
--   material_id = null
--   task_text   = текст задания
--   content     = { "task": "email",
--                   "points": ["..."],                        -- только TOEFL email
--                   "posts": [{ "author": "...", "text": "..." }], -- только TOEFL discussion
--                   "sample": "..." }                         -- эталонный ответ
--     task — тип текста из shared/utils/writing.ts (toefl: email /
--            academic_discussion, ielts: essay, testdaf: argumentation).
-- Добавляют их админы на /admin/tasks/add (Skill: Writing) — вручную или
-- импортом JSON через POST /api/admin/writing-prompts/import. Колонки,
-- RLS (читают все залогиненные, пишет админ) и проверка skill у tasks
-- уже есть — меняется только список типов.
-- ============================================================
alter table public.tasks drop constraint if exists tasks_type_check;
alter table public.tasks
  add constraint tasks_type_check
  check (type in ('single_choice', 'multiple_choice', 'fill_blank', 'writing'));
