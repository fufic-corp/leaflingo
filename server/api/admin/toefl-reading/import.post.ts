// POST /api/admin/toefl-reading/import
// Задания TOEFL Reading из JSON-файла. Только админ.
//
// Тело — как у других импортов: multipart/form-data с файлом в поле file или
// JSON прямо в теле. Файл — массив заданий или объект { "items": [...] }:
//   {
//     "items": [
//       {
//         "type": "complete_words",
//         "title": "Bird Migration",
//         "text": "Many birds travel every year. They mo{ve} south in win{ter}."
//       },
//       {
//         "type": "passage",
//         "title": "Coral Reefs",
//         "text": "First paragraph...\n\nSecond paragraph...",
//         "questions": [
//           {
//             "question": "What is the passage mainly about?",
//             "options": ["...", "...", "...", "..."],
//             "answer": "..."
//           }
//         ]
//       }
//     ]
//   }
// complete_words: пропущенные буквы — в фигурных скобках, 1–20 слов.
// passage: answer — верный вариант слово в слово; массив из нескольких —
// вопрос с несколькими верными ответами.
//
// В базе: complete_words — одна строка tasks (shared/utils/complete-words.ts),
// passage — материал (materials, kind = 'text') и по строке tasks на вопрос.
//
// Всё или ничего: при ошибках 400 и data.errors. Тексты, которые уже есть у
// TOEFL Reading, и повторы в файле пропускаются (skipped). ?dry_run=1 — только
// проверка. Ответ — как у импорта тем writing.

import {
    COMPLETE_WORDS_TYPE,
    completeWordsFullText,
    parseCompleteWords,
    type CompleteWordsContent,
} from '#shared/utils/complete-words';
import type { Database, Json } from '../../../../app/types/database.types';

const EXAM = 'toefl';
const MAX_ITEMS = 200;
const LIMITS = { title: 200, words: 3000, passage: 10000, question: 1000, option: 500 };
const MAX_GAPS = 20;
const MAX_QUESTIONS = 20;
const OPTIONS_RANGE = { min: 2, max: 8 };
const FIELDS: Record<string, Set<string>> = {
    complete_words: new Set(['type', 'title', 'text']),
    passage: new Set(['type', 'title', 'text', 'questions']),
};
const QUESTION_FIELDS = new Set(['question', 'options', 'answer']);
const MIGRATION = '20261220000000_toefl_reading.sql';

type TaskInsert = Database['public']['Tables']['tasks']['Insert'];
type Question = {
    text: string;
    type: 'single_choice' | 'multiple_choice';
    options: { text: string; correct: boolean }[];
};
type Row = { item: number; title: string; key: string } & (
    | { type: 'complete_words'; content: CompleteWordsContent }
    | { type: 'passage'; text: string; questions: Question[] }
);

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    await requireAdmin(client, userId);

    const { payload } = await readImportPayload(event);
    const items = Array.isArray(payload)
        ? payload
        : isJsonObject(payload) && Array.isArray(payload.items)
          ? payload.items
          : importFail('Expected an array of items or an object with an "items" array');
    if (!items.length) importFail('The file has no items');
    if (items.length > MAX_ITEMS)
        importFail(`Too many items: ${items.length} (max ${MAX_ITEMS} per file)`);

    // --- проверка: собираем все ошибки, а не только первую ---
    const errors: ImportError[] = [];
    const rows: Row[] = [];
    const ignored = new Set<string>();

    items.forEach((raw: unknown, i: number) => {
        const item = i + 1;
        if (!isJsonObject(raw)) {
            errors.push({ item, message: 'must be an object with "type", "title" and "text"' });
            return;
        }
        const problems: string[] = [];
        const type = String(raw.type ?? '').trim().toLowerCase();
        const title = importRequiredText(raw.title, 'title', LIMITS.title, problems);
        const label = title ?? undefined;

        if (type === 'complete_words' || type === 'passage') {
            for (const key of Object.keys(raw))
                if (!FIELDS[type]!.has(key)) ignored.add(key);
        }
        if (type === 'complete_words') {
            const text = importRequiredText(raw.text, 'text', LIMITS.words, problems);
            if (text) {
                const content = parseCompleteWords(text, problems);
                const gaps = content.blanks.length;
                if (!gaps)
                    problems.push('text has no gaps: put missing letters in braces, e.g. mo{ve}');
                else if (gaps > MAX_GAPS)
                    problems.push(`too many gaps: ${gaps} (max ${MAX_GAPS})`);
                if (!problems.length && title)
                    rows.push({ item, type, title, content, key: wordsKey(content) });
            }
        } else if (type === 'passage') {
            const text = importRequiredText(raw.text, 'text', LIMITS.passage, problems);
            const questions = parseQuestions(raw.questions, problems, ignored);
            if (!problems.length && title && text)
                rows.push({ item, type, title, text, questions, key: passageKey(text) });
        } else {
            problems.push(
                type
                    ? `unknown type "${type}" (use complete_words or passage)`
                    : 'type is required: complete_words or passage',
            );
        }
        for (const message of problems) errors.push({ item, label, message });
    });

    if (errors.length) throwImportErrors(errors);

    // --- дубли: тексты в базе и повторы в файле ---
    const known = await existingTexts(client);
    const seen = new Set<string>();
    const skipped: ImportSkipped[] = [];
    const toInsert: Row[] = [];
    for (const row of rows) {
        const reason = known.has(row.key) ? 'exists' : seen.has(row.key) ? 'duplicate' : null;
        if (reason) skipped.push({ item: row.item, label: row.title, reason });
        else {
            seen.add(row.key);
            toInsert.push(row);
        }
    }

    const dryRun = getQuery(event).dry_run === '1';
    if (toInsert.length && !dryRun) await insertRows(client, toInsert);

    const counts: Record<string, number> = {};
    for (const r of toInsert) counts[r.type] = (counts[r.type] ?? 0) + 1;

    return {
        dry_run: dryRun,
        inserted: toInsert.length,
        counts,
        skipped,
        ignored_fields: [...ignored],
    };
});

