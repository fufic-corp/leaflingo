// GET /api/classes/:id
// Страница класса. Ответ зависит от роли:
//   tutor   — ученики, приглашения, все домашки с прогрессом по классу;
//   student — только адресованные ему домашки и его прогресс.

type ClassRow = {
    id: number;
    name: string;
    exam: string;
    created_at: string;
    tutor_id: string;
    tutor: { id: string; username: string; avatar_url: string | null } | null;
};
type MemberRow = {
    joined_at: string;
    student: {
        id: string;
        username: string;
        email: string;
        avatar_url: string | null;
    } | null;
};
type InviteRow = {
    id: number;
    created_at: string;
    expires_at: string;
    used_at: string | null;
    used_by_profile: { username: string } | null;
};

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const id = parseId(getRouterParam(event, 'id'));

    const { data: clsData, error } = await client
        .from('classes')
        .select(
            'id, name, exam, created_at, tutor_id, tutor:profiles!classes_tutor_id_fkey(id, username, avatar_url)',
        )
        .eq('id', id)
        .maybeSingle();
    if (error) dbFail(error);
    if (!clsData) notFound('Class not found');
    const cls = clsData as unknown as ClassRow;

    const isTutor = cls.tutor_id === userId;

    // Ученики видны только викладачу (ученику RLS отдаёт лишь его строку).
    const [membersRes, invitesRes, assignmentsRes] = await Promise.all([
        isTutor
            ? client
                  .from('class_members')
                  .select(
                      'joined_at, student:profiles!class_members_student_id_fkey(id, username, email, avatar_url)',
                  )
                  .eq('class_id', id)
                  .order('joined_at')
            : null,
        isTutor
            ? client
                  .from('class_invites')
                  .select(
                      'id, created_at, expires_at, used_at, used_by_profile:profiles!class_invites_used_by_fkey(username)',
                  )
                  .eq('class_id', id)
                  .order('created_at', { ascending: false })
                  .limit(50)
            : null,
        client
            .from('assignments')
            .select('id, title, description, due_at, created_at, student_id')
            .eq('class_id', id)
            .order('created_at', { ascending: false }),
    ]);
    if (membersRes?.error) dbFail(membersRes.error);
    if (invitesRes?.error) dbFail(invitesRes.error);
    if (assignmentsRes.error) dbFail(assignmentsRes.error);

    const members = ((membersRes?.data ?? []) as unknown as MemberRow[])
        .filter(m => m.student)
        .map(m => ({ ...m.student!, joined_at: m.joined_at }));
    const memberIds = members.map(m => m.id);
    const nameById = new Map(members.map(m => [m.id, m.username]));

    const assignmentRows = assignmentsRes.data ?? [];
    const progress = await loadProgressData(
        client,
        assignmentRows.map(a => a.id),
        isTutor ? undefined : userId,
    );

    const assignments = assignmentRows.map(a => {
        const total = progress.totalOf(a.id);
        if (!isTutor) {
            const p = progress.get(a.id, userId);
            return { ...a, total, personal: a.student_id != null, my: p };
        }
        // Сводка по классу: кто из адресатов закончил и средний результат.
        const targets = a.student_id ? [a.student_id] : memberIds;
        let finished = 0;
        let started = 0;
        let correct = 0;
        let graded = 0;
        for (const sid of targets) {
            const p = progress.get(a.id, sid);
            if (p.done > 0) started++;
            if (total > 0 && p.done >= total) finished++;
            correct += p.correct;
            graded += p.graded;
        }
        return {
            ...a,
            total,
            personal: a.student_id != null,
            student_name: a.student_id ? (nameById.get(a.student_id) ?? null) : null,
            summary: {
                targets: targets.length,
                started,
                finished,
                accuracy: graded ? Math.round((correct / graded) * 100) : null,
            },
        };
    });

    const now = Date.now();
    const invites = ((invitesRes?.data ?? []) as unknown as InviteRow[]).map(
        i => ({
            id: i.id,
            created_at: i.created_at,
            expires_at: i.expires_at,
            used_at: i.used_at,
            used_by: i.used_by_profile?.username ?? null,
            status: i.used_at
                ? 'used'
                : new Date(i.expires_at).getTime() <= now
                  ? 'expired'
                  : 'active',
        }),
    );

    return {
        class: {
            id: cls.id,
            name: cls.name,
            exam: cls.exam,
            created_at: cls.created_at,
            tutor: cls.tutor,
        },
        role: isTutor ? 'tutor' : 'student',
        members,
        invites,
        assignments,
    };
});
