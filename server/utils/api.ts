// Общие хелперы серверных роутов: клиент от имени пользователя,
// разбор параметров и перевод ошибок Postgres / RLS в HTTP.
// Все запросы идут пользовательским клиентом — права проверяет RLS
// (см. миграции 20261213*), сервер лишь валидирует ввод.

import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server';
import type { H3Event } from 'h3';
import type { Database } from '../../app/types/database.types';
import { isExam, type ExamValue } from '#shared/utils/exams';

export async function userClient(event: H3Event) {
    const user = await serverSupabaseUser(event).catch(() => null);
    const userId = user?.id ?? (user as { sub?: string } | null)?.sub;
    if (!userId)
        throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });
    const client = await serverSupabaseClient<Database>(event);
    return { client, userId };
}

export type UserClient = Awaited<ReturnType<typeof userClient>>['client'];

export async function getRole(client: UserClient, userId: string) {
    const { data } = await client
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle();
    return data?.role ?? 'user';
}

export async function requireAdmin(client: UserClient, userId: string) {
    if ((await getRole(client, userId)) !== 'admin')
        throw createError({ statusCode: 403, statusMessage: 'Admins only' });
}

export function parseId(value: unknown, name = 'id'): number {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n <= 0)
        throw createError({ statusCode: 400, statusMessage: `invalid ${name}` });
    return n;
}

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseUuid(value: unknown, name = 'id'): string {
    const s = String(value ?? '');
    if (!UUID_RE.test(s))
        throw createError({ statusCode: 400, statusMessage: `invalid ${name}` });
    return s;
}

// Токен приглашения: 32 байта в hex (create_class_invite).
export function parseInviteToken(value: unknown): string {
    const s = String(value ?? '');
    if (!/^[0-9a-f]{64}$/.test(s))
        throw createError({
            statusCode: 404,
            statusMessage: 'Invite link is invalid',
        });
    return s;
}

export function parseExamValue(value: unknown): ExamValue {
    if (!isExam(value))
        throw createError({ statusCode: 400, statusMessage: 'invalid exam' });
    return value;
}

// Ответ квиза из тела запроса: { task_id, correct } или, у текстов с
// пропущенными буквами, { task_id, score, max_score } — тогда correct = верны
// все слова. Колонки баллов у обычных ответов не упоминаем.
export function parseQuizAttempt(
    body: Record<string, unknown> | null | undefined,
): { task_id: number; correct: boolean; score?: number; max_score?: number } {
    const task_id = parseId(body?.task_id, 'task_id');
    if (body?.max_score == null) {
        if (typeof body?.correct !== 'boolean')
            throw createError({ statusCode: 400, statusMessage: 'invalid correct' });
        return { task_id, correct: body.correct };
    }
    const score = Number(body.score);
    const max_score = Number(body.max_score);
    if (
        !Number.isInteger(score) ||
        !Number.isInteger(max_score) ||
        max_score < 1 ||
        max_score > 100 ||
        score < 0 ||
        score > max_score
    )
        throw createError({ statusCode: 400, statusMessage: 'invalid score' });
    return { task_id, correct: score === max_score, score, max_score };
}

// Строка из тела запроса: обрезаем, пустая -> null (или 400, если обязательна).
export function parseText(
    value: unknown,
    opts: { name: string; max: number; required?: boolean },
): string | null {
    const s = typeof value === 'string' ? value.trim() : '';
    if (!s) {
        if (opts.required)
            throw createError({
                statusCode: 400,
                statusMessage: `${opts.name} is required`,
            });
        return null;
    }
    if (s.length > opts.max)
        throw createError({
            statusCode: 400,
            statusMessage: `${opts.name} is too long (max ${opts.max})`,
        });
    return s;
}

// Исключения из SQL-функций (raise exception '<key>') -> HTTP.
const RAISED: [string, number, string][] = [
    ['invite_invalid', 404, 'Invite link is invalid'],
    ['invite_used_or_expired', 410, 'Invite link was already used or has expired'],
    ['invite_own_class', 400, 'You cannot join your own class'],
    ['not_class_tutor', 403, 'Not your class'],
    ['invalid_ttl', 400, 'Invalid invite lifetime'],
    ['not_authenticated', 401, 'Unauthorized'],
    ['only admin', 403, 'Admins only'],
    ['already reviewed', 409, 'Request not found or already reviewed'],
];

type DbError = { message: string; code?: string };

export function dbFail(error: DbError): never {
    for (const [key, statusCode, statusMessage] of RAISED)
        if (error.message.includes(key))
            throw createError({ statusCode, statusMessage });

    switch (error.code) {
        case '42501': // RLS
            throw createError({ statusCode: 403, statusMessage: 'Forbidden' });
        case '23505':
            throw createError({ statusCode: 409, statusMessage: 'Already exists' });
        case '23503':
            throw createError({
                statusCode: 400,
                statusMessage: 'Related record not found',
            });
        case '23514':
            throw createError({ statusCode: 400, statusMessage: 'Invalid value' });
        case '42703': // нет колонки: код новее схемы
        case 'PGRST204':
            console.error('db error:', error);
            throw createError({
                statusCode: 503,
                statusMessage: 'Database is out of date: apply the latest migrations',
            });
        case 'PGRST116':
            throw createError({ statusCode: 404, statusMessage: 'Not found' });
    }
    console.error('db error:', error);
    throw createError({ statusCode: 500, statusMessage: 'Database error' });
}

export function notFound(what = 'Not found'): never {
    throw createError({ statusCode: 404, statusMessage: what });
}
