<template>
    <div class="mx-auto flex w-full max-w-4xl flex-col gap-8">
        <div>
            <h1 class="text-3xl font-bold tracking-tight text-neutral-900">
                Tutor requests
            </h1>
            <p class="mt-1 text-sm text-neutral-500">
                Approve a request to give the user tutor access.
            </p>
        </div>

        <p v-if="!profileStore.pending && !profileStore.isAdmin" class="text-sm text-neutral-500">
            This page is for admins only.
        </p>

        <template v-else>
            <!-- Фильтр по статусу -->
            <div class="flex flex-wrap gap-1.5">
                <button
                    v-for="s in STATUSES"
                    :key="s.value"
                    class="cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold transition-colors"
                    :class="
                        status === s.value
                            ? 'bg-emerald-600 text-white'
                            : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                    "
                    @click="status = s.value"
                >
                    {{ s.label }}
                </button>
            </div>

            <p v-if="error" class="text-sm text-red-500">{{ error }}</p>

            <div v-if="loading" class="flex flex-col gap-3">
                <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl bg-neutral-100" />
            </div>

            <p v-else-if="!requests.length" class="text-sm text-neutral-500">
                No requests here.
            </p>

            <div v-else class="flex flex-col gap-3">
                <div
                    v-for="r in requests"
                    :key="r.id"
                    class="flex flex-col gap-4 rounded-2xl border border-neutral-200/70 p-5"
                >
                    <div class="flex items-center gap-3">
                        <UserAvatar :src="r.user?.avatar_url" :name="r.user?.username" />
                        <div class="min-w-0 flex-1">
                            <p class="truncate font-semibold text-neutral-900">
                                {{ r.user?.username ?? 'Unknown user' }}
                            </p>
                            <p class="truncate text-sm text-neutral-400">
                                {{ r.user?.email }} · sent {{ formatDateTime(r.created_at) }}
                            </p>
                        </div>
                        <span
                            class="rounded-lg px-2.5 py-1 text-xs font-semibold"
                            :class="STATUS_CLASS[r.status]"
                        >
                            {{ r.status }}
                        </span>
                    </div>

                    <p v-if="r.message" class="whitespace-pre-wrap text-sm text-neutral-600">
                        {{ r.message }}
                    </p>
                    <p v-if="r.review_note" class="text-sm text-neutral-400">
                        Note: {{ r.review_note }}
                    </p>

                    <div v-if="r.status === 'pending'" class="flex flex-wrap items-center gap-2">
                        <input
                            v-model="notes[r.id]"
                            class="input flex-1 py-2 text-sm"
                            placeholder="Note for the user (optional)"
                        />
                        <button class="btn" :disabled="busyId === r.id" @click="decide(r.id, 'approve')">
                            <Icon name="tabler:check" :size="16" />
                            Approve
                        </button>
                        <button
                            class="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-neutral-100 px-4 py-2.5 text-sm font-semibold text-neutral-600 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            :disabled="busyId === r.id"
                            @click="decide(r.id, 'reject')"
                        >
                            <Icon name="tabler:x" :size="16" />
                            Reject
                        </button>
                    </div>
                </div>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
type RequestRow = {
    id: number;
    status: 'pending' | 'approved' | 'rejected';
    message: string | null;
    review_note: string | null;
    created_at: string;
    reviewed_at: string | null;
    user: {
        id: string;
        username: string;
        email: string;
        avatar_url: string | null;
        role: string;
    } | null;
};

const STATUSES = [
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'all', label: 'All' },
];
const STATUS_CLASS: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700',
    approved: 'bg-emerald-50 text-emerald-700',
    rejected: 'bg-red-50 text-red-700',
};

const profileStore = useProfileStore();

const status = ref('pending');
const requests = ref<RequestRow[]>([]);
const notes = reactive<Record<number, string>>({});
const loading = ref(true);
const busyId = ref<number | null>(null);
const error = ref('');

async function load() {
    loading.value = true;
    error.value = '';
    try {
        requests.value = await $fetch<RequestRow[]>('/api/admin/tutor-requests', {
            query: { status: status.value },
        });
    } catch (e) {
        error.value = apiError(e);
        requests.value = [];
    }
    loading.value = false;
}

async function decide(id: number, decision: 'approve' | 'reject') {
    busyId.value = id;
    error.value = '';
    try {
        await $fetch(`/api/admin/tutor-requests/${id}/${decision}`, {
            method: 'POST',
            body: { note: notes[id] ?? '' },
        });
        await load();
    } catch (e) {
        error.value = apiError(e);
    }
    busyId.value = null;
}

watch(status, load);
onMounted(load);
</script>
