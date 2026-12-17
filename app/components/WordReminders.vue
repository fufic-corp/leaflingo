<template>
    <Teleport to="body">
        <TransitionGroup
            tag="div"
            class="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-80 sm:gap-3"
            enter-from-class="translate-y-4 opacity-0"
            enter-active-class="transition-all duration-300 ease-out"
            leave-to-class="translate-x-6 opacity-0"
            leave-active-class="transition-all duration-200 ease-in"
        >
            <div
                v-for="w in visible"
                :key="w.id"
                class="pointer-events-auto rounded-2xl bg-white p-4 shadow-xl shadow-violet-900/10 ring-1 ring-neutral-200 sm:p-5"
            >
                <div class="flex items-center justify-between gap-3">
                    <span
                        class="flex items-center gap-1.5 text-xs font-semibold text-violet-600"
                    >
                        <Icon name="tabler:repeat" :size="14" />
                        Time to review
                    </span>
                    <button
                        type="button"
                        class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
                        aria-label="Close"
                        @click="close(w.id)"
                    >
                        <Icon name="tabler:x" :size="16" />
                    </button>
                </div>
                <p
                    class="mt-1 text-xl font-bold tracking-tight text-neutral-900 sm:mt-2 sm:text-2xl"
                >
                    {{ w.word }}
                </p>
                <!-- на телефоне два напоминания не должны закрывать полэкрана -->
                <p class="mt-1 line-clamp-2 text-[15px] leading-6 text-neutral-600 sm:line-clamp-none">
                    {{ w.description }}
                </p>
            </div>
        </TransitionGroup>
    </Teleport>
</template>

<script setup lang="ts">
// Поп-апы-напоминания со словами из SM-2 хранилища, у которых подошёл
// срок повторения. Не больше MAX_PER_VISIT за одно посещение (= вкладка
// браузера, sessionStorage). Только напоминание — на SM-2 не влияет.

export type ReminderWord = { id: number; word: string; description: string };

const props = defineProps<{ words: ReminderWord[] }>();

const MAX_PER_VISIT = 2;
const STORAGE_KEY = 'leaflingo:word-reminders';
const SHOW_DELAY_MS = 900;

type VisitState = { shown: number[] };

function readState(): VisitState {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return Array.isArray(parsed?.shown) ? parsed : { shown: [] };
    } catch {
        return { shown: [] };
    }
}

function writeState(state: VisitState) {
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        /* приватный режим / заблокированное хранилище — просто не запоминаем */
    }
}

const visible = ref<ReminderWord[]>([]);
let scheduled = false;
let timer: ReturnType<typeof setTimeout> | undefined;

// Показываем один раз за монтирование страницы, когда пришли слова.
function schedule(words: ReminderWord[]) {
    if (scheduled || !words.length) return;
    const state = readState();
    const budget = MAX_PER_VISIT - state.shown.length;
    if (budget <= 0) return;

    const next = words
        .filter(w => !state.shown.includes(w.id))
        .slice(0, budget);
    if (!next.length) return;

    scheduled = true;
    writeState({ shown: [...state.shown, ...next.map(w => w.id)] });
    timer = setTimeout(() => {
        visible.value = next;
    }, SHOW_DELAY_MS);
}

function close(id: number) {
    visible.value = visible.value.filter(w => w.id !== id);
}

onMounted(() => schedule(props.words));
watch(() => props.words, schedule);
onBeforeUnmount(() => clearTimeout(timer));
</script>
