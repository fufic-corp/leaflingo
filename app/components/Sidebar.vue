<template>
    <!-- Подложка под выезжающим меню (телефон/планшет) -->
    <Transition
        enter-active-class="transition-opacity duration-200"
        leave-active-class="transition-opacity duration-200"
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
    >
        <div
            v-if="mobileOpen"
            class="fixed inset-0 z-40 bg-neutral-900/30 lg:hidden"
            aria-hidden="true"
            @click="mobileOpen = false"
        />
    </Transition>

    <!-- < lg: выезжает слева поверх контента; ≥ lg: колонка слева,
         сворачивается до нуля (тогда открывается бургером в верхней панели).
         invisible убирает скрытое меню из Tab-навигации. -->
    <aside
        class="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shrink-0 overflow-hidden bg-emerald-50 shadow-xl transition-[translate,visibility] duration-200 lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:bg-transparent lg:shadow-none lg:transition-[width,visibility]"
        :class="[
            mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
            collapsed ? 'lg:invisible lg:w-0' : 'lg:visible lg:w-64',
        ]"
    >
        <div class="flex h-full w-72 max-w-[85vw] flex-col lg:w-64 lg:max-w-none">
            <!-- Logo + кнопка сворачивания -->
            <div class="flex h-16 shrink-0 items-center justify-between gap-2 pr-3 pl-6">
                <NuxtLink to="/" class="flex items-center">
                    <img src="/logo.png" alt="Leaflingo" class="h-7 w-auto" />
                </NuxtLink>
                <button
                    type="button"
                    class="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-neutral-500 transition-colors hover:bg-emerald-900/5 hover:text-neutral-900"
                    aria-label="Hide menu"
                    title="Hide menu"
                    @click="hide"
                >
                    <!-- display задаём обёртке: CSS иконок вне @layer и
                         перебивает hidden/lg:hidden прямо на <Icon> -->
                    <span class="flex lg:hidden">
                        <Icon name="tabler:x" :size="20" />
                    </span>
                    <span class="hidden lg:flex">
                        <Icon name="tabler:layout-sidebar-left-collapse" :size="20" />
                    </span>
                </button>
            </div>

            <!-- Nav -->
            <nav
                class="flex flex-1 flex-col overflow-y-auto px-3 pt-1"
                @click="closeOnLink"
            >
                <!-- Profile nav item -->
                <div
                    v-if="profileStore.pending"
                    class="flex h-10 items-center gap-3 px-3"
                >
                    <div
                        class="h-6 w-6 shrink-0 animate-pulse rounded-full bg-neutral-200"
                    />
                    <div
                        class="h-3 w-24 animate-pulse rounded-full bg-neutral-200"
                    />
                </div>
                <SidebarNavItem
                    v-else
                    href="/profile"
                    :label="profileStore.profile?.username ?? 'Profile'"
                    :image="profileStore.profile?.avatar_url ?? undefined"
                    :badge="profileStore.isAdmin"
                />

                <div class="mx-3 my-2.5 border-t border-emerald-900/10" />

                <div class="flex flex-col gap-0.5">
                    <SidebarNavItem
                        v-for="item in navItems"
                        :key="item.href"
                        :href="item.href"
                        :label="item.label"
                        :icon="item.icon"
                    />
                </div>
            </nav>

            <!-- Bottom -->
            <div class="p-3">
                <button
                    @click="logout"
                    class="flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-neutral-400 transition-colors hover:bg-white hover:text-red-500 hover:shadow-sm"
                >
                    <Icon name="lucide:log-out" :size="16" class="shrink-0" />
                    Sign out
                </button>
            </div>
        </div>
    </aside>
</template>

<script setup lang="ts">
const supabase = useSupabaseClient();
const profileStore = useProfileStore();
const route = useRoute();
const { mobileOpen, collapsed, hide } = useSidebar();

// На телефоне меню закрывается после перехода по ссылке и по Escape.
watch(
    () => route.fullPath,
    () => (mobileOpen.value = false),
);
onKeyStroke('Escape', () => {
    if (mobileOpen.value) mobileOpen.value = false;
});

// Клик по пункту меню, даже по текущей странице (тогда маршрут не меняется).
function closeOnLink(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('a')) mobileOpen.value = false;
}

const navItemsUser = [
    { href: '/', label: 'Dashboard', icon: 'tabler:layout-dashboard' },
    { href: '/practice', label: 'Practice', icon: 'tabler:barbell' },
    { href: '/exams', label: 'Exams', icon: 'tabler:book' },
    { href: '/analytics', label: 'Analytics', icon: 'tabler:chart-bar' },
    { href: '/homework', label: 'Homework', icon: 'tabler:clipboard-check' },
    { href: '/classes', label: 'Classes', icon: 'tabler:users-group' },
];

const navItemsAdmin = [
    ...navItemsUser,
    { href: '/admin/tasks/add', label: 'Add tasks', icon: 'tabler:shield' },
    { href: '/admin/words/add', label: 'Add words', icon: 'tabler:language' },
    {
        href: '/admin/tutor-requests',
        label: 'Tutor requests',
        icon: 'tabler:user-check',
    },
];

const navItems = computed(() =>
    profileStore.isAdmin ? navItemsAdmin : navItemsUser,
);

async function logout() {
    await supabase.auth.signOut();
    navigateTo('/login');
}
</script>
