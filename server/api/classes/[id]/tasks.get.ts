// GET /api/classes/:id/tasks?skill=reading
// Банк заданий для конструктора домашки: только задания экзамена класса.
// Материал отдаётся кратко (название и тип) — для группировки в списке.
// Темы writing (type = 'writing') не отдаём: домашка решается квиз-плеером,
// а он умеет только вопросы с вариантами и пропусками.

import { WRITING_TASK_TYPE } from '#shared/utils/writing';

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
        .select('id, task_text, type, skill, material_id, materials(id, title, kind)')
        .eq('exam', cls.exam)
        .neq('type', WRITING_TASK_TYPE)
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
