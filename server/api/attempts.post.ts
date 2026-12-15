// POST /api/attempts  { task_id, correct }
// Ответ в тренировке (дневная сессия и свободная): попытка в task_attempts
// и пересчёт user_stats. Ответы домашки — /api/assignments/:id/attempts.

import { isExam } from '#shared/utils/exams';

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const body = await readBody<{ task_id?: unknown; correct?: unknown }>(event);
    const taskId = parseId(body?.task_id, 'task_id');
    if (typeof body?.correct !== 'boolean')
        throw createError({ statusCode: 400, statusMessage: 'invalid correct' });

    const { data, error } = await client
        .from('task_attempts')
        .insert({ user_id: userId, task_id: taskId, correct: body.correct })
        .select('tasks(exam)')
        .single();
    if (error) dbFail(error);

    const exam = data.tasks?.exam;
    if (isExam(exam))
        await quietly(refreshQuizStats(event, client, userId, exam));
    return { ok: true };
});
