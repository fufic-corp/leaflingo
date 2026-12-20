<template>
    <div ref="page" class="flex min-h-full w-full flex-col">
        <!-- Top bar: exit + progress. lg:pr — справа переключатель экзамена
             (layouts/default.vue), он поверх страницы -->
        <div class="mx-auto flex w-full max-w-5xl items-center gap-4 lg:pr-32">
            <NuxtLink
                to="/practice"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
            >
                <Icon name="tabler:x" :size="20" />
            </NuxtLink>

            <template v-if="showBar">
                <span
                    v-if="isDaily"
                    class="shrink-0 text-sm font-semibold text-neutral-400"
                    :class="{ 'max-sm:hidden': isSentences }"
                >
                    {{ currentLabel }}
                </span>
                <div
                    class="h-2.5 flex-1 overflow-hidden rounded-full bg-neutral-100"
                >
                    <div
                        class="h-full rounded-full bg-emerald-500 transition-all"
                        :style="{
                            width: `${((index + 1) / items.length) * 100}%`,
                        }"
                    />
                </div>
                <span class="shrink-0 text-sm font-semibold text-neutral-400">
                    {{ index + 1 }}/{{ items.length }}
                </span>
                <span
                    v-if="countdown.durationSec.value"
                    class="flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold tabular-nums transition-colors"
                    :class="
                        countdown.remainingSec.value <= 60
                            ? 'bg-red-50 text-red-600'
                            : 'bg-emerald-50 text-emerald-700'
                    "
                    role="timer"
                    :aria-label="`Time left ${timerLabel}`"
                >
                    <Icon name="tabler:clock-hour-3" :size="16" />
                    {{ timerLabel }}
                </span>
            </template>
            <span v-else class="text-sm font-semibold text-neutral-400">
                {{ currentLabel }}
            </span>
        </div>

        <!-- Writing: свободная тренировка -->
        <template v-if="part === 'writing'">
            <TaskStartGate
                v-if="showStartGate"
                :label="currentLabel"
                v-model:untimed="untimed"
                :minutes="writingMinutes"
                @start="timedStarted = true"
            />
            <WritingTask
                v-else
                :untimed="untimed"
                class="mx-auto w-full max-w-2xl py-8"
            />
        </template>

        <!-- Дневная сессия: куски по порядку -->
        <template v-else-if="isDaily">
            <div
                v-if="loading"
                class="flex flex-1 items-center justify-center"
            >
                <Icon
                    name="tabler:loader-2"
                    :size="28"
                    class="animate-spin text-emerald-500"
                />
            </div>

            <!-- Вся сессия пройдена -->
            <div
                v-else-if="sessionComplete"
                class="flex flex-1 flex-col items-center justify-center gap-6"
            >
                <div
                    class="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
                >
                    <Icon name="tabler:check" :size="42" />
                </div>
                <div class="text-center">
                    <p
                        class="text-2xl font-bold tracking-tight text-neutral-900"
                    >
                        Session complete
                    </p>
                    <p v-if="sessionScore" class="mt-1 text-sm text-neutral-500">
                        {{ sessionScore }} correct answers today
                    </p>
                </div>
                <NuxtLink to="/practice" class="btn px-6 py-3">
                    Back to practice
                </NuxtLink>
            </div>

            <!-- Кусок writing -->
            <TaskStartGate
                v-else-if="currentKey === 'writing' && showStartGate"
                :label="currentLabel"
                v-model:untimed="untimed"
                :minutes="writingMinutes"
                @start="startTimed"
            />
            <template v-else-if="currentKey === 'writing' && !isSentences">
                <!-- key: следующее задание — с чистым текстом и таймером -->
                <WritingTask
                    :key="writingStep"
                    :task="dailyWriting?.task"
                    :prompt-id="dailyWriting?.prompt_id"
                    :topic="dailyWriting?.topic"
                    :untimed="untimed"
                    class="mx-auto w-full max-w-2xl py-8"
                    @done="onWritingDone()"
                />
                <div v-if="writingDone" class="mx-auto pb-10">
                    <button
                        v-if="nextWriting"
                        class="btn px-6 py-3"
                        @click="nextWritingTask"
                    >
                        Next task: {{ nextWriting.label }}
                        <Icon name="tabler:arrow-right" :size="16" />
                    </button>
                    <button v-else class="btn px-6 py-3" @click="advance">
                        {{ isLastPart ? 'Finish session' : 'Continue' }}
                    </button>
                </div>
            </template>

            <!-- Квиз-кусок или реплики из частей внутри writing -->
            <template v-else>
                <div
                    v-if="finished"
                    class="flex flex-1 flex-col items-center justify-center gap-8"
                >
                    <Result :total="totalPoints" :correct="correctCount" />
                    <button
                        v-if="isSentences && nextWriting"
                        class="btn px-6 py-3"
                        @click="nextWritingTask"
                    >
                        Next task: {{ nextWriting.label }}
                        <Icon name="tabler:arrow-right" :size="16" />
                    </button>
                    <button v-else class="btn px-6 py-3" @click="advance">
                        {{
                            isLastPart
                                ? 'Finish session'
                                : `Continue: ${nextLabel}`
                        }}
                    </button>
                </div>
                <QuizTimeUp v-else-if="timeUp" @continue="keepGoing" />
                <QuizStage v-else />
            </template>
        </template>

        <!-- Свободная тренировка: reading / listening / complete-words /
             build-sentence / words -->
        <template v-else>
            <div
                v-if="loading"
                class="flex flex-1 items-center justify-center"
            >
                <Icon
                    name="tabler:loader-2"
                    :size="28"
                    class="animate-spin text-emerald-500"
                />
            </div>

            <div
                v-else-if="!items.length"
                class="flex flex-1 flex-col items-center justify-center gap-4"
            >
                <p class="text-sm text-neutral-500">
                    {{
                        part === 'words'
                            ? 'No words for this exam yet.'
                            : 'No tasks for this exam yet.'
                    }}
                </p>
                <NuxtLink to="/practice" class="btn">
                    Back to practice
                </NuxtLink>
            </div>

            <div
                v-else-if="finished"
                class="flex flex-1 flex-col items-center justify-center gap-8"
            >
                <Result :total="totalPoints" :correct="correctCount" />
                <NuxtLink to="/practice" class="btn px-6 py-3">
                    Back to practice
                </NuxtLink>
            </div>

            <TaskStartGate
                v-else-if="showStartGate"
                v-model:untimed="untimed"
                :label="currentLabel"
                :minutes="BUILD_SENTENCE_MINUTES"
                @start="startTimed"
            />

            <QuizTimeUp v-else-if="timeUp" @continue="keepGoing" />

            <QuizStage v-else />
        </template>
    </div>
