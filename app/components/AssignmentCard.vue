<template>
    <NuxtLink
        :to="`/assignments/${id}`"
        class="flex flex-wrap items-center gap-4 rounded-2xl border border-neutral-200/70 p-5 transition-all hover:-translate-y-0.5 hover:shadow-sm"
    >
        <div
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            :class="finished ? 'bg-emerald-50 text-emerald-600' : 'bg-neutral-100 text-neutral-500'"
        >
            <Icon :name="finished ? 'tabler:check' : 'tabler:clipboard-text'" :size="22" />
        </div>

        <div class="min-w-0 flex-1">
            <p class="flex items-center gap-2 font-semibold text-neutral-900">
                {{ title }}
                <span v-if="personal" class="rounded-md bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700">
                    personal
                </span>
            </p>
            <p class="mt-1 text-sm text-neutral-500">
                <template v-if="subtitle">{{ subtitle }} · </template>
                <span :class="!finished && isOverdue(dueAt) ? 'font-semibold text-red-500' : ''">
                    {{ dueLabel(dueAt) }}
                </span>
            </p>
        </div>

        <div class="flex w-40 flex-col gap-1.5">
            <div class="flex justify-between text-xs font-semibold text-neutral-500">
                <span>{{ progress.done }}/{{ progress.total }} done</span>
                <span v-if="progress.graded">{{ percent(progress.correct, progress.graded) }}% correct</span>
            </div>
            <div class="h-2 overflow-hidden rounded-full bg-neutral-100">
                <div
                    class="h-full rounded-full bg-emerald-500 transition-all"
                    :style="{ width: `${percent(progress.done, progress.total)}%` }"
                />
            </div>
        </div>
    </NuxtLink>
</template>

<script setup lang="ts">
const props = defineProps<{
    id: number;
    title: string;
    dueAt: string | null;
    personal?: boolean;
    subtitle?: string;
    progress: { total: number; done: number; graded: number; correct: number; last_activity: string | null };
}>();

const finished = computed(
    () => props.progress.total > 0 && props.progress.done >= props.progress.total,
);
</script>
