// Подсчёт прогресса по домашкам в JS: одна выборка попыток на список
// заданий вместо вызова assignment_progress() на каждое.
// Правило то же, что в SQL: засчитывается ПОСЛЕДНЯЯ попытка ученика по
// каждому заданию, и только по заданиям, которые входят в домашку.

import { dbFail, type UserClient } from './api';

export type AssignmentTaskRow = { assignment_id: number; task_id: number };
export type AttemptRow = {
    assignment_id: number | null;
    user_id: string;
    task_id: number;
    correct: boolean;
    answered_at: string;
};
export type StudentProgress = {
    total: number;
    done: number;
    correct: number;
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
            correct: 0,
            last_activity: null,
        };
        p.done++;
        if (a.correct) p.correct++;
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
        .select('assignment_id, user_id, task_id, correct, answered_at')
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
