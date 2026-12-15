<template>
    <div class="flex flex-col gap-6">
        <!-- Свободная тренировка: выбор типа текста (у TOEFL их два) и темы —
             только типы, у которых есть темы. Пока текст не проверен,
             переключение заблокировано — чтобы не потерять написанное. -->
        <div
            v-if="selectable && freeTypes.length"
            class="flex flex-wrap items-center justify-between gap-2"
        >
            <div v-if="freeTypes.length > 1" class="flex flex-wrap gap-1.5">
                <button
                    v-for="t in freeTypes"
                    :key="t.key"
                    type="button"
                    class="cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    :class="
                        t.key === type.key
                            ? 'bg-emerald-600 text-white'
                            : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                    "
                    :disabled="(locked && t.key !== type.key) || loadingTopic"
                    :title="locked ? 'Check or clear your text to switch' : undefined"
                    @click="selectType(t.key)"
                >
                    {{ t.label }} · {{ t.minutes }} min
                </button>
            </div>
            <button
                type="button"
                class="btn-ghost ml-auto"
                :disabled="locked || loadingTopic"
                :title="locked ? 'Check or clear your text to switch' : undefined"
                @click="nextPrompt"
            >
                <Icon name="tabler:refresh" :size="16" />
                Another topic
            </button>
        </div>

        <!-- Тема грузится: задание не показываем, таймер не идёт -->
        <div v-if="loadingTopic" class="flex justify-center py-16">
            <Icon
                name="tabler:loader-2"
                :size="28"
                class="animate-spin text-emerald-500"
            />
        </div>

        <!-- Тем нет или тема не загрузилась -->
        <p
            v-else-if="!prompt"
            class="rounded-2xl bg-neutral-50 p-6 text-center text-sm text-neutral-500"
        >
            {{ emptyMessage }}
        </p>

        <template v-else>
            <!-- Тип, требования и таймер. Липкая — таймер виден при прокрутке.
                 sticky отсчитывается от внутреннего отступа main (p-4/sm:p-6/lg:p-8
                 в layouts/default.vue), поэтому top отрицательный — панель
                 прилипает к самому краю карточки и закрывает текст под собой. -->
            <div
                class="sticky -top-4 z-10 -mx-2 flex items-center justify-between gap-3 bg-white/95 px-2 py-2.5 backdrop-blur sm:-top-6 lg:-top-8"
            >
                <div class="min-w-0">
                    <p class="truncate text-sm font-semibold text-neutral-900">
                        {{ type.label }}
                    </p>
                    <p class="text-xs text-neutral-500">
                        {{ type.minutes }} min · {{ wordsRule }}
                    </p>
                </div>
                <div
                    class="flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-base font-bold tabular-nums transition-colors"
                    :class="timerClass"
                    role="timer"
                    :aria-label="`Time left ${timerLabel}`"
                >
                    <Icon
                        :name="review ? 'tabler:clock-check' : 'tabler:clock-hour-3'"
                        :size="18"
                    />
                    {{ timerLabel }}
                </div>
            </div>

            <!-- Задание -->
            <div class="flex flex-col gap-4">
                <p class="text-sm leading-6 text-neutral-500">
                    {{ type.instructions }}
                </p>
                <p
                    class="text-lg leading-snug font-semibold whitespace-pre-line text-neutral-900 sm:text-xl"
                >
                    {{ prompt.text }}
                </p>

                <!-- TOEFL email: что упомянуть -->
                <ul v-if="prompt.points?.length" class="flex flex-col gap-2">
                    <li
                        v-for="p in prompt.points"
                        :key="p"
                        class="flex items-start gap-2.5 text-[15px] leading-6 text-neutral-700"
                    >
                        <span
                            class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                        />
                        {{ p }}
                    </li>
                </ul>

                <!-- TOEFL discussion: ответы других студентов -->
                <div v-if="prompt.posts?.length" class="flex flex-col gap-2.5">
                    <div
                        v-for="post in prompt.posts"
                        :key="post.author"
                        class="flex gap-3 rounded-xl bg-neutral-50 p-4"
                    >
                        <span
                            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700"
                        >
                            {{ post.author[0] }}
                        </span>
                        <div class="min-w-0">
                            <p class="text-sm font-semibold text-neutral-900">
                                {{ post.author }}
                            </p>
                            <p class="mt-0.5 text-[15px] leading-6 text-neutral-600">
                                {{ post.text }}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Время вышло: как на экзамене, текст закрывается -->
            <div
                v-if="timeUp && !review"
                class="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 text-amber-900 sm:flex-row sm:items-center sm:justify-between"
            >
                <p class="flex items-start gap-2 text-sm font-medium">
                    <Icon
                        name="tabler:alarm"
                        :size="18"
                        class="mt-px shrink-0"
                    />
                    {{
                        overtime
                            ? 'Time is up. You are writing over the limit.'
                            : 'Time is up. In the real test your text would be submitted now.'
                    }}
                </p>
                <button
                    v-if="!overtime"
                    type="button"
                    class="btn-ghost shrink-0 text-amber-900 hover:bg-amber-100 hover:text-amber-950"
                    @click="overtime = true"
                >
                    Keep writing
                </button>
            </div>

            <!-- Writing area -->
            <div
                class="rounded-2xl border border-neutral-200 p-4 transition-colors focus-within:border-emerald-500"
                :class="frozen ? 'bg-neutral-50' : 'bg-white'"
            >
                <textarea
                    v-model="text"
                    :rows="type.minutes <= 10 ? 8 : 12"
                    :readonly="frozen"
                    class="w-full resize-y border-0 bg-transparent p-2 text-base leading-7 text-neutral-800 outline-none placeholder:text-neutral-400"
                    :placeholder="type.placeholder"
                />
                <p
                    class="px-2 text-right text-xs font-medium"
                    :class="
                        wordsGoal && wordCount >= wordsGoal
                            ? 'text-emerald-600'
                            : 'text-neutral-400'
                    "
                >
                    {{ wordCount }}{{ wordsGoal ? ` / ${wordsGoal}` : '' }} words
                </p>
            </div>

            <button
                class="btn w-full py-3.5 text-base"
                :disabled="!text.trim() || loading"
                @click="submit"
            >
                {{ loading ? 'Checking…' : 'Check my text' }}
            </button>

            <p v-if="error" class="text-sm font-semibold text-red-500">
                {{ error }}
            </p>

            <!-- Сколько времени ушло на текст -->
            <p
                v-if="review && usedSec !== null"
                class="flex items-center gap-2 text-sm font-semibold"
                :class="usedSec > durationSec ? 'text-red-600' : 'text-neutral-600'"
            >
                <Icon name="tabler:clock" :size="16" />
                {{
                    usedSec > durationSec
                        ? `${formatClock(usedSec - durationSec)} over the ${type.minutes}-minute limit`
                        : `Written in ${formatClock(usedSec)} of ${type.minutes} min`
                }}
            </p>
            <!-- Review -->
            <template v-if="review">
                <!-- Примерный уровень текста -->
                <div
                    v-if="review.assessment"
                    class="flex items-start gap-4 rounded-2xl bg-emerald-50 p-4 sm:p-5"
                >
                    <span
                        v-if="review.assessment.cefr"
                        class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-xl font-bold text-emerald-700 shadow-sm"
                    >
                        {{ review.assessment.cefr }}
                    </span>
                    <div class="min-w-0">
                        <p class="text-xs font-semibold text-emerald-700/70">
                            Approximate level
                        </p>
                        <p class="mt-0.5 text-base font-semibold text-emerald-900">
                            {{ assessmentLabel }}
                        </p>
                        <p
                            v-if="review.assessment.comment"
                            class="mt-1 text-sm leading-6 text-emerald-900/80"
                        >
                            {{ review.assessment.comment }}
                        </p>
                    </div>
                </div>

                <!-- Text with highlighted mistakes -->
                <div class="border-t border-neutral-200 pt-6">
                    <p class="mb-3 text-base font-semibold text-neutral-900">
                        Your text
                    </p>
                    <p
                        class="whitespace-pre-wrap leading-7 text-neutral-700"
                    >
                        <template v-for="(part, i) in parts" :key="i">
                            <span v-if="part.type === 'text'">{{
                                part.value
                            }}</span>
                            <span
                                v-else
                                class="rounded bg-red-100 px-0.5 font-semibold text-red-600 underline decoration-wavy decoration-red-400"
                            >
                                {{ part.value }}<sup class="text-[10px]">{{
                                    part.n
                                }}</sup>
                            </span>
                        </template>
                    </p>
                </div>

                <!-- Corrections -->
                <div v-if="review.mistakes.length" class="flex flex-col gap-3">
                    <div
                        v-for="(m, i) in review.mistakes"
                        :key="i"
                        class="rounded-xl bg-neutral-50 p-4"
                    >
                        <p class="flex items-center gap-2.5">
                            <span
                                class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-xs font-bold text-red-600"
                            >
                                {{ i + 1 }}
                            </span>
                            <span class="font-semibold text-red-500 line-through">
                                {{ m.mistake }}
                            </span>
                        </p>
                        <p class="mt-2 text-sm leading-6 text-neutral-600">
                            {{ m.explanation }}
                        </p>
                        <p class="mt-1.5 text-sm font-semibold text-emerald-600">
                            {{ m.proposition }}
                        </p>
                    </div>
                </div>

                <p
                    v-else
                    class="flex items-center gap-2 text-sm font-semibold text-emerald-600"
                >
                    <Icon name="tabler:circle-check-filled" :size="18" />
                    No mistakes found, great job!
                </p>

                <!-- Эталон на эту тему — после всех исправлений -->
                <div v-if="prompt.sample" class="border-t border-neutral-200 pt-6">
                    <p class="text-base font-semibold text-neutral-900">
                        Model answer
                    </p>
                    <p class="mt-1 text-sm text-neutral-500">
                        A high-scoring answer to this task. Compare its structure,
                        linking words and vocabulary with your text.
                    </p>
                    <p
                        class="mt-4 rounded-2xl bg-sky-50 p-4 leading-7 whitespace-pre-line text-sky-950 ring-1 ring-sky-100 sm:p-5"
                    >
                        {{ prompt.sample }}
                    </p>
                </div>
            </template>

            <!-- Свободная тренировка: следующее задание -->
            <button
                v-if="review && selectable"
                type="button"
                class="btn-ghost self-center"
                @click="nextPrompt"
            >
                <Icon name="tabler:refresh" :size="16" />
                Write another
            </button>
        </template>
    </div>
