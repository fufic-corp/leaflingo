<template>
    <div class="flex h-dvh overflow-hidden bg-emerald-50/50">
        <Sidebar />

        <div class="flex min-w-0 flex-1 flex-col">
            <!-- Верхняя панель: на телефоне/планшете всегда,
                 на десктопе — только когда меню свёрнуто -->
            <header
                class="flex h-14 shrink-0 items-center justify-between gap-3 px-2 sm:px-3"
                :class="collapsed ? '' : 'lg:hidden'"
            >
                <div class="flex min-w-0 items-center gap-1">
                    <button
                        type="button"
                        class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-neutral-600 transition-colors hover:bg-emerald-900/5 hover:text-neutral-900"
                        aria-label="Open menu"
                        :aria-expanded="mobileOpen"
                        @click="show"
                    >
                        <Icon name="tabler:menu-2" :size="22" />
                    </button>
                    <NuxtLink to="/" class="flex items-center px-1">
                        <img src="/logo.png" alt="Leaflingo" class="h-6 w-auto" />
                    </NuxtLink>
                </div>

                <ExamSwitcher v-model:open="examOpenHeader" />
            </header>

            <div
                class="relative mx-2 mb-2 min-h-0 flex-1 sm:mx-3 sm:mb-3"
                :class="collapsed ? '' : 'lg:mt-3 lg:ml-0'"
            >
                <main
                    class="h-full overflow-y-auto rounded-2xl border border-neutral-200/60 bg-white p-4 shadow-sm sm:p-6 lg:p-8"
                >
                    <slot />
                </main>

                <!-- контекст приложения: экзамен, правый верхний угол
                     (на десктопе с развёрнутым меню, иначе он в верхней панели) -->
                <div
                    v-if="!collapsed"
                    class="absolute right-6 top-5 z-20 hidden lg:block"
                >
                    <ExamSwitcher v-model:open="examOpenCard" />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
const { mobileOpen, collapsed, show } = useSidebar();

// У каждого переключателя своё состояние: иначе клик по одному
// закрывал бы меню через onClickOutside другого.
const examOpenHeader = ref(false);
const examOpenCard = ref(false);
</script>
