<template>
    <!-- Импорт из JSON-файла в админке (слова, темы writing). Ответ сервера
         одинаковый: server/api/admin/*/import.post.ts. -->
    <fieldset
        class="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 p-4"
    >
        <legend class="px-1 text-sm text-slate-500">{{ legend }}</legend>

        <p class="text-sm text-slate-500"><slot /></p>
        <details class="text-sm text-slate-500">
            <summary class="cursor-pointer">Example file</summary>
            <pre class="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{{ example }}</pre>
        </details>

        <div class="flex flex-wrap items-center gap-2">
            <input
                ref="fileInput"
                type="file"
                accept=".json,application/json"
                @change="onFile"
            />
            <button
                class="btn w-fit"
                :disabled="!file || importing"
                @click="run"
            >
                {{ importing ? 'Importing...' : 'Import' }}
            </button>
        </div>

        <p v-if="message" class="text-sm">{{ message }}</p>
        <ul
            v-if="details.length"
            class="list-disc pl-5 text-sm"
            :class="failed ? 'text-red-600' : 'text-slate-500'"
        >
            <li v-for="(line, i) in details" :key="i">{{ line }}</li>
        </ul>
    </fieldset>
</template>

<script setup lang="ts">
const props = defineProps<{
    endpoint: string;
    legend: string;
    /** Как называть запись в сообщениях: «Word», «Topic» */
    itemName: string;
    example: string;
    /** Поля формы по умолчанию (exam, task) — файл их перекрывает */
    fields?: Record<string, string>;
}>();
const emit = defineEmits<{ imported: [result: ImportResult] }>();

export type ImportResult = {
    dry_run: boolean;
    inserted: number;
    counts: Record<string, number>;
    skipped: { item: number; label: string; reason: 'exists' | 'duplicate' }[];
    ignored_fields: string[];
};
// 400 от импорта: ошибки по записям лежат в data.data (тело ответа -> data).
type ImportFailure = {
    data?: {
        data?: {
            errors?: { item: number | null; label?: string; message: string }[];
            total?: number;
        };
    };
};

// Длинные списки (пропуски, ошибки) режем, остаток — одной строкой.
const MAX_LINES = 20;
function limitLines(lines: string[], total = lines.length): string[] {
    const shown = lines.slice(0, MAX_LINES);
    if (total > shown.length) shown.push(`…and ${total - shown.length} more`);
    return shown;
}

const fileInput = ref<HTMLInputElement | null>(null);
const file = ref<File | null>(null);
const importing = ref(false);
const message = ref('');
const details = ref<string[]>([]);
const failed = ref(false);

const noun = computed(() => props.itemName.toLowerCase());

function onFile(e: Event) {
    file.value = (e.target as HTMLInputElement).files?.[0] ?? null;
    message.value = '';
    details.value = [];
}

function itemLine(item: number | null, label?: string): string {
    if (!item) return '';
    return `${props.itemName} ${item}${label ? ` (${label})` : ''}: `;
}

async function run() {
    if (!file.value || importing.value) return;
    importing.value = true;
    message.value = '';
    details.value = [];
    failed.value = false;

    const form = new FormData();
    form.append('file', file.value);
    for (const [name, value] of Object.entries(props.fields ?? {}))
        form.append(name, value);

    try {
        const res = await $fetch<ImportResult>(props.endpoint, {
            method: 'POST',
            body: form,
        });
        const counts = Object.entries(res.counts)
            .map(([key, n]) => `${key}: ${n}`)
            .join(', ');
        message.value =
            `Imported ${res.inserted} ${noun.value}(s)${counts ? ` (${counts})` : ''}.` +
            (res.skipped.length ? ` Skipped ${res.skipped.length}.` : '');
        details.value = [
            ...limitLines(
                res.skipped.map(
                    s =>
                        itemLine(s.item, s.label) +
                        (s.reason === 'exists'
                            ? 'already exists'
                            : 'repeated in the file'),
                ),
            ),
            ...(res.ignored_fields.length
                ? [`Ignored unknown fields: ${res.ignored_fields.join(', ')}`]
                : []),
        ];

        file.value = null;
        if (fileInput.value) fileInput.value.value = '';
        emit('imported', res);
    } catch (e) {
        failed.value = true;
        message.value = 'Error: ' + apiError(e, 'Import failed');
        const data = (e as ImportFailure).data?.data;
        details.value = limitLines(
            (data?.errors ?? []).map(
                err => itemLine(err.item, err.label) + err.message,
            ),
            data?.total,
        );
    } finally {
        importing.value = false;
    }
}
</script>