</template>

<script setup lang="ts">
import { EXAM_LABELS, type ExamValue } from '#shared/utils/exams';
import {
    findWritingType,
    pickWritingTopic,
    writingPromptText,
    writingTypes,
    type WritingPrompt,
    type WritingTopicIndex,
} from '#shared/utils/writing';

// Дневная сессия передаёт тип и задание (task, promptId); у сессий,
// созданных до появления типов, есть только topic. Без пропсов —
// свободная тренировка: тип и случайная тема выбираются здесь.
const props = defineProps<{
    task?: string;
    promptId?: string;
    topic?: string;
}>();
const emit = defineEmits<{ done: [] }>();

const examStore = useExamStore();

// Shape returned by POST /api/gpt/rec
type Mistake = {
    mistake: string; // the erroneous fragment
    explanation: string; // why it is wrong
    proposition: string; // how it should be corrected
};
// Примерный уровень всего текста: CEFR + балл по шкале экзамена.
type Assessment = {
    cefr: string | null; // A1–C2
    score: string | null; // "6.5", "4.5", "TDN 4"
    scale: string; // "IELTS band", "TOEFL band", "TestDaF"
    comment: string;
};
type Review = {
    text_with_ankors: string; // original text with {n} anchors at each mistake
    mistakes: Mistake[];
    assessment: Assessment | null;
};