function parseQuestions(
    value: unknown,
    problems: string[],
    ignored: Set<string>,
): Question[] {
    if (!Array.isArray(value) || !value.length || value.length > MAX_QUESTIONS) {
        problems.push(`questions must be an array of 1 to ${MAX_QUESTIONS} questions`);
        return [];
    }
    const out: Question[] = [];
    value.forEach((raw, i) => {
        const name = `questions[${i + 1}]`;
        if (!isJsonObject(raw)) {
            problems.push(`${name} must be an object with "question", "options" and "answer"`);
            return;
        }
        for (const key of Object.keys(raw))
            if (!QUESTION_FIELDS.has(key)) ignored.add(key);

        const before = problems.length;
        const text = importRequiredText(raw.question, `${name}.question`, LIMITS.question, problems);

        const rawOptions = Array.isArray(raw.options) ? raw.options : [];
        if (rawOptions.length < OPTIONS_RANGE.min || rawOptions.length > OPTIONS_RANGE.max)
            problems.push(
                `${name}.options must be an array of ${OPTIONS_RANGE.min} to ${OPTIONS_RANGE.max} strings`,
            );
        const options = rawOptions.map((o, n) =>
            importRequiredText(o, `${name}.options[${n + 1}]`, LIMITS.option, problems),
        );
        if (new Set(options).size !== options.length)
            problems.push(`${name}.options must not repeat`);

        const answers = (Array.isArray(raw.answer) ? raw.answer : [raw.answer]).map(a =>
            typeof a === 'string' ? a.trim() : '',
        );
        if (!answers.length || answers.some(a => !a || !options.includes(a)))
            problems.push(`${name}.answer must be exactly the same as one of the options`);

        if (problems.length === before && text)
            out.push({
                text,
                type: new Set(answers).size > 1 ? 'multiple_choice' : 'single_choice',
                options: options.map(o => ({ text: o!, correct: answers.includes(o!) })),
            });
    });
    return out;
}

// Транзакций у PostgREST нет: сначала материалы одним запросом, затем все
// задания одним запросом. Если задания не записались, материалы убираем.
async function insertRows(client: UserClient, rows: Row[]) {
    const passages = rows.filter(r => r.type === 'passage');
    const materialIds = new Map<string, number>();
    if (passages.length) {
        const { data, error } = await client
            .from('materials')
            .insert(passages.map(r => ({ kind: 'text', title: r.title, body: r.text })))
            .select('id, body');
        if (error) dbFail(error);
        for (const m of data) materialIds.set(passageKey(m.body ?? ''), m.id);
    }

    const { error } = await client.from('tasks').insert(
        rows.flatMap((r): TaskInsert[] =>
            r.type === 'complete_words'
                ? [
                      {
                          exam: EXAM,
                          skill: 'reading',
                          type: COMPLETE_WORDS_TYPE,
                          task_text: r.title,
                          material_id: null,
                          content: r.content as Json,
                      },
                  ]
                : r.questions.map(q => ({
                      exam: EXAM,
                      skill: 'reading',
                      type: q.type,
                      task_text: q.text,
                      material_id: materialIds.get(r.key)!,
                      content: { options: q.options } as Json,
                  })),
        ),
    );
    if (!error) return;

    if (materialIds.size) {
        const { error: cleanupError } = await client
            .from('materials')
            .delete()
            .in('id', [...materialIds.values()]);
        if (cleanupError)
            console.error('toefl reading import cleanup failed:', cleanupError.message);
    }
    // До пуша миграции tasks не принимает type = 'complete_words'.
    if (error.code === '23514' && error.message.includes('tasks_type_check'))
        throw createError({
            statusCode: 503,
            statusMessage: `"Complete the words" needs migration ${MIGRATION}: push it to the database`,
        });
    dbFail(error);
}

// Тексты TOEFL Reading, уже лежащие в базе. Постранично: PostgREST отдаёт
// за запрос не больше max_rows строк (по умолчанию 1000).
async function existingTexts(client: UserClient): Promise<Set<string>> {
    const keys = new Set<string>();
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await client
            .from('tasks')
            .select('type, content, materials(body)')
            .eq('exam', EXAM)
            .eq('skill', 'reading')
            .order('id')
            .range(from, from + PAGE - 1);
        if (error) dbFail(error);
        for (const t of data) {
            if (t.type === COMPLETE_WORDS_TYPE)
                keys.add(wordsKey(t.content as unknown as CompleteWordsContent));
            else if (t.materials?.body) keys.add(passageKey(t.materials.body));
        }
        if (data.length < PAGE) return keys;
    }
}

// Ключ дубля — сам текст без учёта регистра и пробелов; у пропущенных букв —
// с вписанными ответами.
function wordsKey(content: CompleteWordsContent): string {
    return `words:${importKeyPart(completeWordsFullText(content))}`;
}
function passageKey(text: string): string {
    return `passage:${importKeyPart(text)}`;
}
