// GET /api/invites/:token
// Предпросмотр приглашения перед вступлением: класс, викладач и статус
// (valid / used / expired / own_class / already_member).

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const token = parseInviteToken(getRouterParam(event, 'token'));

    const { data, error } = await client.rpc('invite_preview', { p_token: token });
    if (error) dbFail(error);
    const invite = data?.[0];
    if (!invite) notFound('Invite link is invalid');
    return invite;
});
