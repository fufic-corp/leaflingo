<template>
    <div class="flex min-h-full items-center justify-center">
        <div class="flex w-full max-w-md flex-col items-center gap-6 rounded-3xl border border-neutral-200/70 p-8 text-center">
            <div v-if="loading" class="flex flex-col items-center gap-4">
                <Icon name="tabler:loader-2" :size="28" class="animate-spin text-emerald-500" />
                <p class="text-sm text-neutral-500">Checking the invite…</p>
            </div>

            <!-- Ссылка неверная -->
            <template v-else-if="!invite">
                <div class="flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-500">
                    <Icon name="tabler:link-off" :size="30" />
                </div>
                <div>
                    <p class="text-xl font-bold tracking-tight text-neutral-900">Invite not found</p>
                    <p class="mt-1 text-sm text-neutral-500">{{ error || 'The link is invalid. Ask your tutor for a new one.' }}</p>
                </div>
                <NuxtLink to="/" class="btn">Go home</NuxtLink>
            </template>

            <template v-else>
                <UserAvatar :src="invite.tutor_avatar_url" :name="invite.tutor_username" size="lg" />
                <div>
                    <p class="text-sm text-neutral-500">
                        <b class="text-neutral-800">{{ invite.tutor_username }}</b> invites you to the class
                    </p>
                    <p class="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{{ invite.class_name }}</p>
                    <span class="mt-2 inline-block rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        {{ examLabel }}
                    </span>
                </div>

                <p v-if="invite.status === 'valid'" class="text-sm text-neutral-500">
                    After joining, your tutor will see your username, email and your results on the homework they give you.
                </p>
                <p v-else class="rounded-xl px-4 py-3 text-sm" :class="STATUS[invite.status]?.cls">
                    {{ STATUS[invite.status]?.text }}
                </p>

                <p v-if="error" class="text-sm text-red-500">{{ error }}</p>

                <button v-if="invite.status === 'valid'" class="btn w-full py-3" :disabled="joining" @click="accept">
                    {{ joining ? 'Joining…' : 'Join class' }}
                </button>
                <NuxtLink
                    v-else-if="invite.status === 'already_member' || invite.status === 'own_class'"
                    :to="`/classes/${invite.class_id}`"
                    class="btn w-full py-3"
                >
                    Open class
                </NuxtLink>
                <NuxtLink v-else to="/" class="btn-ghost">Go home</NuxtLink>
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
import { EXAM_LABELS, type ExamValue } from '#shared/utils/exams';

// Вход по одноразовой ссылке. Неавторизованного пользователя модуль
// supabase уводит на /login, запомнив этот путь в cookie
// (saveRedirectToCookie) — после входа он возвращается сюда.

type Invite = {
    class_id: number;
    class_name: string;
    exam: string;
    tutor_username: string;
    tutor_avatar_url: string | null;
    status: 'valid' | 'used' | 'expired' | 'own_class' | 'already_member';
};

const STATUS: Record<string, { text: string; cls: string }> = {
    used: { text: 'This link has already been used. Ask your tutor for a new one.', cls: 'bg-amber-50 text-amber-700' },
    expired: { text: 'This link has expired. Ask your tutor for a new one.', cls: 'bg-amber-50 text-amber-700' },
    own_class: { text: 'This is your own class — you are its tutor.', cls: 'bg-neutral-100 text-neutral-600' },
    already_member: { text: 'You are already in this class.', cls: 'bg-emerald-50 text-emerald-700' },
};

const route = useRoute();
const token = computed(() => String(route.params.token));

const invite = ref<Invite | null>(null);
const loading = ref(true);
const joining = ref(false);
const error = ref('');

const examLabel = computed(() =>
    invite.value ? (EXAM_LABELS[invite.value.exam as ExamValue] ?? invite.value.exam) : '',
);

async function accept() {
    joining.value = true;
    error.value = '';
    try {
        const { class_id } = await $fetch<{ class_id: number }>(`/api/invites/${token.value}/accept`, {
            method: 'POST',
        });
        await navigateTo(`/classes/${class_id}`, { replace: true });
    } catch (e) {
        error.value = apiError(e);
        // Статус мог измениться (ссылку успели использовать) — обновим.
        await load();
    }
    joining.value = false;
}

async function load() {
    try {
        invite.value = await $fetch<Invite>(`/api/invites/${token.value}`);
    } catch (e) {
        invite.value = null;
        error.value = apiError(e, '');
    }
    loading.value = false;
}

onMounted(load);
</script>
