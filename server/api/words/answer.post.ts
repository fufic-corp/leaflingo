// POST /api/words/answer  { word_id, correct }
// Обновляет хранилище повторения SM_2_words по SM-2:
//  - неправильный ответ: слово попадает в хранилище (или сбрасывается);
//  - правильный ответ по слову из хранилища: интервал растёт;
//  - правильный ответ по новому слову: ничего не сохраняем.
// Ищем строку явно и делаем update/insert — так не нужен unique
// (user_id, word_id) для upsert.

export default defineEventHandler(async event => {
    const { client, userId } = await wordsClient(event);
    const body = await readBody<{ word_id?: number; correct?: boolean }>(
        event,
    );
    const wordId = Number(body?.word_id);
    if (!Number.isInteger(wordId) || typeof body?.correct !== 'boolean')
        throw createError({
            statusCode: 400,
            statusMessage: 'word_id and correct are required',
        });

    const { data: rows, error: readError } = await client
        .from(SM2_TABLE)
        .select('id, ease_factor, interval_days, repetitions')
        .eq('user_id', userId)
        .eq('word_id', wordId)
        .order('id', { ascending: true })
        .limit(1);
    if (readError)
        throw createError({ statusCode: 500, statusMessage: readError.message });

    const existing = rows?.[0] ?? null;
    if (!existing && body.correct) return { stored: false };

    const now = new Date();
    const next = sm2(
        sm2State(existing),
        body.correct ? QUALITY_CORRECT : QUALITY_WRONG,
        now,
    );
    // lapses считается в sm2(), но в таблице SM_2_words такой колонки нет.
    const { lapses: _lapses, ...sm2Fields } = next;
    const values = { ...sm2Fields, last_reviewed_at: now.toISOString() };

    const { error } = existing
        ? await client.from(SM2_TABLE).update(values).eq('id', existing.id)
        : await client
              .from(SM2_TABLE)
              .insert({ ...values, user_id: userId, word_id: wordId });
    if (error)
        throw createError({ statusCode: 500, statusMessage: error.message });

    return { stored: true, ...values };
});
