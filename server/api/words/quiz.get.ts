// GET /api/words/quiz?exam=ielts&topic=Environment
// Собирает тест из 10 слов: сначала слова из хранилища повторения, у
// которых по SM-2 подошёл срок (до половины теста), остальное — случайные.
// Каждый вопрос: слово + 4 описания, одно правильное. Неправильные
// варианты — описания других слов (по возможности той же темы).
// topic — задел на выбор темы; без него слова из всех тем.

const QUIZ_SIZE = 10;
const REVIEW_SLOTS = 5;
const OPTIONS = 4;
const DISTRACTOR_POOL = 40;

type WordLite = {
    id: number;
    word: string;
    description: string | null;
    topic: string | null;
};

export type WordQuestion = {
    id: number;
    word: string;
    topic: string | null;
    review: boolean; // слово из хранилища повторения
    options: { text: string; correct: boolean }[];
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export default defineEventHandler(async event => {
    const { client, userId } = await wordsClient(event);
    const query = getQuery(event);
    const exam = parseExam(query.exam);
    const topic = parseTopic(query.topic);

    // 1. Слова на повторение, срок которых подошёл (самые просроченные первыми).
    let dueQuery = client
        .from(SM2_TABLE)
        .select('due_at, words!inner(id, word, description, topic, exam)')
        .eq('user_id', userId)
        .lte('due_at', new Date().toISOString())
        .eq('words.exam', exam)
        .order('due_at', { ascending: true })
        .limit(REVIEW_SLOTS * 2);
    if (topic) dueQuery = dueQuery.eq('words.topic', topic);
    const { data: dueRows, error: dueError } = await dueQuery;
    if (dueError)
        throw createError({ statusCode: 500, statusMessage: dueError.message });

    // Без unique (user_id, word_id) слово может встретиться дважды — дедуп.
    const review: WordLite[] = [
        ...new Map(
            (dueRows ?? [])
                .map(r => r.words as unknown as WordLite)
                .filter(w => w?.description?.trim())
                .map(w => [w.id, w]),
        ).values(),
    ].slice(0, REVIEW_SLOTS);
    const reviewIds = new Set(review.map(w => w.id));

    // 2. Добиваем случайными словами.
    const { data: randomRows, error: randomError } = await client.rpc(
        'random_words',
        {
            p_exam: exam,
            p_limit: QUIZ_SIZE - review.length,
            p_topic: topic,
            p_exclude: [...reviewIds],
        },
    );
    if (randomError)
        throw createError({
            statusCode: 500,
            statusMessage: randomError.message,
        });

    const chosen: WordLite[] = [...review, ...(randomRows ?? [])];
    if (!chosen.length) return { questions: [] as WordQuestion[] };

    // 3. Пул описаний для неправильных вариантов: слова теста + случайные
    //    из всего экзамена (тема не ограничивает, чтобы хватило вариантов).
    const { data: poolRows } = await client.rpc('random_words', {
        p_exam: exam,
        p_limit: DISTRACTOR_POOL,
        p_exclude: chosen.map(w => w.id),
    });
    const pool: WordLite[] = [...chosen, ...(poolRows ?? [])];

    const questions: WordQuestion[] = chosen.map(w => {
        const correctText = w.description!.trim();
        const seen = new Set([norm(correctText)]);
        const candidates = shuffle(pool.filter(p => p.id !== w.id));
        // Сначала та же тема — так варианты правдоподобнее.
        candidates.sort(
            (a, b) =>
                Number(b.topic === w.topic && !!w.topic) -
                Number(a.topic === w.topic && !!w.topic),
        );

        const distractors: string[] = [];
        for (const c of candidates) {
            if (distractors.length >= OPTIONS - 1) break;
            const text = c.description?.trim();
            if (!text || seen.has(norm(text))) continue;
            seen.add(norm(text));
            distractors.push(text);
        }

        return {
            id: w.id,
            word: w.word,
            topic: w.topic,
            review: reviewIds.has(w.id),
            options: shuffle([
                { text: correctText, correct: true },
                ...distractors.map(text => ({ text, correct: false })),
            ]),
        };
    });

    return { questions: shuffle(questions) };
});
