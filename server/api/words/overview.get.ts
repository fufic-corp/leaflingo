// GET /api/words/overview?exam=ielts
// Данные для страницы practice одним запросом:
//  - review: 2 слова из SM-2 хранилища для плиток повторения — самые
//    срочные по due_at (в том числе ещё не наступившие);
//  - dueCount: сколько слов ждут повторения прямо сейчас;
//  - reminders: слова, срок которых наступил (для поп-апов).

const REVIEW_TILES = 2;
const REMINDERS_LIMIT = 10;

type WordLite = {
    id: number;
    word: string;
    description: string | null;
    topic: string | null;
};
type Row = { due_at: string | null; words: unknown };

const pick = (w: WordLite) => ({
    id: w.id,
    word: w.word,
    description: w.description?.trim() ?? '',
    topic: w.topic,
});

// Слова с описанием, без дублей (unique (user_id, word_id) не гарантирован).
function toWords(rows: Row[] | null) {
    const byId = new Map<number, ReturnType<typeof pick> & { due_at: string | null }>();
    for (const r of rows ?? []) {
        const w = r.words as WordLite | null;
        if (!w?.description?.trim() || byId.has(w.id)) continue;
        byId.set(w.id, { ...pick(w), due_at: r.due_at });
    }
    return [...byId.values()];
}

export default defineEventHandler(async event => {
    const { client, userId } = await wordsClient(event);
    const exam = parseExam(getQuery(event).exam);
    const now = new Date().toISOString();
    const SELECT = 'due_at, words!inner(id, word, description, topic, exam)';

    const [reviewRes, dueRes] = await Promise.all([
        client
            .from(SM2_TABLE)
            .select(SELECT)
            .eq('user_id', userId)
            .eq('words.exam', exam)
            .order('due_at', { ascending: true, nullsFirst: true })
            .limit(REVIEW_TILES * 3),
        client
            .from(SM2_TABLE)
            .select(SELECT, { count: 'exact' })
            .eq('user_id', userId)
            .eq('words.exam', exam)
            .lte('due_at', now)
            .order('due_at', { ascending: true })
            .limit(REMINDERS_LIMIT),
    ]);
    const error = reviewRes.error ?? dueRes.error;
    if (error)
        throw createError({ statusCode: 500, statusMessage: error.message });

    const reminders = toWords(dueRes.data).map(({ due_at: _, ...w }) => w);

    return {
        review: toWords(reviewRes.data).slice(0, REVIEW_TILES),
        dueCount: dueRes.count ?? reminders.length,
        reminders,
    };
});
