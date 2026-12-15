// POST /api/admin/writing-prompts/import
// Темы для writing: массово из JSON-файла или по одной из ручной формы
// админки — та шлёт сюда же JSON в теле. Только админ.
// Темы — задания в общей таблице tasks: skill и type = 'writing',
// task_text — текст задания, content — { task, points?, posts?, sample }
// (WritingTaskContent в shared/utils/writing.ts).
//
// Тело запроса — как у импорта слов:
//  - multipart/form-data: поле file — JSON-файл; поля exam и task —
//    значения по умолчанию (необязательно);
//  - application/json: содержимое файла прямо в теле, умолчания —
//    ?exam=&task=.
//
// Файл — массив тем или объект { exam?, task?, prompts: [...] }:
//   {
//     "exam": "toefl",
//     "task": "email",
//     "prompts": [
//       {
//         "text": "Your professor ... Write an email to Dr. Lee.",
//         "points": ["Explain ...", "Ask ...", "Suggest ..."],
//         "sample": "Dear Dr. Lee, ..."
//       }
//     ]
//   }
// Поля темы:
//   task   — тип текста экзамена из shared/utils/writing.ts: toefl —
//            email / academic_discussion, ielts — essay, testdaf —
//            argumentation. Если у экзамена тип один, можно не указывать.
//   text   — само задание (обязательно);
//   points — только для email: что упомянуть в письме, 1–6 строк (обязательно);
//   posts  — только для academic_discussion: ответы других студентов,
//            [{ "author", "text" }], 1–4 (обязательно);
//   sample — эталонный ответ, его видно после проверки текста (обязательно).
// exam и task темы важнее общих из файла, общие из файла — значений из
// формы / query.
//
// Всё или ничего, как у слов: при ошибках 400 и data.errors. Темы, которые
// уже есть — встроенные или в базе (тот же экзамен, тип и текст без учёта
// регистра), — и повторы в файле пропускаются (skipped).
// ?dry_run=1 — только проверка, без записи.
//
// Ответ: { dry_run, inserted, counts: { "toefl/email": 2 },
//          skipped: [{ item, label, reason }], ignored_fields }
// item — номер темы в файле, с 1; label — начало текста задания.

import { EXAMS, type ExamValue } from '#shared/utils/exams';
import {
    WRITING_TASK_TYPE,
    writingTypes,
    type WritingTaskContent,
    type WritingTaskType,
} from '#shared/utils/writing';

const MAX_PROMPTS = 500;
const LIMITS = { text: 2000, sample: 10000, point: 300, author: 50, post: 1500 };
const POINTS_RANGE = { min: 1, max: 6 };
const POSTS_RANGE = { min: 1, max: 4 };
const PROMPT_FIELDS = new Set(['exam', 'task', 'text', 'points', 'posts', 'sample']);
const EXAM_LIST = EXAMS.join(', ');
const MIGRATION = '20261214000000_writing_tasks.sql';

