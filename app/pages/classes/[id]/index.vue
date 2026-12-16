<template>
    <div class="mx-auto flex w-full max-w-5xl flex-col gap-10">
        <NuxtLink to="/classes" class="flex w-fit items-center gap-1 text-sm font-semibold text-neutral-400 hover:text-neutral-700">
            <Icon name="tabler:chevron-left" :size="16" />
            Classes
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
                    <span class="rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        {{ examLabel(data.class.exam) }}
                    </span>
                    <form v-if="renaming" class="mt-2 flex gap-2" @submit.prevent="rename">
                        <input v-model="newName" class="input py-2" maxlength="100" required />
                        <button class="btn" :disabled="busy">Save</button>
                        <button type="button" class="px-2 text-sm font-semibold text-neutral-500" @click="renaming = false">
                            Cancel
                        </button>
                    </form>
                    <h1 v-else class="mt-2 text-3xl font-bold tracking-tight text-neutral-900">
                        {{ data.class.name }}
                    </h1>
                    <div v-if="!isTutor" class="mt-3 flex items-center gap-2 text-sm text-neutral-500">
                        <UserAvatar :src="data.class.tutor?.avatar_url" :name="data.class.tutor?.username" size="sm" />
                        Tutor: {{ data.class.tutor?.username }}
                    </div>
                </div>

                <div class="flex items-center gap-2">
                    <template v-if="isTutor">
                        <button v-if="!renaming" class="btn-ghost" @click="startRename">
                            <Icon name="tabler:pencil" :size="16" />
                            Rename
                        </button>
                        <ConfirmButton label="Delete class" confirm-label="Delete for everyone?" icon="tabler:trash" @confirm="deleteClass" />
                    </template>
                    <ConfirmButton v-else label="Leave class" confirm-label="Really leave?" icon="tabler:logout" @confirm="leave" />
                </div>
            </div>

            <p v-if="error" class="-mt-6 text-sm text-red-500">{{ error }}</p>

            <!-- ===== Викладач ===== -->
            <template v-if="isTutor">
                <!-- Ученики -->
                <section class="flex flex-col gap-4">
                    <h2 class="text-lg font-bold tracking-tight text-neutral-900">
                        Students <span class="text-neutral-400">{{ data.members.length }}</span>
                    </h2>
                    <p v-if="!data.members.length" class="text-sm text-neutral-500">
                        Nobody has joined yet. Create an invite link below and send it to a student.
                    </p>
                    <div v-else class="divide-y divide-neutral-100 rounded-2xl border border-neutral-200/70">
                        <div v-for="m in data.members" :key="m.id" class="flex items-center gap-3 px-5 py-3">
                            <UserAvatar :src="m.avatar_url" :name="m.username" />
                            <NuxtLink :to="`/classes/${id}/students/${m.id}`" class="min-w-0 flex-1 hover:underline">
                                <p class="truncate font-semibold text-neutral-900">{{ m.username }}</p>
                                <p class="truncate text-sm text-neutral-400">
                                    {{ m.email }} · joined {{ formatDate(m.joined_at) }}
                                </p>
                            </NuxtLink>
                            <NuxtLink
                                :to="`/classes/${id}/assignments/new?student=${m.id}`"
                                class="btn-ghost"
                                title="Give personal homework"
                            >
                                <Icon name="tabler:clipboard-plus" :size="16" />
                                Assign
                            </NuxtLink>
                            <ConfirmButton label="Remove" confirm-label="Remove?" icon="tabler:user-minus" @confirm="removeMember(m.id)" />
                        </div>
                    </div>
                </section>

                <!-- Приглашения -->
                <section class="flex flex-col gap-4">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <h2 class="text-lg font-bold tracking-tight text-neutral-900">Invite links</h2>
                        <div class="flex items-center gap-2">
                            <select v-model.number="inviteDays" class="input py-2 text-sm">
                                <option :value="1">valid 1 day</option>
                                <option :value="7">valid 7 days</option>
                                <option :value="30">valid 30 days</option>
                            </select>
                            <button class="btn" :disabled="busy" @click="createInvite">
                                <Icon name="tabler:link-plus" :size="16" />
                                New invite link
                            </button>
                        </div>
                    </div>

                    <!-- Только что созданная ссылка: показывается один раз -->
                    <div v-if="freshLink" class="flex flex-col gap-3 rounded-2xl bg-emerald-50 p-5">
                        <p class="text-sm font-semibold text-emerald-800">
                            Copy this link now — for security it is shown only once. One student can use it.
                        </p>
                        <div class="flex gap-2">
                            <input :value="freshLink" readonly class="input flex-1 py-2 text-sm" @focus="($event.target as HTMLInputElement).select()" />
                            <button class="btn" @click="copyLink">
                                <Icon :name="copied ? 'tabler:check' : 'tabler:copy'" :size="16" />
                                {{ copied ? 'Copied' : 'Copy' }}
                            </button>
                        </div>
                    </div>

                    <p v-if="!data.invites.length" class="text-sm text-neutral-500">No invite links yet.</p>
                    <div v-else class="divide-y divide-neutral-100 rounded-2xl border border-neutral-200/70">
                        <div v-for="inv in data.invites" :key="inv.id" class="flex items-center gap-3 px-5 py-3 text-sm">
                            <span class="rounded-lg px-2 py-0.5 text-xs font-semibold" :class="INVITE_CLASS[inv.status]">
                                {{ inv.status }}
                            </span>
                            <span class="flex-1 text-neutral-600">
                                Created {{ formatDateTime(inv.created_at) }}
                                <template v-if="inv.status === 'used'"> · used by <b>{{ inv.used_by ?? 'deleted user' }}</b> {{ formatDateTime(inv.used_at) }}</template>
                                <template v-else-if="inv.status === 'active'"> · expires {{ formatDateTime(inv.expires_at) }}</template>
                                <template v-else> · expired {{ formatDateTime(inv.expires_at) }}</template>
                            </span>
                            <ConfirmButton v-if="inv.status !== 'used'" label="Revoke" confirm-label="Revoke?" @confirm="revokeInvite(inv.id)" />
                        </div>
                    </div>
                </section>

                <!-- Домашки -->
                <section class="flex flex-col gap-4">
                    <div class="flex items-center justify-between gap-3">
                        <h2 class="text-lg font-bold tracking-tight text-neutral-900">Homework</h2>
                        <NuxtLink :to="`/classes/${id}/assignments/new`" class="btn">
                            <Icon name="tabler:plus" :size="16" />
                            New homework
                        </NuxtLink>
                    </div>
                    <p v-if="!data.assignments.length" class="text-sm text-neutral-500">No homework yet.</p>
                    <div v-else class="flex flex-col gap-3">
                        <NuxtLink
                            v-for="a in data.assignments"
                            :key="a.id"
                            :to="`/assignments/${a.id}`"
                            class="flex flex-wrap items-center gap-4 rounded-2xl border border-neutral-200/70 p-5 transition-all hover:shadow-sm"
                        >
                            <div class="min-w-0 flex-1">
                                <p class="font-semibold text-neutral-900">{{ a.title }}</p>
                                <p class="mt-1 text-sm text-neutral-500">
                                    {{ a.personal ? `For ${a.student_name ?? 'student'}` : 'Whole class' }}
                                    · {{ a.total }} tasks ·
                                    <span :class="isOverdue(a.due_at) ? 'text-red-500' : ''">{{ dueLabel(a.due_at) }}</span>
                                </p>
                            </div>
                            <div v-if="a.summary" class="flex items-center gap-6 text-sm">
                                <div class="text-right">
                                    <p class="font-semibold text-neutral-900">{{ a.summary.finished }}/{{ a.summary.targets }}</p>
                                    <p class="text-neutral-400">finished</p>
                                </div>
                                <div class="text-right">
                                    <p class="font-semibold text-neutral-900">
                                        {{ a.summary.accuracy == null ? '—' : `${a.summary.accuracy}%` }}
                                    </p>
                                    <p class="text-neutral-400">correct</p>
                                </div>
                            </div>
                        </NuxtLink>
                    </div>
                </section>
            </template>

            <!-- ===== Ученик ===== -->
            <section v-else class="flex flex-col gap-4">
                <h2 class="text-lg font-bold tracking-tight text-neutral-900">My homework</h2>
                <p v-if="!data.assignments.length" class="text-sm text-neutral-500">
                    No homework from this tutor yet.
                </p>
                <div v-else class="flex flex-col gap-3">
                    <AssignmentCard
                        v-for="a in data.assignments"
                        :key="a.id"
                        :id="a.id"
                        :title="a.title"
                        :due-at="a.due_at"
                        :personal="a.personal"
                        :progress="a.my ?? { total: a.total, done: 0, correct: 0, last_activity: null }"
                    />
                </div>
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
import { EXAM_LABELS, type ExamValue } from '#shared/utils/exams';

