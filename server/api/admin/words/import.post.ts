// POST /api/admin/words/import
// Массовый импорт слов в словарь (таблица words) из JSON-файла. Только админ.
//
// Тело запроса — одно из двух:
//  - multipart/form-data: поле file — JSON-файл, поле exam — экзамен по
//    умолчанию (необязательно). Так шлёт админка /admin/words/add.
//  - application/json: содержимое файла прямо в теле, экзамен по
//    умолчанию — ?exam=.
//
// Файл — массив слов или объект { exam?, topic?, words: [...] }:
//   {
//     "exam": "ielts",
//     "topic": "Environment",
//     "words": [
//       {
//         "word": "sustainable",
//         "description": "able to continue without harming the environment",
//         "translation": { "rus": "устойчивый", "ger": "nachhaltig" }
//       },
//       {
//         "word": "drought",
//         "description": "a long period with little or no rain",
//         "topic": "Climate"
//       }
//     ]
//   }
// Обязательны word, description и topic: без описания слово не попадёт в
// тесты (random_words), без темы — в список тем (word_topics). topic можно
// задать один раз для всего файла. exam и topic слова важнее общих из
// файла, общий exam файла важнее exam из формы. translation —
// необязательный объект с ключами из WORD_LANGS (eng, ger, rus).
//
// Всё или ничего: если хоть одно слово с ошибкой, не вставляется ничего —
// 400 и список ошибок в data.errors. Слова, которые уже есть в словаре
// этого экзамена (без учёта регистра), и повторы внутри файла не
// вставляются, а возвращаются в skipped.
//
// ?dry_run=1 — только проверка: всё то же самое, но без записи в словарь
// (inserted — сколько слов было бы вставлено).
//
// Ответ: { dry_run, inserted, counts: { ielts: 2 },
//          skipped: [{ item, label, reason }], ignored_fields }
// item — номер слова в файле, с 1; label — само слово.

import { EXAMS, type ExamValue } from '#shared/utils/exams';
import { WORD_LANGS } from '#shared/utils/word-langs';

const MAX_WORDS = 2000; // за один файл: вставка идёт одним запросом

const LIMITS = { word: 100, topic: 100, description: 2000, translation: 300 };
const WORD_FIELDS = new Set(['word', 'exam', 'topic', 'description', 'translation']);
const LANG_KEYS: readonly string[] = WORD_LANGS.map(l => l.value);
const EXAM_LIST = EXAMS.join(', ');

type WordRow = {
    word: string;
    exam: ExamValue;
    topic: string;
    description: string;
    translation: Record<string, string>;
};