type Part =
    | { type: 'text'; value: string }
    | { type: 'mistake'; value: string; n: number };

const selectable = computed(() => !props.task && !props.promptId && !props.topic);

// Выбор свободной тренировки в useState: тема сохраняется, если уйти со
// страницы и вернуться.
const freeType = useState<string | null>('writing-free-type', () => null);
const freePrompt = useState<string | null>('writing-free-prompt', () => null);

// Темы — из БД (у TestDaF ещё встроенные): индекс id по типам и одна
// выбранная тема. Пока тема грузится, задание не показываем и таймер не идёт.
const topics = useWritingTopics();
const topicIndex = ref<WritingTopicIndex | null>(null);
const prompt = ref<WritingPrompt | null>(null);
const loadingTopic = ref(true);

const types = computed(() => writingTypes(examStore.exam));
// Свободная тренировка: только типы, у которых есть темы.
const freeTypes = computed(() => {
    const index = topicIndex.value;
    return index ? types.value.filter(t => index[t.key]?.length) : [];
});
const type = computed(() =>
    findWritingType(
        examStore.exam,
        selectable.value ? freeType.value : props.task,
    ),
);

const emptyMessage = computed(() => {
    if (!selectable.value)
        return "Couldn't load this task. Please try again later.";
    if (!freeTypes.value.length)
        return `No writing topics for ${EXAM_LABELS[examStore.exam as ExamValue] ?? examStore.exam} yet.`;
    return "Couldn't load the topic. Try another one.";
});