type Post = { author: string; text: string };
type PromptRow = {
    exam: ExamValue;
    task: string;
    text: string;
    points: string[] | null;
    posts: Post[] | null;
    sample: string;
};

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    await requireAdmin(client, userId);

    const { payload, fields } = await readImportPayload(event);

    let items: unknown[];
    let fileExam: unknown = null;
    let fileTask: unknown = null;
    if (Array.isArray(payload)) {
        items = payload;
    } else if (isJsonObject(payload) && Array.isArray(payload.prompts)) {
        items = payload.prompts;
        fileExam = payload.exam;
        fileTask = payload.task;
    } else {
        importFail('Expected an array of topics or an object with a "prompts" array');
    }
    if (!items.length) importFail('The file has no topics');
    if (items.length > MAX_PROMPTS)
        importFail(`Too many topics: ${items.length} (max ${MAX_PROMPTS} per file)`);

    // Общие значения: ошибка в экзамене — ошибка всего файла. Общий тип
    // проверяется уже для экзамена каждой темы.
    const fileExamValue = importExam(fileExam);
    if (fileExamValue === false)
        importFail(`Invalid "exam" in the file (use ${EXAM_LIST})`);
    const formExamValue = importExam(fields.exam);
    if (formExamValue === false) importFail(`Invalid exam (use ${EXAM_LIST})`);
    const baseExam = fileExamValue ?? formExamValue;
    const baseTask = taskField(fileTask) ?? taskField(fields.task);

    // --- проверка тем: собираем все ошибки, а не только первую ---
    const errors: ImportError[] = [];
    const rows: (PromptRow & { item: number })[] = [];
    const ignored = new Set<string>();

    items.forEach((raw, i) => {
        const item = i + 1;
        if (!isJsonObject(raw)) {
            errors.push({ item, message: 'must be an object like { "text": "..." }' });
            return;
        }
        for (const key of Object.keys(raw))
            if (!PROMPT_FIELDS.has(key)) ignored.add(key);

        const problems: string[] = [];

        const text = importRequiredText(raw.text, 'text', LIMITS.text, problems);
        const label = text ? shorten(text) : undefined;

        // Неверный свой экзамен не заменяем общим: иначе тип проверится
        // для чужого экзамена и в списке будут лишние ошибки.
        const ownExam = importExam(raw.exam);
        if (ownExam === false)
            problems.push(`invalid exam "${String(raw.exam)}" (use ${EXAM_LIST})`);
        const exam = ownExam === false ? null : (ownExam ?? baseExam);
        if (ownExam !== false && !exam)
            problems.push(
                'exam is not set: add "exam" to the topic or to the file, or choose it in the form',
            );

        // Тип текста: свой, общий из файла / формы или единственный у экзамена.
        let type: WritingTaskType | undefined;
        if (exam) {
            const types = writingTypes(exam);
            const key =
                taskField(raw.task) ??
                baseTask ??
                (types.length === 1 ? types[0]!.key : null);
            type = key ? types.find(t => t.key === key) : undefined;
            if (!key)
                problems.push(
                    `task is not set: use ${types.map(t => `"${t.key}"`).join(' or ')}`,
                );
            else if (!type)
                problems.push(
                    `unknown task "${key}" for ${exam} (use ${types.map(t => t.key).join(', ')})`,
                );
        }

        const points = parsePoints(raw.points, type, problems);
        const posts = parsePosts(raw.posts, type, problems);
        const sample = importRequiredText(
            raw.sample,
            'sample',
            LIMITS.sample,
            problems,
            null,
            'sample (model answer) is required',
        );

        for (const message of problems) errors.push({ item, label, message });
        if (!problems.length && exam && type && text && sample)
            rows.push({ item, exam, task: type.key, text, points, posts, sample });
    });

    if (errors.length) throwImportErrors(errors);

    // --- дубли: встроенные темы, темы в базе, повторы в файле ---
    const exams = [...new Set(rows.map(r => r.exam))];
    const known = await existingPrompts(client, exams);
    for (const exam of exams)
        for (const t of writingTypes(exam))
            for (const p of t.prompts) known.add(promptKey(exam, t.key, p.text));

    const seen = new Set<string>();
    const skipped: ImportSkipped[] = [];
    const toInsert: PromptRow[] = [];
    for (const { item, ...row } of rows) {
        const key = promptKey(row.exam, row.task, row.text);
        const label = shorten(row.text);
        if (known.has(key)) skipped.push({ item, label, reason: 'exists' });
        else if (seen.has(key)) skipped.push({ item, label, reason: 'duplicate' });
        else {
            seen.add(key);
            toInsert.push(row);
        }
    }

    // Одним запросом: вставка атомарна — либо все темы, либо ни одной.
    const dryRun = getQuery(event).dry_run === '1';
    if (toInsert.length && !dryRun) {
        const { error } = await client.from('tasks').insert(
            toInsert.map(r => {
                const content: WritingTaskContent = {
                    task: r.task,
                    ...(r.points ? { points: r.points } : {}),
                    ...(r.posts ? { posts: r.posts } : {}),
                    sample: r.sample,
                };
                return {
                    exam: r.exam,
                    skill: 'writing',
                    type: WRITING_TASK_TYPE,
                    task_text: r.text,
                    material_id: null,
                    content,
                };
            }),
        );
        if (error) promptsDbFail(error);
    }

    const counts: Record<string, number> = {};
    for (const r of toInsert) {
        const k = `${r.exam}/${r.task}`;
        counts[k] = (counts[k] ?? 0) + 1;
    }

    return {
        dry_run: dryRun,
        inserted: toInsert.length,
        counts,
        skipped,
        ignored_fields: [...ignored],
    };
});

// Ключ типа текста: регистр и пробелы по краям не важны.
function taskField(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    return String(value).trim().toLowerCase() || null;
}

