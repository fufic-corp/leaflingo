// GET /api/words/topics?exam=ielts
// Список тем со словами — задел для выбора темы изучения.
// Выбранная тема передаётся в /api/words/quiz?topic=... (и /session/words?topic=...).

export default defineEventHandler(async event => {
    const { client } = await wordsClient(event);
    const exam = parseExam(getQuery(event).exam);

    const { data, error } = await client.rpc('word_topics', { p_exam: exam });
    if (error)
        throw createError({ statusCode: 500, statusMessage: error.message });

    return { topics: data ?? [] };
});
