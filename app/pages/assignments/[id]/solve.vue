<template>
    <div ref="page" class="flex min-h-full w-full flex-col">
        <!-- Верх: выход + прогресс -->
        <div class="mx-auto flex w-full max-w-5xl items-center gap-4">
            <NuxtLink
                :to="`/assignments/${id}`"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
            >
                <Icon name="tabler:x" :size="20" />
            </NuxtLink>
            <span class="shrink-0 truncate text-sm font-semibold text-neutral-400">{{ title }}</span>
            <template v-if="!loading && stage === 'quiz' && items.length && !finished">
                <div class="h-2.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                    <div
                        class="h-full rounded-full bg-emerald-500 transition-all"
                        :style="{ width: `${((index + 1) / items.length) * 100}%` }"
                    />
                </div>
                <span class="shrink-0 text-sm font-semibold text-neutral-400">{{ index + 1 }}/{{ items.length }}</span>
            </template>
            <span
                v-else-if="stage === 'writing' && writing.length > 1"
                class="shrink-0 text-sm font-semibold text-neutral-400"
            >
                Writing · {{ writingStep + 1 }} of {{ writing.length }}
            </span>
        </div>

        <div v-if="loading" class="flex flex-1 items-center justify-center">
            <Icon name="tabler:loader-2" :size="28" class="animate-spin text-emerald-500" />
        </div>

        <div v-else-if="error || (!items.length && !writing.length)" class="flex flex-1 flex-col items-center justify-center gap-4">
            <p class="text-sm text-neutral-500">{{ error || 'This homework has no tasks.' }}</p>
            <NuxtLink :to="`/assignments/${id}`" class="btn">Back</NuxtLink>
        </div>

        <!-- Writing: тексты по одному, после вопросов квиза -->
        <template v-else-if="stage === 'writing'">
            <TaskStartGate
                v-if="!writingStarted"
                v-model:untimed="untimed"
                label="Writing"
                :minutes="writingMinutes"
                :back-to="`/assignments/${id}`"
                @start="writingStarted = true"
            />
            <template v-else>
                <!-- key: следующее задание — с чистым текстом и таймером -->
                <WritingTask
                    :key="writingStep"
                    :assignment-id="id"
                    :exam="exam"
                    :task="writing[writingStep]!.task"
                    :prompt-id="writing[writingStep]!.promptId"
                    :untimed="untimed"
                    class="mx-auto w-full max-w-2xl py-8"
                    @done="writingDone = true"
                />
                <div v-if="writingDone" class="mx-auto pb-10">
                    <button v-if="writingStep < writing.length - 1" class="btn px-6 py-3" @click="nextWriting">
                        Next task: {{ findWritingType(exam, writing[writingStep + 1]!.task).label }}
                        <Icon name="tabler:arrow-right" :size="16" />
                    </button>
                    <NuxtLink v-else :to="`/assignments/${id}`" class="btn px-6 py-3">Finish homework</NuxtLink>
                </div>
            </template>
        </template>

        <div v-else-if="finished" class="flex flex-1 flex-col items-center justify-center gap-8">
            <Result :total="totalPoints" :correct="correctCount" />
            <p v-if="saveFailed" class="text-sm text-red-500">
                Some answers could not be saved. Check your connection and try again.
            </p>
            <button v-if="writing.length" class="btn px-6 py-3" @click="stage = 'writing'">
                Continue: Writing
                <Icon name="tabler:arrow-right" :size="16" />
            </button>
            <NuxtLink v-else :to="`/assignments/${id}`" class="btn px-6 py-3">Back to homework</NuxtLink>
        </div>

        <QuizStage v-else />
    </div>
</template>

<script setup lang="ts">
import { findWritingType, TASK_PROMPT_PREFIX, WRITING_TASK_TYPE } from '#shared/utils/writing';
import type { AttemptPoints } from '#shared/utils/homework';
import { attemptBody, type QuizRawItem, type QuizRawTask, type QuizMaterial } from '~/stores/quiz';

// Прохождение домашки теми же экранами, что и тренировка: сначала вопросы
// (движок квиза), затем письменные задания (WritingTask) по одному. Текст
// с разбором сохраняет сервер при проверке — POST /api/gpt/rec.
// По умолчанию — только ещё не отвеченные задания (продолжить);
// ?mode=all — все задания заново. Каждый ответ пишется в task_attempts
// с assignment_id через /api/assignments/:id/attempts.

type AssignmentTask = {
    id: number;
    task_text: string | null;
    type: string;
    content: QuizRawTask['content'];
    materials: QuizMaterial | null;
};
type AssignmentData = {
    assignment: { title: string };
    class: { exam: string } | null;
    role: 'tutor' | 'student';
    tasks: AssignmentTask[];
    results: Record<number, unknown>;
};

const route = useRoute();
const id = computed(() => Number(route.params.id));

const quiz = useQuizStore();
const { items, index, finished, correctCount, totalPoints } = storeToRefs(quiz);

const loading = ref(true);
const error = ref('');
const title = ref('Homework');
const saveFailed = ref(false);

const stage = ref<'quiz' | 'writing'>('quiz');
const exam = ref('');
const writing = ref<{ task: string; promptId: string }[]>([]);
const writingStep = ref(0);
const writingStarted = ref(false);
const writingDone = ref(false);
// Тот же выбор «Without a timer», что и в тренировке.
const untimed = useState('task-untimed', () => false);
const writingMinutes = computed(() =>
    writing.value.reduce((sum, w) => sum + findWritingType(exam.value, w.task).minutes, 0),
);
const page = useTemplateRef<HTMLElement>('page');

function nextWriting() {
    writingDone.value = false;
    writingStep.value++;
    // Кнопка — под длинным разбором, новое задание показываем с начала.
    page.value?.closest('main')?.scrollTo({ top: 0 });
}

async function recordAnswer(taskId: number, correct: boolean, points?: AttemptPoints) {
    try {
        await $fetch(`/api/assignments/${id.value}/attempts`, {
            method: 'POST',
            body: attemptBody(taskId, correct, points),
        });
    } catch (e) {
        console.error('assignment attempt save failed:', e);
        saveFailed.value = true;
    }
}

onMounted(async () => {
    try {
        const data = await $fetch<AssignmentData>(`/api/assignments/${id.value}`);
        title.value = data.assignment.title;
        if (data.role === 'tutor') {
            error.value = 'You are the tutor of this homework — students solve it.';
            quiz.start([]);
        } else {
            const remaining = data.tasks.filter(t => !data.results[t.id]);
            const pick = route.query.mode === 'all' || !remaining.length ? data.tasks : remaining;
            const raw: QuizRawItem[] = pick
                .filter(t => t.type !== WRITING_TASK_TYPE)
                .map(t => ({
                    task: { id: t.id, task_text: t.task_text, type: t.type, content: t.content },
                    material: t.materials,
                }));
            exam.value = data.class?.exam ?? '';
            writing.value = pick
                .filter(t => t.type === WRITING_TASK_TYPE)
                .map(t => ({
                    task: (t.content as { task?: string } | null)?.task ?? '',
                    promptId: `${TASK_PROMPT_PREFIX}${t.id}`,
                }));
            quiz.start(raw, { record: recordAnswer });
            if (!raw.length) stage.value = 'writing';
        }
    } catch (e) {
        error.value = apiError(e, 'Homework not found');
        quiz.start([]);
    }
    loading.value = false;
});
</script>
