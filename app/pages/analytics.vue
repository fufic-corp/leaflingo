<template>
    <div class="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <div class="lg:pr-40">
            <h1 class="text-3xl font-bold tracking-tight text-neutral-900">
                Analytics
            </h1>
            <p class="mt-1 text-sm text-neutral-500">
                Your approximate level and completed tasks in
                {{ examStore.currentExam.label }}.
            </p>
        </div>

        <div
            v-if="error"
            class="flex flex-col items-start gap-3 rounded-2xl bg-neutral-50 p-6"
        >
            <p class="text-sm text-neutral-600">{{ error }}</p>
            <button type="button" class="btn" @click="load">Try again</button>
        </div>

        <div v-else-if="!stats" class="grid gap-3 sm:grid-cols-2">
            <div
                v-for="s in SKILLS"
                :key="s"
                class="h-56 animate-pulse rounded-2xl bg-neutral-100"
            />
        </div>

        <template v-else>
            <div class="grid gap-3 sm:grid-cols-2">
                <section
                    v-for="card in cards"
                    :key="card.skill"
                    class="flex flex-col gap-5 rounded-2xl border border-neutral-200 p-5"
                >
                    <div class="flex items-center gap-3">
                        <span
                            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                            :class="card.tile"
                        >
                            <Icon :name="card.icon" :size="20" />
                        </span>
                        <h2 class="text-base font-semibold text-neutral-900">
                            {{ card.label }}
                        </h2>
                        <p class="ml-auto text-sm text-neutral-500">
                            <span class="font-semibold text-neutral-900">{{
                                card.completed
                            }}</span>
                            {{ card.unit }}
                        </p>
                    </div>

                    <div class="min-h-15">
                        <template v-if="card.level">
                            <p class="text-3xl font-bold tracking-tight text-neutral-900">
                                {{ card.level }}
                            </p>
                            <p class="mt-1 text-sm text-neutral-500">
                                {{ LEVEL_NAMES[card.level] }}
                            </p>
                        </template>
                        <template v-else>
                            <p class="text-base font-semibold text-neutral-500">
                                {{ card.skill === 'speaking' ? 'Coming soon' : 'No level yet' }}
                            </p>
                            <p class="mt-1 text-sm text-neutral-500">
                                {{ card.hint }}
                            </p>
                        </template>
                    </div>

                    <!-- Шкала A1–C2: закрашено до текущего уровня -->
                    <div
                        class="mt-auto grid grid-cols-6 gap-1"
                        role="img"
                        :aria-label="
                            card.level
                                ? `${card.level} on the A1 to C2 scale`
                                : 'No level yet on the A1 to C2 scale'
                        "
                    >
                        <div
                            v-for="(level, i) in CEFR_LEVELS"
                            :key="level"
                            class="flex flex-col gap-1.5"
                        >
                            <span
                                class="h-2 rounded-full"
                                :class="
                                    i <= card.levelIndex
                                        ? 'bg-emerald-600'
                                        : 'bg-neutral-200'
                                "
                            />
                            <span
                                class="text-center text-xs"
                                :class="
                                    i === card.levelIndex
                                        ? 'font-bold text-neutral-900'
                                        : 'text-neutral-500'
                                "
                            >
                                {{ level }}
                            </span>
                        </div>
                    </div>
                </section>
            </div>

            <div class="rounded-2xl bg-neutral-50 p-5 text-sm leading-6 text-neutral-600">
                <p class="font-semibold text-neutral-900">
                    How levels are estimated
                </p>
                <p class="mt-1">
                    Reading and listening: the share of correct first answers in
                    your last {{ LEVEL_WINDOW }} tasks. Repeating a task does not
                    change the level.
                </p>
                <p class="mt-1">
                    Writing: every checked text moves the level by one step at
                    most. These are estimates, not official exam scores.
                </p>
            </div>

            <NuxtLink to="/practice" class="btn self-start">
                Go to practice
            </NuxtLink>
        </template>
    </div>
</template>

<script setup lang="ts">
import {
    CEFR_LEVELS,
    LEVEL_WINDOW,
    MIN_TASKS_FOR_LEVEL,
    SKILLS,
    type CefrLevel,
    type Skill,
    type UserStats,
} from '#shared/utils/stats';

// Сводка по выбранному экзамену: уровень и число пройденных заданий на
// каждый раздел (GET /api/stats).

const LEVEL_NAMES: Record<CefrLevel, string> = {
    A1: 'Beginner',
    A2: 'Elementary',
    B1: 'Intermediate',
    B2: 'Upper-intermediate',
    C1: 'Advanced',
    C2: 'Proficient',
};

// Иконки и цвета — как у разделов на /practice.
const SKILL_VIEW: Record<Skill, { label: string; icon: string; tile: string }> = {
    reading: {
        label: 'Reading',
        icon: 'tabler:book',
        tile: 'bg-emerald-50 text-emerald-700',
    },
    listening: {
        label: 'Listening',
        icon: 'tabler:headphones',
        tile: 'bg-teal-50 text-teal-700',
    },
    writing: {
        label: 'Writing',
        icon: 'tabler:pencil',
        tile: 'bg-cyan-50 text-cyan-700',
    },
    speaking: {
        label: 'Speaking',
        icon: 'tabler:microphone',
        tile: 'bg-indigo-50 text-indigo-700',
    },
};

const examStore = useExamStore();

const stats = ref<UserStats | null>(null);
const error = ref('');

const cards = computed(() =>
    SKILLS.map(skill => {
        const level = stats.value?.[`${skill}_level`] ?? null;
        const completed = stats.value?.[`${skill}_completed`] ?? 0;
        return {
            skill,
            ...SKILL_VIEW[skill],
            level,
            levelIndex: level ? CEFR_LEVELS.indexOf(level) : -1,
            completed,
            unit: unitLabel(skill, completed),
            hint: hint(skill, completed),
        };
    }),
);

function unitLabel(skill: Skill, n: number) {
    if (skill === 'writing') return n === 1 ? 'text checked' : 'texts checked';
    return n === 1 ? 'task completed' : 'tasks completed';
}

// Что сделать, чтобы уровень появился.
function hint(skill: Skill, completed: number) {
    if (skill === 'speaking') return 'Speaking practice is not available yet.';
    if (skill === 'writing') return 'Check a text to see your level.';
    const left = Math.max(1, MIN_TASKS_FOR_LEVEL - completed);
    return `Answer ${left} ${completed ? 'more ' : ''}${left === 1 ? 'task' : 'tasks'} to see your level.`;
}

async function load() {
    const exam = examStore.exam;
    stats.value = null;
    error.value = '';
    try {
        const data = await $fetch<UserStats>('/api/stats', { query: { exam } });
        // Пока ждали, экзамен могли сменить — его ответ придёт следом.
        if (exam === examStore.exam) stats.value = data;
    } catch (err) {
        console.error('stats load failed:', err);
        if (exam === examStore.exam)
            error.value = "Couldn't load your results.";
    }
}

onMounted(load);
watch(() => examStore.exam, load);
</script>
