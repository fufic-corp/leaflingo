// DELETE /api/assignments/:id
// Удалить домашку (только викладач класса — RLS). Попытки учеников
// сохраняются в их общей статистике, assignment_id -> null.

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const id = parseId(getRouterParam(event, 'id'));

    const { data, error } = await client
        .from('assignments')
        .delete()
        .eq('id', id)
        .select('id');
    if (error) dbFail(error);
    if (!data?.length) notFound('Assignment not found');
    return { ok: true };
});
