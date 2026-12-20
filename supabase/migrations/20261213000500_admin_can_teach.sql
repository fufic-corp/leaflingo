-- ============================================================
-- Админ может создавать классы и вести их как викладач
-- (для тестирования). Все остальные права на класс уже завязаны
-- на classes.tutor_id = auth.uid(), поэтому достаточно разрешить
-- админу создание класса на себя.
-- ============================================================
create or replace function public.can_teach()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role in ('tutor', 'admin')
  );
$$;

drop policy if exists "classes_insert_tutor" on public.classes;
create policy "classes_insert_tutor" on public.classes
  for insert to authenticated
  with check (tutor_id = (select auth.uid()) and public.can_teach());