type Progress = { total: number; done: number; graded: number; correct: number; last_activity: string | null };
type ClassData = {
    class: {
        id: number;
        name: string;
        exam: string;
        created_at: string;
        tutor: { id: string; username: string; avatar_url: string | null } | null;
    };
    role: 'tutor' | 'student';
    members: { id: string; username: string; email: string; avatar_url: string | null; joined_at: string }[];
    invites: {
        id: number;
        created_at: string;
        expires_at: string;
        used_at: string | null;
        used_by: string | null;
        status: 'active' | 'used' | 'expired';
    }[];
    assignments: {
        id: number;
        title: string;
        description: string | null;
        due_at: string | null;
        created_at: string;
        student_id: string | null;
        total: number;
        personal: boolean;
        student_name?: string | null;
        summary?: { targets: number; started: number; finished: number; accuracy: number | null };
        my?: Progress;
    }[];
};

const INVITE_CLASS: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-700',
    used: 'bg-neutral-100 text-neutral-500',
    expired: 'bg-amber-50 text-amber-700',
};

const route = useRoute();
const user = useSupabaseUser();
const id = computed(() => Number(route.params.id));

const data = ref<ClassData | null>(null);
const loading = ref(true);
const loadError = ref('');
const error = ref('');
const busy = ref(false);

