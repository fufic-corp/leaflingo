<template>
    <div class="mx-auto flex w-full max-w-5xl flex-col gap-8">
        <NuxtLink :to="`/classes/${id}`" class="flex w-fit items-center gap-1 text-sm font-semibold text-neutral-400 hover:text-neutral-700">
            <Icon name="tabler:chevron-left" :size="16" />
            {{ cls?.class.name ?? 'Class' }}
        </NuxtLink>

        <h1 class="text-3xl font-bold tracking-tight text-neutral-900">New homework</h1>

        <p v-if="loadError" class="text-sm text-red-500">{{ loadError }}</p>

        <form v-else class="flex flex-col gap-8" @submit.prevent="save">
            <!-- Основное -->
            <div class="grid gap-4 md:grid-cols-2">
                <label class="flex flex-col gap-1.5 text-sm font-medium text-neutral-700 md:col-span-2">
                    Title
                    <input v-model="form.title" class="input" maxlength="200" placeholder="e.g. Reading: climate texts" required />
                </label>
                <label class="flex flex-col gap-1.5 text-sm font-medium text-neutral-700 md:col-span-2">
                    <span>Description <span class="font-normal text-neutral-400">(optional)</span></span>
                    <textarea v-model="form.description" rows="2" class="input" maxlength="4000" placeholder="Instructions for students" />
                </label>
                <label class="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
                    For
                    <select v-model="form.studentId" class="input">
                        <option value="">Whole class ({{ studentsLabel }})</option>
                        <option v-for="m in cls?.members ?? []" :key="m.id" :value="m.id">
                            {{ m.username }} only
                        </option>
                    </select>
                </label>
                <label class="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
                    <span>Deadline <span class="font-normal text-neutral-400">(optional)</span></span>
                    <input v-model="form.dueAt" type="datetime-local" class="input" />
                </label>
            </div>

            <!-- Банк заданий -->
            <section class="flex flex-col gap-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <h2 class="text-lg font-bold tracking-tight text-neutral-900">
                        Tasks
                        <span class="text-neutral-400">· {{ selected.size }} selected</span>
                    </h2>
                    <div class="flex gap-1.5">
                        <button
                            v-for="s in SKILLS"
                            :key="s.value"
                            type="button"
                            class="cursor-pointer rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors"
                            :class="skill === s.value ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'"
                            @click="skill = s.value"
                        >
                            {{ s.label }}
                        </button>
                    </div>
                </div>

                <input v-model="search" class="input py-2.5 text-sm" placeholder="Search by question, material or type, e.g. email" />

                <div v-if="tasksLoading" class="flex flex-col gap-2">
                    <div v-for="i in 4" :key="i" class="h-16 animate-pulse rounded-2xl bg-neutral-100" />
                </div>
                <p v-else-if="!groups.length" class="text-sm text-neutral-500">
                    <template v-if="search.trim()">No tasks match your search.</template>
                    <template v-else-if="skill">No {{ examLabel }} {{ skill }} tasks yet.</template>
                    <template v-else>
                        There are no {{ examLabel }} tasks yet. An admin can add them on the “Add tasks” page.
                    </template>
                </p>

                <div v-else class="flex flex-col gap-3">
                    <div v-for="g in groups" :key="g.key" class="rounded-2xl border border-neutral-200/70">
                        <!-- Блок материала: выбрать все его вопросы разом -->
                        <label
                            v-if="g.material"
                            class="flex cursor-pointer items-center gap-3 border-b border-neutral-100 px-5 py-3"
                        >
                            <input
                                type="checkbox"
                                class="h-4 w-4 accent-emerald-600"
                                :checked="g.tasks.every(t => selected.has(t.id))"
                                :indeterminate.prop="g.tasks.some(t => selected.has(t.id)) && !g.tasks.every(t => selected.has(t.id))"
                                @change="toggleGroup(g)"
                            />
                            <Icon :name="MATERIAL_ICON[g.material.kind] ?? 'tabler:file-text'" :size="18" class="text-neutral-400" />
                            <span class="flex-1 font-semibold text-neutral-900">{{ g.material.title }}</span>
                            <span class="text-xs text-neutral-400">{{ g.tasks.length }} questions</span>
                        </label>

                        <label
                            v-for="t in g.tasks"
                            :key="t.id"
                            class="flex cursor-pointer items-start gap-3 px-5 py-3 hover:bg-neutral-50"
                            :class="g.material ? 'pl-12' : ''"
                        >
                            <input
                                type="checkbox"
                                class="mt-0.5 h-4 w-4 accent-emerald-600"
                                :checked="selected.has(t.id)"
                                @change="toggle(t.id)"
                            />
                            <span class="line-clamp-3 flex-1 text-sm text-neutral-700">
                                {{ t.task_text || '(fill in the blanks)' }}
                            </span>
                            <span class="shrink-0 rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] font-semibold text-neutral-500">
                                {{ typeLabel(t) }}
                            </span>
                        </label>
                    </div>
                </div>
            </section>

            <div class="sticky bottom-0 -mx-4 flex items-center gap-4 border-t border-neutral-100 bg-white/95 px-4 py-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
                <button class="btn px-6 py-3" :disabled="saving || !selected.size || !form.title.trim()">
                    Assign {{ selected.size }} {{ selected.size === 1 ? 'task' : 'tasks' }}
                </button>
                <p v-if="error" class="text-sm text-red-500">{{ error }}</p>
            </div>
        </form>
    </div>
