// Подсчёт прогресса по домашкам в JS: одна выборка попыток на список
// заданий вместо вызова assignment_progress() на каждое.
// Правило то же, что в SQL: засчитывается ПОСЛЕДНЯЯ попытка ученика по
// каждому заданию, и только по заданиям, которые входят в домашку.

import { serverSupabaseServiceRole } from '#supabase/server';
import type { H3Event } from 'h3';
import type { Database, Json } from '../../app/types/database.types';
import { isExam, type ExamValue } from '#shared/utils/exams';
import { attemptPoints, type TaskResult } from '#shared/utils/homework';
import {
    WRITING_TASK_TYPE,
    writingPromptFromTask,
    writingPromptText,
    type WritingReview,
} from '#shared/utils/writing';
import { dbFail, type UserClient } from './api';

export type AssignmentTaskRow = { assignment_id: number; task_id: number };
export type AttemptRow = {
    assignment_id: number | null;
    user_id: string;
    task_id: number;
    correct: boolean | null; // null — writing: текст с разбором, не верно/неверно
    score: number | null; // баллы — только у complete_words
    max_score: number | null;
    answered_at: string;
};
export type StudentProgress = {
    total: number;
    done: number;
    graded: number; // сколько баллов можно было набрать в done, процент — от них
    correct: number; // сколько набрано (attemptPoints)
    last_activity: string | null;
};

// assignment_id -> user_id -> прогресс
export function progressByAssignment(
    tasks: AssignmentTaskRow[],
    attempts: AttemptRow[],
) {
    const taskSets = new Map<number, Set<number>>();
    for (const t of tasks) {
        let set = taskSets.get(t.assignment_id);
        if (!set) taskSets.set(t.assignment_id, (set = new Set()));
        set.add(t.task_id);
    }

    // последняя попытка по (assignment, user, task)
    const latest = new Map<string, AttemptRow>();
    for (const a of attempts) {
        if (a.assignment_id == null) continue;
        if (!taskSets.get(a.assignment_id)?.has(a.task_id)) continue;
        const key = `${a.assignment_id}|${a.user_id}|${a.task_id}`;
        const prev = latest.get(key);
        if (!prev || prev.answered_at < a.answered_at) latest.set(key, a);
    }

    const result = new Map<number, Map<string, StudentProgress>>();
    for (const a of latest.values()) {
        const aid = a.assignment_id!;
        let byUser = result.get(aid);
        if (!byUser) result.set(aid, (byUser = new Map()));
        const p = byUser.get(a.user_id) ?? {
            total: taskSets.get(aid)?.size ?? 0,
            done: 0,
            graded: 0,
            correct: 0,
            last_activity: null,
        };
        p.done++;
        const points = attemptPoints(a);
        p.graded += points.max;
        p.correct += points.score;
        if (!p.last_activity || p.last_activity < a.answered_at)
            p.last_activity = a.answered_at;
        byUser.set(a.user_id, p);
    }

    const totalOf = (assignmentId: number) =>
        taskSets.get(assignmentId)?.size ?? 0;
    const get = (assignmentId: number, userId: string): StudentProgress =>
        result.get(assignmentId)?.get(userId) ?? {
            total: totalOf(assignmentId),
            done: 0,
            graded: 0,
            correct: 0,
            last_activity: null,
        };

    return { get, totalOf };
}

// Задания домашек + попытки по ним одним махом (RLS решает, чьи попытки
// видны: ученику — свои, викладачу — его учеников).
export async function loadProgressData(
    client: UserClient,
    assignmentIds: number[],
    userId?: string,
) {
    if (!assignmentIds.length)
        return progressByAssignment([], []);

    let attemptsQuery = client
        .from('task_attempts')
        .select('assignment_id, user_id, task_id, correct, score, max_score, answered_at')
        .in('assignment_id', assignmentIds);
    if (userId) attemptsQuery = attemptsQuery.eq('user_id', userId);

    const [tasksRes, attemptsRes] = await Promise.all([
        client
            .from('assignment_tasks')
            .select('assignment_id, task_id')
            .in('assignment_id', assignmentIds),
        attemptsQuery,
    ]);
    if (tasksRes.error) dbFail(tasksRes.error);
    if (attemptsRes.error) dbFail(attemptsRes.error);

    return progressByAssignment(tasksRes.data ?? [], attemptsRes.data ?? []);
}

