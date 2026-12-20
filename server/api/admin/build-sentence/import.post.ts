// POST /api/admin/build-sentence/import
// Задания TOEFL Writing «Build a Sentence» из JSON-файла. Только админ.
//
// Тело — как у других импортов: multipart/form-data с файлом в поле file или
// JSON прямо в теле. Файл — массив заданий или объект { "items": [...] }:
//   {
//     "items": [
//       {
//         "speaker": "Anna",
//         "line": "The training session yesterday was really long.",
//         "reply": "{do you} know {if} {the topics} {were} {useful}?",
//         "extra": ["did"],
//         "also": ["..."]
//       }
//     ]
//   }
// Поля:
//   speaker — кто говорит первую реплику (необязательно);
//   line    — первая реплика (обязательно);
//   reply   — вторая: части, которые ставит студент, — в скобках и в верном
//             порядке, 3–10 штук (обязательно);
//   extra   — лишние части, до 2 (необязательно);
//   also    — другие верные предложения из тех же частей (необязательно).
//
// Всё или ничего: при ошибках 400 и data.errors. Диалоги, которые уже есть, и
// повторы в файле пропускаются (skipped). ?dry_run=1 — только проверка.
// Ответ — как у импорта тем writing.

import {
    BUILD_SENTENCE_TYPE,
    canBuildReply,
    fillReply,
    parseReply,
    type BuildSentenceContent,
} from '#shared/utils/build-sentence';
import type { Json } from '../../../../app/types/database.types';

const EXAM = 'toefl';
const MAX_ITEMS = 500;
const LIMITS = { speaker: 50, line: 500, reply: 500, chunk: 60 };
const CHUNKS_RANGE = { min: 3, max: 10 };
const MAX_EXTRA = 2;
const MAX_ALSO = 5;
const FIELDS = new Set(['speaker', 'line', 'reply', 'extra', 'also']);
const MIGRATION = '20261220010000_build_sentence.sql';

type Row = { item: number; line: string; content: BuildSentenceContent; key: string };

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
            errors.push({ item, message: 'must be an object with "line" and "reply"' });
            return;
        }
        for (const key of Object.keys(raw)) if (!FIELDS.has(key)) ignored.add(key);

        const problems: string[] = [];
        const speaker = importText(raw.speaker, 'speaker', LIMITS.speaker, problems);
        const line = importRequiredText(raw.line, 'line', LIMITS.line, problems);
        const reply = importRequiredText(raw.reply, 'reply', LIMITS.reply, problems);
        const extra = parseList(raw.extra, 'extra', MAX_EXTRA, LIMITS.chunk, problems);
        const also = parseList(raw.also, 'also', MAX_ALSO, LIMITS.reply, problems);

        if (reply) {
            const { text, chunks } = parseReply(reply, problems);
            if (chunks.length < CHUNKS_RANGE.min || chunks.length > CHUNKS_RANGE.max)
                problems.push(
                    `reply needs ${CHUNKS_RANGE.min} to ${CHUNKS_RANGE.max} parts in braces (got ${chunks.length})`,
                );
            for (const c of chunks)
                if (c.length > LIMITS.chunk)
                    problems.push(`"${c}" is too long (max ${LIMITS.chunk} characters)`);
            // Лишняя часть, совпавшая с нужной, не лишняя.
            for (const e of extra)
                if (chunks.some(c => importKeyPart(c) === importKeyPart(e)))
                    problems.push(`extra "${e}" is the same as a part of the reply`);

            const content: BuildSentenceContent = {
                ...(speaker ? { speaker } : {}),
                text,
                chunks,
                ...(extra.length ? { extra } : {}),
                ...(also.length ? { also } : {}),
            };
            if (!problems.length) {
                for (const s of also)
                    if (!canBuildReply(content, s))
                        problems.push(`also "${s}" cannot be built from the parts`);
            }
            if (!problems.length && line)
                rows.push({ item, line, content, key: dialogKey(line, content) });
        }
        for (const message of problems)
            errors.push({ item, label: line ? shorten(line) : undefined, message });
    });

    if (errors.length) throwImportErrors(errors);

    // --- дубли: диалоги в базе и повторы в файле ---
    const known = await existingDialogs(client);
    const seen = new Set<string>();
    const skipped: ImportSkipped[] = [];
    const toInsert: Row[] = [];
    for (const row of rows) {
        const reason = known.has(row.key) ? 'exists' : seen.has(row.key) ? 'duplicate' : null;
        if (reason) skipped.push({ item: row.item, label: shorten(row.line), reason });
        else {
            seen.add(row.key);
            toInsert.push(row);
        }
    }

    // Одним запросом: вставка атомарна — либо все задания, либо ни одного.
    const dryRun = getQuery(event).dry_run === '1';
    if (toInsert.length && !dryRun) {
        const { error } = await client.from('tasks').insert(
            toInsert.map(r => ({
                exam: EXAM,
                skill: 'writing',
                type: BUILD_SENTENCE_TYPE,
                task_text: r.line,
                material_id: null,
                content: r.content as Json,
            })),
        );
        // До пуша миграции tasks не принимает type = 'build_sentence'.
        if (error?.code === '23514' && error.message.includes('tasks_type_check'))
            throw createError({
                statusCode: 503,
                statusMessage: `"Build a sentence" needs migration ${MIGRATION}: push it to the database`,
            });
        if (error) dbFail(error);
    }

    return {
        dry_run: dryRun,
        inserted: toInsert.length,
        counts: toInsert.length ? { [BUILD_SENTENCE_TYPE]: toInsert.length } : {},
        skipped,
        ignored_fields: [...ignored],
    };
});

// Необязательный список строк; одну строку можно дать без массива.
function parseList(
    value: unknown,
    name: string,
    max: number,
    maxLength: number,
    problems: string[],
): string[] {
    if (value === undefined || value === null) return [];
    const list = Array.isArray(value) ? value : [value];
    if (list.length > max) problems.push(`${name}: at most ${max} items`);
    return list.flatMap((v, i) => {
        const s = importRequiredText(v, `${name}[${i + 1}]`, maxLength, problems);
        return s ? [s.replace(/\s+/g, ' ')] : [];
    });
}

// Диалоги, уже лежащие в базе. Постранично: PostgREST отдаёт за запрос не
// больше max_rows строк (по умолчанию 1000).
async function existingDialogs(client: UserClient): Promise<Set<string>> {
    const keys = new Set<string>();
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await client
            .from('tasks')
            .select('task_text, content')
            .eq('exam', EXAM)
            .eq('type', BUILD_SENTENCE_TYPE)
            .order('id')
            .range(from, from + PAGE - 1);
        if (error) dbFail(error);
        for (const t of data)
            keys.add(
                dialogKey(t.task_text ?? '', t.content as unknown as BuildSentenceContent),
            );
        if (data.length < PAGE) return keys;
    }
}

// Ключ дубля: обе реплики без учёта регистра и пробелов; как ответ разбит на
// части, не важно.
function dialogKey(line: string, content: BuildSentenceContent): string {
    return `${importKeyPart(line)}|${importKeyPart(fillReply(content.text, content.chunks))}`;
}

function shorten(text: string, max = 60): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
