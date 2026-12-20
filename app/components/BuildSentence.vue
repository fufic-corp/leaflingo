<template>
    <!-- TOEFL «Build a Sentence»: первая реплика диалога дана, вторая
         собирается из частей. Нажатие ставит часть на первое свободное место
         или возвращает её обратно; перетаскивание — на любое место. -->
    <div v-if="sentence" class="flex flex-col gap-6">
        <!-- Первая реплика -->
        <div class="flex items-start gap-3">
            <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-100 text-sm font-bold text-cyan-800"
                aria-hidden="true"
            >
                {{ speaker[0] }}
            </span>
            <div class="min-w-0">
                <p class="text-xs font-semibold text-neutral-400">{{ speaker }}</p>
                <p class="mt-1 rounded-2xl rounded-tl-md bg-neutral-100 px-4 py-3 text-lg leading-snug text-neutral-900">
                    {{ line }}
                </p>
            </div>
        </div>

        <!-- Вторая реплика: места для частей и готовые слова -->
        <div class="flex items-start gap-3">
            <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"
                aria-hidden="true"
            >
                <Icon name="tabler:user-filled" :size="18" />
            </span>
            <div class="min-w-0 flex-1">
                <p class="text-xs font-semibold text-neutral-400">You</p>
                <div
                    class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-2.5 rounded-2xl rounded-tl-md border border-neutral-200 px-4 py-3 text-lg text-neutral-900"
                    data-testid="reply"
                >
                    <template v-for="(s, i) in segments" :key="i">
                        <span v-if="'text' in s" :class="{ '-ml-1': /^[.,;:!?]/.test(s.text) }">{{ s.text }}</span>
                        <button
                            v-else
                            type="button"
                            class="flex min-h-11 min-w-18 touch-none items-center justify-center rounded-xl border-2 px-3 text-center font-medium transition-colors select-none"
                            :class="slotClass(s.slot)"
                            :data-slot="s.slot"
                            :aria-label="slotLabel(s.slot)"
                            :aria-disabled="checked || placed[s.slot] === null"
                            @click="onSlotClick(s.slot)"
                            @pointerdown="onPointerDown($event, placed[s.slot] ?? null)"
                        >
                            {{ slotText(s.slot, i === 0) }}
                        </button>
                    </template>
                </div>
            </div>
        </div>

        <!-- Части. Занятая оставляет пустое место, чтобы остальные не прыгали -->
        <div
            v-if="!checked"
            class="flex min-h-11 flex-wrap justify-center gap-2.5"
            data-bank
        >
            <button
                v-for="(chunk, i) in bank"
                :key="i"
                type="button"
                class="min-h-11 touch-none rounded-xl border-2 px-4 text-lg font-medium transition-colors select-none"
                :class="
                    placed.includes(i) || (drag?.moved && drag.chunk === i)
                        ? 'border-dashed border-neutral-200 bg-neutral-50 text-transparent'
                        : 'cursor-grab border-neutral-200 bg-white text-neutral-900 shadow-sm hover:border-emerald-400 hover:bg-emerald-50'
                "
                :data-chunk="i"
                :aria-disabled="placed.includes(i)"
                :aria-label="placed.includes(i) ? `${chunk}, already used` : chunk"
                @click="onChunkClick(i)"
                @pointerdown="onPointerDown($event, placed.includes(i) ? null : i)"
            >
                {{ chunk }}
            </button>
        </div>

        <!-- После ошибки — верный вариант -->
        <div
            v-else-if="!isAnswerCorrect"
            class="rounded-2xl bg-emerald-50 px-4 py-3 text-emerald-900"
        >
            <p class="text-xs font-semibold text-emerald-700">Correct answer</p>
            <p class="mt-0.5 text-lg font-semibold">
                {{ fillReply(sentence.text, sentence.chunks) }}
            </p>
        </div>

        <!-- Часть под пальцем / курсором -->
        <div
            v-if="drag?.moved"
            class="pointer-events-none fixed z-50 flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center rounded-xl border-2 border-emerald-500 bg-white px-4 text-lg font-medium text-neutral-900 shadow-lg"
            :style="{ left: `${drag.x}px`, top: `${drag.y}px` }"
            aria-hidden="true"
        >
            {{ bank[drag.chunk] }}
        </div>
    </div>
