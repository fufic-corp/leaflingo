// Движок квиза: состояние прохождения + проверка/навигация/подсветка.
// Поддерживает choice (single/multiple), fill_blank (ввод по пропускам),
// complete_words (пропущенные буквы в словах, балл за каждое слово) и
// build_sentence (реплика из частей в правильном порядке).
// Страница грузит данные и отдаёт сырые задания через start() — стор сам
// разбирает content в нормализованный вид.

import {
    BUILD_SENTENCE_TYPE,
    isReplyCorrect,
    type BuildSentenceContent,
} from '#shared/utils/build-sentence';
import {
    COMPLETE_WORDS_TYPE,
    completeWordsTokens,
} from '#shared/utils/complete-words';
import type { AttemptPoints } from '#shared/utils/homework';

export type QuizOption = { text: string | null; correct: boolean };
export type QuizBlank = { accept: string[] };
export type QuizMaterial = {
    id: number;
    kind: string;
    title: string;
    body: string | null;
    file_url: string | null;
};

// content как лежит в tasks.content
type RawContent = {
    options?: QuizOption[];
    text?: string;
    blanks?: QuizBlank[];
} & Partial<BuildSentenceContent> | null;
export type QuizRawTask = {
    id: number;
    task_text: string | null;
    type: string;
    content: RawContent;
};
export type QuizRawItem = { task: QuizRawTask; material: QuizMaterial | null };

// Куда писать результат ответа. По умолчанию — task_attempts; другие
// режимы (например, слова) передают свой обработчик в start().
// points — только у заданий, где баллов больше одного (complete_words).
export type QuizRecorder = (
    id: number,
    correct: boolean,
    points?: AttemptPoints,
) => void | Promise<void>;

// нормализованный вопрос, с которым работает движок
export type QuizItem = {
    task: { id: number; task_text: string | null; type: string };
    material: QuizMaterial | null;
    options: QuizOption[];
    fill: { text: string; blanks: QuizBlank[] } | null;
    sentence: BuildSentenceContent | null;
};

// Сколько баллов даёт вопрос: у complete_words — по одному за слово.
function maxPoints(item: QuizItem): number {
    return item.task.type === COMPLETE_WORDS_TYPE
        ? (item.fill?.blanks.length ?? 0)
        : 1;
}