// Номер последней загрузки: ответ на старый запрос (сменили экзамен,
// тип или тему, пока ждали) не перебьёт новый выбор.
let loadSeq = 0;

// Индекс тем (свободная тренировка) или тема сессии -> тема -> таймер.
async function prepare() {
    const seq = ++loadSeq;
    const exam = examStore.exam;
    loadingTopic.value = true;
    countdown.stop();

    // Дневная сессия: тема по id. У сессий до тем в БД и у удалённых тем —
    // сохранённый текст задания.
    if (!selectable.value) {
        const found = props.promptId
            ? await topics.topic(exam, props.promptId)
            : null;
        if (seq !== loadSeq) return;
        showTopic(found ?? (props.topic ? { id: 'legacy', text: props.topic } : null));
        return;
    }

    const index = await topics.index(exam);
    if (seq !== loadSeq) return;
    topicIndex.value = index;
    // Сохранённые тип и тема — если они ещё есть, иначе первый тип с темами
    // и случайная тема.
    if (!freeTypes.value.some(t => t.key === freeType.value))
        freeType.value = freeTypes.value[0]?.key ?? null;
    const key = freeType.value;
    const kept =
        key && freePrompt.value && index[key]!.includes(freePrompt.value)
            ? freePrompt.value
            : null;
    const id = kept ?? (key ? pickWritingTopic(index, key) : null);
    const found = id ? await topics.topic(exam, id) : null;
    if (seq !== loadSeq) return;
    showTopic(found);
}

// Свободная тренировка: случайная тема типа, по возможности не текущая.
async function openTopic(key: string, exceptId?: string | null) {
    const index = topicIndex.value;
    if (!index) return;
    const seq = ++loadSeq;
    const exam = examStore.exam;
    freeType.value = key;
    loadingTopic.value = true;
    countdown.stop();
    const id = pickWritingTopic(index, key, exceptId);
    const found = id ? await topics.topic(exam, id) : null;
    if (seq !== loadSeq) return;
    showTopic(found);
}

// Новая тема — заново и с полным временем.
function showTopic(found: WritingPrompt | null) {
    prompt.value = found;
    if (selectable.value) freePrompt.value = found?.id ?? null;
    loadingTopic.value = false;
    reset();
}

const text = ref('');
const loading = ref(false);
const error = ref('');
const review = ref<Review | null>(null);
// Текст по этой теме уже проверяли: повторная проверка не идёт в статистику.
const checkedOnce = ref(false);

// --- таймер ---
const countdown = useCountdown();
// После «Keep writing» таймер показывает время сверх лимита.
const overtime = ref(false);
// Время на момент отправки на проверку.
const usedSec = ref<number | null>(null);

const durationSec = computed(() => type.value.minutes * 60);
// До старта (SSR) показываем полный лимит.
const remaining = computed(() =>
    countdown.durationSec.value
        ? countdown.remainingSec.value
        : durationSec.value,
);
const timeUp = computed(() => countdown.expired.value);
// Текст закрыт, пока студент не выбрал «Keep writing».
const frozen = computed(() => timeUp.value && !overtime.value && !review.value);

