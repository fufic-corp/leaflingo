// POST /api/attempts  { task_id, correct } | { task_id, score, max_score }
// Ответ в тренировке (дневная сессия и свободная): попытка в task_attempts
// и пересчёт user_stats. Ответы домашки — /api/assignments/:id/attempts.

import { isExam } from '#shared/utils/exams';

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const attempt = parseQuizAttempt(await readBody(event));

    const { data, error } = await client
        .from('task_attempts')
        .insert({ user_id: userId, ...attempt })
        .select('tasks(exam)')
        .single();
    if (error) dbFail(error);

    const exam = data.tasks?.exam;
    if (isExam(exam))
        await quietly(refreshQuizStats(event, client, userId, exam));
    return { ok: true };
});