</template>

<script setup lang="ts">
import { fillReply, replySegments } from '#shared/utils/build-sentence';

const quiz = useQuizStore();
const { current, bank, placed, checked, isAnswerCorrect } = storeToRefs(quiz);
const { placeChunk, removeChunk } = quiz;

const sentence = computed(() => current.value?.sentence ?? null);
const line = computed(() => current.value?.task.task_text ?? '');
const speaker = computed(() => sentence.value?.speaker || 'Speaker');
const segments = computed(() => replySegments(sentence.value?.text ?? ''));

// --- перетаскивание: pointer events — одинаково мышью и пальцем ---
const DRAG_FROM = 6; // px: меньше — это нажатие
const drag = ref<{
    chunk: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
} | null>(null);
const overSlot = ref<number | null>(null);
// Клик, который браузер шлёт сразу после перетаскивания, — не нажатие.
let justDragged = false;

function onPointerDown(e: PointerEvent, chunk: number | null) {
    if (checked.value || chunk === null || e.button !== 0) return;
    drag.value = {
        chunk,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        moved: false,
    };
}

function slotAt(x: number, y: number): number | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot]');
    return el ? Number(el.dataset.slot) : null;
}

useEventListener('pointermove', (e: PointerEvent) => {
    const d = drag.value;
    if (!d) return;
    d.x = e.clientX;
    d.y = e.clientY;
    if (Math.hypot(d.x - d.startX, d.y - d.startY) >= DRAG_FROM) d.moved = true;
    if (d.moved) overSlot.value = slotAt(d.x, d.y);
});
useEventListener('pointerup', (e: PointerEvent) => {
    const d = drag.value;
    stopDrag();
    if (!d?.moved) return;
    justDragged = true;
    setTimeout(() => (justDragged = false));
    const slot = slotAt(e.clientX, e.clientY);
    // Мимо мест — часть возвращается к остальным.
    if (slot === null) removeChunk(d.chunk);
    else placeChunk(d.chunk, slot);
});
useEventListener('pointercancel', stopDrag);

function stopDrag() {
    drag.value = null;
    overSlot.value = null;
}

// --- нажатие (и Enter / пробел с клавиатуры) ---
function clicked(): boolean {
    return !justDragged && !checked.value;
}
function onChunkClick(i: number) {
    if (clicked() && !placed.value.includes(i)) placeChunk(i);
}
function onSlotClick(slot: number) {
    const chunk = placed.value[slot] ?? null;
    if (clicked() && chunk !== null) removeChunk(chunk);
}

// --- вид мест ---
function slotText(slot: number, first: boolean): string {
    const i = placed.value[slot] ?? null;
    const text = i === null ? '' : (bank.value[i] ?? '');
    return first ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function slotLabel(slot: number): string {
    const text = slotText(slot, false);
    if (!text) return `Blank ${slot + 1}, empty`;
    return checked.value ? text : `Blank ${slot + 1}: ${text}. Press to remove`;
}

function slotClass(slot: number): string {
    const i = placed.value[slot] ?? null;
    if (checked.value) {
        const right =
            isAnswerCorrect.value ||
            (i !== null && bank.value[i] === sentence.value?.chunks[slot]);
        return right
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
            : 'border-red-300 bg-red-50 text-red-700';
    }
    if (overSlot.value === slot) return 'border-emerald-500 bg-emerald-50';
    if (i === null) return 'border-dashed border-neutral-300 bg-neutral-50';
    if (drag.value?.moved && drag.value.chunk === i)
        return 'border-dashed border-neutral-300 bg-neutral-50 text-transparent';
    return 'cursor-grab border-neutral-300 bg-white shadow-sm hover:border-neutral-400';
}
</script>