// Попытки одного ученика по домашке -> результат по каждому заданию. Чьи
// попытки видны, решает RLS: ученику — свои, викладачу — его учеников.
export async function loadTaskResults(
    client: UserClient,
    assignmentId: number,
    studentId: string,
): Promise<Record<number, TaskResult>> {
    const { data, error } = await client
        .from('task_attempts')
        .select('task_id, correct, score, max_score, answered_at, answer, review')
        .eq('assignment_id', assignmentId)
        .eq('user_id', studentId)
        .order('answered_at', { ascending: false });
    if (error) dbFail(error);

    const results: Record<number, TaskResult> = {};
    for (const a of data) {
        // Отсортировано по убыванию: первая встреченная попытка — последняя.
        const r = (results[a.task_id] ??= {
            attempts: 0,
            last_correct: a.correct,
            last_points: attemptPoints(a),
            last_at: a.answered_at,
            submissions: [],
        });
        r.attempts++;
        if (a.answer !== null && a.review !== null)
            r.submissions.push({
                answer: a.answer,
                review: a.review as unknown as WritingReview,
                answered_at: a.answered_at,
            });
    }
    return results;
}

// Задание writing в домашке текущего ученика. Экзамен, тип и тема — из БД, а
// не из запроса: разбор увидит викладач.
export type HomeworkWriting = {
    assignmentId: number;
    taskId: number;
    exam: ExamValue;
    task: string | null;
    topic: string;
    firstTry: boolean;
};

export async function loadHomeworkWriting(
    client: UserClient,
    userId: string,
    assignmentId: number,
    taskId: number,
): Promise<HomeworkWriting> {
    const [allowedRes, taskRes, triesRes] = await Promise.all([
        client.rpc('can_do_assignment_task', {
            p_assignment_id: assignmentId,
            p_task_id: taskId,
        }),
        client
            .from('tasks')
            .select('id, exam, task_text, content')
            .eq('id', taskId)
            .eq('type', WRITING_TASK_TYPE)
            .maybeSingle(),
        // answer — заодно проверка, что миграция с этой колонкой применена:
        // иначе текст проверили бы, но не сохранили.
        client
            .from('task_attempts')
            .select('id, answer')
            .eq('assignment_id', assignmentId)
            .eq('task_id', taskId)
            .eq('user_id', userId)
            .limit(1),
    ]);
    if (allowedRes.error) dbFail(allowedRes.error);
    if (taskRes.error) dbFail(taskRes.error);
    if (triesRes.error) dbFail(triesRes.error);

    const row = taskRes.data;
    const prompt = row && writingPromptFromTask(row);
    if (!allowedRes.data || !row || !prompt || !isExam(row.exam))
        throw createError({
            statusCode: 403,
            statusMessage: 'This task is not part of your assignment',
        });
    return {
        assignmentId,
        taskId,
        exam: row.exam,
        task: (row.content as { task?: string } | null)?.task ?? null,
        topic: writingPromptText(prompt),
        firstTry: !triesRes.data.length,
    };
}

// Текст с разбором пишет только сервер (см. 20261216010000_writing_homework).
// Право ученика на задание уже проверил loadHomeworkWriting.
export async function saveHomeworkWriting(
    event: H3Event,
    userId: string,
    homework: HomeworkWriting,
    answer: string,
    review: WritingReview,
) {
    const { error } = await serverSupabaseServiceRole<Database>(event)
        .from('task_attempts')
        .insert({
            user_id: userId,
            task_id: homework.taskId,
            assignment_id: homework.assignmentId,
            answer,
            review: review as unknown as Json,
        });
    if (error) dbFail(error);
}
