// GET /api/assignments/:id
// Домашка целиком:
//   tasks    — задания в порядке position (с content и материалом —
//              по ним ученик проходит квиз, викладач видит превью);
//   students — прогресс адресатов (assignment_progress: викладачу —
//              все, ученику — только он сам);
//   results  — результат текущего пользователя по каждому заданию
//              (ученику — чтобы продолжить с непройденных и увидеть
//              разбор своих текстов).

type TaskLink = {
    position: number;
    tasks: {
        id: number;
        task_text: string | null;
        type: string;
        skill: string;
        content: unknown;
        material_id: number | null;
        materials: {
            id: number;
            kind: string;
            title: string;
            body: string | null;
            file_url: string | null;
        } | null;
    } | null;
};
type AssignmentRow = {
    id: number;
    title: string;
    description: string | null;
    due_at: string | null;
    created_at: string;
    student_id: string | null;
    class_id: number;
    classes: { id: number; name: string; exam: string; tutor_id: string } | null;
};

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const id = parseId(getRouterParam(event, 'id'));

    const { data, error } = await client
        .from('assignments')
        .select(
            'id, title, description, due_at, created_at, student_id, class_id, classes(id, name, exam, tutor_id)',
        )
        .eq('id', id)
        .maybeSingle();
    if (error) dbFail(error);
    if (!data) notFound('Assignment not found');
    const a = data as unknown as AssignmentRow;
    const isTutor = a.classes?.tutor_id === userId;

    const [linksRes, progressRes, results] = await Promise.all([
        client
            .from('assignment_tasks')
            .select(
                'position, tasks(id, task_text, type, skill, content, material_id, materials(id, kind, title, body, file_url))',
            )
            .eq('assignment_id', id)
            .order('position'),
        client.rpc('assignment_progress', { p_assignment_id: id }),
        loadTaskResults(client, id, userId),
    ]);
    if (linksRes.error) dbFail(linksRes.error);
    if (progressRes.error) dbFail(progressRes.error);

    const tasks = ((linksRes.data ?? []) as unknown as TaskLink[])
        .map(l => l.tasks)
        .filter((t): t is NonNullable<TaskLink['tasks']> => !!t);

    return {
        assignment: {
            id: a.id,
            title: a.title,
            description: a.description,
            due_at: a.due_at,
            created_at: a.created_at,
            personal: a.student_id != null,
        },
        class: a.classes
            ? { id: a.classes.id, name: a.classes.name, exam: a.classes.exam }
            : null,
        role: isTutor ? 'tutor' : 'student',
        tasks,
        students: progressRes.data ?? [],
        results,
    };
});
