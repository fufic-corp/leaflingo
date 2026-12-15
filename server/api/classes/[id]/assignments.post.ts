// POST /api/classes/:id/assignments
// { title, description?, due_at?, student_id?, task_ids: number[] }
// Создать домашку всему классу (student_id не задан) или одному ученику.
// Задания должны быть из банка экзамена класса; темы writing
// (type = 'writing') в банк не входят — квиз-плеер домашки их не умеет.

import { WRITING_TASK_TYPE } from '#shared/utils/writing';

const MAX_TASKS = 100;

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const classId = parseId(getRouterParam(event, 'id'));
    const body = await readBody<{
        title?: unknown;
        description?: unknown;
        due_at?: unknown;
        student_id?: unknown;
        task_ids?: unknown;
    }>(event);

    const title = parseText(body?.title, { name: 'title', max: 200, required: true })!;
    const description = parseText(body?.description, {
        name: 'description',
        max: 4000,
    });
    const studentId =
        body?.student_id == null || body.student_id === ''
            ? null
            : parseUuid(body.student_id, 'student_id');

    let dueAt: string | null = null;
    if (body?.due_at != null && body.due_at !== '') {
        const d = new Date(String(body.due_at));
        if (Number.isNaN(d.getTime()))
            throw createError({ statusCode: 400, statusMessage: 'invalid due_at' });
        dueAt = d.toISOString();
    }

    const rawIds = Array.isArray(body?.task_ids) ? body.task_ids : [];
    const taskIds = [...new Set(rawIds.map(v => parseId(v, 'task_id')))];
    if (!taskIds.length)
        throw createError({ statusCode: 400, statusMessage: 'Pick at least one task' });
    if (taskIds.length > MAX_TASKS)
        throw createError({
            statusCode: 400,
            statusMessage: `Too many tasks (max ${MAX_TASKS})`,
        });

    // Класс свой? (чужой RLS просто не покажет) + экзамен для проверки заданий.
    const { data: cls, error: clsError } = await client
        .from('classes')
        .select('id, exam, tutor_id')
        .eq('id', classId)
        .maybeSingle();
    if (clsError) dbFail(clsError);
    if (!cls) notFound('Class not found');
    if (cls.tutor_id !== userId)
        throw createError({ statusCode: 403, statusMessage: 'Not your class' });

    const { data: tasks, error: tasksError } = await client
        .from('tasks')
        .select('id')
        .eq('exam', cls.exam)
        .neq('type', WRITING_TASK_TYPE)
        .in('id', taskIds);
    if (tasksError) dbFail(tasksError);
    if ((tasks ?? []).length !== taskIds.length)
        throw createError({
            statusCode: 400,
            statusMessage: 'Some tasks do not exist or belong to another exam',
        });

    const { data: assignment, error } = await client
        .from('assignments')
        .insert({
            class_id: classId,
            student_id: studentId,
            title,
            description,
            due_at: dueAt,
        })
        .select('id, title, description, due_at, created_at, student_id')
        .single();
    if (error) {
        // составной FK (class_id, student_id) -> class_members
        if (error.code === '23503')
            throw createError({
                statusCode: 400,
                statusMessage: 'This student is not in the class',
            });
        dbFail(error);
    }

    const { error: linkError } = await client.from('assignment_tasks').insert(
        taskIds.map((task_id, position) => ({
            assignment_id: assignment.id,
            task_id,
            position,
        })),
    );
    if (linkError) {
        // Транзакций у PostgREST нет — убираем полусозданную домашку.
        await client.from('assignments').delete().eq('id', assignment.id);
        dbFail(linkError);
    }

    return { ...assignment, total: taskIds.length };
});