</template>

<script setup lang="ts">
import { EXAM_LABELS, type ExamValue } from '#shared/utils/exams';
import { findWritingType, WRITING_TASK_TYPE } from '#shared/utils/writing';

type BankTask = {
    id: number;
    task_text: string | null;
    type: string;
    skill: string;
    material_id: number | null;
    task: string | null; // writing: тип текста ('email', 'essay')
    materials: { id: number; title: string; kind: string } | null;
};
type Group = { key: string; material: BankTask['materials']; tasks: BankTask[] };
type ClassData = {
    class: { id: number; name: string; exam: string };
    role: string;
    members: { id: string; username: string }[];
};

const SKILLS = [
    { value: '', label: 'All' },
    { value: 'reading', label: 'Reading' },
    { value: 'listening', label: 'Listening' },
    { value: 'writing', label: 'Writing' },
];
const TYPE_LABEL: Record<string, string> = {
    single_choice: 'single',
    multiple_choice: 'multiple',
    fill_blank: 'blanks',
    complete_words: 'missing letters',
    build_sentence: 'build a sentence',
};
const MATERIAL_ICON: Record<string, string> = {
    text: 'tabler:file-text',
    audio: 'tabler:headphones',
    video: 'tabler:video',
    image: 'tabler:photo',
};

const route = useRoute();
const id = computed(() => Number(route.params.id));

const cls = ref<ClassData | null>(null);
const loadError = ref('');
const error = ref('');
const saving = ref(false);

const form = reactive({
    title: '',
    description: '',
    studentId: typeof route.query.student === 'string' ? route.query.student : '',
    dueAt: '',
});

const skill = ref('');
const search = ref('');
const tasks = ref<BankTask[]>([]);
const tasksLoading = ref(true);
// Порядок выбора = порядок заданий в домашке.
const selected = ref(new Set<number>());

const studentsLabel = computed(() => {
    const n = cls.value?.members.length ?? 0;
    return `${n} ${n === 1 ? 'student' : 'students'}`;
});

const examLabel = computed(() =>
    cls.value ? (EXAM_LABELS[cls.value.class.exam as ExamValue] ?? cls.value.class.exam) : '',
);

// «single», «Write an Email» — тип вопроса или письменного задания.
function typeLabel(t: BankTask) {
    if (t.type === WRITING_TASK_TYPE)
        return findWritingType(cls.value?.class.exam ?? '', t.task).label;
    return TYPE_LABEL[t.type] ?? t.type;
}

// Задания с материалом — блоками, одиночки — каждое своей группой.
const groups = computed<Group[]>(() => {
    const q = search.value.trim().toLowerCase();
    const match = (t: BankTask) =>
        !q ||
        (t.task_text ?? '').toLowerCase().includes(q) ||
        (t.materials?.title ?? '').toLowerCase().includes(q) ||
        typeLabel(t).toLowerCase().includes(q);

    const byMaterial = new Map<number, Group>();
    const singles: Group[] = [];
    for (const t of tasks.value) {
        if (!match(t)) continue;
        if (t.material_id != null && t.materials) {
            const g = byMaterial.get(t.material_id);
            if (g) g.tasks.push(t);
            else byMaterial.set(t.material_id, { key: `m${t.material_id}`, material: t.materials, tasks: [t] });
        } else {
            singles.push({ key: `t${t.id}`, material: null, tasks: [t] });
        }
    }
    return [...byMaterial.values(), ...singles];
});

function toggle(taskId: number) {
    const next = new Set(selected.value);
    if (next.has(taskId)) next.delete(taskId);
    else next.add(taskId);
    selected.value = next;
}

function toggleGroup(g: Group) {
    const next = new Set(selected.value);
    const all = g.tasks.every(t => next.has(t.id));
    for (const t of g.tasks) {
        if (all) next.delete(t.id);
        else next.add(t.id);
    }
    selected.value = next;
}

async function loadClass() {
    try {
        cls.value = await $fetch<ClassData>(`/api/classes/${id.value}`);
        if (cls.value.role !== 'tutor') loadError.value = 'Only the tutor of this class can create homework.';
    } catch (e) {
        loadError.value = apiError(e, 'Class not found');
    }
}

async function loadTasks() {
    tasksLoading.value = true;
    try {
        tasks.value = await $fetch<BankTask[]>(`/api/classes/${id.value}/tasks`, {
            query: { skill: skill.value || undefined },
        });
    } catch (e) {
        error.value = apiError(e);
        tasks.value = [];
    }
    tasksLoading.value = false;
}

async function save() {
    saving.value = true;
    error.value = '';
    try {
        const created = await $fetch<{ id: number }>(`/api/classes/${id.value}/assignments`, {
            method: 'POST',
            body: {
                title: form.title,
                description: form.description,
                student_id: form.studentId || null,
                // datetime-local -> ISO в часовом поясе браузера
                due_at: form.dueAt ? new Date(form.dueAt).toISOString() : null,
                task_ids: [...selected.value],
            },
        });
        await navigateTo(`/assignments/${created.id}`);
    } catch (e) {
        error.value = apiError(e);
    }
    saving.value = false;
}

watch(skill, loadTasks);
onMounted(() => Promise.all([loadClass(), loadTasks()]));
</script>
