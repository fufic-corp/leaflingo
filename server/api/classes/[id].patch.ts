// PATCH /api/classes/:id  { name }
// Переименовать класс (только его викладач — RLS).

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const id = parseId(getRouterParam(event, 'id'));
    const body = await readBody<{ name?: unknown }>(event);
    const name = parseText(body?.name, { name: 'name', max: 100, required: true })!;

    const { data, error } = await client
        .from('classes')
        .update({ name })
        .eq('id', id)
        .select('id, name, exam, created_at');
    if (error) dbFail(error);
    if (!data?.length) notFound('Class not found');
    return data[0];
});
