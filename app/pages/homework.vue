<template>
    <div class="mx-auto flex w-full max-w-4xl flex-col gap-10">
        <div>
            <h1 class="text-3xl font-bold tracking-tight text-neutral-900">Homework</h1>
            <p class="mt-1 text-sm text-neutral-500">Tasks your tutors gave you.</p>
        </div>

        <p v-if="error" class="text-sm text-red-500">{{ error }}</p>

        <div v-if="loading" class="flex flex-col gap-3">
            <div v-for="i in 3" :key="i" class="h-20 animate-pulse rounded-2xl bg-neutral-100" />
        </div>

        <div v-else-if="!items.length" class="flex flex-col items-start gap-3 rounded-2xl bg-neutral-50 p-6 text-sm text-neutral-600">
            No homework yet. When your tutor sends you an invite link, open it to join their class.
            <NuxtLink to="/classes" class="font-semibold text-emerald-700 hover:underline">My classes</NuxtLink>
        </div>

        <template v-else>
            <section v-if="todo.length" class="flex flex-col gap-3">
                <h2 class="text-lg font-bold tracking-tight text-neutral-900">To do</h2>
                <AssignmentCard
                    v-for="a in todo"
                    :key="a.id"
                    :id="a.id"
                    :title="a.title"
                    :due-at="a.due_at"
                    :personal="a.personal"
                    :subtitle="classLabel(a)"
                    :progress="a.progress"
                />
            </section>

            <section v-if="done.length" class="flex flex-col gap-3">
                <h2 class="text-lg font-bold tracking-tight text-neutral-900">Done</h2>
                <AssignmentCard
                    v-for="a in done"
                    :key="a.id"
                    :id="a.id"
                    :title="a.title"
                    :due-at="a.due_at"
                    :personal="a.personal"
                    :subtitle="classLabel(a)"
                    :progress="a.progress"
                />
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
type Item = {
    id: number;
    title: string;
    description: string | null;
    due_at: string | null;
    created_at: string;
    personal: boolean;
    class: { id: number; name: string; exam: string; tutor: string | null } | null;
    progress: { total: number; done: number; graded: number; correct: number; last_activity: string | null };
};

const items = ref<Item[]>([]);
const loading = ref(true);
const error = ref('');

const isDone = (a: Item) => a.progress.total > 0 && a.progress.done >= a.progress.total;

// Невыполненные: сначала с ближайшим дедлайном, без дедлайна — в конце.
const todo = computed(() =>
    items.value
        .filter(a => !isDone(a))
        .sort((a, b) => {
            if (!a.due_at) return b.due_at ? 1 : 0;
            if (!b.due_at) return -1;
            return a.due_at.localeCompare(b.due_at);
        }),
);
const done = computed(() => items.value.filter(isDone));

const classLabel = (a: Item) =>
    a.class ? `${a.class.name}${a.class.tutor ? ` · ${a.class.tutor}` : ''}` : '';

onMounted(async () => {
    try {
        items.value = await $fetch<Item[]>('/api/assignments/mine');
    } catch (e) {
        error.value = apiError(e);
    }
    loading.value = false;
});
</script>
