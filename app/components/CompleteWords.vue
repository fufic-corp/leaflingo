<template>
    <!-- TOEFL «Complete the Words»: текст, в котором у слов пропущены буквы.
         На каждое слово — одно поле, под ним по клетке на букву: так работают
         вставка, стирание и экранная клавиатура телефона. -->
    <p class="text-lg leading-[2.6] text-neutral-800">
        <template v-for="(t, i) in currentWords" :key="i">
            <span v-if="t.kind === 'text'" class="whitespace-pre-line">{{ t.text }}</span>
            <span v-else class="whitespace-nowrap">
                <span>{{ t.before }}</span>
                <span class="relative mx-0.5 inline-flex gap-[0.15em] align-middle font-mono">
                    <span
                        v-for="n in t.length"
                        :key="n"
                        aria-hidden="true"
                        class="h-[1.6em] w-[1.15em] rounded-md border transition-colors"
                        :class="cellClass(t, n - 1)"
                    />
                    <input
                        :ref="el => (fields[t.blank] = el as HTMLInputElement)"
                        :value="inputs[t.blank]"
                        type="text"
                        :maxlength="t.length"
                        :disabled="checked"
                        :aria-label="ariaLabel(t)"
                        autocomplete="off"
                        autocorrect="off"
                        autocapitalize="off"
                        spellcheck="false"
                        class="absolute inset-y-0 left-0 bg-transparent pl-[calc((1.15em-1ch)/2)] font-mono font-semibold tracking-[calc(1.3em-1ch)] outline-none"
                        :class="textClass(t.blank)"
                        :style="{ width: `calc(${t.length} * 1.3em + 0.4em)` }"
                        @focus="focused = t.blank"
                        @blur="focused = -1"
                        @input="onInput(t, $event)"
                        @keydown="onKeydown(t, $event)"
                    />
                </span>
                <span>{{ t.after }}</span>
                <!-- Верное слово рядом с ошибочным -->
                <span
                    v-if="checked && !isBlankCorrect(t.blank)"
                    class="ml-1.5 rounded-md bg-emerald-50 px-1.5 py-0.5 text-base font-semibold text-emerald-700"
                >{{ t.answer }}</span>
                <span>{{ t.tail }}</span>
            </span>
        </template>
    </p>
</template>

<script setup lang="ts">
import type { CompleteWordsToken } from '#shared/utils/complete-words';

type Word = Extract<CompleteWordsToken, { kind: 'word' }>;

const quiz = useQuizStore();
const { currentWords, inputs, checked } = storeToRefs(quiz);
const { isBlankCorrect } = quiz;

// Поле по номеру пропуска (blank).
const fields: HTMLInputElement[] = [];
const focused = ref(-1);

onMounted(() => fields[0]?.focus({ preventScroll: true }));

function focusField(blank: number, caret: 'start' | 'end') {
    const el = fields[blank];
    if (!el) return;
    el.focus();
    const at = caret === 'end' ? el.value.length : 0;
    el.setSelectionRange(at, at);
}

function onInput(t: Word, e: Event) {
    const el = e.target as HTMLInputElement;
    // Только буквы: пробел и цифры клетку не занимают.
    const letters = el.value.replace(/[^\p{L}]/gu, '').slice(0, t.length);
    if (letters !== el.value) el.value = letters;
    inputs.value[t.blank] = letters;

    // Слово дописано до конца — к следующему. При правке в середине и во
    // время набора через IME остаёмся на месте.
    const typed = (e as InputEvent).inputType !== 'deleteContentBackward';
    if (
        typed &&
        !(e as InputEvent).isComposing &&
        letters.length === t.length &&
        el.selectionStart === t.length
    )
        focusField(t.blank + 1, 'start');
}

function onKeydown(t: Word, e: KeyboardEvent) {
    const el = e.target as HTMLInputElement;
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
    const atEnd = el.selectionStart === el.value.length;

    if ((e.key === 'Backspace' && !el.value) || (e.key === 'ArrowLeft' && atStart)) {
        if (t.blank === 0) return;
        e.preventDefault();
        focusField(t.blank - 1, 'end');
    } else if (e.key === ' ' || (e.key === 'ArrowRight' && atEnd)) {
        e.preventDefault();
        focusField(t.blank + 1, 'start');
    }
}

function ariaLabel(t: Word) {
    const word = `${t.before}${'_'.repeat(t.length)}${t.after}`;
    return `${word}, ${t.length} missing ${t.length === 1 ? 'letter' : 'letters'}`;
}

function cellClass(t: Word, i: number) {
    if (checked.value)
        return isBlankCorrect(t.blank)
            ? 'border-emerald-300 bg-emerald-50'
            : 'border-red-300 bg-red-50';
    if (focused.value === t.blank) {
        const next = Math.min(inputs.value[t.blank]?.length ?? 0, t.length - 1);
        return i === next ? 'border-emerald-500 bg-white' : 'border-emerald-300 bg-white';
    }
    return 'border-neutral-300 bg-neutral-50';
}

function textClass(blank: number) {
    if (!checked.value) return 'text-neutral-900';
    return isBlankCorrect(blank) ? 'text-emerald-700' : 'text-red-600';
}
</script>
