<template>
    <div class="mx-auto flex w-full max-w-5xl flex-col gap-10">
        <div>
            <h1 class="text-3xl font-bold tracking-tight text-neutral-900">Classes</h1>
            <p class="mt-1 text-sm text-neutral-500">
                {{
                    profileStore.canTeach
                        ? 'Classes you teach and classes you study in.'
                        : 'Classes you joined with an invite link.'
                }}
            </p>
        </div>

        <p v-if="error" class="text-sm text-red-500">{{ error }}</p>

        <!-- Классы, которые я веду -->
        <section v-if="profileStore.canTeach" class="flex flex-col gap-4">
            <div class="flex items-center justify-between gap-4">
                <h2 class="text-lg font-bold tracking-tight text-neutral-900">Teaching</h2>
                <button v-if="!creating" class="btn" @click="creating = true">
                    <Icon name="tabler:plus" :size="16" />
                    New class
                </button>
            </div>

            <!-- Создание класса -->
            <form
                v-if="creating"
                class="flex flex-wrap items-end gap-3 rounded-2xl bg-emerald-50/60 p-5"
                @submit.prevent="createClass"
            >
                <label class="flex min-w-56 flex-1 flex-col gap-1.5 text-sm font-medium text-neutral-700">
                    Name
                    <input
                        v-model="form.name"
                        class="input"
                        maxlength="100"
                        placeholder="e.g. TOEFL evening group"
                        required
                    />
                </label>
                <label class="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
                    Exam
                    <select v-model="form.exam" class="input">
                        <option v-for="e in EXAMS" :key="e" :value="e">
                            {{ EXAM_LABELS[e] }}
                        </option>
                    </select>
                </label>
                <button class="btn py-3" :disabled="saving || !form.name.trim()">Create</button>
                <button
                    type="button"
                    class="cursor-pointer px-3 py-3 text-sm font-semibold text-neutral-500 hover:text-neutral-800"
                    @click="creating = false"
                >
                    Cancel
                </button>
            </form>

            <div v-if="loading" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div v-for="i in 3" :key="i" class="h-32 animate-pulse rounded-2xl bg-neutral-100" />
            </div>
            <p v-else-if="!teaching.length" class="text-sm text-neutral-500">
                No classes yet. Create one and invite your students with a link.
            </p>
            <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <NuxtLink
                    v-for="c in teaching"
                    :key="c.id"
                    :to="`/classes/${c.id}`"
                    class="flex flex-col gap-3 rounded-2xl border border-neutral-200/70 p-5 transition-all hover:-translate-y-0.5 hover:shadow-sm"
                >
                    <span class="w-fit rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        {{ examLabel(c.exam) }}
                    </span>
                    <p class="text-lg font-bold tracking-tight text-neutral-900">{{ c.name }}</p>
                    <p class="flex items-center gap-1.5 text-sm text-neutral-500">
                        <Icon name="tabler:users" :size="15" />
                        {{ c.students }} {{ c.students === 1 ? 'student' : 'students' }}
                    </p>
                </NuxtLink>
            </div>
        </section>

        <!-- Не викладач: подсказка, как им стать -->
        <div
            v-else-if="!profileStore.pending"
            class="flex items-center justify-between gap-4 rounded-2xl bg-neutral-50 p-5 text-sm text-neutral-600"
        >
            Want to teach your own class? Request tutor access in your profile.
            <NuxtLink to="/profile" class="font-semibold text-emerald-700 hover:underline">
                Go to profile
            </NuxtLink>
        </div>

        <!-- Классы, в которых я учусь -->
        <section class="flex flex-col gap-4">
            <h2 class="text-lg font-bold tracking-tight text-neutral-900">Studying</h2>
            <div v-if="loading" class="h-20 animate-pulse rounded-2xl bg-neutral-100" />
            <p v-else-if="!studying.length" class="text-sm text-neutral-500">
                You are not in any class yet. Ask your tutor for an invite link.
            </p>
            <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <NuxtLink
                    v-for="c in studying"
                    :key="c.id"
                    :to="`/classes/${c.id}`"
                    class="flex flex-col gap-3 rounded-2xl border border-neutral-200/70 p-5 transition-all hover:-translate-y-0.5 hover:shadow-sm"
                >
                    <span class="w-fit rounded-lg bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700">
                        {{ examLabel(c.exam) }}
                    </span>
                    <p class="text-lg font-bold tracking-tight text-neutral-900">{{ c.name }}</p>
                    <div class="flex items-center gap-2 text-sm text-neutral-500">
                        <UserAvatar :src="c.tutor?.avatar_url" :name="c.tutor?.username" size="sm" />
                        {{ c.tutor?.username ?? 'Tutor' }}
                    </div>
                </NuxtLink>
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import { EXAMS, EXAM_LABELS, type ExamValue } from '#shared/utils/exams';

type Teaching = { id: number; name: string; exam: string; created_at: string; students: number };
type Studying = {
    id: number;
    name: string;
    exam: string;
    joined_at: string;
    tutor: { username: string; avatar_url: string | null } | null;
};

const profileStore = useProfileStore();
const examStore = useExamStore();

const teaching = ref<Teaching[]>([]);
const studying = ref<Studying[]>([]);
const loading = ref(true);
const error = ref('');

const creating = ref(false);
const saving = ref(false);
const form = reactive<{ name: string; exam: ExamValue }>({
    name: '',
    exam: (EXAMS as readonly string[]).includes(examStore.exam)
        ? (examStore.exam as ExamValue)
        : 'toefl',
});

const examLabel = (e: string) => EXAM_LABELS[e as ExamValue] ?? e;

async function load() {
    loading.value = true;
    error.value = '';
    try {
        const res = await $fetch<{ teaching: Teaching[]; studying: Studying[] }>('/api/classes');
        teaching.value = res.teaching;
        studying.value = res.studying;
    } catch (e) {
        error.value = apiError(e);
    }
    loading.value = false;
}

async function createClass() {
    saving.value = true;
    error.value = '';
    try {
        const created = await $fetch<{ id: number }>('/api/classes', {
            method: 'POST',
            body: { name: form.name, exam: form.exam },
        });
        await navigateTo(`/classes/${created.id}`);
    } catch (e) {
        error.value = apiError(e);
    }
    saving.value = false;
}

onMounted(load);
</script>
