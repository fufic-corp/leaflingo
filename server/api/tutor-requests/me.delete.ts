// DELETE /api/tutor-requests/me
// Отозвать свою заявку, пока она на рассмотрении.

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);

    const { data, error } = await client
        .from('tutor_requests')
        .delete()
        .eq('user_id', userId)
        .eq('status', 'pending')
        .select('id');
    if (error) dbFail(error);
    if (!data?.length) notFound('No pending request');

    return { ok: true };
});
