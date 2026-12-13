// GET /api/classes/:id/students/:studentId
// Карточка ученика для викладача: профиль и все адресованные ему домашки
// этого класса (общие + личные) с его прогрессом.

type MemberRow = {
    joined_at: string;
    student: {
        id: string;
        username: string;
        email: string;
        avatar_url: string | null;
    } | null;
};

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const classId = parseId(getRouterParam(event, 'id'));
    const studentId = parseUuid(getRouterParam(event, 'studentId'), 'studentId');

    const { data: cls, error: clsError } = await client
        .from('classes')
        .select('id, name, exam, tutor_id')
        .eq('id', classId)
        .maybeSingle();
    if (clsError) dbFail(clsError);
    if (!cls) notFound('Class not found');
    if (cls.tutor_id !== userId)
        throw createError({ statusCode: 403, statusMessage: 'Not your class' });

    const { data: memberData, error: memberError } = await client
        .from('class_members')
        .select(
            'joined_at, student:profiles!class_members_student_id_fkey(id, username, email, avatar_url)',
        )
        .eq('class_id', classId)
        .eq('student_id', studentId)
        .maybeSingle();
    if (memberError) dbFail(memberError);
    const member = memberData as unknown as MemberRow | null;
    if (!member?.student) notFound('Student is not in this class');

    const { data: rows, error } = await client
        .from('assignments')
        .select('id, title, due_at, created_at, student_id')
        .eq('class_id', classId)
        .or(`student_id.is.null,student_id.eq.${studentId}`)
        .order('created_at', { ascending: false });
    if (error) dbFail(error);

    const assignmentRows = rows ?? [];
    const progress = await loadProgressData(
        client,
        assignmentRows.map(a => a.id),
        studentId,
    );

    return {
        class: { id: cls.id, name: cls.name, exam: cls.exam },
        student: { ...member.student, joined_at: member.joined_at },
        assignments: assignmentRows.map(a => ({
            ...a,
            personal: a.student_id != null,
            progress: progress.get(a.id, studentId),
        })),
    };
});
