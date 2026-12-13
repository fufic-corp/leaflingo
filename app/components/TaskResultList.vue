<template>
    <ol class="flex flex-col gap-1.5">
        <li v-for="(t, i) in tasks" :key="t.id" class="flex items-start gap-3 rounded-xl px-2 py-1.5 text-sm">
            <span class="w-6 shrink-0 pt-0.5 text-right text-xs font-semibold text-neutral-400">{{ i + 1 }}</span>
            <Icon
                :name="!t.result ? 'tabler:circle-dashed' : t.result.last_correct ? 'tabler:circle-check-filled' : 'tabler:circle-x-filled'"
                :size="18"
                class="shrink-0"
                :class="!t.result ? 'text-neutral-300' : t.result.last_correct ? 'text-emerald-500' : 'text-red-500'"
            />
            <span class="flex-1 text-neutral-700">{{ t.task_text || '(fill in the blanks)' }}</span>
            <span class="shrink-0 text-xs text-neutral-400">
                <template v-if="t.result">
                    <template v-if="t.result.attempts && t.result.attempts > 1">{{ t.result.attempts }} attempts · </template>
                    {{ formatDateTime(t.result.last_at) }}
                </template>
                <template v-else>not answered</template>
            </span>
        </li>
    </ol>
</template>

<script setup lang="ts">
// Список заданий домашки с последним результатом по каждому.
defineProps<{
    tasks: {
        id: number;
        task_text: string | null;
        result: { attempts?: number; last_correct: boolean; last_at: string } | null;
    }[];
}>();
</script>
