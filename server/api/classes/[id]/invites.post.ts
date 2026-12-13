// POST /api/classes/:id/invites  { days? = 7 }
// Создать одноразовое приглашение. Токен генерирует SQL-функция,
// в базе хранится только его sha256 — поэтому токен отдаётся один раз,
// и ссылку /join/<token> нужно скопировать сразу.

const DEFAULT_DAYS = 7;
const MAX_DAYS = 30;

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const classId = parseId(getRouterParam(event, 'id'));
    const body = await readBody<{ days?: unknown }>(event).catch(() => null);

    const days = body?.days == null ? DEFAULT_DAYS : Number(body.days);
    if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS)
        throw createError({
            statusCode: 400,
            statusMessage: `days must be 1..${MAX_DAYS}`,
        });

    const { data: token, error } = await client.rpc('create_class_invite', {
        p_class_id: classId,
        p_ttl: `${days} days`,
    });
    if (error) dbFail(error);

    return {
        token,
        expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
    };
});
