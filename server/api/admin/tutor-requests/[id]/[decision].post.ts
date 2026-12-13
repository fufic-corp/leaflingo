// POST /api/admin/tutor-requests/:id/approve  { note? }
// POST /api/admin/tutor-requests/:id/reject   { note? }
// Решение по заявке. Роль меняет SQL-функция approve_tutor_request
// (security definer) — прямой update profiles.role запрещён триггером.

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    await requireAdmin(client, userId);

    const id = parseId(getRouterParam(event, 'id'));
    const decision = getRouterParam(event, 'decision');
    if (decision !== 'approve' && decision !== 'reject') notFound();

    const body = await readBody<{ note?: unknown }>(event).catch(() => null);
    const note = parseText(body?.note, { name: 'note', max: 1000 });

    const { error } =
        decision === 'approve'
            ? await client.rpc('approve_tutor_request', {
                  p_request_id: id,
                  p_note: note,
              })
            : await client.rpc('reject_tutor_request', {
                  p_request_id: id,
                  p_note: note,
              });
    if (error) dbFail(error);

    return { ok: true, status: decision === 'approve' ? 'approved' : 'rejected' };
});
