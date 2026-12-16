<template>
    <div class="flex flex-col gap-6">
        <!-- Примерный уровень текста -->
        <div
            v-if="review.assessment"
            class="flex items-start gap-4 rounded-2xl bg-emerald-50 p-4 sm:p-5"
        >
            <span
                v-if="review.assessment.cefr"
                class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-xl font-bold text-emerald-700 shadow-sm"
            >
                {{ review.assessment.cefr }}
            </span>
            <div class="min-w-0">
                <p class="text-xs font-semibold text-emerald-700/70">
                    Approximate level
                </p>
                <p class="mt-0.5 text-base font-semibold text-emerald-900">
                    {{ assessmentLabel }}
                </p>
                <p
                    v-if="review.assessment.comment"
                    class="mt-1 text-sm leading-6 text-emerald-900/80"
                >
                    {{ review.assessment.comment }}
                </p>
            </div>
        </div>

        <!-- Text with highlighted mistakes -->
        <div class="border-t border-neutral-200 pt-6">
            <p class="mb-3 text-base font-semibold text-neutral-900">
                {{ title }}
            </p>
            <p
                class="whitespace-pre-wrap leading-7 text-neutral-700"
            >
                <template v-for="(part, i) in parts" :key="i">
                    <span v-if="part.type === 'text'">{{
                        part.value
                    }}</span>
                    <span
                        v-else
                        class="rounded bg-red-100 px-0.5 font-semibold text-red-600 underline decoration-wavy decoration-red-400"
                    >
                        {{ part.value }}<sup class="text-[10px]">{{
                            part.n
                        }}</sup>
                    </span>
                </template>
            </p>
        </div>

        <!-- Corrections -->
        <div v-if="review.mistakes.length" class="flex flex-col gap-3">
            <div
                v-for="(m, i) in review.mistakes"
                :key="i"
                class="rounded-xl bg-neutral-50 p-4"
            >
                <p class="flex items-center gap-2.5">
                    <span
                        class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-xs font-bold text-red-600"
                    >
                        {{ i + 1 }}
                    </span>
                    <span class="font-semibold text-red-500 line-through">
                        {{ m.mistake }}
                    </span>
                </p>
                <p class="mt-2 text-sm leading-6 text-neutral-600">
                    {{ m.explanation }}
                </p>
                <p class="mt-1.5 text-sm font-semibold text-emerald-600">
                    {{ m.proposition }}
                </p>
            </div>
        </div>

        <p
            v-else
            class="flex items-center gap-2 text-sm font-semibold text-emerald-600"
        >
            <Icon name="tabler:circle-check-filled" :size="18" />
            No mistakes found, great job!
        </p>
    </div>
</template>

<script setup lang="ts">
import type { WritingReview } from '#shared/utils/writing';

// Разбор письменного текста: примерный уровень, текст с отмеченными
// ошибками и исправления. Его видят ученик после проверки (WritingTask)
// и викладач в результатах домашки (TaskResultList).
const props = withDefaults(
    defineProps<{
        review: WritingReview;
        /** Исходный текст — если модель не вернула текст с метками */
        answer: string;
        title?: string;
    }>(),
    { title: 'Your text' },
);

type Part =
    | { type: 'text'; value: string }
    | { type: 'mistake'; value: string; n: number };

// «CEFR B2 · ≈ IELTS band 6.5»
const assessmentLabel = computed(() => {
    const a = props.review.assessment;
    if (!a) return '';
    return [
        a.cefr ? `CEFR ${a.cefr}` : null,
        a.score ? `≈ ${a.scale} ${a.score}` : null,
    ]
        .filter(Boolean)
        .join(' · ');
});

// Split the reviewed text into plain segments and highlighted mistakes.
// Each {n} anchor sits right after its mistake, so we colour the matching
// `mistakes[n-1].mistake` fragment in the preceding text.
const parts = computed<Part[]>(() => {
    const src = props.review.text_with_ankors || props.answer;
    const mistakes = props.review.mistakes;
    const out: Part[] = [];
    const re = /\{(\d+)\}/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) {
        const n = Number(m[1]);
        const segment = src.slice(last, m.index);
        const frag = mistakes[n - 1]?.mistake ?? '';
        const pos = frag ? segment.lastIndexOf(frag) : -1;
        if (pos !== -1) {
            if (pos > 0) out.push({ type: 'text', value: segment.slice(0, pos) });
            out.push({ type: 'mistake', value: frag, n });
            const after = segment.slice(pos + frag.length);
            if (after) out.push({ type: 'text', value: after });
        } else {
            // Fragment not found in the text — show the number as a marker.
            if (segment) out.push({ type: 'text', value: segment });
            out.push({ type: 'mistake', value: `[${n}]`, n });
        }
        last = m.index + m[0].length;
    }
    if (last < src.length) out.push({ type: 'text', value: src.slice(last) });
    return out;
});
</script>