const isTutor = computed(() => data.value?.role === 'tutor');
const examLabel = (e: string) => EXAM_LABELS[e as ExamValue] ?? e;

async function load() {
    loadError.value = '';
    try {
        data.value = await $fetch<ClassData>(`/api/classes/${id.value}`);
    } catch (e) {
        loadError.value = apiError(e, 'Class not found');
    }
    loading.value = false;
}

// Обёртка для действий: busy + ошибка + перезагрузка данных.
async function run(fn: () => Promise<unknown>, reload = true) {
    busy.value = true;
    error.value = '';
    try {
        await fn();
        if (reload) await load();
    } catch (e) {
        error.value = apiError(e);
    }
    busy.value = false;
}

// --- переименование / удаление ---
const renaming = ref(false);
const newName = ref('');
function startRename() {
    newName.value = data.value?.class.name ?? '';
    renaming.value = true;
}
const rename = () =>
    run(async () => {
        await $fetch(`/api/classes/${id.value}`, { method: 'PATCH', body: { name: newName.value } });
        renaming.value = false;
    });
const deleteClass = () =>
    run(async () => {
        await $fetch(`/api/classes/${id.value}`, { method: 'DELETE' });
        await navigateTo('/classes');
    }, false);

// --- участники ---
const removeMember = (studentId: string) =>
    run(() => $fetch(`/api/classes/${id.value}/members/${studentId}`, { method: 'DELETE' }));
const leave = () =>
    run(async () => {
        const me = user.value?.id ?? (user.value as { sub?: string } | null)?.sub;
        await $fetch(`/api/classes/${id.value}/members/${me}`, { method: 'DELETE' });
        await navigateTo('/classes');
    }, false);

// --- приглашения ---
const inviteDays = ref(7);
const freshLink = ref('');
const copied = ref(false);

const createInvite = () =>
    run(async () => {
        const { token } = await $fetch<{ token: string }>(`/api/classes/${id.value}/invites`, {
            method: 'POST',
            body: { days: inviteDays.value },
        });
        freshLink.value = `${window.location.origin}/join/${token}`;
        copied.value = false;
    });

async function copyLink() {
    try {
        await navigator.clipboard.writeText(freshLink.value);
        copied.value = true;
    } catch {
        error.value = 'Could not copy — select the link and copy it manually.';
    }
}

const revokeInvite = (inviteId: number) =>
    run(() => $fetch(`/api/classes/${id.value}/invites/${inviteId}`, { method: 'DELETE' }));

onMounted(load);
</script>

