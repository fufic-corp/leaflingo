<template>
    <div class="flex flex-col gap-4">
        <div class="text-sm text-slate-500">
            words in db: <b class="text-slate-800">{{ word_num }}</b>
        </div>

        <label class="flex items-center gap-2">
            Exam:
            <select v-model="selectedExam">
                <option value="toefl">TOEFL</option>
                <option value="ielts">IELTS</option>
                <option value="testdaf">TestDaF</option>
            </select>
        </label>

        <!-- Импорт из JSON-файла (POST /api/admin/words/import).
             Слова без exam получают экзамен, выбранный выше. -->
        <JsonImportBox
            endpoint="/api/admin/words/import"
            legend="Import from JSON"
            item-name="Word"
            :example="IMPORT_EXAMPLE"
            :fields="{ exam: selectedExam }"
            @imported="word_num_display"
        >
            A JSON array of words, or an object with "exam", "topic" and
            "words". Each word needs "word", "description" and "topic" (the
            topic can be set once for the whole file); words without an exam
            get the exam selected above. Words already in the dictionary are
            skipped. Up to 2000 words and 2 MB per file.
        </JsonImportBox>

        <!-- Words -->
        <fieldset
            class="flex min-w-0 flex-col gap-4 rounded-xl border border-slate-200 p-4"
        >
            <legend class="px-1 text-sm text-slate-500">Words</legend>

            <div
                v-for="(w, wi) in words"
                :key="wi"
                class="flex flex-col gap-3 rounded-lg border border-slate-200 p-3"
            >
                <!-- Слово -->
                <div class="flex gap-2">
                    <input
                        v-model="w.word"
                        class="input min-w-0 flex-1"
                        placeholder="Word"
                    />
                    <button
                        type="button"
                        :disabled="words.length === 1"
                        @click="removeWord(wi)"
                    >
                        remove
                    </button>
                </div>

                <!-- Тема слова -->
                <input
                    v-model="w.topic"
                    class="input"
                    placeholder="Topic (e.g. Environment)"
                />

                <!-- Пояснение слова -->
                <textarea
                    v-model="w.description"
                    rows="2"
                    class="input"
                    placeholder="Description / explanation of the word"
                ></textarea>

                <!-- Таблица переводов: язык + перевод (необязательно) -->
                <div class="flex flex-col gap-2">
                    <div
                        v-for="(t, ti) in w.translations"
                        :key="ti"
                        class="flex items-center gap-2"
                    >
                        <select v-model="t.lang">
                            <option
                                v-for="l in LANGS"
                                :key="l.value"
                                :value="l.value"
                                :disabled="isLangUsed(w, ti, l.value)"
                            >
                                {{ l.label }}
                            </option>
                        </select>
                        <input
                            v-model="t.value"
                            class="input min-w-0 flex-1"
                            :placeholder="`Translation (${t.lang}, optional)`"
                        />
                        <button
                            type="button"
                            :disabled="w.translations.length === 1"
                            @click="removeTranslation(wi, ti)"
                        >
                            x
                        </button>
                    </div>

                    <button
                        type="button"
                        class="w-fit"
                        :disabled="w.translations.length >= LANGS.length"
                        @click="addTranslation(wi)"
                    >
                        + translation
                    </button>
                </div>
            </div>

            <button type="button" @click="addWord">+ word</button>
        </fieldset>

        <button class="btn w-fit" :disabled="saving" @click="save">
            {{ saving ? 'Saving...' : 'Save' }}
        </button>
        <p v-if="message">{{ message }}</p>
    </div>
</template>

<script setup lang="ts">
import {
    WORD_LANGS as LANGS,
    type WordLang as Lang,
} from '#shared/utils/word-langs';
import type { Database } from '~/types/database.types';

const supabase = useSupabaseClient<Database>();

type Translation = { lang: Lang; value: string };
type WordForm = {
    word: string;
    topic: string;
    description: string;
    translations: Translation[];
};

function emptyWord(): WordForm {
    return {
        word: '',
        topic: '',
        description: '',
        translations: [{ lang: 'eng', value: '' }],
    };
}

// Первый язык, ещё не выбранный в этом слове (для новой строки перевода).
function firstFreeLang(w: WordForm): Lang {
    const used = new Set(w.translations.map(t => t.lang));
    return LANGS.find(l => !used.has(l.value))?.value ?? 'eng';
}

// Язык занят другой строкой этого же слова — нельзя выбрать дважды.
function isLangUsed(w: WordForm, rowIndex: number, lang: Lang): boolean {
    return w.translations.some((t, i) => i !== rowIndex && t.lang === lang);
}

const selectedExam = ref<'toefl' | 'ielts' | 'testdaf'>('toefl');
const words = ref<WordForm[]>([emptyWord()]);
const saving = ref(false);
const message = ref('');
const word_num = ref(0);

onMounted(() => {
    word_num_display();
});

async function word_num_display() {
    const { count } = await supabase
        .from('words')
        .select('*', { count: 'exact', head: true });
    word_num.value = count ?? 0;
}

function addWord() {
    words.value.push(emptyWord());
}
function removeWord(i: number) {
    words.value.splice(i, 1);
}
function addTranslation(wi: number) {
    const w = words.value[wi]!;
    w.translations.push({ lang: firstFreeLang(w), value: '' });
}
function removeTranslation(wi: number, ti: number) {
    words.value[wi]!.translations.splice(ti, 1);
}

// Пример файла для блока импорта (JsonImportBox).
const IMPORT_EXAMPLE = JSON.stringify(
    {
        exam: 'ielts',
        topic: 'Environment',
        words: [
            {
                word: 'sustainable',
                description: 'able to continue without harming the environment',
                translation: { rus: 'устойчивый', ger: 'nachhaltig' },
            },
            {
                word: 'drought',
                description: 'a long period with little or no rain',
                topic: 'Climate',
            },
        ],
    },
    null,
    2,
);

async function save() {
    saving.value = true;
    message.value = '';

    try {
        const rows = words.value.map((w, i) => {
            // word, description и topic обязательны: без описания слово не
            // попадёт в тесты, без темы — в список тем.
            const word = w.word.trim();
            if (!word) throw new Error(`Word ${i + 1}: word is required`);
            const description = w.description.trim();
            if (!description)
                throw new Error(`Word ${i + 1}: description is required`);
            const topic = w.topic.trim();
            if (!topic) throw new Error(`Word ${i + 1}: topic is required`);

            // Собираем json перевода: { eng: "...", ger: "...", rus: "..." }.
            // Перевод необязателен: без него уходит {}. Поле не опускаем —
            // при пакетной вставке PostgREST заполнил бы его null, а колонка
            // translation — not null.
            const translation: Record<string, string> = {};
            for (const t of w.translations) {
                const value = t.value.trim();
                if (value) translation[t.lang] = value;
            }

            return {
                word,
                translation,
                description,
                topic,
                exam: selectedExam.value,
            };
        });

        const { error } = await supabase.from('words').insert(rows);
        if (error) throw error;

        message.value = `Saved ${rows.length} word(s)!`;
        words.value = [emptyWord()];
        word_num_display();
    } catch (err: unknown) {
        console.error(err);
        message.value =
            'Error: ' + (err instanceof Error ? err.message : 'failed');
    } finally {
        saving.value = false;
    }
}
</script>
