<template>
    <button
        type="button"
        class="btn-ghost"
        :class="armed ? '!bg-red-50 !text-red-600' : 'hover:!text-red-600'"
        @click="onClick"
        @blur="armed = false"
    >
        <Icon v-if="icon" :name="icon" :size="16" />
        {{ armed ? confirmLabel : label }}
    </button>
</template>

<script setup lang="ts">
// Опасное действие в два клика: первый "взводит" кнопку, второй
// подтверждает. Без window.confirm, сбрасывается по blur / через 4 с.

defineProps<{ label: string; confirmLabel: string; icon?: string }>();
const emit = defineEmits<{ confirm: [] }>();

const armed = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

function onClick() {
    if (!armed.value) {
        armed.value = true;
        clearTimeout(timer);
        timer = setTimeout(() => (armed.value = false), 4000);
        return;
    }
    armed.value = false;
    clearTimeout(timer);
    emit('confirm');
}

onBeforeUnmount(() => clearTimeout(timer));
</script>
