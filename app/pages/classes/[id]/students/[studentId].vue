<template>
    <div class="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <NuxtLink :to="`/classes/${id}`" class="flex w-fit items-center gap-1 text-sm font-semibold text-neutral-400 hover:text-neutral-700">
            <Icon name="tabler:chevron-left" :size="16" />
            {{ data?.class.name ?? 'Class' }}
        </NuxtLink>

        <div v-if="loading" class="h-24 animate-pulse rounded-2xl bg-neutral-100" />
        <p v-else-if="error" class="text-sm text-red-500">{{ error }}</p>

        <template v-else-if="data">
            <div class="flex flex-wrap items-center gap-5">
                <UserAvatar :src="data.student.avatar_url" :name="data.student.username" size="lg" />
                <div class="min-w-0 flex-1">
                    <h1 class="text-2xl font-bold tracking-tight text-neutral-900">{{ data.student.username }}</h1>
                    <p class="text-sm text-neutral-400">
                        {{ data.student.email }} · joined {{ formatDate(data.student.joined_at) }}
                    </p>
                </div>
                <NuxtLink :to="`/classes/${id}/assignments/new?student=${studentId}`" class="btn">
                    <Icon name="tabler:clipboard-plus" :size="16" />
                    Give personal homework
                </NuxtLink>
            </div>

            <!-- Итог по всем домашкам ученика в этом классе -->
            <div class="grid grid-cols-3 gap-3">
                <div class="rounded-2xl bg-neutral-50 p-5">
                    <p class="text-2xl font-bold text-neutral-900">{{ stats.finished }}/{{ data.assignments.length }}</p>
                    <p class="text-sm text-neutral-500">homework finished</p>
                </div>
                <div class="rounded-2xl bg-neutral-50 p-5">
                    <p class="text-2xl font-bold text-neutral-900">{{ stats.done }}/{{ stats.total }}</p>
                    <p class="text-sm text-neutral-500">tasks answered</p>
                </div>
                <div class="rounded-2xl bg-neutral-50 p-5">
                    <p class="text-2xl font-bold text-neutral-900">{{ stats.graded ? `${percent(stats.correct, stats.graded)}%` : '—' }}</p>
                    <p class="text-sm text-neutral-500">correct</p>
                </div>
            </div>

            <section class="flex flex-col gap-3">
                <h2 class="text-lg font-bold tracking-tight text-neutral-900">Homework</h2>
                <p v-if="!data.assignments.length" class="text-sm text-neutral-500">
                    No homework for this student yet.
                </p>
                <AssignmentCard
                    v-for="a in data.assignments"
                    :key="a.id"
                    :id="a.id"
                    :title="a.title"
                    :due-at="a.due_at"
                    :personal="a.personal"
                    :subtitle="a.progress.last_activity ? `last active ${formatDateTime(a.progress.last_activity)}` : 'not started'"
                    :progress="a.progress"
                />
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
type Progress = { total: number; done: number; graded: number; correct: number; last_activity: string | null };
type StudentData = {
    class: { id: number; name: string; exam: string };
    student: { id: string; username: string; email: string; avatar_url: string | null; joined_at: string };
    assignments: {
        id: number;
        title: string;
        due_at: string | null;
        created_at: string;
        personal: boolean;
        progress: Progress;
    }[];
};

const route = useRoute();
const id = computed(() => Number(route.params.id));
const studentId = computed(() => String(route.params.studentId));

const data = ref<StudentData | null>(null);
const loading = ref(true);
const error = ref('');

const stats = computed(() => {
    let finished = 0;
    let done = 0;
    let total = 0;
    let graded = 0;
    let correct = 0;
    for (const a of data.value?.assignments ?? []) {
        const p = a.progress;
        if (p.total > 0 && p.done >= p.total) finished++;
        done += p.done;
        total += p.total;
        graded += p.graded;
        correct += p.correct;
    }
    return { finished, done, total, graded, correct };
});

onMounted(async () => {
    try {
        data.value = await $fetch<StudentData>(`/api/classes/${id.value}/students/${studentId.value}`);
    } catch (e) {
        error.value = apiError(e, 'Student not found');
    }
    loading.value = false;
});
</script>
