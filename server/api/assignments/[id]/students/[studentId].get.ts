// GET /api/assignments/:id/students/:studentId
// Разбор домашки по заданиям для одного ученика: последняя попытка и
// число попыток по каждому заданию. Викладачу — по любому адресату,
// ученику — только по себе (RLS на task_attempts).

type TaskLink = {
    position: number;
    tasks: { id: number; task_text: string | null; type: string; skill: string } | null;
};

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const id = parseId(getRouterParam(event, 'id'));
    const studentId = parseUuid(getRouterParam(event, 'studentId'), 'studentId');

    const [linksRes, attemptsRes] = await Promise.all([
        client
            .from('assignment_tasks')
            .select('position, tasks(id, task_text, type, skill)')
            .eq('assignment_id', id)
            .order('position'),
        client
            .from('task_attempts')
            .select('task_id, correct, answered_at')
            .eq('assignment_id', id)
            .eq('user_id', studentId)
            .order('answered_at', { ascending: false }),
    ]);
    if (linksRes.error) dbFail(linksRes.error);
    if (attemptsRes.error) dbFail(attemptsRes.error);

    const links = (linksRes.data ?? []) as unknown as TaskLink[];
    if (!links.length) notFound('Assignment not found');

    const byTask = new Map<
        number,
        { attempts: number; last_correct: boolean; last_at: string }
    >();
    for (const at of attemptsRes.data ?? []) {
        const cur = byTask.get(at.task_id);
        if (cur) cur.attempts++;
        else
            byTask.set(at.task_id, {
                attempts: 1,
                last_correct: at.correct,
                last_at: at.answered_at,
            });
    }

    return links
        .filter(l => l.tasks)
        .map(l => ({
            ...l.tasks!,
            position: l.position,
            result: byTask.get(l.tasks!.id) ?? null,
        }));
});
