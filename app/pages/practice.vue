<template>
    <div class="mx-auto flex w-full max-w-8xl flex-col gap-8 sm:gap-10 lg:p-6">
        <!-- Header -->
        <div class="flex flex-wrap items-end gap-x-8 gap-y-4">
            <div class="text-left">
                <p class="text-sm font-medium text-neutral-400">
                    {{ dateLabel }}
                </p>
                <h1 class="mt-1 text-3xl font-bold tracking-tight text-neutral-900">
                    Today's practice
                </h1>
            </div>

            <div class="flex items-center gap-3">
                <template v-if="!sessionStore.allDone">
                    <span
                        class="flex items-center gap-1.5 rounded-xl bg-neutral-100 px-4 py-3 text-sm font-semibold text-neutral-600"
                    >
                        <Icon name="tabler:clock-hour-3" :size="15" />
                        {{ remainingMinutes }} min
                    </span>
                    <button
                        class="group relative inline-flex cursor-pointer items-center gap-2 overflow-hidden rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-600/25 ring-4 ring-inset ring-white/25 transition-all hover:-translate-y-px hover:shadow-lg hover:shadow-emerald-600/35 active:translate-y-0 disabled:pointer-events-none disabled:opacity-50"
                        :disabled="!sessionStore.parts.length"
                        @click="navigateTo('/session/daily')"
                    >
                        <!-- пробегающий блик -->
                        <span
                            class="pointer-events-none absolute top-0 left-0 h-full w-1/4 -skew-x-12 bg-white/25 blur-sm"
                        />
                        <Icon name="tabler:player-play-filled" :size="15" />
                        {{ buttonLabel }}
                    </button>
                </template>

                <!-- сессия дня пройдена -->
                <Icon
                    v-else
                    name="tabler:check"
                    :size="34"
                    stroke-width="3"
                    class="text-emerald-500"
                />
            </div>
        </div>

        <!-- Session track -->
        <div
            v-if="sessionStore.loading && !sessionStore.session"
            class="h-32 w-full animate-pulse rounded-3xl bg-neutral-100"
        />
        <!-- на телефоне сетка 3 колонки, с sm — одна полоса с шириной по времени -->
        <div v-else class="grid w-full grid-cols-3 gap-1.5 sm:flex">
            <component
                :is="p.state !== 'soon' ? NuxtLink : 'div'"
                v-for="p in trackParts"
                :key="p.key"
                :to="
                    p.state !== 'soon'
                        ? `/session/daily?part=${p.key}`
                        : undefined
                "
                class="flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl sm:h-32 sm:min-w-16 sm:basis-0 sm:rounded-lg sm:first:rounded-l-3xl sm:last:rounded-r-3xl"
                :class="trackClass(p)"
                :style="{ flexGrow: p.minutes }"
            >
                <Icon
                    :name="p.state === 'done' ? 'tabler:check' : p.icon"
                    :size="24"
                />
                <span class="text-sm font-semibold">{{ p.label }}</span>
                <span v-if="p.state !== 'done'" class="text-xs opacity-70">
                    {{ trackSub(p) }}
                </span>
            </component>
        </div>

        <!-- Слова на повторение (SM-2): 2 плитки по 1/4 ширины секции -->
        <div v-if="words?.review.length" class="mt-4 flex flex-col gap-4">
            <h2 class="text-lg font-bold tracking-tight text-neutral-900">
                Words to review
            </h2>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div
                    v-for="w in words.review"
                    :key="w.id"
                    class="flex flex-col gap-1.5 rounded-2xl bg-violet-50 p-5 text-violet-900"
                >
                    <span
                        class="flex items-center gap-1.5 text-xs font-semibold"
                        :class="
                            isDue(w.due_at)
                                ? 'text-violet-600'
                                : 'text-violet-400'
                        "
                    >
                        <Icon name="tabler:repeat" :size="14" />
                        {{ dueLabel(w.due_at) }}
                    </span>
                    <p class="text-xl font-bold tracking-tight break-words">
                        {{ w.word }}
                    </p>
                    <p class="line-clamp-4 text-sm leading-6 text-violet-900/70">
                        {{ w.description }}
                    </p>
                </div>
            </div>
        </div>

        <!-- Free practice -->
        <div class="mt-4 flex flex-col gap-4">
            <h2 class="text-lg font-bold tracking-tight text-neutral-900">
                Practice any skill
            </h2>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <NuxtLink
                    v-for="skill in freeSkills"
                    :key="skill.key"
                    :to="skill.to"
                    class="group flex flex-col items-start gap-3 rounded-2xl p-5 transition-all duration-150 hover:-translate-y-0.5"
                    :class="skill.tile"
                >
                    <Icon :name="skill.icon" :size="26" />
                    <span class="text-[15px] font-semibold">
                        {{ skill.label }}
                    </span>
                </NuxtLink>

                <!-- Слова: тест на 10 случайных слов (с приоритетом повторения) -->
                <NuxtLink
                    to="/session/words"
                    class="group flex flex-col items-start gap-3 rounded-2xl bg-violet-50 p-5 text-violet-700 transition-all duration-150 hover:-translate-y-0.5 hover:bg-violet-100"
                >
                    <Icon name="tabler:cards" :size="26" />
                    <span class="text-[15px] font-semibold">10 words</span>
                </NuxtLink>
            </div>
        </div>

        <!-- Напоминания: слова на повторение (SM-2), максимум 2 за визит -->
        <WordReminders :words="words?.reminders ?? []" />
    </div>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components';
import { hasBuildSentence } from '#shared/utils/build-sentence';
import { hasCompleteWords } from '#shared/utils/complete-words';

const examStore = useExamStore();
const sessionStore = useSessionStore();

