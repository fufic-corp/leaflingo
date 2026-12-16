// GET /api/assignments/:id/students/:studentId
// Разбор домашки по заданиям для одного ученика: последняя попытка и
// число попыток по каждому заданию, у writing — тексты с разбором.
// Викладачу — по любому адресату, ученику — только по себе (RLS на
// task_attempts).

type TaskLink = {
    position: number;
    tasks: { id: number; task_text: string | null; type: string; skill: string } | null;
};

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const id = parseId(getRouterParam(event, 'id'));
    const studentId = parseUuid(getRouterParam(event, 'studentId'), 'studentId');

    const [linksRes, results] = await Promise.all([
        client
            .from('assignment_tasks')
            .select('position, tasks(id, task_text, type, skill)')
            .eq('assignment_id', id)
            .order('position'),
        loadTaskResults(client, id, studentId),
    ]);
    if (linksRes.error) dbFail(linksRes.error);

    const links = (linksRes.data ?? []) as unknown as TaskLink[];
    if (!links.length) notFound('Assignment not found');

    return links
        .filter(l => l.tasks)
        .map(l => ({
            ...l.tasks!,
            position: l.position,
            result: results[l.tasks!.id] ?? null,
        }));
});
