// GET /api/classes
// Классы текущего пользователя:
//   teaching — которые он ведёт (tutor / admin), с числом учеников;
//   studying — в которых он учится, с викладачем.

type TeachingRow = {
    id: number;
    name: string;
    exam: string;
    created_at: string;
    class_members: { count: number }[];
};
type StudyingRow = {
    joined_at: string;
    classes: {
        id: number;
        name: string;
        exam: string;
        tutor: { username: string; avatar_url: string | null } | null;
    } | null;
};

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);

    const [teachingRes, studyingRes] = await Promise.all([
        client
            .from('classes')
            .select('id, name, exam, created_at, class_members(count)')
            .eq('tutor_id', userId)
            .order('created_at', { ascending: false }),
        client
            .from('class_members')
            .select(
                'joined_at, classes(id, name, exam, tutor:profiles!classes_tutor_id_fkey(username, avatar_url))',
            )
            .eq('student_id', userId)
            .order('joined_at', { ascending: false }),
    ]);
    if (teachingRes.error) dbFail(teachingRes.error);
    if (studyingRes.error) dbFail(studyingRes.error);

    const teaching = ((teachingRes.data ?? []) as unknown as TeachingRow[]).map(
        c => ({
            id: c.id,
            name: c.name,
            exam: c.exam,
            created_at: c.created_at,
            students: c.class_members[0]?.count ?? 0,
        }),
    );
    const studying = ((studyingRes.data ?? []) as unknown as StudyingRow[])
        .filter(r => r.classes)
        .map(r => ({
            id: r.classes!.id,
            name: r.classes!.name,
            exam: r.classes!.exam,
            joined_at: r.joined_at,
            tutor: r.classes!.tutor,
        }));

    return { teaching, studying };
});
