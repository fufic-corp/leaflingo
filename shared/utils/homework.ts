import type { WritingReview } from './writing';

// Сданный в домашке текст с разбором.
export type WritingSubmission = {
    answer: string;
    review: WritingReview;
    answered_at: string;
};

// Результат ученика по заданию домашки: последняя попытка, их число и
// (у writing) сданные тексты, новые первыми.
export type TaskResult = {
    attempts: number;
    last_correct: boolean | null; // null — writing: верно/неверно не ставится
    last_at: string;
    submissions: WritingSubmission[];
};
