<template>
    <!-- Экран перед заданием с таймером (writing, speaking): таймер не
         идёт, пока студент не нажмёт Start. Чекбокс «Without a timer»
         (v-model:untimed) отключает таймер совсем.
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
                    <Icon
                        :name="untimed ? 'tabler:clock-off' : 'tabler:clock-hour-3'"
                        :size="14"
                    />
                    {{ untimed ? 'No time limit' : `${minutes} min` }}
                </span>
                <h1
                    class="text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl"
                >
                    Do you want to start?
                </h1>
                <p class="max-w-md text-sm leading-6 text-neutral-500">
                    <template v-if="untimed">
                        The timer is off. Take as long as you need to finish the
                        task.
                    </template>
                    <template v-else>
                        {{ label }} is timed. The timer starts as soon as you
                        press Start.
                    </template>
                </p>
            </div>

            <label
                class="flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors select-none has-focus-visible:ring-4 has-focus-visible:ring-emerald-500/20"
                :class="
                    untimed
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                "
            >
                <input
                    v-model="untimed"
                    type="checkbox"
                    class="h-4 w-4 cursor-pointer accent-emerald-600 outline-none"
                />
                Without a timer
            </label>

            <div class="flex flex-wrap items-center justify-center gap-2">
                <NuxtLink :to="backTo" class="btn-ghost px-5 py-3">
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
withDefaults(
    defineProps<{
        /** Название части: «Writing», «Speaking» */
        label: string;
        /** Лимит времени, если известен заранее */
        minutes?: number;
        /** Куда ведёт «Not now» */
        backTo?: string;
    }>(),
    { backTo: '/practice' },
);
const emit = defineEmits<{ start: [] }>();
/** Выполнять без таймера */
const untimed = defineModel<boolean>('untimed', { default: false });
</script>
