// Единый список экзаменов для клиента и сервера. Держим в синхроне
// с LANGUAGES в app/stores/exam.ts и check-ограничениями в БД
// (tasks.exam, classes.exam).
export const EXAMS = ['toefl', 'ielts', 'testdaf'] as const;
export type ExamValue = (typeof EXAMS)[number];

export const EXAM_LABELS: Record<ExamValue, string> = {
    toefl: 'TOEFL',
    ielts: 'IELTS',
    testdaf: 'TestDaF',
};

export function isExam(value: unknown): value is ExamValue {
    return typeof value === 'string' && (EXAMS as readonly string[]).includes(value);
}
