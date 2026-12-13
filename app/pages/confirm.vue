<template>
    <div class="flex h-screen items-center justify-center text-sm text-neutral-500">
        Подтверждение...
    </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: false });

// После подтверждения почты supabase-js сам поднимает сессию из URL.
// Как только пользователь появился — ведём туда, куда он шёл до логина
// (например, на /join/<token>), иначе на главную.
const user = useSupabaseUser();
watch(
    user,
    val => {
        if (!val) return;
        const redirect = useSupabaseCookieRedirect().pluck();
        navigateTo(redirect || '/', { replace: true });
    },
    { immediate: true },
);
</script>
