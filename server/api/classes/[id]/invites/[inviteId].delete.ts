// DELETE /api/classes/:id/invites/:inviteId
// Отозвать ещё не использованное приглашение (RLS не даёт удалить
// использованное — оно остаётся в истории).

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const classId = parseId(getRouterParam(event, 'id'));
    const inviteId = parseId(getRouterParam(event, 'inviteId'), 'inviteId');

    const { data, error } = await client
        .from('class_invites')
        .delete()
        .eq('id', inviteId)
        .eq('class_id', classId)
        .select('id');
    if (error) dbFail(error);
    if (!data?.length) notFound('Invite not found or already used');
    return { ok: true };
});
