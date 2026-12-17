<template>
    <!-- Темы writing в админке (/admin/tasks/add, Skill: Writing):
         импорт из JSON и ручное добавление. Оба идут в
         POST /api/admin/writing-prompts/import, форма — JSON-ом в теле.
         Темы ложатся в tasks с type = 'writing'. -->
    <div class="flex flex-col gap-4">
        <p class="text-sm text-slate-500">
            Writing topics for {{ EXAM_LABELS[exam] }}:
            <template v-for="(t, i) in types" :key="t.key">
                {{ i ? ' · ' : '' }}{{ t.label }}
                <b class="text-slate-800">{{ topicCounts?.[t.key] ?? '…' }}</b>
            </template>
            <template v-if="builtInCount">
                (incl. {{ builtInCount }} built-in)
            </template>
        </p>

        <JsonImportBox
            endpoint="/api/admin/writing-prompts/import"
            legend="Import topics from JSON"
            item-name="Topic"
            :example="example"
            :fields="{ exam }"
            @imported="onSaved"
        >
            A JSON array of topics, or an object with "exam", "task" and
            "prompts". Each topic needs "text" and "sample" (the model answer,
            paragraphs separated by \n\n). "Write an Email" topics also need
            "points", "Academic Discussion" topics need "posts". "task" can be
            left out when the exam has one type; topics without an exam get
            the exam selected above. Topics that already exist are skipped.
            Up to 500 topics and 2 MB per file.
        </JsonImportBox>

        <!-- Новая тема вручную -->
        <fieldset
            class="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 p-4"
        >
            <legend class="px-1 text-sm text-slate-500">New topic</legend>

            <label class="flex items-center gap-2">
                Type:
                <select v-model="taskKey">
                    <option v-for="t in types" :key="t.key" :value="t.key">
                        {{ t.label }} · {{ t.minutes }} min
                    </option>
                </select>
            </label>
            <p class="text-sm text-slate-500">
                The student sees: {{ type.instructions }}
            </p>

            <textarea
                v-model="form.text"
                rows="4"
                class="input"
                :placeholder="`Task text, e.g. ${sampleTopic.text}`"
            ></textarea>

            <!-- TOEFL email: что упомянуть в письме -->
            <div v-if="type.extra === 'points'" class="flex flex-col gap-2">
                <p class="text-sm text-slate-500">Points the email must cover</p>
                <div
                    v-for="(_, i) in form.points"
                    :key="i"
                    class="flex items-center gap-2"
                >
                    <input
                        v-model="form.points[i]"
                        class="input min-w-0 flex-1"
                        :placeholder="`Point ${i + 1}, e.g. ${sampleTopic.points?.[i] ?? 'Explain the problem.'}`"
                    />
                    <button
                        type="button"
                        :disabled="form.points.length === 1"
                        @click="form.points.splice(i, 1)"
                    >
                        x
                    </button>
                </div>
                <button
                    type="button"
                    class="w-fit"
                    :disabled="form.points.length >= 6"
                    @click="form.points.push('')"
                >
                    + point
                </button>
            </div>

            <!-- TOEFL discussion: ответы других студентов -->
            <div v-if="type.extra === 'posts'" class="flex flex-col gap-2">
                <p class="text-sm text-slate-500">Classmates' posts</p>
                <div
                    v-for="(post, i) in form.posts"
                    :key="i"
                    class="flex flex-col gap-2 rounded-lg border border-slate-200 p-3"
                >
                    <div class="flex items-center gap-2">
                        <input
                            v-model="post.author"
                            class="input min-w-0 flex-1"
                            placeholder="Author, e.g. Claire"
                        />
                        <button
                            type="button"
                            :disabled="form.posts.length === 1"
                            @click="form.posts.splice(i, 1)"
                        >
                            x
                        </button>
                    </div>
                    <textarea
                        v-model="post.text"
                        rows="3"
                        class="input"
                        placeholder="What this student wrote"
                    ></textarea>
                </div>
                <button
                    type="button"
                    class="w-fit"
                    :disabled="form.posts.length >= 4"
                    @click="form.posts.push({ author: '', text: '' })"
                >
                    + post
                </button>
            </div>

            <textarea
                v-model="form.sample"
                rows="8"
                class="input"
                placeholder="Model answer: the student sees it after the check"
            ></textarea>

            <button class="btn w-fit" :disabled="saving" @click="save">
                {{ saving ? 'Saving...' : 'Save topic' }}
            </button>
            <p v-if="message" class="text-sm">{{ message }}</p>
            <ul v-if="errors.length" class="list-disc pl-5 text-sm text-red-600">
                <li v-for="(e, i) in errors" :key="i">{{ e }}</li>
            </ul>
        </fieldset>
    </div>
</template>

<script setup lang="ts">
import { EXAM_LABELS, type ExamValue } from '#shared/utils/exams';
import { writingTypes, type WritingPrompt } from '#shared/utils/writing';

const props = defineProps<{ exam: ExamValue }>();
// Темы добавлены (вручную или импортом) — странице обновить счётчик tasks.
const emit = defineEmits<{ saved: [] }>();

const topics = useWritingTopics();

// Типы текста экзамена (у TOEFL — два).
const types = computed(() => writingTypes(props.exam));
const taskKey = ref(types.value[0]!.key);
const type = computed(
    () => types.value.find(t => t.key === taskKey.value) ?? types.value[0]!,
);
watch(
    () => props.exam,
    () => {
        taskKey.value = types.value[0]!.key;
        void loadCount();
    },
);

