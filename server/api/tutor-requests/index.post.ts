// POST /api/tutor-requests  { message? }
// Подать заявку на статус викладача. RLS пропускает, только если
// пользователь ещё не tutor/admin; unique-индекс — одна pending-заявка.

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    const body = await readBody<{ message?: unknown }>(event);
    const message = parseText(body?.message, { name: 'message', max: 2000 });

    const { data, error } = await client
        .from('tutor_requests')
        .insert({ user_id: userId, message })
        .select('id, status, message, review_note, created_at, reviewed_at')
        .single();

    if (error) {
        if (error.code === '23505')
            throw createError({
                statusCode: 409,
                statusMessage: 'You already have a pending request',
            });
        if (error.code === '42501')
            throw createError({
                statusCode: 403,
                statusMessage: 'You already have tutor access',
            });
        dbFail(error);
    }
    return data;
});