</template>

<script setup lang="ts">
import {
    BUILD_SENTENCE_MINUTES,
    BUILD_SENTENCE_SIZE,
    BUILD_SENTENCE_TYPE,
} from '#shared/utils/build-sentence';
import { COMPLETE_WORDS_TYPE } from '#shared/utils/complete-words';
import {
    dailyWritingTasks,
    findWritingType,
    writingTypes,
    type DailyWritingTask,
} from '#shared/utils/writing';
import type { Database } from '~/types/database.types';
import type { QuizRawItem } from '~/stores/quiz';

// Единая страница прохождения: /session/reading и /session/listening —
// свободная тренировка на случайных заданиях, /session/complete-words —
// тексты с пропущенными буквами (TOEFL), /session/build-sentence — реплики из
// частей (TOEFL, с таймером), /session/writing — эссе,
// /session/words — тест на 10 слов (SM-2 повторение, ?topic= — тема),
// /session/daily — плеер дневной сессии: идёт по кускам сохранённого на
// день плана (весь план или один кусок через ?part=), отмечая прогресс.

const PART_LABELS: Record<string, string> = {
    daily: 'Daily session',
    reading: 'Reading',
    listening: 'Listening',
    writing: 'Writing',
    words: 'Words',
    'complete-words': 'Complete the words',
    'build-sentence': 'Build a sentence',
};
type PartKey =
    | 'daily'
    | 'reading'
    | 'listening'
    | 'writing'
    | 'words'
    | 'complete-words'
    | 'build-sentence';

definePageMeta({
    validate: route =>
        [
            'daily',
            'reading',
            'listening',
            'writing',
            'words',
            'complete-words',
            'build-sentence',
        ].includes(route.params.part as string),
});

const QUIZ_SIZE = 20;
const COMPLETE_WORDS_SIZE = 2; // текстов за раз: по 10 слов — те же 20 баллов

const route = useRoute();
const supabase = useSupabaseClient<Database>();
const examStore = useExamStore();
const sessionStore = useSessionStore();
const writingTopics = useWritingTopics();

const part = computed(() => route.params.part as PartKey);
const isDaily = computed(() => part.value === 'daily');

