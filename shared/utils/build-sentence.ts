// TOEFL Writing, «Build a Sentence»: мини-диалог из двух реплик. Первая дана
// целиком, вторую студент собирает из частей в правильном порядке. Бывает
// лишняя часть, которая не нужна.
// Задание — строка tasks: skill = 'writing', type = 'build_sentence',
// task_text — первая реплика, content — BuildSentenceContent.
// Пишут вторую реплику с частями в скобках, слова вне скобок уже стоят на
// месте: "{do you} know {if} {the topics} {were} {useful}?"
// (parseReply), так устроен и файл импорта.

export const BUILD_SENTENCE_TYPE = 'build_sentence';
// За раз — как в экзамене: 10 предложений, около 7 минут.
export const BUILD_SENTENCE_SIZE = 10;
export const BUILD_SENTENCE_MINUTES = 7;

export type BuildSentenceContent = {
    speaker?: string; // кто говорит первую реплику
    text: string; // "{1} know {2} {3} {4} {5}?"
    chunks: string[]; // верный порядок: {n} -> chunks[n - 1]
    extra?: string[]; // лишние части
    also?: string[]; // другие верные предложения из тех же частей
};

// Задание есть только в TOEFL (формат с 21.01.2026).
export function hasBuildSentence(exam: string): boolean {
    return exam === 'toefl';
}

// Реплика с частями в скобках -> text и chunks. Ошибки — в problems.
export function parseReply(
    source: string,
    problems: string[],
): Pick<BuildSentenceContent, 'text' | 'chunks'> {
    const chunks: string[] = [];
    if (/[{}]/.test(source.replace(/\{[^{}]*\}/g, '')))
        problems.push('reply has an unpaired { or }');
    else if (/[^\s{]\{|\}[^\s}.,;:!?]/.test(source))
        problems.push('reply: separate the parts in braces with spaces');
    if (!/[.!?]$/.test(source))
        problems.push('reply must end with . ? or ! outside the braces');
    const text = source.replace(/\{([^{}]*)\}/g, (_, chunk: string) => {
        chunks.push(chunk.trim().replace(/\s+/g, ' '));
        return `{${chunks.length}}`;
    });
    if (chunks.some(c => !c)) problems.push('reply has empty braces');
    return { text, chunks };
}

// Реплика по кускам для экрана: место для части (slot — индекс в chunks) или
// готовый текст.
export type ReplySegment = { slot: number } | { text: string };

export function replySegments(text: string): ReplySegment[] {
    return text
        .split(/(\{\d+\})/)
        .map(s => s.trim())
        .filter(Boolean)
        .map(s => {
            const m = s.match(/^\{(\d+)\}$/);
            return m ? { slot: Number(m[1]) - 1 } : { text: s };
        });
}

// Предложение с частями на местах. Части написаны со строчной буквы, чтобы не
// выдавать начало, — заглавную ставим здесь.
export function fillReply(text: string, parts: (string | null)[]): string {
    const filled = text.replace(
        /\{(\d+)\}/g,
        (_, n) => parts[Number(n) - 1] ?? '…',
    );
    return filled.charAt(0).toUpperCase() + filled.slice(1);
}

const sentenceKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

// Сравниваем готовые предложения, а не номера частей: одинаковые части
// взаимозаменяемы, а also — другие верные порядки.
export function isReplyCorrect(
    content: BuildSentenceContent,
    parts: (string | null)[],
): boolean {
    if (parts.some(p => p === null)) return false;
    const built = sentenceKey(fillReply(content.text, parts));
    return [fillReply(content.text, content.chunks), ...(content.also ?? [])].some(
        s => sentenceKey(s) === built,
    );
}

// Можно ли сложить предложение из имеющихся частей — проверка поля also.
export function canBuildReply(
    content: BuildSentenceContent,
    sentence: string,
): boolean {
    const target = sentenceKey(sentence);
    const bank = [...content.chunks, ...(content.extra ?? [])];
    const used = bank.map(() => false);
    const parts: (string | null)[] = content.chunks.map(() => null);

    const place = (slot: number): boolean => {
        if (slot === parts.length)
            return sentenceKey(fillReply(content.text, parts)) === target;
        return bank.some((chunk, i) => {
            if (used[i]) return false;
            used[i] = true;
            parts[slot] = chunk;
            // Начало до первого пустого места уже должно совпадать.
            const start = sentenceKey(fillReply(content.text, parts).split('…')[0]!);
            if (target.startsWith(start) && place(slot + 1)) return true;
            used[i] = false;
            parts[slot] = null;
            return false;
        });
    };
    return place(0);
}
