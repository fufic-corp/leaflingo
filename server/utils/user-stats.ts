// Заполнение user_stats: примерный уровень и число пройденных заданий.
//  - reading / listening выводятся из task_attempts и каждый раз
//    пересчитываются целиком, поэтому пропущенное обновление исправит
//    следующее (в том числе открытие /analytics);
//  - writing нигде больше не хранится: обновляется сразу после проверки
//    текста (POST /api/gpt/rec).
// Писать в user_stats может только сервер (service_role): политик на
// запись у таблицы нет.

import { serverSupabaseServiceRole } from '#supabase/server';
import type { H3Event } from 'h3';
import type { Database } from '../../app/types/database.types';
import type { ExamValue } from '#shared/utils/exams';
import { attemptPoints, type AttemptPoints } from '#shared/utils/homework';
import {
    CEFR_LEVELS,
    LEVEL_WINDOW,
    MIN_TASKS_FOR_LEVEL,
    type CefrLevel,
    type UserStats,
} from '#shared/utils/stats';
import { dbFail, type UserClient } from './api';

const STATS_COLUMNS =
    'reading_level, reading_completed, listening_level, listening_completed, writing_level, writing_completed, speaking_level, speaking_completed';

const EMPTY_STATS: UserStats = {
    reading_level: null,
    reading_completed: 0,
    listening_level: null,
    listening_completed: 0,
    writing_level: null,
    writing_completed: 0,
    speaking_level: null,
    speaking_completed: 0,
};

// Доля верных ответов -> CEFR. Пороги — по таблице IELTS (из 40 вопросов:
// 37 ≈ band 8.5 = C2, 30 ≈ 7 = C1, 20 ≈ 5.5 = B2, 10 ≈ 4 = B1), для
// остальных экзаменов — то же приближение.
const ACCURACY_LEVELS: [number, CefrLevel][] = [
    [0.92, 'C2'],
    [0.75, 'C1'],
    [0.5, 'B2'],
    [0.25, 'B1'],
    [0, 'A2'],
];

export function levelFromAccuracy(exam: ExamValue, accuracy: number): CefrLevel {
    const level = ACCURACY_LEVELS.find(([min]) => accuracy >= min)![1];
    // TestDaF проверяет B2–C1: C2 его задания показать не могут.
    return exam === 'testdaf' && level === 'C2' ? 'C1' : level;
}

// Уровень writing сдвигается не больше чем на ступень за текст: одна
// случайная оценка не перечёркивает предыдущие.
export function stepLevel(prev: CefrLevel | null, next: CefrLevel): CefrLevel {
    if (!prev) return next;
    const from = CEFR_LEVELS.indexOf(prev);
    const diff = CEFR_LEVELS.indexOf(next) - from;
    return CEFR_LEVELS[from + Math.sign(diff)]!;
}

type QuizSkill = 'reading' | 'listening';
type QuizStats = Pick<
    UserStats,
    'reading_level' | 'reading_completed' | 'listening_level' | 'listening_completed'
>;

const PAGE = 1000; // лимит строк PostgREST на запрос

