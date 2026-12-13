<template>
    <section class="rounded-2xl border border-neutral-200/70 p-6">
        <div class="flex items-start justify-between gap-4">
            <div>
                <h2 class="text-lg font-bold tracking-tight text-neutral-900">
                    Teaching
                </h2>
                <p class="mt-1 text-sm text-neutral-500">
                    {{ subtitle }}
                </p>
            </div>
            <span
                v-if="role === 'tutor' || role === 'admin'"
                class="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
            >
                {{ role === 'admin' ? 'Admin' : 'Tutor' }}
            </span>
        </div>

        <div v-if="loading" class="mt-5 h-10 w-48 animate-pulse rounded-xl bg-neutral-100" />

        <!-- Уже может вести классы -->
        <div v-else-if="role === 'tutor' || role === 'admin'" class="mt-5">
            <NuxtLink to="/classes" class="btn">
                <Icon name="tabler:users-group" :size="16" />
                My classes
            </NuxtLink>
        </div>

        <!-- Заявка на рассмотрении -->
        <div v-else-if="request?.status === 'pending'" class="mt-5 flex flex-col gap-3">
            <div class="flex items-center gap-2 text-sm font-semibold text-amber-600">
                <Icon name="tabler:clock" :size="16" />
                Request sent {{ formatDate(request.created_at) }} — waiting for review
            </div>
            <p v-if="request.message" class="text-sm text-neutral-500">
                “{{ request.message }}”
            </p>
            <button
                class="w-fit cursor-pointer text-sm font-semibold text-neutral-400 hover:text-red-500"
                :disabled="busy"
                @click="cancel"
            >
                Cancel request
            </button>
        </div>

        <!-- Можно подать (впервые или после отказа) -->
        <div v-else class="mt-5 flex flex-col gap-3">
            <div
                v-if="request?.status === 'rejected'"
                class="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
            >
                Your previous request was declined
                <template v-if="request.review_note">: {{ request.review_note }}</template>.
                You can send a new one.
            </div>
            <textarea
                v-model="message"
                rows="3"
                maxlength="2000"
                class="input"
                placeholder="Tell us about your teaching experience (optional)"
            />
            <button class="btn w-fit" :disabled="busy" @click="submit">
                <Icon name="tabler:send" :size="16" />
                Request tutor access
            </button>
        </div>

        <p v-if="error" class="mt-3 text-sm text-red-500">{{ error }}</p>
    </section>
</template>

<script setup lang="ts">
// Блок профиля: заявка на статус викладача и её состояние.
// Роль меняет только админ (страница /admin/tutor-requests).

type Request = {
    id: number;
    status: 'pending' | 'approved' | 'rejected';
    message: string | null;
    review_note: string | null;
    created_at: string;
    reviewed_at: string | null;
};

const profileStore = useProfileStore();

const loading = ref(true);
const busy = ref(false);
const error = ref('');
const role = ref('user');
const request = ref<Request | null>(null);
const message = ref('');

const subtitle = computed(() => {
    if (role.value === 'tutor' || role.value === 'admin')
        return 'Create classes, invite students and give them homework.';
    return 'Become a tutor to create classes and assign homework to your students.';
});

async function load() {
    loading.value = true;
    try {
        const res = await $fetch<{ role: string; request: Request | null }>(
            '/api/tutor-requests/me',
        );
        role.value = res.role;
        request.value = res.request;
        // Роль могли одобрить, пока профиль был открыт — синхронизируем стор.
        if (profileStore.profile && profileStore.profile.role !== res.role)
            profileStore.profile.role = res.role;
    } catch (e) {
        error.value = apiError(e);
    }
    loading.value = false;
}

async function submit() {
    busy.value = true;
    error.value = '';
    try {
        request.value = await $fetch<Request>('/api/tutor-requests', {
            method: 'POST',
            body: { message: message.value },
        });
        message.value = '';
    } catch (e) {
        error.value = apiError(e);
    }
    busy.value = false;
}

async function cancel() {
    busy.value = true;
    error.value = '';
    try {
        await $fetch('/api/tutor-requests/me', { method: 'DELETE' });
        await load();
    } catch (e) {
        error.value = apiError(e);
    }
    busy.value = false;
}

onMounted(load);
</script>
