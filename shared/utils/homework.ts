import type { WritingReview } from './writing';

// Сданный в домашке текст с разбором.
export type WritingSubmission = {
    answer: string;
    review: WritingReview;
    answered_at: string;
};

// Баллы попытки: обычный вопрос — 1, текст с пропущенными буквами
// (complete_words) — по баллу за слово, writing баллов не даёт (max = 0).
export type AttemptPoints = { score: number; max: number };

export function attemptPoints(a: {
    correct: boolean | null;
    score: number | null;
    max_score: number | null;
}): AttemptPoints {
    if (a.correct === null) return { score: 0, max: 0 };
    if (a.max_score !== null) return { score: a.score ?? 0, max: a.max_score };
    return { score: a.correct ? 1 : 0, max: 1 };
}

// Результат ученика по заданию домашки: последняя попытка, их число и
// (у writing) сданные тексты, новые первыми.
export type TaskResult = {
    attempts: number;
    last_correct: boolean | null; // null — writing: верно/неверно не ставится
    last_points: AttemptPoints;
    last_at: string;
    submissions: WritingSubmission[];
};
