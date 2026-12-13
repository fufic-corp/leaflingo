<template>
    <div class="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <NuxtLink
            :to="data?.class ? `/classes/${data.class.id}` : '/homework'"
            class="flex w-fit items-center gap-1 text-sm font-semibold text-neutral-400 hover:text-neutral-700"
        >
            <Icon name="tabler:chevron-left" :size="16" />
            {{ data?.class?.name ?? 'Homework' }}
        </NuxtLink>

        <div v-if="loading" class="flex flex-col gap-4">
            <div class="h-10 w-72 animate-pulse rounded-xl bg-neutral-100" />
            <div class="h-40 animate-pulse rounded-2xl bg-neutral-100" />
        </div>
        <p v-else-if="loadError" class="text-sm text-red-500">{{ loadError }}</p>

        <template v-else-if="data">
            <!-- Шапка -->
            <div class="flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="text-sm font-medium" :class="isOverdue(data.assignment.due_at) && !myFinished ? 'text-red-500' : 'text-neutral-400'">
                        {{ dueLabel(data.assignment.due_at) }}
                        <template v-if="data.assignment.due_at"> · {{ formatDateTime(data.assignment.due_at) }}</template>
                    </p>
                    <h1 class="mt-1 text-3xl font-bold tracking-tight text-neutral-900">{{ data.assignment.title }}</h1>
                    <p v-if="data.assignment.description" class="mt-3 max-w-2xl whitespace-pre-wrap text-[15px] leading-7 text-neutral-600">
                        {{ data.assignment.description }}
                    </p>
                </div>
                <ConfirmButton
                    v-if="isTutor"
                    label="Delete"
                    confirm-label="Delete homework?"
                    icon="tabler:trash"
                    @confirm="remove"
                />
            </div>

            <p v-if="error" class="-mt-4 text-sm text-red-500">{{ error }}</p>

            <!-- ===== Викладач: прогресс учеников ===== -->
            <section v-if="isTutor" class="flex flex-col gap-4">
                <h2 class="text-lg font-bold tracking-tight text-neutral-900">
                    Results
                    <span class="text-neutral-400">· {{ data.assignment.personal ? 'personal' : 'whole class' }}, {{ data.tasks.length }} tasks</span>
                </h2>
                <p v-if="!data.students.length" class="text-sm text-neutral-500">No students in the class yet.</p>

                <div v-else class="divide-y divide-neutral-100 rounded-2xl border border-neutral-200/70">
                    <div v-for="s in data.students" :key="s.student_id">
                        <button
                            type="button"
                            class="flex w-full cursor-pointer items-center gap-4 px-5 py-3 text-left hover:bg-neutral-50"
                            @click="toggleStudent(s.student_id)"
                        >
                            <UserAvatar :src="s.avatar_url" :name="s.username" size="sm" />
                            <span class="min-w-0 flex-1">
                                <span class="block truncate font-semibold text-neutral-900">{{ s.username }}</span>
                                <span class="block text-xs text-neutral-400">
                                    {{ s.last_activity ? `last active ${formatDateTime(s.last_activity)}` : 'not started' }}
                                </span>
                            </span>
                            <span class="w-24 text-right text-sm font-semibold text-neutral-700">
                                {{ s.tasks_done }}/{{ s.tasks_total }}
                            </span>
                            <span class="w-20 text-right text-sm font-semibold" :class="scoreClass(s)">
                                {{ s.tasks_done ? `${percent(s.tasks_correct, s.tasks_done)}%` : '—' }}
                            </span>
                            <Icon
                                name="tabler:chevron-down"
                                :size="16"
                                class="text-neutral-400 transition-transform"
                                :class="openStudent === s.student_id ? 'rotate-180' : ''"
                            />
                        </button>

                        <!-- Разбор по заданиям -->
                        <div v-if="openStudent === s.student_id" class="bg-neutral-50/70 px-5 py-3">
                            <div v-if="detailLoading" class="h-10 animate-pulse rounded-xl bg-neutral-100" />
                            <TaskResultList v-else :tasks="detail" />
                        </div>
                    </div>
                </div>
            </section>

            <!-- ===== Ученик ===== -->
            <template v-else>
                <div class="flex flex-wrap items-center gap-6 rounded-2xl bg-neutral-50 p-6">
                    <div class="flex-1">
                        <p class="text-sm font-medium text-neutral-500">Your progress</p>
                        <p class="mt-1 text-3xl font-bold tracking-tight text-neutral-900">
                            {{ myDone }}<span class="text-neutral-300">/{{ data.tasks.length }}</span>
                        </p>
                        <p v-if="myDone" class="text-sm font-semibold text-emerald-600">
                            {{ percent(myCorrect, myDone) }}% correct
                        </p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <NuxtLink v-if="!myFinished" :to="`/assignments/${id}/solve`" class="btn px-6 py-3">
                            <Icon name="tabler:player-play-filled" :size="15" />
                            {{ myDone ? 'Continue' : 'Start' }}
                        </NuxtLink>
                        <NuxtLink
                            v-if="myDone"
                            :to="`/assignments/${id}/solve?mode=all`"
                            class="btn-ghost px-5 py-3"
                        >
                            <Icon name="tabler:refresh" :size="16" />
                            Redo all
                        </NuxtLink>
                    </div>
                </div>

                <section class="flex flex-col gap-3">
                    <h2 class="text-lg font-bold tracking-tight text-neutral-900">Tasks</h2>
                    <TaskResultList :tasks="myTasks" />
                </section>
            </template>
        </template>
    </div>