type Material = {
    id: number;
    kind: string;
    title: string;
    body: string | null;
    file_url: string | null;
};
type Opt = { text: string | null; correct: boolean };
type Content = { options?: Opt[] } | null;
type TaskRow = {
    id: number;
    task_text: string | null;
    type: string;
    material_id: number | null;
    content: Content;
    materials?: Material | null;
};
type Block = { material: Material | null; tasks: TaskRow[] };

const quiz = useQuizStore();
const { items, index, finished, correctCount, totalPoints } = storeToRefs(quiz);

const loading = ref(true);
const page = useTemplateRef<HTMLElement>('page');

// --- состояние плеера дневной сессии ---
const playlist = ref<string[]>([]);
const playIdx = ref(0);
const sessionComplete = ref(false);
const writingDone = ref(false);

const currentKey = computed(() => playlist.value[playIdx.value] ?? null);
const isLastPart = computed(
    () => playIdx.value >= playlist.value.length - 1,
);
const nextLabel = computed(() => {
    const key = playlist.value[playIdx.value + 1];
    return key ? PART_LABELS[key] : '';
});
// Writing дня — одна секция из одного или нескольких заданий подряд (у TOEFL
// реплики из частей, письмо, дискуссия). writingStep — номер текущего.
const writingTasks = computed(() =>
    dailyWritingTasks(sessionStore.parts.find(p => p.key === 'writing')),
);
const writingStep = ref(0);
const dailyWriting = computed(() => writingTasks.value[writingStep.value]);
const nextWriting = computed(() => {
    const next = writingTasks.value[writingStep.value + 1];
    return next ? writingTaskInfo(next) : null;
});
function writingTaskInfo(t: DailyWritingTask) {
    return t.task === BUILD_SENTENCE_TYPE
        ? {
              label: PART_LABELS['build-sentence'],
              minutes: BUILD_SENTENCE_MINUTES,
          }
        : findWritingType(examStore.exam, t.task);
}

// Сейчас — реплики из частей: своя тренировка или первое задание writing дня.
// Это квиз, а не текст.
const isSentences = computed(() =>
    isDaily.value
        ? currentKey.value === 'writing' &&
          dailyWriting.value?.task === BUILD_SENTENCE_TYPE
        : part.value === 'build-sentence',
);

// Части с таймером: сначала экран «Do you want to start?», само задание
// (и его таймер — WritingTask запускает его при монтировании) — после Start.
const TIMED_PARTS = ['writing', 'speaking', 'build-sentence'];
const timedStarted = ref(false);
// «Without a timer» на этом экране. useState — выбор сохраняется, пока
// студент переходит между заданиями; после перезагрузки таймер снова включён.
const untimed = useState('task-untimed', () => false);
const showStartGate = computed(() => {
    const key = isDaily.value ? currentKey.value : part.value;
    return !!key && TIMED_PARTS.includes(key) && !timedStarted.value;
});

// Таймер реплик — один на все предложения (у текстов writing свой, внутри
// WritingTask). На нуле стоит; после «Keep going» считает время сверх лимита.
const countdown = useCountdown();
const overtime = ref(false);
const timeUp = computed(() => countdown.expired.value && !overtime.value);
const timerLabel = computed(() => {
    const left = countdown.remainingSec.value;
    return `${left < 0 ? '+' : ''}${formatClock(left)}`;
});
function startTimed() {
    timedStarted.value = true;
    if (isSentences.value && !untimed.value)
        countdown.start(BUILD_SENTENCE_MINUTES);
}
function resetTimed() {
    timedStarted.value = false;
    overtime.value = false;
    countdown.reset();
}
function keepGoing() {
    overtime.value = true;
    countdown.extend();
}

// Лимит для стартового экрана writing: в дневной сессии — на все оставшиеся задания.
// В свободной тренировке тип выбирается уже внутри задания, поэтому время
// известно, только если тип один.
const writingMinutes = computed(() => {
    if (isDaily.value)
        return writingTasks.value
            .slice(writingStep.value)
            .reduce((sum, t) => sum + writingTaskInfo(t).minutes, 0);
    const types = writingTypes(examStore.exam);
    return types.length === 1 ? types[0]!.minutes : undefined;
});

const currentLabel = computed(() => {
    if (!isDaily.value) return PART_LABELS[part.value] ?? '';
    if (sessionComplete.value || !currentKey.value) return 'Daily session';
    if (currentKey.value === 'writing' && timedStarted.value && writingTasks.value.length > 1)
        return `Writing · Task ${writingStep.value + 1} of ${writingTasks.value.length}`;
    return PART_LABELS[currentKey.value] ?? 'Daily session';
});

