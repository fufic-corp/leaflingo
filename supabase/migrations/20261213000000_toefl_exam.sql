-- ============================================================
-- TOEFL — третий экзамен.
-- Ограничение на tasks.exam создано inline в 20260624140000_exam.sql
-- и получило имя по умолчанию tasks_exam_check.
-- ============================================================
alter table public.tasks drop constraint if exists tasks_exam_check;
alter table public.tasks
  add constraint tasks_exam_check
  check (exam in ('ielts', 'testdaf', 'toefl'));
