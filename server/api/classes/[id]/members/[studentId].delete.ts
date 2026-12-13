// DELETE /api/classes/:id/members/:studentId
// Викладач исключает ученика, либо ученик выходит сам (studentId = свой id).
// Личные домашки ученика в этом классе удаляются каскадом.

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const classId = parseId(getRouterParam(event, 'id'));
    const studentId = parseUuid(getRouterParam(event, 'studentId'), 'studentId');

    const { data, error } = await client
        .from('class_members')
        .delete()
        .eq('class_id', classId)
        .eq('student_id', studentId)
        .select('student_id');
    if (error) dbFail(error);
    if (!data?.length) notFound('Member not found');
    return { ok: true };
});