</template>

<script setup lang="ts">
type StudentRow = {
    student_id: string;
    username: string;
    avatar_url: string | null;
    tasks_total: number;
    tasks_done: number;
    tasks_correct: number;
    last_activity: string | null;
};
type AssignmentData = {
    assignment: {
        id: number;
        title: string;
        description: string | null;
        due_at: string | null;
        created_at: string;
        personal: boolean;
    };
    class: { id: number; name: string; exam: string } | null;
    role: 'tutor' | 'student';
    tasks: { id: number; task_text: string | null; type: string; skill: string }[];
    students: StudentRow[];
    results: Record<number, { correct: boolean; answered_at: string }>;
};
type TaskResult = {
    id: number;
    task_text: string | null;
    type: string;
    skill: string;
    result: { attempts?: number; last_correct: boolean; last_at: string } | null;
};

const route = useRoute();
const id = computed(() => Number(route.params.id));

const data = ref<AssignmentData | null>(null);
const loading = ref(true);
const loadError = ref('');
const error = ref('');

const isTutor = computed(() => data.value?.role === 'tutor');

// --- ученик ---
const myTasks = computed<TaskResult[]>(() =>
    (data.value?.tasks ?? []).map(t => {
        const r = data.value?.results[t.id];
        return { ...t, result: r ? { last_correct: r.correct, last_at: r.answered_at } : null };
    }),
);
const myDone = computed(() => myTasks.value.filter(t => t.result).length);
const myCorrect = computed(() => myTasks.value.filter(t => t.result?.last_correct).length);
const myFinished = computed(() => !!data.value?.tasks.length && myDone.value >= data.value.tasks.length);

// --- викладач: разбор по ученику ---
const openStudent = ref<string | null>(null);
const detail = ref<TaskResult[]>([]);
const detailLoading = ref(false);

async function toggleStudent(studentId: string) {
    if (openStudent.value === studentId) {
        openStudent.value = null;
        return;
    }
    openStudent.value = studentId;
    detailLoading.value = true;
    try {
        detail.value = await $fetch<TaskResult[]>(`/api/assignments/${id.value}/students/${studentId}`);
    } catch (e) {
        error.value = apiError(e);
        detail.value = [];
    }
    detailLoading.value = false;
}

function scoreClass(s: StudentRow) {
    if (!s.tasks_done) return 'text-neutral-300';
    const p = percent(s.tasks_correct, s.tasks_done);
    return p >= 80 ? 'text-emerald-600' : p >= 50 ? 'text-amber-600' : 'text-red-500';
}

async function remove() {
    error.value = '';
    try {
        await $fetch(`/api/assignments/${id.value}`, { method: 'DELETE' });
        await navigateTo(data.value?.class ? `/classes/${data.value.class.id}` : '/classes');
    } catch (e) {
        error.value = apiError(e);
    }
}

onMounted(async () => {
    try {
        data.value = await $fetch<AssignmentData>(`/api/assignments/${id.value}`);
    } catch (e) {
        loadError.value = apiError(e, 'Homework not found');
    }
    loading.value = false;
});
</script>