async function computeQuizStats(
    client: UserClient,
    userId: string,
    exam: ExamValue,
): Promise<QuizStats> {
    // Первая попытка по каждому заданию, в порядке времени. Повторные не
    // берём: после Check правильный ответ уже виден, и уровень завышался бы.
    const firstTries = new Map<number, { skill: string; points: AttemptPoints }>();
    for (let from = 0; ; from += PAGE) {
        // user_id — явно: викладачу RLS показывает и попытки его учеников.
        const { data, error } = await client
            .from('task_attempts')
            .select('task_id, correct, score, max_score, tasks!inner(skill)')
            .eq('user_id', userId)
            .eq('tasks.exam', exam)
            .in('tasks.skill', ['reading', 'listening'])
            .order('answered_at')
            .order('id')
            .range(from, from + PAGE - 1);
        if (error) dbFail(error);
        for (const a of data)
            if (!firstTries.has(a.task_id))
                firstTries.set(a.task_id, {
                    skill: a.tasks.skill,
                    points: attemptPoints(a),
                });
        if (data.length < PAGE) break;
    }

    const summary = (skill: QuizSkill) => {
        const tries = [...firstTries.values()].filter(t => t.skill === skill);
        const recent = tries.slice(-LEVEL_WINDOW);
        const sum = (key: keyof AttemptPoints) =>
            recent.reduce((n, t) => n + t.points[key], 0);
        return {
            completed: tries.length,
            level:
                recent.length >= MIN_TASKS_FOR_LEVEL
                    ? levelFromAccuracy(exam, sum('score') / sum('max'))
                    : null,
        };
    };
    const reading = summary('reading');
    const listening = summary('listening');
    return {
        reading_level: reading.level,
        reading_completed: reading.completed,
        listening_level: listening.level,
        listening_completed: listening.completed,
    };
}

// Пересчитать reading / listening и вернуть всю сводку по экзамену.
// Если ничего не изменилось, в БД не пишем.
export async function refreshQuizStats(
    event: H3Event,
    client: UserClient,
    userId: string,
    exam: ExamValue,
): Promise<UserStats> {
    const [quiz, { data, error }] = await Promise.all([
        computeQuizStats(client, userId, exam),
        client
            .from('user_stats')
            .select(STATS_COLUMNS)
            .eq('user_id', userId)
            .eq('exam', exam)
            .maybeSingle(),
    ]);
    if (error) dbFail(error);

    const saved = (data as UserStats | null) ?? EMPTY_STATS;
    const keys = Object.keys(quiz) as (keyof QuizStats)[];
    if (keys.every(k => quiz[k] === saved[k])) return saved;

    // Колонки writing / speaking в запросе не указаны — upsert их не трогает.
    const { error: saveError } = await serverSupabaseServiceRole<Database>(event)
        .from('user_stats')
        .upsert(
            { user_id: userId, exam, ...quiz, updated_at: new Date().toISOString() },
            { onConflict: 'user_id,exam' },
        );
    if (saveError) dbFail(saveError);
    return { ...saved, ...quiz };
}

// Проверенный текст: +1 к счётчику и сдвиг уровня (level = null — модель не
// дала оценку, меняется только счётчик).
export async function addWritingResult(
    event: H3Event,
    userId: string,
    exam: ExamValue,
    level: CefrLevel | null,
) {
    const db = serverSupabaseServiceRole<Database>(event);
    const { error: rowError } = await db
        .from('user_stats')
        .upsert(
            { user_id: userId, exam },
            { onConflict: 'user_id,exam', ignoreDuplicates: true },
        );
    if (rowError) dbFail(rowError);

    // Обновляем, только если счётчик не изменился с момента чтения: две
    // одновременные проверки не потеряют друг друга.
    for (let attempt = 0; attempt < 3; attempt++) {
        const { data: row, error } = await db
            .from('user_stats')
            .select('writing_level, writing_completed')
            .eq('user_id', userId)
            .eq('exam', exam)
            .single();
        if (error) dbFail(error);

        const prev = row.writing_level as CefrLevel | null;
        const { data: updated, error: updateError } = await db
            .from('user_stats')
            .update({
                writing_level: level ? stepLevel(prev, level) : prev,
                writing_completed: row.writing_completed + 1,
                updated_at: new Date().toISOString(),
            })
            .eq('user_id', userId)
            .eq('exam', exam)
            .eq('writing_completed', row.writing_completed)
            .select('user_id');
        if (updateError) dbFail(updateError);
        if (updated.length) return;
    }
    throw new Error('user_stats: writing result was not saved, row is busy');
}

// Статистика вторична: её сбой не должен ломать ответ или проверку текста.
export async function quietly(job: Promise<unknown>) {
    try {
        await job;
    } catch (err) {
        console.error('user_stats update failed:', err);
    }
}
