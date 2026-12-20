// POST /api/session/progress
// Отмечает кусок сегодняшней сессии пройденным (с результатом для квизов).
// Body: { exam, part, correct?, total?, tasks_done? }. Возвращает обновлённую
// сессию. tasks_done — сколько заданий writing уже проверено: кусок пройден,
// когда проверены все (у TOEFL их три). Баллы в writing дают только реплики из
// частей (TOEFL), их результат остаётся, когда потом проверяют тексты.

import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server';
import { EXAMS } from '#shared/utils/exams';
import { dailyWritingTasks, type DailyWritingTask } from '#shared/utils/writing';
import type { Database, Json } from '../../../app/types/database.types';

const VALID_EXAMS: readonly string[] = EXAMS;
const VALID_PARTS = ['reading', 'listening', 'writing'];

export default defineEventHandler(async event => {
    const user = await serverSupabaseUser(event).catch(() => null);
    if (!user)
        throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });

    const body = await readBody<{
        exam?: string;
        part?: string;
        correct?: number;
        total?: number;
        tasks_done?: number;
    }>(event);
    const exam = String(body?.exam ?? '');
    const part = String(body?.part ?? '');
    if (!VALID_EXAMS.includes(exam) || !VALID_PARTS.includes(part))
        throw createError({
            statusCode: 400,
            statusMessage: 'invalid exam or part',
        });

    const client = await serverSupabaseClient<Database>(event);
    const today = new Date().toISOString().slice(0, 10);

    const { data: row } = await client
        .from('daily_sessions')
        .select('id, parts, progress')
        .eq('exam', exam)
        .eq('session_date', today)
        .maybeSingle();
    if (!row)
        throw createError({
            statusCode: 404,
            statusMessage: 'no session for today',
        });

    const saved = (row.progress ?? {}) as Record<
        string,
        PartProgress | undefined
    >;
    const progress = {
        ...saved,
        [part]: {
            done: true,
            ...(part === 'writing' && Number.isInteger(body?.tasks_done)
                ? writingProgress(row.parts, saved.writing, body.tasks_done!)
                : {}),
            ...(typeof body?.correct === 'number' &&
            typeof body?.total === 'number'
                ? { correct: body.correct, total: body.total }
                : {}),
        },
    };

    const { data: updated, error } = await client
        .from('daily_sessions')
        .update({ progress: progress as Json })
        .eq('id', row.id)
        .select()
        .single();
    if (error)
        throw createError({ statusCode: 500, statusMessage: error.message });
    return updated;
});

type PartProgress = {
    done?: boolean;
    tasks_done?: number;
    correct?: number;
    total?: number;
};

// Пройденный кусок остаётся пройденным, когда его проходят ещё раз.
function writingProgress(
    parts: Json,
    saved: PartProgress | undefined,
    tasksDone: number,
) {
    const part = (
        parts as unknown as ({ key: string; tasks?: DailyWritingTask[] } & DailyWritingTask)[]
    ).find(p => p.key === 'writing');
    const total = dailyWritingTasks(part).length;
    const done = Math.min(total, Math.max(tasksDone, saved?.tasks_done ?? 0));
    return { ...saved, done: !!saved?.done || done >= total, tasks_done: done };
}