export default defineEventHandler(async event => {
    const { client, userId } = await userClient(event);
    await requireAdmin(client, userId);

    const { payload, fields } = await readImportPayload(event);

    let items: unknown[];
    let fileExam: unknown = null;
    let fileTopic: unknown = null;
    if (Array.isArray(payload)) {
        items = payload;
    } else if (isJsonObject(payload) && Array.isArray(payload.words)) {
        items = payload.words;
        fileExam = payload.exam;
        fileTopic = payload.topic;
    } else {
        importFail('Expected an array of words or an object with a "words" array');
    }
    if (!items.length) importFail('The file has no words');
    if (items.length > MAX_WORDS)
        importFail(`Too many words: ${items.length} (max ${MAX_WORDS} per file)`);

    // Общие значения: ошибка в них — ошибка всего файла.
    const fileExamValue = importExam(fileExam);
    if (fileExamValue === false)
        importFail(`Invalid "exam" in the file (use ${EXAM_LIST})`);
    const formExamValue = importExam(fields.exam);
    if (formExamValue === false) importFail(`Invalid exam (use ${EXAM_LIST})`);
    const baseExam = fileExamValue ?? formExamValue;

    const topicProblems: string[] = [];
    const baseTopic = importText(fileTopic, 'topic', LIMITS.topic, topicProblems);
    if (topicProblems.length) importFail(`File-level ${topicProblems[0]}`);

    // --- проверка слов: собираем все ошибки, а не только первую ---
    const errors: ImportError[] = [];
    const rows: (WordRow & { item: number })[] = [];
    const ignored = new Set<string>();

    items.forEach((raw, i) => {
        const item = i + 1;
        if (!isJsonObject(raw)) {
            errors.push({ item, message: 'must be an object like { "word": "..." }' });
            return;
        }
        for (const key of Object.keys(raw))
            if (!WORD_FIELDS.has(key)) ignored.add(key);

        const problems: string[] = [];

        const word = importRequiredText(raw.word, 'word', LIMITS.word, problems);

        const ownExam = importExam(raw.exam);
        if (ownExam === false)
            problems.push(`invalid exam "${String(raw.exam)}" (use ${EXAM_LIST})`);
        const exam = ownExam || baseExam;
        if (ownExam !== false && !exam)
            problems.push(
                'exam is not set: add "exam" to the word or to the file, or choose it in the form',
            );

        // Тема слова или общая тема файла (пустая у слова — тоже общая).
        const topic = importRequiredText(
            raw.topic,
            'topic',
            LIMITS.topic,
            problems,
            baseTopic,
            'topic is required: add "topic" to the word or to the whole file',
        );
        const description = importRequiredText(
            raw.description,
            'description',
            LIMITS.description,
            problems,
        );
        const translation = parseTranslation(raw.translation, problems);

        for (const message of problems)
            errors.push({ item, label: word ?? undefined, message });
        if (!problems.length && word && exam && topic && description)
            rows.push({ item, word, exam, topic, description, translation });
    });

    if (errors.length) throwImportErrors(errors);

    // --- дубли: уже в словаре или повтор в самом файле ---
    const known = await existingWords(client, [...new Set(rows.map(r => r.exam))]);
    const seen = new Set<string>();
    const skipped: ImportSkipped[] = [];
    const toInsert: WordRow[] = [];
    for (const { item, ...row } of rows) {
        const key = wordKey(row.exam, row.word);
        if (known.has(key))
            skipped.push({ item, label: row.word, reason: 'exists' });
        else if (seen.has(key))
            skipped.push({ item, label: row.word, reason: 'duplicate' });
        else {
            seen.add(key);
            toInsert.push(row);
        }
    }

    // Одним запросом: вставка атомарна — либо все слова, либо ни одного.
    // translation есть в каждой строке ({} без перевода): иначе PostgREST
    // подставил бы null в not null колонку.
    const dryRun = getQuery(event).dry_run === '1';
    if (toInsert.length && !dryRun) {
        const { error } = await client.from('words').insert(toInsert);
        if (error) dbFail(error);
    }

    const counts: Record<string, number> = {};
    for (const r of toInsert) counts[r.exam] = (counts[r.exam] ?? 0) + 1;

    return {
        dry_run: dryRun,
        inserted: toInsert.length,
        counts,
        skipped,
        ignored_fields: [...ignored],
    };
});

// Слова этих экзаменов, уже лежащие в словаре. Постранично: PostgREST
// отдаёт за запрос не больше max_rows строк (по умолчанию 1000).
async function existingWords(client: UserClient, exams: ExamValue[]) {
    const keys = new Set<string>();
    if (!exams.length) return keys;
    const PAGE = 1000;
    for (let from = 0; ; ) {
        const { data, error } = await client
            .from('words')
            .select('word, exam')
            .in('exam', exams)
            .order('id')
            .range(from, from + PAGE - 1);
        if (error) dbFail(error);
        if (!data?.length) break;
        for (const r of data) keys.add(wordKey(r.exam, r.word));
        from += data.length;
    }
    return keys;
}

// Ключ дубля: экзамен + слово без учёта регистра и лишних пробелов.
function wordKey(exam: string, word: string): string {
    return `${exam}:${importKeyPart(word)}`;
}

// { "rus": "...", "ger": "..." } -> только известные языки, пустые убираем.
function parseTranslation(
    value: unknown,
    problems: string[],
): Record<string, string> {
    const out: Record<string, string> = {};
    if (value === undefined || value === null) return out;
    if (!isJsonObject(value)) {
        problems.push('translation must be an object like { "rus": "..." }');
        return out;
    }
    for (const [lang, v] of Object.entries(value)) {
        if (!LANG_KEYS.includes(lang)) {
            problems.push(
                `unknown translation language "${lang}" (use ${LANG_KEYS.join(', ')})`,
            );
            continue;
        }
        const t = importText(v, `translation.${lang}`, LIMITS.translation, problems);
        if (t) out[lang] = t;
    }
    return out;
}