const showBar = computed(() => {
    if (part.value === 'writing' || showStartGate.value) return false;
    if (loading.value || finished.value || !items.value.length) return false;
    if (isDaily.value)
        return (
            !sessionComplete.value &&
            (currentKey.value !== 'writing' || isSentences.value)
        );
    return true;
});

// Итог дня по квиз-кускам для финального экрана.
const sessionScore = computed(() => {
    let correct = 0;
    let total = 0;
    for (const p of Object.values(sessionStore.progress)) {
        if (typeof p?.correct === 'number' && typeof p?.total === 'number') {
            correct += p.correct;
            total += p.total;
        }
    }
    return total ? `${correct}/${total}` : '';
});

onMounted(load);
watch([part, () => examStore.exam], load);

// Квиз-кусок сессии завершён — фиксируем результат на сервере.
watch(finished, val => {
    if (!val) return;
    countdown.stop();
    if (!isDaily.value || !currentKey.value || sessionComplete.value) return;
    const result = { correct: correctCount.value, total: totalPoints.value };
    if (isSentences.value) onWritingDone(result);
    else if (currentKey.value !== 'writing')
        void sessionStore.completePart(currentKey.value, result);
});

async function load() {
    resetTimed();
    // Индекс тем writing — заранее, пока виден экран старта: WritingTask
    // дождётся этого же запроса.
    if (part.value === 'writing') {
        void writingTopics.index(examStore.exam);
        return;
    }
    if (isDaily.value) return initDaily();

    loading.value = true;
    if (part.value === 'words') {
        quiz.start(await loadWords(), { record: recordWordAnswer });
        loading.value = false;
        return;
    }
    quiz.start(
        part.value === 'complete-words'
            ? await loadCompleteWords()
            : part.value === 'build-sentence'
              ? await loadSentences()
              : await loadBySkill(part.value as 'reading' | 'listening'),
    );
    loading.value = false;
}

// --- дневная сессия ---

async function initDaily() {
    loading.value = true;
    sessionComplete.value = false;
    writingDone.value = false;

    await sessionStore.fetchToday(examStore.exam);

    // Темы writing дня — заранее, пока идут другие куски и экран старта.
    for (const t of writingTasks.value)
        if (t.prompt_id) void writingTopics.topic(examStore.exam, t.prompt_id);

    // ?part=reading — пройти только этот кусок; иначе все непройденные.
    const requested =
        typeof route.query.part === 'string' ? route.query.part : undefined;
    const keys = sessionStore.parts.map(p => p.key);
    playlist.value =
        requested && keys.includes(requested)
            ? [requested]
            : sessionStore.remaining.map(p => p.key);
    playIdx.value = 0;

    if (!playlist.value.length) {
        sessionComplete.value = true;
        loading.value = false;
        return;
    }
    await loadCurrentPart();
    loading.value = false;
}

async function loadCurrentPart() {
    writingDone.value = false;
    resetTimed();
    const key = currentKey.value;
    if (key === 'writing') {
        // Продолжаем с первого непроверенного задания; пройденный кусок —
        // заново с начала.
        const saved = sessionStore.progress.writing;
        const step = saved?.done ? 0 : (saved?.tasks_done ?? 0);
        writingStep.value = Math.min(step, writingTasks.value.length - 1);
        if (!isSentences.value) return;
    }
    if (!key) return;

    loading.value = true;
    const ids = isSentences.value
        ? dailyWriting.value?.task_ids
        : sessionStore.parts.find(p => p.key === key)?.task_ids;
    quiz.start(await loadTasksByIds(ids ?? []));
    loading.value = false;

    // Задания могли удалить после генерации — пропускаем.
    if (items.value.length) return;
    if (isSentences.value && nextWriting.value) writingStep.value++;
    else await advance();
}

async function advance() {
    if (isLastPart.value) {
        sessionComplete.value = true;
        return;
    }
    playIdx.value++;
    await loadCurrentPart();
}

// result — баллы за реплики; у текстов его нет.
function onWritingDone(result: { correct?: number; total?: number } = {}) {
    if (writingDone.value) return; // повторная проверка того же текста
    writingDone.value = true;
    void sessionStore.completePart('writing', {
        ...result,
        tasks_done: writingStep.value + 1,
    });
}

