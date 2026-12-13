// GET /api/admin/tutor-requests?status=pending|approved|rejected|all
// Список заявок для админки вместе с профилем заявителя.

const STATUSES = ['pending', 'approved', 'rejected', 'all'];

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    await requireAdmin(client, userId);

    const status = String(getQuery(event).status ?? 'pending');
    if (!STATUSES.includes(status))
        throw createError({ statusCode: 400, statusMessage: 'invalid status' });

    let query = client
        .from('tutor_requests')
        .select(
            'id, status, message, review_note, created_at, reviewed_at, user:profiles!tutor_requests_user_id_fkey(id, username, email, avatar_url, role)',
        )
        .order('created_at', { ascending: status === 'pending' })
        .limit(200);
    if (status !== 'all') query = query.eq('status', status);

    const { data, error } = await query;
    if (error) dbFail(error);
    return data ?? [];
});
