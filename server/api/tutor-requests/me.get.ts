// GET /api/tutor-requests/me
// Роль пользователя и его последняя заявка на статус викладача
// (для блока в профиле: подать / на рассмотрении / отклонена).

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);

    const [role, { data: request, error }] = await Promise.all([
        getRole(client, userId),
        client
            .from('tutor_requests')
            .select('id, status, message, review_note, created_at, reviewed_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
    ]);
    if (error) dbFail(error);

    return { role, request };
});