// Следующее задание writing: его таймер запускается сразу.
function nextWritingTask() {
    writingDone.value = false;
    writingStep.value++;
    // Кнопка — под длинным разбором, новое задание показываем с начала.
    page.value?.closest('main')?.scrollTo({ top: 0 });
}

// Задания сессии в сохранённом порядке (блоки материалов идут подряд).
async function loadTasksByIds(ids: number[]): Promise<QuizRawItem[]> {
    if (!ids.length) return [];
    const { data } = await supabase
        .from('tasks')
        .select(
            'id, task_text, type, material_id, content, materials(id, kind, title, body, file_url)',
        )
        .in('id', ids);
    const rows = (data ?? []) as unknown as TaskRow[];
    const byId = new Map(rows.map(r => [r.id, r]));
    return ids
        .map(id => byId.get(id))
        .filter((t): t is TaskRow => !!t)
        .map(t => ({ task: t, material: t.materials ?? null }));
}

// --- слова ---

type WordQuestion = {
    id: number;
    word: string;
    options: { text: string; correct: boolean }[];
};

async function loadWords(): Promise<QuizRawItem[]> {
    const topic =
        typeof route.query.topic === 'string' ? route.query.topic : undefined;
    try {
        const { questions } = await $fetch<{ questions: WordQuestion[] }>(
            '/api/words/quiz',
            { query: { exam: examStore.exam, topic } },
        );
        return questions.map(q => ({
            task: {
                id: q.id,
                task_text: q.word,
                type: 'word',
                content: { options: q.options },
            },
            material: null,
        }));
    } catch (err) {
        console.error('words quiz load failed:', err);
        return [];
    }
}

// Ответ по слову -> SM-2 хранилище (неправильные слова идут на повторение).
async function recordWordAnswer(wordId: number, correct: boolean) {
    try {
        await $fetch('/api/words/answer', {
            method: 'POST',
            body: { word_id: wordId, correct },
        });
    } catch (err) {
        console.error('word answer save failed:', err);
    }
}

// --- свободная тренировка ---

function shuffle<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
}

function flatten(blocks: Block[]): QuizRawItem[] {
    return blocks.flatMap(b =>
        b.tasks.map(task => ({ task, material: b.material })),
    );
}

// Случайные тексты с пропущенными буквами.
async function loadCompleteWords(): Promise<QuizRawItem[]> {
    const { data } = await supabase
        .from('tasks')
        .select('id, task_text, type, material_id, content')
        .eq('exam', examStore.exam)
        .eq('type', COMPLETE_WORDS_TYPE);
    const tasks = (data ?? []) as unknown as TaskRow[];
    return shuffle(tasks)
        .slice(0, COMPLETE_WORDS_SIZE)
        .map(task => ({ task, material: null }));
}

// Случайные реплики: сначала только id, потом выбранные задания.
async function loadSentences(): Promise<QuizRawItem[]> {
    const { data } = await supabase
        .from('tasks')
        .select('id')
        .eq('exam', examStore.exam)
        .eq('type', BUILD_SENTENCE_TYPE);
    return loadTasksByIds(
        shuffle((data ?? []).map(t => t.id)).slice(0, BUILD_SENTENCE_SIZE),
    );
}

// Свободная тренировка по скиллу, без текстов с пропущенными буквами — у них
// своя тренировка. Вопросы с материалом идут блоками
// (материал + все его вопросы подряд), одиночки — как отдельные блоки.
async function loadBySkill(
    skill: 'reading' | 'listening',
): Promise<QuizRawItem[]> {
    const { data } = await supabase
        .from('tasks')
        .select(
            'id, task_text, type, material_id, content, materials(id, kind, title, body, file_url)',
        )
        .eq('exam', examStore.exam)
        .eq('skill', skill)
        .neq('type', COMPLETE_WORDS_TYPE)
        .order('id');
    const tasks = (data ?? []) as unknown as TaskRow[];

    const blocksByMaterial = new Map<number, Block>();
    const standalone: Block[] = [];
    for (const t of tasks) {
        if (t.material_id == null || !t.materials) {
            standalone.push({ material: null, tasks: [t] });
            continue;
        }
        const block = blocksByMaterial.get(t.material_id);
        if (block) block.tasks.push(t);
        else
            blocksByMaterial.set(t.material_id, {
                material: t.materials,
                tasks: [t],
            });
    }

    return flatten(
        shuffle([...blocksByMaterial.values(), ...standalone]),
    ).slice(0, QUIZ_SIZE);
}
</script>
