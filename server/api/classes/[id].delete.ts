// DELETE /api/classes/:id
// Удалить класс вместе с участниками, приглашениями и домашками
// (on delete cascade). Попытки учеников остаются, assignment_id -> null.

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const id = parseId(getRouterParam(event, 'id'));

    const { data, error } = await client
        .from('classes')
        .delete()
        .eq('id', id)
        .select('id');
    if (error) dbFail(error);
    if (!data?.length) notFound('Class not found');
    return { ok: true };
});