const now = new Date();
const dateLabel = `${now.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;

type PartConfig = {
    key: string;
    label: string;
    icon: string;
    color: string;
    /* заливка плитки в секции свободной тренировки */
    tile?: string;
    minutes: number;
    soon?: boolean;
};

// Конфиг отображения кусков трека (порядок, цвета, длительности).
// Состав сегодняшней сессии и прогресс приходят с сервера.
const PARTS_CONFIG: PartConfig[] = [
    {
        key: 'reading',
        label: 'Reading',
        icon: 'tabler:book',
        color: 'bg-emerald-600',
        tile: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
        minutes: 6,
    },
    {
        key: 'listening',
        label: 'Listening',
        icon: 'tabler:headphones',
        color: 'bg-teal-600',
        tile: 'bg-teal-50 text-teal-700 hover:bg-teal-100',
        minutes: 6,
    },
    {
        key: 'writing',
        label: 'Writing',
        icon: 'tabler:pencil',
        color: 'bg-cyan-600',
        tile: 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100',
        minutes: 10,
    },
    {
        key: 'grammar',
        label: 'Grammar',
        icon: 'tabler:abc',
        color: 'bg-sky-600',
        minutes: 4,
        soon: true,
    },
    {
        key: 'speaking',
        label: 'Speaking',
        icon: 'tabler:microphone',
        color: 'bg-indigo-500',
        minutes: 5,
        soon: true,
    },
    {
        key: 'words',
        label: 'Words',
        icon: 'tabler:cards',
        color: 'bg-violet-500',
        minutes: 3,
        soon: true,
    },
];

type TrackPart = PartConfig & {
    state: 'todo' | 'done' | 'soon';
};

// Трек = конфиг, наложенный на сегодняшнюю сессию: куски вне сессии
// скрыты, пройденные закрашены с результатом, будущие фичи серые.
// Минуты (и ширина куска) — реальная оценка генератора для этой сессии.
const trackParts = computed<TrackPart[]>(() => {
    const out: TrackPart[] = [];
    for (const cfg of PARTS_CONFIG) {
        if (cfg.soon) {
            out.push({ ...cfg, state: 'soon' });
            continue;
        }
        const sp = sessionStore.parts.find(p => p.key === cfg.key);
        if (!sp) continue;
        out.push({
            ...cfg,
            minutes: sp.minutes ?? cfg.minutes,
            state: sessionStore.progress[cfg.key]?.done ? 'done' : 'todo',
        });
    }
    return out;
});

function trackClass(p: TrackPart) {
    if (p.state === 'soon') return 'bg-neutral-100 text-neutral-400';
    if (p.state === 'done')
        return `${p.color} cursor-pointer text-white ring-4 ring-inset ring-white/25 opacity-55 transition-all duration-150 hover:opacity-75`;
    return `${p.color} cursor-pointer text-white transition-all duration-150 hover:-translate-y-1 hover:shadow-lg ring-4 ring-inset ring-white/25`;
}

function trackSub(p: TrackPart) {
    return p.state === 'soon' ? 'soon' : `~${p.minutes} min`;
}

// Скиллы, доступные для свободной тренировки вне дневной сессии.
// У TOEFL по две плитки: Reading — тексты с вопросами и пропущенные буквы,
// Writing — тексты и реплики из частей.
const freeSkills = computed(() =>
    PARTS_CONFIG.filter(
        cfg => !cfg.soon && sessionStore.parts.some(p => p.key === cfg.key),
    ).flatMap(cfg => {
        const skill = {
            key: cfg.key,
            label: cfg.label,
            icon: cfg.icon,
            tile: cfg.tile,
            to: `/session/${cfg.key}`,
        };
        if (cfg.key === 'writing' && hasBuildSentence(examStore.exam))
            return [
                skill,
                {
                    ...skill,
                    key: 'build-sentence',
                    label: 'Build a sentence',
                    icon: 'tabler:puzzle',
                    to: '/session/build-sentence',
                },
            ];
        if (cfg.key !== 'reading' || !hasCompleteWords(examStore.exam))
            return [skill];
        return [
            { ...skill, label: 'Reading passages' },
            {
                ...skill,
                key: 'complete-words',
                label: 'Complete the words',
                icon: 'tabler:forms',
                to: '/session/complete-words',
            },
        ];
    }),
);

const remainingMinutes = computed(() =>
    trackParts.value
        .filter(p => p.state === 'todo')
        .reduce((a, p) => a + p.minutes, 0),
);

const buttonLabel = computed(() =>
    sessionStore.started ? 'Continue' : 'Start session',
);

// --- слова ---
type WordCard = {
    id: number;
    word: string;
    description: string;
    topic: string | null;
};
type WordsOverview = {
    review: (WordCard & { due_at: string | null })[];
    dueCount: number;
    reminders: WordCard[];
};

const words = ref<WordsOverview | null>(null);

const DAY_MS = 24 * 60 * 60 * 1000;

function isDue(dueAt: string | null) {
    return !dueAt || new Date(dueAt).getTime() <= Date.now();
}

function dueLabel(dueAt: string | null) {
    if (isDue(dueAt)) return 'Review now';
    const days = Math.ceil((new Date(dueAt!).getTime() - Date.now()) / DAY_MS);
    return `Review in ${days} ${days === 1 ? 'day' : 'days'}`;
}

async function fetchWords(exam: string) {
    try {
        words.value = await $fetch<WordsOverview>('/api/words/overview', {
            query: { exam },
        });
    } catch (err) {
        console.error('words overview load failed:', err);
        words.value = null;
    }
}

onMounted(() => {
    sessionStore.fetchToday(examStore.exam);
    fetchWords(examStore.exam);
});
watch(
    () => examStore.exam,
    exam => {
        sessionStore.fetchToday(exam);
        fetchWords(exam);
    },
);
</script>
