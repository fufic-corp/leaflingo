// Общее для импорта из JSON-файла (слова, темы writing): чтение тела
// запроса, разбор JSON, проверка строк, ключ дубля и ответ со списком
// ошибок. Файлы в server/utils автоимпортируются во все серверные роуты.

import type { H3Event } from 'h3';
import { isExam, type ExamValue } from '#shared/utils/exams';

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const IMPORT_MAX_ERRORS = 50; // столько ошибок отдаём в ответе, всего — data.total

// Ошибка в файле. item — номер записи в файле с 1 (null — ошибка всего
// файла), label — чем запись узнаётся в списке (слово, начало темы).
export type ImportError = {
    item: number | null;
    label?: string;
    message: string;
};
// Запись не вставлена: уже есть в базе или повторяется в файле.
export type ImportSkipped = {
    item: number;
    label: string;
    reason: 'exists' | 'duplicate';
};

// Тело импорта: JSON-файл из multipart (поле file) или JSON прямо в теле.
// fields — остальные поля формы (multipart) или query (JSON в теле).
export async function readImportPayload(
    event: H3Event,
): Promise<{ payload: unknown; fields: Record<string, unknown> }> {
    // Запас сверх лимита — на заголовки частей multipart.
    const size = Number(getRequestHeader(event, 'content-length') ?? 0);
    if (size > IMPORT_MAX_BYTES + 16 * 1024) importTooLarge();

    const type = getRequestHeader(event, 'content-type') ?? '';
    if (type.startsWith('multipart/form-data')) {
        const parts = (await readMultipartFormData(event)) ?? [];
        const file = parts.find(p => p.name === 'file');
        if (!file?.data.length) importFail('Attach a JSON file in the "file" field');
        if (file.data.length > IMPORT_MAX_BYTES) importTooLarge();

        const fields: Record<string, unknown> = {};
        for (const p of parts)
            if (p.name && p.name !== 'file' && !p.filename)
                fields[p.name] = p.data.toString('utf8');
        return { payload: parseImportJson(file.data.toString('utf8')), fields };
    }

    const raw = await readRawBody(event, 'utf8');
    if (!raw?.trim()) importFail('Request body is empty');
    if (Buffer.byteLength(raw) > IMPORT_MAX_BYTES) importTooLarge();
    return { payload: parseImportJson(raw), fields: getQuery(event) };
}

function parseImportJson(source: string): unknown {
    try {
        // BOM в начале (так сохраняет Блокнот Windows) JSON.parse не понимает.
        return JSON.parse(source.replace(/^﻿/, ''));
    } catch (e) {
        throw createError({
            statusCode: 400,
            statusMessage: 'The file is not valid JSON',
            data: {
                errors: [
                    { item: null, message: e instanceof Error ? e.message : String(e) },
                ],
                total: 1,
            },
        });
    }
}

// Все ошибки файла разом: 400, ничего не записано.
export function throwImportErrors(errors: ImportError[]): never {
    throw createError({
        statusCode: 400,
        statusMessage: `Found ${errors.length} error(s) in the file, nothing was imported`,
        data: { errors: errors.slice(0, IMPORT_MAX_ERRORS), total: errors.length },
    });
}

// Экзамен из файла / формы: null — не задан, false — неверное значение.
// Регистр не важен.
export function importExam(value: unknown): ExamValue | null | false {
    if (value === undefined || value === null) return null;
    const v = String(value).trim().toLowerCase();
    if (!v) return null;
    return isExam(v) ? v : false;
}

// Необязательная строка: обрезаем, пустая -> null; не строка или слишком
// длинная — ошибка в problems.
export function importText(
    value: unknown,
    name: string,
    max: number,
    problems: string[],
): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
        problems.push(`${name} must be a string`);
        return null;
    }
    const s = value.trim();
    if (s.length > max) {
        problems.push(`${name} is too long (max ${max} characters)`);
        return null;
    }
    return s || null;
}

// Обязательная строка: как importText(), но пустое значение — ошибка,
// если нет значения по умолчанию (fallback — например, общее из файла).
export function importRequiredText(
    value: unknown,
    name: string,
    max: number,
    problems: string[],
    fallback: string | null = null,
    missing = `${name} is required`,
): string | null {
    const before = problems.length;
    const s = importText(value, name, max, problems) ?? fallback;
    if (!s && problems.length === before) problems.push(missing);
    return s;
}

export function isJsonObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Текст для ключа дубля: без учёта регистра, лишних пробелов и формы
// записи Unicode.
export function importKeyPart(s: string): string {
    return s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function importFail(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message });
}

export function importTooLarge(): never {
    throw createError({
        statusCode: 413,
        statusMessage: `File is too large (max ${IMPORT_MAX_BYTES / 1024 / 1024} MB)`,
    });
}
