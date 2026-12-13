// POST /api/invites/:token/accept
// Вступить в класс. accept_class_invite атомарно гасит приглашение,
// поэтому одной ссылкой может воспользоваться только один человек.

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const token = parseInviteToken(getRouterParam(event, 'token'));

    const { data: classId, error } = await client.rpc('accept_class_invite', {
        p_token: token,
    });
    if (error) dbFail(error);
    return { class_id: classId };
});