// Встроенные темы есть только у TestDaF.
const builtInCount = computed(() =>
    types.value.reduce((n, t) => n + t.prompts.length, 0),
);

// Пример темы каждого типа — для файла-примера и подсказок формы (эталон
// сокращён). Студентам эти темы не показываются.
const SAMPLE_TOPICS: Record<string, Omit<WritingPrompt, 'id'>> = {
    email: {
        text: 'Last week you bought a used bicycle from a shop near campus. After two days, the brakes stopped working properly. Write an email to the shop manager, Mr. Alvarez.',
        points: [
            'Describe the problem with the bicycle.',
            'Explain why you need the bicycle.',
            'Say what you would like the shop to do.',
        ],
        sample: 'Dear Mr. Alvarez,\n\nLast Saturday I bought a used blue mountain bike from your shop. Unfortunately, after only two days, the brakes stopped working properly. …\n\nBest regards,\nMaria Santos',
    },
    academic_discussion: {
        text: 'Professor: Some universities require all first-year students to live in campus housing. Supporters say it helps new students make friends and adjust to university life. Critics say students should be free to choose cheaper or more independent options. Should universities require first-year students to live on campus? Why or why not?',
        posts: [
            {
                author: 'Emma',
                text: 'Living on campus made my first year much easier. I met most of my friends in the dorm, and being close to the library and the dining hall saved me a lot of time.',
            },
            {
                author: 'Daniel',
                text: 'I think it should be a choice. Dorms are often more expensive than sharing an apartment, and some students already know how to live on their own and want more privacy.',
            },
        ],
        sample: 'I agree with Daniel that students should be able to choose, although Emma makes a good point about friendships. …',
    },
    essay: {
        text: 'Some people think museums and art galleries should be free for everyone, while others believe visitors should pay an entrance fee. Discuss both views and give your own opinion.',
        sample: "Museums and art galleries play an important role in preserving a nation's history and culture, but opinions differ on whether visitors should pay to enter them. …\n\nIn conclusion, …",
    },
    argumentation: {
        text: 'In einigen Ländern wird diskutiert, ob junge Menschen nach der Schule ein verpflichtendes soziales Jahr leisten sollten. Welche Argumente sprechen dafür, welche dagegen? Nehmen Sie Stellung und begründen Sie Ihre Meinung.',
        sample: 'In letzter Zeit wird immer häufiger darüber diskutiert, ob alle jungen Menschen nach dem Schulabschluss ein soziales Jahr leisten sollten. …\n\nZusammenfassend lässt sich sagen, …',
    },
};
const sampleTopic = computed(
    () => SAMPLE_TOPICS[type.value.key] ?? { text: '', sample: '' },
);

const example = computed(() =>
    JSON.stringify(
        {
            exam: props.exam,
            task: type.value.key,
            prompts: [sampleTopic.value],
        },
        null,
        2,
    ),
);

// --- сколько тем у каждого типа ---
const topicCounts = ref<Record<string, number> | null>(null);

async function loadCount() {
    const exam = props.exam;
    topicCounts.value = null;
    topics.forget(exam); // свежий индекс: темы могли добавить в другой вкладке
    const index = await topics.index(exam);
    if (exam !== props.exam) return;
    topicCounts.value = Object.fromEntries(
        Object.entries(index).map(([key, ids]) => [key, ids.length]),
    );
}
onMounted(loadCount);

// Добавили темы — обновить счётчики (заодно сбрасывается кэш тем для
// практики) и счётчик tasks на странице.
function onSaved() {
    void loadCount();
    emit('saved');
}

// --- ручная форма ---
type PostForm = { author: string; text: string };
function emptyForm() {
    return {
        text: '',
        points: ['', '', ''],
        posts: [
            { author: '', text: '' },
            { author: '', text: '' },
        ] as PostForm[],
        sample: '',
    };
}
const form = reactive(emptyForm());
const saving = ref(false);
const message = ref('');
const errors = ref<string[]>([]);

type SaveFailure = {
    data?: { data?: { errors?: { message: string }[] } };
};

async function save() {
    if (saving.value) return;
    saving.value = true;
    message.value = '';
    errors.value = [];

    // Пустые строки пунктов и пустые посты не шлём; остальное проверит сервер.
    const prompt: Record<string, unknown> = {
        text: form.text,
        sample: form.sample,
    };
    if (type.value.extra === 'points')
        prompt.points = form.points.map(p => p.trim()).filter(Boolean);
    if (type.value.extra === 'posts')
        prompt.posts = form.posts.filter(p => p.author.trim() || p.text.trim());

    try {
        const res = await $fetch<{ inserted: number }>(
            '/api/admin/writing-prompts/import',
            {
                method: 'POST',
                body: { exam: props.exam, task: type.value.key, prompts: [prompt] },
            },
        );
        if (res.inserted) {
            message.value = 'Saved!';
            Object.assign(form, emptyForm());
            onSaved();
        } else {
            message.value = 'This topic already exists, nothing was added.';
        }
    } catch (e) {
        // Ошибки полей — списком; текст ответа сервера про «файл» здесь
        // не к месту, его показываем только для прочих ошибок.
        errors.value = ((e as SaveFailure).data?.data?.errors ?? []).map(
            err => err.message,
        );
        message.value = errors.value.length
            ? 'The topic was not saved:'
            : 'Error: ' + apiError(e, 'Save failed');
    } finally {
        saving.value = false;
    }
}
</script>
