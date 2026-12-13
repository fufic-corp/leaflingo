// POST /api/classes  { name, exam }
// Создать класс. RLS (classes_insert_tutor) пускает только tutor/admin.

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const body = await readBody<{ name?: unknown; exam?: unknown }>(event);

    const name = parseText(body?.name, { name: 'name', max: 100, required: true })!;
    const exam = parseExamValue(body?.exam);

    const { data, error } = await client
        .from('classes')
        .insert({ tutor_id: userId, name, exam })
        .select('id, name, exam, created_at')
        .single();
    if (error) {
        if (error.code === '42501')
            throw createError({
                statusCode: 403,
                statusMessage: 'Only tutors and admins can create classes',
            });
        dbFail(error);
    }
    return data;
});
