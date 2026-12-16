// GET /api/classes/:id/tasks?skill=reading
// Банк заданий для конструктора домашки: только задания экзамена класса.
// Материал отдаётся кратко (название и тип) — для группировки в списке.
// task — тип текста у тем writing ('email', 'essay'), у вопросов null.

const SKILLS = ['reading', 'listening', 'writing', 'speaking'];

export default defineEventHandler(async event => {
    const { client } = await userClient(event);
    const classId = parseId(getRouterParam(event, 'id'));
    const skill = getQuery(event).skill;

    const { data: cls, error: clsError } = await client
        .from('classes')
        .select('exam')
        .eq('id', classId)
        .maybeSingle();
    if (clsError) dbFail(clsError);
    if (!cls) notFound('Class not found');

    let query = client
        .from('tasks')
        .select(
            'id, task_text, type, skill, material_id, task:content->>task, materials(id, title, kind)',
        )
        .eq('exam', cls.exam)
        .order('material_id', { ascending: true, nullsFirst: false })
        .order('id')
        .limit(1000);
    if (typeof skill === 'string' && skill) {
        if (!SKILLS.includes(skill))
            throw createError({ statusCode: 400, statusMessage: 'invalid skill' });
        query = query.eq('skill', skill);
    }

    const { data, error } = await query;
    if (error) dbFail(error);
    return data ?? [];
});
