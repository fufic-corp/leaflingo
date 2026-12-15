// POST /api/assignments/:id/attempts  { task_id, correct }
// Ответ ученика в рамках домашки. RLS (task_attempts_insert_own +
// can_do_assignment_task) пропускает, только если задание входит в эту
// домашку и она адресована этому ученику. После записи — пересчёт user_stats.

import { isExam } from '#shared/utils/exams';

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const assignmentId = parseId(getRouterParam(event, 'id'));
    const body = await readBody<{ task_id?: unknown; correct?: unknown }>(event);
    const taskId = parseId(body?.task_id, 'task_id');
    if (typeof body?.correct !== 'boolean')
        throw createError({ statusCode: 400, statusMessage: 'invalid correct' });

    const { data, error } = await client
        .from('task_attempts')
        .insert({
            user_id: userId,
            task_id: taskId,
            correct: body.correct,
            assignment_id: assignmentId,
        })
        .select('tasks(exam)')
        .single();
    if (error) {
        if (error.code === '42501')
            throw createError({
                statusCode: 403,
                statusMessage: 'This task is not part of your assignment',
            });
        dbFail(error);
    }

    const exam = data.tasks?.exam;
    if (isExam(exam))
        await quietly(refreshQuizStats(event, client, userId, exam));
    return { ok: true };
});