// points — только у типа с пунктами письма (extra: 'points'), там обязательны.
function parsePoints(
    value: unknown,
    type: WritingTaskType | undefined,
    problems: string[],
): string[] | null {
    const needed = type?.extra === 'points';
    if (value === undefined || value === null) {
        if (needed)
            problems.push(
                `points are required for "${type!.label}": ${POINTS_RANGE.min}–${POINTS_RANGE.max} things the email must cover`,
            );
        return null;
    }
    if (type && !needed) {
        problems.push(`points are not used for "${type.label}" topics`);
        return null;
    }
    if (!Array.isArray(value)) {
        problems.push('points must be an array of strings');
        return null;
    }
    const out: string[] = [];
    value.forEach((p, i) => {
        const s = importText(p, `points[${i + 1}]`, LIMITS.point, problems);
        if (s) out.push(s);
    });
    if (needed && (out.length < POINTS_RANGE.min || out.length > POINTS_RANGE.max))
        problems.push(
            `points: ${POINTS_RANGE.min} to ${POINTS_RANGE.max} non-empty items (got ${out.length})`,
        );
    return out.length ? out : null;
}

// posts — только у типа с ответами студентов (extra: 'posts'), там обязательны.
function parsePosts(
    value: unknown,
    type: WritingTaskType | undefined,
    problems: string[],
): Post[] | null {
    const needed = type?.extra === 'posts';
    if (value === undefined || value === null) {
        if (needed)
            problems.push(
                `posts are required for "${type!.label}": ${POSTS_RANGE.min}–${POSTS_RANGE.max} classmates' answers like { "author": "...", "text": "..." }`,
            );
        return null;
    }
    if (type && !needed) {
        problems.push(`posts are not used for "${type.label}" topics`);
        return null;
    }
    if (!Array.isArray(value)) {
        problems.push('posts must be an array like [{ "author": "...", "text": "..." }]');
        return null;
    }
    const out: Post[] = [];
    value.forEach((p, i) => {
        const n = i + 1;
        if (!isJsonObject(p)) {
            problems.push(`posts[${n}] must be an object like { "author": "...", "text": "..." }`);
            return;
        }
        const author = importRequiredText(p.author, `posts[${n}].author`, LIMITS.author, problems);
        const text = importRequiredText(p.text, `posts[${n}].text`, LIMITS.post, problems);
        if (author && text) out.push({ author, text });
    });
    if (needed && (value.length < POSTS_RANGE.min || value.length > POSTS_RANGE.max))
        problems.push(
            `posts: ${POSTS_RANGE.min} to ${POSTS_RANGE.max} items (got ${value.length})`,
        );
    return out.length ? out : null;
}

// Темы этих экзаменов, уже лежащие в tasks. Постранично: PostgREST отдаёт
// за запрос не больше max_rows строк (по умолчанию 1000).
async function existingPrompts(client: UserClient, exams: ExamValue[]) {
    const keys = new Set<string>();
    if (!exams.length) return keys;
    const PAGE = 1000;
    for (let from = 0; ; ) {
        const { data, error } = await client
            .from('tasks')
            .select('exam, task_text, task:content->>task')
            .eq('type', WRITING_TASK_TYPE)
            .in('exam', exams)
            .order('id')
            .range(from, from + PAGE - 1);
        if (error) promptsDbFail(error);
        if (!data?.length) break;
        for (const r of data)
            if (r.task && r.task_text)
                keys.add(promptKey(r.exam, r.task, r.task_text));
        from += data.length;
    }
    return keys;
}

// Ключ дубля: экзамен + тип + текст без учёта регистра и лишних пробелов.
function promptKey(exam: string, task: string, text: string): string {
    return `${exam}:${task}:${importKeyPart(text)}`;
}

// Начало текста задания — чтобы узнать тему в списке ошибок и пропусков.
function shorten(text: string, max = 60): string {
    const s = text.replace(/\s+/g, ' ');
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

// До пуша миграции tasks не принимает type = 'writing' (нарушение
// tasks_type_check) — говорим об этом прямо, а не «Database error».
function promptsDbFail(error: { message: string; code?: string }): never {
    if (error.code === '23514' && error.message.includes('tasks_type_check'))
        throw createError({
            statusCode: 503,
            statusMessage: `Writing topics need migration ${MIGRATION}: push it to the database`,
        });
    dbFail(error);
}
