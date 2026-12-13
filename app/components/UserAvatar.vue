<template>
    <img
        v-if="src"
        :src="src"
        class="shrink-0 rounded-full object-cover ring-1 ring-black/5"
        :class="sizeClass"
    />
    <div
        v-else
        class="flex shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-700"
        :class="sizeClass"
    >
        {{ initial }}
    </div>
</template>

<script setup lang="ts">
const props = withDefaults(
    defineProps<{
        src?: string | null;
        name?: string | null;
        size?: 'sm' | 'md' | 'lg';
    }>(),
    { size: 'md' },
);

const sizeClass = computed(
    () =>
        ({
            sm: 'h-7 w-7 text-xs',
            md: 'h-10 w-10 text-sm',
            lg: 'h-16 w-16 text-xl',
        })[props.size],
);
const initial = computed(() => (props.name?.trim()[0] ?? '?').toUpperCase());
</script>
