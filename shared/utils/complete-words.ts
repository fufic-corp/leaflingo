// TOEFL Reading, «Complete the Words»: связный текст, в котором у части слов
// пропущены буквы. Слово угадывается по смыслу текста и оставшимся буквам.
// Задание — обычная строка tasks: skill = 'reading', type = 'complete_words',
// task_text — заголовок, content — тот же формат, что у fill_blank:
//   { "text": "They mo{1} south.", "blanks": [{ "accept": ["ve"] }] }
// В отличие от fill_blank балл даётся за каждое слово, а не за весь текст.
// Пишут такие тексты проще — с буквами в скобках: "They mo{ve} south."
// (parseCompleteWords), так устроен и файл импорта.

export const COMPLETE_WORDS_TYPE = 'complete_words';

export type CompleteWordsContent = {
    text: string;
    blanks: { accept: string[] }[];
};

// Подсекция есть только в TOEFL (формат с 21.01.2026).
export function hasCompleteWords(exam: string): boolean {
    return exam === 'toefl';
}

// "They mo{ve} south." -> content задания. Ошибки разметки — в problems.
export function parseCompleteWords(
    source: string,
    problems: string[],
): CompleteWordsContent {
    const blanks: CompleteWordsContent['blanks'] = [];
    for (const word of source.split(/\s+/)) {
        const gaps = word.match(/\{[^{}]*\}/g) ?? [];
        if (/[{}]/.test(word.replace(/\{[^{}]*\}/g, ''))) {
            problems.push(`unpaired { or } in "${word}"`);
            continue;
        }
        if (!gaps.length) continue;
        if (gaps.length > 1)
            problems.push(`"${word}": only one gap per word is allowed`);
        else if (!/^\{\p{L}+\}$/u.test(gaps[0]!))
            problems.push(`"${word}": put the missing letters in braces, e.g. mo{ve}`);
        else if (!/\p{L}\{|\}\p{L}/u.test(word))
            problems.push(`"${word}": leave at least one letter of the word visible`);
    }
    const text = source.replace(/\{([^{}]*)\}/g, (_, letters: string) => {
        blanks.push({ accept: [letters] });
        return `{${blanks.length}}`;
    });
    return { text, blanks };
}

// Исходный текст с вписанными буквами — для поиска дублей.
export function completeWordsFullText(content: CompleteWordsContent): string {
    return content.text.replace(
        /\{(\d+)\}/g,
        (_, n) => content.blanks[Number(n) - 1]?.accept[0] ?? '',
    );
}

// Кусок текста для экрана: обычный текст или слово с пропуском. Буквы и знаки
// вокруг пропуска — в том же куске, чтобы слово не разрывалось на две строки.
export type CompleteWordsToken =
    | { kind: 'text'; text: string }
    | {
          kind: 'word';
          blank: number; // индекс в blanks
          before: string;
          after: string; // остаток слова, если пропуск в середине
          tail: string; // знаки после слова
          length: number; // сколько букв пропущено
          answer: string; // слово целиком, без знаков вокруг
      };

export function completeWordsTokens(
    content: CompleteWordsContent,
): CompleteWordsToken[] {
    const tokens: CompleteWordsToken[] = [];
    let last = 0;
    for (const m of content.text.matchAll(/([^\s{}]*)\{(\d+)\}([^\s{}]*)/g)) {
        if (m.index > last)
            tokens.push({ kind: 'text', text: content.text.slice(last, m.index) });
        last = m.index + m[0].length;

        const blank = Number(m[2]) - 1;
        const before = m[1] ?? '';
        const after = m[3]?.match(/^[\p{L}'’-]*/u)?.[0] ?? '';
        const letters = content.blanks[blank]?.accept[0] ?? '';
        tokens.push({
            kind: 'word',
            blank,
            before,
            after,
            tail: (m[3] ?? '').slice(after.length),
            length: letters.length,
            answer:
                (before.match(/[\p{L}'’-]*$/u)?.[0] ?? '') +
                letters +
                after,
        });
    }
    if (last < content.text.length)
        tokens.push({ kind: 'text', text: content.text.slice(last) });
    return tokens;
}
