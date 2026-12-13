// POST /api/assignments/:id/attempts  { task_id, correct }
// Ответ ученика в рамках домашки. RLS (task_attempts_insert_own +
// can_do_assignment_task) пропускает, только если задание входит в эту
// домашку и она адресована этому ученику.

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const assignmentId = parseId(getRouterParam(event, 'id'));
    const body = await readBody<{ task_id?: unknown; correct?: unknown }>(event);
    const taskId = parseId(body?.task_id, 'task_id');
    if (typeof body?.correct !== 'boolean')
        throw createError({ statusCode: 400, statusMessage: 'invalid correct' });

    const { error } = await client.from('task_attempts').insert({
        user_id: userId,
        task_id: taskId,
        correct: body.correct,
        assignment_id: assignmentId,
    });
    if (error) {
        if (error.code === '42501')
            throw createError({
                statusCode: 403,
                statusMessage: 'This task is not part of your assignment',
            });
        dbFail(error);
    }
    return { ok: true };
});
