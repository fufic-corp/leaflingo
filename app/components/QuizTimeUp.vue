<template>
    <!-- Время квиза вышло: как на экзамене, дальше нельзя — но можно
         доделать сверх лимита -->
    <div
        class="flex flex-1 flex-col items-center justify-center gap-6 text-center"
    >
        <div
            class="flex h-20 w-20 items-center justify-center rounded-full bg-amber-50 text-amber-600"
        >
            <Icon name="tabler:alarm" :size="36" />
        </div>
        <div>
            <p class="text-2xl font-bold tracking-tight text-neutral-900">
                Time is up
            </p>
            <p class="mt-1 text-sm text-neutral-500">
                You answered {{ index + (checked ? 1 : 0) }} of
                {{ items.length }}. In the real test you would stop here.
            </p>
        </div>
        <div class="flex flex-wrap justify-center gap-2">
            <button class="btn-ghost px-5 py-3" @click="emit('continue')">
                Keep going
            </button>
            <button class="btn px-6 py-3" @click="quiz.finish()">
                See result
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
const emit = defineEmits<{ continue: [] }>();
const quiz = useQuizStore();
const { items, index, checked } = storeToRefs(quiz);
</script>
