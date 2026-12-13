// Общие хелперы для изучения слов: SM-2, валидация, авторизация.
// Файлы в server/utils автоимпортируются во все серверные роуты.

import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server';
import type { H3Event } from 'h3';
import type { Database } from '../../app/types/database.types';
import { EXAMS } from '#shared/utils/exams';

export const WORD_EXAMS: readonly string[] = EXAMS;

// Хранилище слов на повторение (SM-2), создано через дашборд Supabase.
export const SM2_TABLE = 'SM_2_words' as const;

// Клиент от имени пользователя + его id. user_id в SM-2 таблице
// фильтруем явно, не полагаясь только на RLS.
export async function wordsClient(event: H3Event) {
    const user = await serverSupabaseUser(event).catch(() => null);
    const userId = user?.id ?? (user as { sub?: string } | null)?.sub;
    if (!userId)
        throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });
    const client = await serverSupabaseClient<Database>(event);
    return { client, userId };
}

export function parseExam(value: unknown): string {
    const exam = String(value ?? '');
    if (!WORD_EXAMS.includes(exam))
        throw createError({ statusCode: 400, statusMessage: 'invalid exam' });
    return exam;
}

// Пустая строка / отсутствие = любая тема.
export function parseTopic(value: unknown): string | null {
    const topic = typeof value === 'string' ? value.trim() : '';
    return topic || null;
}

export function shuffle<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
}

// ---------------- SM-2 ----------------
// Классический SuperMemo-2. Оценка q: 0..5, q < 3 — "не вспомнил".
// Тест даёт бинарный результат, поэтому: верно -> 4, неверно -> 1.

export type Sm2State = {
    ease_factor: number;
    interval_days: number;
    repetitions: number;
    lapses: number;
};

export const SM2_INITIAL: Sm2State = {
    ease_factor: 2.5,
    interval_days: 0,
    repetitions: 0,
    lapses: 0,
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Колонки в таблице nullable — пустые значения заменяем стартовыми.
export function sm2State(row: Partial<Record<keyof Sm2State, number | null>> | null): Sm2State {
    return {
        ease_factor: Number(row?.ease_factor ?? SM2_INITIAL.ease_factor),
        interval_days: Number(row?.interval_days ?? SM2_INITIAL.interval_days),
        repetitions: Number(row?.repetitions ?? SM2_INITIAL.repetitions),
        lapses: Number(row?.lapses ?? SM2_INITIAL.lapses),
    };
}

export function sm2(
    prev: Sm2State,
    quality: number,
    now = new Date(),
): Sm2State & { due_at: string } {
    const q = Math.max(0, Math.min(5, Math.round(quality)));
    let { repetitions, interval_days, lapses } = prev;

    if (q < 3) {
        // Не вспомнил — повторение с начала, завтра.
        repetitions = 0;
        interval_days = 1;
        lapses += 1;
    } else {
        if (repetitions === 0) interval_days = 1;
        else if (repetitions === 1) interval_days = 6;
        else interval_days = Math.round(interval_days * prev.ease_factor);
        repetitions += 1;
    }

    const ease_factor = Math.max(
        1.3,
        prev.ease_factor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)),
    );

    return {
        ease_factor: Math.round(ease_factor * 100) / 100,
        interval_days,
        repetitions,
        lapses,
        due_at: new Date(now.getTime() + interval_days * DAY_MS).toISOString(),
    };
}

export const QUALITY_CORRECT = 4;
export const QUALITY_WRONG = 1;
