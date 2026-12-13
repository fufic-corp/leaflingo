<template>
    <div class="flex min-h-full w-full flex-col">
        <!-- Верх: выход + прогресс -->
        <div class="mx-auto flex w-full max-w-5xl items-center gap-4">
            <NuxtLink
                :to="`/assignments/${id}`"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
            >
                <Icon name="tabler:x" :size="20" />
            </NuxtLink>
            <span class="shrink-0 truncate text-sm font-semibold text-neutral-400">{{ title }}</span>
            <template v-if="!loading && items.length && !finished">
                <div class="h-2.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                    <div
                        class="h-full rounded-full bg-emerald-500 transition-all"
                        :style="{ width: `${((index + 1) / items.length) * 100}%` }"
                    />
                </div>
                <span class="shrink-0 text-sm font-semibold text-neutral-400">{{ index + 1 }}/{{ items.length }}</span>
            </template>
        </div>

        <div v-if="loading" class="flex flex-1 items-center justify-center">
            <Icon name="tabler:loader-2" :size="28" class="animate-spin text-emerald-500" />
        </div>

        <div v-else-if="error || !items.length" class="flex flex-1 flex-col items-center justify-center gap-4">
            <p class="text-sm text-neutral-500">{{ error || 'This homework has no tasks.' }}</p>
            <NuxtLink :to="`/assignments/${id}`" class="btn">Back</NuxtLink>
        </div>

        <div v-else-if="finished" class="flex flex-1 flex-col items-center justify-center gap-8">
            <Result :total="items.length" :correct="correctCount" />
            <p v-if="saveFailed" class="text-sm text-red-500">
                Some answers could not be saved. Check your connection and try again.
            </p>
            <NuxtLink :to="`/assignments/${id}`" class="btn px-6 py-3">Back to homework</NuxtLink>
        </div>

        <QuizStage v-else />
    </div>
</template>

<script setup lang="ts">
import type { QuizRawItem, QuizRawTask, QuizMaterial } from '~/stores/quiz';

// Прохождение домашки тем же движком квиза, что и тренировка.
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
    role: 'tutor' | 'student';
    tasks: AssignmentTask[];
    results: Record<number, unknown>;
};

const route = useRoute();
const id = computed(() => Number(route.params.id));

const quiz = useQuizStore();
const { items, index, finished, correctCount } = storeToRefs(quiz);

const loading = ref(true);
const error = ref('');
const title = ref('Homework');
const saveFailed = ref(false);

async function recordAnswer(taskId: number, correct: boolean) {
    try {
        await $fetch(`/api/assignments/${id.value}/attempts`, {
            method: 'POST',
            body: { task_id: taskId, correct },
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
            const raw: QuizRawItem[] = pick.map(t => ({
                task: { id: t.id, task_text: t.task_text, type: t.type, content: t.content },
                material: t.materials,
            }));
            quiz.start(raw, { record: recordAnswer });
        }
    } catch (e) {
        error.value = apiError(e, 'Homework not found');
        quiz.start([]);
    }
    loading.value = false;
});
</script>
