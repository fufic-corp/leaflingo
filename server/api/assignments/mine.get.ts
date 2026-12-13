// GET /api/assignments/mine
// Домашки текущего ученика из всех его классов (общие + личные) с его
// прогрессом. Домашки классов, которые он сам ведёт, сюда не попадают.

type Row = {
    id: number;
    title: string;
    description: string | null;
    due_at: string | null;
    created_at: string;
    student_id: string | null;
    classes: {
        id: number;
        name: string;
        exam: string;
        tutor: { username: string } | null;
    } | null;
};

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);

    const { data: memberships, error: mError } = await client
        .from('class_members')
        .select('class_id')
        .eq('student_id', userId);
    if (mError) dbFail(mError);
    const classIds = (memberships ?? []).map(m => m.class_id);
    if (!classIds.length) return [];

    const { data, error } = await client
        .from('assignments')
        .select(
            'id, title, description, due_at, created_at, student_id, classes(id, name, exam, tutor:profiles!classes_tutor_id_fkey(username))',
        )
        .in('class_id', classIds)
        .order('created_at', { ascending: false });
    if (error) dbFail(error);
    const rows = (data ?? []) as unknown as Row[];

    const progress = await loadProgressData(
        client,
        rows.map(r => r.id),
        userId,
    );

    return rows.map(r => ({
        id: r.id,
        title: r.title,
        description: r.description,
        due_at: r.due_at,
        created_at: r.created_at,
        personal: r.student_id != null,
        class: r.classes
            ? {
                  id: r.classes.id,
                  name: r.classes.name,
                  exam: r.classes.exam,
                  tutor: r.classes.tutor?.username ?? null,
              }
            : null,
        progress: progress.get(r.id, userId),
    }));
});
