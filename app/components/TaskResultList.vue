<template>
    <ol class="flex flex-col gap-1.5">
        <li v-for="(t, i) in tasks" :key="t.id" class="rounded-xl px-2 py-1.5 text-sm">
            <div class="flex items-start gap-3">
                <span class="w-4 shrink-0 pt-0.5 text-right sm:w-6 text-xs font-semibold text-neutral-400">{{ i + 1 }}</span>
                <Icon :name="icon(t.result).name" :size="18" class="shrink-0" :class="icon(t.result).color" />
                <!-- На узком экране уровень и дата уходят под текст задания -->
                <div class="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:gap-3">
                    <div class="min-w-0 flex-1 text-neutral-700">
                        <span :class="openId === t.id ? '' : 'line-clamp-3'">{{ t.task_text || '(fill in the blanks)' }}</span>
                        <button
                            v-if="t.result?.submissions.length"
                            type="button"
                            class="mt-1 flex cursor-pointer items-center gap-1 font-semibold text-emerald-700 hover:underline"
                            :aria-expanded="openId === t.id"
                            @click="toggle(t.id)"
                        >
                            {{ openId === t.id ? 'Hide text' : 'Show text and review' }}
                            <Icon
                                name="tabler:chevron-down"
                                :size="14"
                                class="transition-transform"
                                :class="openId === t.id ? 'rotate-180' : ''"
                            />
                        </button>
                    </div>
                    <div class="flex shrink-0 items-start gap-3">
                        <span
                            v-if="t.result?.submissions[0]?.review.assessment?.cefr"
                            class="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-bold text-emerald-700"
                        >
                            {{ t.result.submissions[0].review.assessment.cefr }}
                        </span>
                        <!-- Текст с пропущенными буквами: верных слов из всех -->
                        <span
                            v-if="t.result && t.result.last_points.max > 1"
                            class="shrink-0 rounded-md bg-neutral-100 px-1.5 py-0.5 text-xs font-bold text-neutral-600"
                        >
                            {{ t.result.last_points.score }}/{{ t.result.last_points.max }}
                        </span>
                        <span class="pt-0.5 text-xs text-neutral-400">
                            <template v-if="t.result">
                                <template v-if="t.result.attempts > 1">{{ t.result.attempts }} attempts · </template>
                                {{ formatDateTime(t.result.last_at) }}
                            </template>
                            <template v-else>not answered</template>
                        </span>
                    </div>
                </div>
            </div>

            <!-- Writing: сданный текст с разбором; если сдавали несколько
                 раз — любой из них -->
            <div v-if="openId === t.id && opened" class="mt-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
                <div v-if="t.result!.submissions.length > 1" class="mb-5 flex flex-wrap gap-1.5">
                    <button
                        v-for="(s, n) in t.result!.submissions"
                        :key="s.answered_at"
                        type="button"
                        class="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
                        :class="n === openAttempt ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'"
                        @click="openAttempt = n"
                    >
                        Attempt {{ t.result!.submissions.length - n }}
                    </button>
                </div>
                <WritingFeedback :review="opened.review" :answer="opened.answer" :title="textTitle" />
            </div>
        </li>
    </ol>
</template>

<script setup lang="ts">
import type { TaskResult } from '#shared/utils/homework';

// Список заданий домашки с последним результатом по каждому. У writing
// вместо верно / неверно — уровень и раскрывающийся текст с разбором.
const props = defineProps<{
    tasks: { id: number; task_text: string | null; result: TaskResult | null }[];
    /** Заголовок над текстом: «Your text» ученику, «Student's text» викладачу */
    textTitle?: string;
}>();

const openId = ref<number | null>(null);
const openAttempt = ref(0); // 0 — последняя
const opened = computed(
    () => props.tasks.find(t => t.id === openId.value)?.result?.submissions[openAttempt.value],
);

function toggle(id: number) {
    openId.value = openId.value === id ? null : id;
    openAttempt.value = 0;
}

function icon(r: TaskResult | null) {
    if (!r) return { name: 'tabler:circle-dashed', color: 'text-neutral-300' };
    // Часть слов верна — не ошибка целиком.
    if (r.last_correct === false && r.last_points.score > 0)
        return { name: 'tabler:circle-half-2', color: 'text-amber-500' };
    if (r.last_correct === false) return { name: 'tabler:circle-x-filled', color: 'text-red-500' };
    return { name: 'tabler:circle-check-filled', color: 'text-emerald-500' };
}
</script>