const timerLabel = computed(() => {
    if (remaining.value >= 0) return formatClock(remaining.value);
    return overtime.value ? `+${formatClock(remaining.value)}` : '0:00';
});
const timerClass = computed(() => {
    if (review.value) return 'bg-neutral-100 text-neutral-600';
    if (remaining.value <= 60) return 'bg-red-50 text-red-600';
    if (remaining.value <= durationSec.value * 0.2)
        return 'bg-amber-50 text-amber-700';
    return 'bg-emerald-50 text-emerald-700';
});

// --- объём ---
const wordCount = computed(() =>
    text.value.trim() ? text.value.trim().split(/\s+/).length : 0,
);
const wordsGoal = computed(
    () => type.value.minWords ?? type.value.targetWords ?? null,
);
const wordsRule = computed(() => {
    if (type.value.minWords) return `at least ${type.value.minWords} words`;
    if (type.value.targetWords) return `aim for ${type.value.targetWords}+ words`;
    return 'no word minimum';
});

// «CEFR B2 · ≈ IELTS band 6.5»
const assessmentLabel = computed(() => {
    const a = review.value?.assessment;
    if (!a) return '';
    return [
        a.cefr ? `CEFR ${a.cefr}` : null,
        a.score ? `≈ ${a.scale} ${a.score}` : null,
    ]
        .filter(Boolean)
        .join(' · ');
});

// Написанное, но не проверенное — не даём потерять переключением.
const locked = computed(() => !!text.value.trim() && !review.value);

function reset() {
    text.value = '';
    review.value = null;
    checkedOnce.value = false;
    error.value = '';
    overtime.value = false;
    usedSec.value = null;
    if (prompt.value) countdown.start(type.value.minutes);
}

watch(
    () => examStore.exam,
    () => {
        if (!selectable.value) return;
        freeType.value = null;
        void prepare();
    },
);
// Другая тема дневной сессии — загрузить заново.
watch(
    () => [props.task, props.promptId, props.topic],
    () => {
        if (!selectable.value) void prepare();
    },
);

onMounted(prepare);

function selectType(key: string) {
    if (key === type.value.key || locked.value) return;
    void openTopic(key);
}

function nextPrompt() {
    void openTopic(type.value.key, prompt.value?.id);
}

// Split the reviewed text into plain segments and highlighted mistakes.
// Each {n} anchor sits right after its mistake, so we colour the matching
// `mistakes[n-1].mistake` fragment in the preceding text.
const parts = computed<Part[]>(() => {
    const src = review.value?.text_with_ankors ?? '';
    const mistakes = review.value?.mistakes ?? [];
    const out: Part[] = [];
    const re = /\{(\d+)\}/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) {
        const n = Number(m[1]);
        const segment = src.slice(last, m.index);
        const frag = mistakes[n - 1]?.mistake ?? '';
        const pos = frag ? segment.lastIndexOf(frag) : -1;
        if (pos !== -1) {
            if (pos > 0) out.push({ type: 'text', value: segment.slice(0, pos) });
            out.push({ type: 'mistake', value: frag, n });
            const after = segment.slice(pos + frag.length);
            if (after) out.push({ type: 'text', value: after });
        } else {
            // Fragment not found in the text — show the number as a marker.
            if (segment) out.push({ type: 'text', value: segment });
            out.push({ type: 'mistake', value: `[${n}]`, n });
        }
        last = m.index + m[0].length;
    }
    if (last < src.length) out.push({ type: 'text', value: src.slice(last) });
    return out;
});

async function submit() {
    if (!prompt.value || !text.value.trim() || loading.value) return;
    loading.value = true;
    error.value = '';
    review.value = null;
    const used = countdown.elapsedSec.value;

    try {
        review.value = await $fetch<Review>('/api/gpt/rec', {
            method: 'POST',
            body: {
                exam: examStore.exam,
                task: type.value.key,
                topic: writingPromptText(prompt.value),
                text: text.value.trim(),
                recheck: checkedOnce.value,
            },
        });
        checkedOnce.value = true;
        countdown.stop();
        usedSec.value = used;
        emit('done');
    } catch (e) {
        error.value =
            e instanceof Error ? e.message : 'Failed to check the text';
    } finally {
        loading.value = false;
    }
}
</script>