// Части build_sentence вперемешку, но не в готовом верном порядке.
function shuffleChunks(content: BuildSentenceContent): string[] {
    const chunks = [...content.chunks, ...(content.extra ?? [])];
    for (let i = chunks.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [chunks[i], chunks[j]] = [chunks[j]!, chunks[i]!];
    }
    if (isReplyCorrect(content, chunks.slice(0, content.chunks.length)))
        chunks.push(chunks.shift()!);
    return chunks;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

// Тело запроса с попыткой: /api/attempts и /api/assignments/:id/attempts.
export function attemptBody(
    task_id: number,
    correct: boolean,
    points?: AttemptPoints,
) {
    return points
        ? { task_id, score: points.score, max_score: points.max }
        : { task_id, correct };
}

export const useQuizStore = defineStore('quiz', () => {
    const items = ref<QuizItem[]>([]);
    const index = ref(0);
    const selected = ref<number[]>([]); // choice: индексы выбранных вариантов
    const inputs = ref<string[]>([]); // fill_blank, complete_words: текст по каждому пропуску
    const bank = ref<string[]>([]); // build_sentence: части вперемешку
    const placed = ref<(number | null)[]>([]); // по местам: индекс части в bank
    const checked = ref(false);
    const finished = ref(false);
    const correctCount = ref(0); // набрано баллов, из totalPoints
    let recorder: QuizRecorder | null = null;

    const current = computed<QuizItem | null>(
        () => items.value[index.value] ?? null,
    );
    const isLast = computed(() => index.value >= items.value.length - 1);
    const isFill = computed(() => current.value?.task.type === 'fill_blank');
    const isWords = computed(
        () => current.value?.task.type === COMPLETE_WORDS_TYPE,
    );
    const isSentence = computed(() => !!current.value?.sentence);
    const totalPoints = computed(() =>
        items.value.reduce((sum, item) => sum + maxPoints(item), 0),
    );
    const currentWords = computed(() =>
        isWords.value && current.value?.fill
            ? completeWordsTokens(current.value.fill)
            : [],
    );

    // "...{1}...{2}..." -> части для рендера (blank: -1 = обычный текст).
    // blank = порядковый номер пропуска (rank), а не само число в {} —
    // поэтому любая нумерация ({1},{3}) совпадает с компактным blanks[].
    const currentParts = computed(() => {
        const text = current.value?.fill?.text ?? '';
        const order = [
            ...new Set([...text.matchAll(/\{(\d+)\}/g)].map(m => Number(m[1]))),
        ].sort((a, b) => a - b);
        return text
            .split(/(\{\d+\})/)
            .filter(s => s !== '')
            .map(seg => {
                const m = seg.match(/^\{(\d+)\}$/);
                return m
                    ? {
                          value: null as string | null,
                          blank: order.indexOf(Number(m[1])),
                      }
                    : { value: seg as string | null, blank: -1 };
            });
    });

    function isBlankCorrect(i: number): boolean {
        const blank = current.value?.fill?.blanks[i];
        if (!blank) return false;
        const val = norm(inputs.value[i] ?? '');
        return val !== '' && blank.accept.some(a => norm(a) === val);
    }

    const isAnswerCorrect = computed(() => {
        if (!current.value) return false;
        if (isFill.value || isWords.value) {
            const blanks = current.value.fill?.blanks ?? [];
            return blanks.length > 0 && blanks.every((_, i) => isBlankCorrect(i));
        }
        if (current.value.sentence)
            return isReplyCorrect(
                current.value.sentence,
                placed.value.map(i => (i === null ? null : (bank.value[i] ?? null))),
            );
        const correct = current.value.options
            .map((o, i) => (o.correct ? i : -1))
            .filter(i => i !== -1)
            .sort((a, b) => a - b);
        const sel = [...selected.value].sort((a, b) => a - b);
        return (
            correct.length > 0 &&
            correct.length === sel.length &&
            correct.every((v, i) => v === sel[i])
        );
    });

    const currentPoints = computed<AttemptPoints>(() => {
        if (!current.value) return { score: 0, max: 0 };
        const score = isWords.value
            ? (current.value.fill?.blanks ?? []).filter((_, i) => isBlankCorrect(i))
                  .length
            : Number(isAnswerCorrect.value);
        return { score, max: maxPoints(current.value) };
    });

    const canAct = computed(() => {
        if (checked.value) return true;
        // Слово, которое не угадать, можно оставить пустым.
        if (isWords.value) return inputs.value.some(v => v.trim() !== '');
        if (isFill.value) {
            const blanks = current.value?.fill?.blanks ?? [];
            return (
                blanks.length > 0 &&
                blanks.every((_, i) => (inputs.value[i] ?? '').trim() !== '')
            );
        }
        if (isSentence.value) return placed.value.every(i => i !== null);
        return selected.value.length > 0;
    });

    function normalizeItem(raw: QuizRawItem): QuizItem {
        const c = raw.task.content;
        return {
            task: {
                id: raw.task.id,
                task_text: raw.task.task_text,
                type: raw.task.type,
            },
            material: raw.material,
            options: c?.options ?? [],
            fill:
                raw.task.type === 'fill_blank' ||
                raw.task.type === COMPLETE_WORDS_TYPE
                    ? { text: c?.text ?? '', blanks: c?.blanks ?? [] }
                    : null,
            sentence:
                raw.task.type === BUILD_SENTENCE_TYPE && c?.text && c.chunks
                    ? { ...c, text: c.text, chunks: c.chunks }
                    : null,
        };
    }

    function resetAnswer() {
        selected.value = [];
        const blanks = current.value?.fill?.blanks.length ?? 0;
        inputs.value = Array.from({ length: blanks }, () => '');
        const sentence = current.value?.sentence;
        bank.value = sentence ? shuffleChunks(sentence) : [];
        placed.value = sentence ? sentence.chunks.map(() => null) : [];
    }

    // Часть — на место slot (по умолчанию первое свободное). Занятое место:
    // части меняются местами, а если новая взята из общего ряда — прежняя
    // возвращается туда.
    function placeChunk(chunk: number, slot = placed.value.indexOf(null)) {
        if (checked.value || slot < 0 || slot >= placed.value.length) return;
        const from = placed.value.indexOf(chunk);
        if (from !== -1) placed.value[from] = placed.value[slot] ?? null;
        placed.value[slot] = chunk;
    }

    function removeChunk(chunk: number) {
        const from = placed.value.indexOf(chunk);
        if (!checked.value && from !== -1) placed.value[from] = null;
    }

    // Закончить раньше (вышло время): оставшиеся вопросы баллов не дают.
    function finish() {
        finished.value = true;
    }

    // Загрузить новый набор вопросов и сбросить прохождение.
    function start(raw: QuizRawItem[], opts?: { record?: QuizRecorder }) {
        recorder = opts?.record ?? null;
        items.value = raw.map(normalizeItem);
        index.value = 0;
        checked.value = false;
        finished.value = false;
        correctCount.value = 0;
        resetAnswer();
    }

    function toggle(i: number) {
        if (checked.value || isFill.value || isWords.value || isSentence.value) return;
        if (current.value?.task.type === 'multiple_choice') {
            const at = selected.value.indexOf(i);
            if (at === -1) selected.value.push(i);
            else selected.value.splice(at, 1);
        } else {
            selected.value = [i];
        }
    }

    // Каждый ответ фиксируем в task_attempts: это фундамент для прогресса,
    // повторения тем и аналитики (сервер заодно обновляет user_stats).
    // Ошибка записи не должна ломать прохождение.
    async function recordAttempt(
        task_id: number,
        correct: boolean,
        points?: AttemptPoints,
    ) {
        try {
            await $fetch('/api/attempts', {
                method: 'POST',
                body: attemptBody(task_id, correct, points),
            });
        } catch (err) {
            console.error('attempt save failed:', err);
        }
    }

    // Check -> Next -> Finish одной кнопкой.
    function primaryAction() {
        if (!current.value) return;
        if (!checked.value) {
            checked.value = true;
            correctCount.value += currentPoints.value.score;
            void (recorder ?? recordAttempt)(
                current.value.task.id,
                isAnswerCorrect.value,
                isWords.value ? currentPoints.value : undefined,
            );
            return;
        }
        if (isLast.value) {
            finished.value = true;
            return;
        }
        index.value++;
        checked.value = false;
        resetAnswer();
    }

    return {
        items,
        index,
        selected,
        inputs,
        bank,
        placed,
        checked,
        finished,
        correctCount,
        current,
        isLast,
        isFill,
        isWords,
        isSentence,
        totalPoints,
        currentPoints,
        currentWords,
        isAnswerCorrect,
        canAct,
        currentParts,
        start,
        toggle,
        placeChunk,
        removeChunk,
        finish,
        primaryAction,
        isBlankCorrect,
    };
});
