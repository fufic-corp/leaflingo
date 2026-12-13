<template>
    <!-- Экран перед заданием с таймером (writing, speaking): таймер не
         идёт, пока студент не нажмёт Start.
         Внешний блок занимает свободное место страницы, внутренний
         (absolute inset-0) даёт заданную высоту — от неё StartEmoji
         берёт треть. min-h — чтобы на низком экране всё поместилось. -->
    <div class="relative min-h-[26rem] flex-1">
        <div
            class="absolute inset-0 flex flex-col items-center justify-center gap-6 text-center"
        >
            <StartEmoji>
                <template v-if="$slots.emoji" #default>
                    <slot name="emoji" />
                </template>
            </StartEmoji>

            <div class="flex flex-col items-center gap-3 px-4">
                <span
                    v-if="minutes"
                    class="flex items-center gap-1.5 rounded-xl bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-600"
                >
                    <Icon name="tabler:clock-hour-3" :size="14" />
                    {{ minutes }} min
                </span>
                <h1
                    class="text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl"
                >
                    Do you want to start?
                </h1>
                <p class="max-w-md text-sm leading-6 text-neutral-500">
                    {{ label }} is timed. The timer starts as soon as you press
                    Start.
                </p>
            </div>

            <div class="flex flex-wrap items-center justify-center gap-2">
                <NuxtLink to="/practice" class="btn-ghost px-5 py-3">
                    Not now
                </NuxtLink>
                <button
                    type="button"
                    class="btn px-6 py-3"
                    @click="emit('start')"
                >
                    <Icon name="tabler:player-play-filled" :size="15" />
                    Start
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
defineProps<{
    /** Название части: «Writing», «Speaking» */
    label: string;
    /** Лимит времени, если известен заранее */
    minutes?: number;
}>();
const emit = defineEmits<{ start: [] }>();
</script>
