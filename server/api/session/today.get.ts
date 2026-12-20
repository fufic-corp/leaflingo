// GET /api/session/today?exam=ielts
// Возвращает дневную сессию пользователя для экзамена, генерируя её при
// первом запросе дня. Состав хранится в daily_sessions, поэтому сессия
// не пересобирается при обновлении страницы.

import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server';
import {
    BUILD_SENTENCE_MINUTES,
    BUILD_SENTENCE_SIZE,
    BUILD_SENTENCE_TYPE,
    hasBuildSentence,
} from '#shared/utils/build-sentence';
import { COMPLETE_WORDS_TYPE, hasCompleteWords } from '#shared/utils/complete-words';
import { EXAMS } from '#shared/utils/exams';
import {
    builtInWritingPrompt,
    pickWritingTopic,
    WRITING_TASK_TYPE,
    writingPromptFromTask,
    writingPromptText,
    writingTaskId,
    writingTopicIndex,
    writingTypes,
    type DailyWritingTask,
    type WritingTopicIndex,
    type WritingTaskType,
} from '#shared/utils/writing';
import type { Database, Json } from '../../../app/types/database.types';

const VALID_EXAMS: readonly string[] = EXAMS;

// Сессия собирается под бюджет времени, а не под число вопросов.
// Оценки в секундах: на вопрос по его типу + на знакомство с материалом
// блока. Посчитанные минуты сохраняются в кусках и питают трек на фронте.
// Writing идёт сверх бюджета квизов: его время — как в реальном экзамене
// (shared/utils/writing.ts, build-sentence.ts).
// Reading у TOEFL тоже не по бюджету: buildToeflReading.
const QUIZ_BUDGET_SEC = 30 * 60;

const TASK_SEC: Record<string, number> = {
    single_choice: 40,
    multiple_choice: 50,
    fill_blank: 60,
    complete_words: 180, // текст целиком, ~10 слов
};
const DEFAULT_TASK_SEC = 45;

const MATERIAL_SEC: Record<string, number> = {
    text: 120,
    audio: 120,
    video: 150,
};
const DEFAULT_MATERIAL_SEC = 120;

const QUIZ_SKILLS = ['reading', 'listening'] as const;
type QuizSkill = (typeof QUIZ_SKILLS)[number];

type TaskRow = {
    id: number;
    skill: string;
    type: string;
    material_id: number | null;
    materials: { kind: string } | null;
};

// Блок = материал + его вопросы (или одиночка) с оценкой времени.
type Item = { ids: number[]; sec: number };
// words — тексты с пропущенными буквами (только TOEFL reading).
type Bucket = { blocks: Item[]; singles: Item[]; words: Item[] };

export type SessionPart =
    | { key: QuizSkill; task_ids: number[]; minutes: number }
    // minutes — на все задания вместе
    | { key: 'writing'; tasks: DailyWritingTask[]; minutes: number };

function shuffle<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
}

// Кусок под бюджет: одиночки-разминка в начале, блоки-ядро следом.
// Элементы берутся целиком, пока бюджет не исчерпан (лёгкий перелёт
// на последнем элементе допустим).
function buildPart(bucket: Bucket, budgetSec: number): Item {
    const blocks = shuffle(bucket.blocks);
    const singles = shuffle(bucket.singles);

    let sec = 0;
    const warmup: number[] = [];
    const core: number[] = [];

    const first = blocks.shift();
    if (first) {
        core.push(...first.ids);
        sec += first.sec;
    }
    for (const s of singles) {
        if (sec >= budgetSec) break;
        warmup.push(...s.ids);
        sec += s.sec;
    }
    while (sec < budgetSec && blocks.length) {
        const b = blocks.shift()!;
        core.push(...b.ids);
        sec += b.sec;
    }

    return { ids: [...warmup, ...core], sec };
}

// Reading дня у TOEFL: один текст с пропущенными буквами, затем один текст с
// вопросами. Если чего-то из двух в базе нет — только другое.
function buildToeflReading(bucket: Bucket): Item {
    const picked = [shuffle(bucket.words)[0], shuffle(bucket.blocks)[0]].filter(
        item => item !== undefined,
    );
    return {
        ids: picked.flatMap(item => item.ids),
        sec: picked.reduce((sum, item) => sum + item.sec, 0),
    };
}

export default defineEventHandler(async event => {
    const user = await serverSupabaseUser(event).catch(() => null);
    if (!user)
        throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });

    const exam = String(getQuery(event).exam ?? '');
    if (!VALID_EXAMS.includes(exam))
        throw createError({ statusCode: 400, statusMessage: 'invalid exam' });

    const client = await serverSupabaseClient<Database>(event);
    const today = new Date().toISOString().slice(0, 10);

    // Сессия на сегодня уже есть — отдаём её.
    const { data: existing } = await client
        .from('daily_sessions')
        .select('*')
        .eq('exam', exam)
        .eq('session_date', today)
        .maybeSingle();
    if (existing) return existing;

    // Генерация: кусок определяется полем skill задания, а не типом
    // материала — так в reading/listening попадают и вопросы-одиночки.
    const { data } = await client
        .from('tasks')
        .select('id, skill, type, material_id, materials(kind)')
        .eq('exam', exam)
        .in('skill', QUIZ_SKILLS)
        .order('id');
    const tasks = (data ?? []) as unknown as TaskRow[];

    const blockMaps: Record<QuizSkill, Map<number, Item>> = {
        reading: new Map(),
        listening: new Map(),
    };
    const buckets: Record<QuizSkill, Bucket> = {
        reading: { blocks: [], singles: [], words: [] },
        listening: { blocks: [], singles: [], words: [] },
    };
    for (const t of tasks) {
        const skill = t.skill as QuizSkill;
        if (!QUIZ_SKILLS.includes(skill)) continue;
        const taskSec = TASK_SEC[t.type] ?? DEFAULT_TASK_SEC;

        if (t.type === COMPLETE_WORDS_TYPE) {
            buckets[skill].words.push({ ids: [t.id], sec: taskSec });
            continue;
        }
        if (t.material_id == null) {
            buckets[skill].singles.push({ ids: [t.id], sec: taskSec });
            continue;
        }
        let block = blockMaps[skill].get(t.material_id);
        if (!block) {
            block = {
                ids: [],
                sec:
                    MATERIAL_SEC[t.materials?.kind ?? ''] ??
                    DEFAULT_MATERIAL_SEC,
            };
            blockMaps[skill].set(t.material_id, block);
        }
        block.ids.push(t.id);
        block.sec += taskSec;
    }
    for (const skill of QUIZ_SKILLS) {
        buckets[skill].blocks = [...blockMaps[skill].values()];
    }

    // Бюджет квиз-кусков поровну между скиллами, у которых есть задания.
    // Пустые куски в сессию не попадают.
    const availableSkills = QUIZ_SKILLS.filter(
        k =>
            buckets[k].blocks.length ||
            buckets[k].singles.length ||
            buckets[k].words.length,
    );
    const quizBudget = availableSkills.length
        ? QUIZ_BUDGET_SEC / availableSkills.length
        : 0;

    const parts: SessionPart[] = [];
    for (const key of availableSkills) {
        const { ids, sec } =
            key === 'reading' && hasCompleteWords(exam)
                ? buildToeflReading(buckets[key])
                : buildPart(buckets[key], quizBudget);
        if (ids.length)
            parts.push({
                key,
                task_ids: ids,
                minutes: Math.max(1, Math.round(sec / 60)),
            });
    }
    const writing = await pickWriting(client, exam);
    if (writing) parts.push(writing);

    const { data: created, error } = await client
        .from('daily_sessions')
        .insert({
            exam,
            session_date: today,
            parts: parts as unknown as Json,
        })
        .select()
        .single();

    if (error) {
        // Параллельный запрос успел создать сессию первым — забираем её.
        if (error.code === '23505') {
            const { data: raced } = await client
                .from('daily_sessions')
                .select('*')
                .eq('exam', exam)
                .eq('session_date', today)
                .single();
            if (raced) return raced;
        }
        throw createError({ statusCode: 500, statusMessage: error.message });
    }
    return created;
});

// Writing дня: по одному заданию каждого типа текста экзамена, как в реальном
// тесте (у TOEFL — письмо, затем дискуссия), со случайной темой. Темы IELTS и
// TOEFL — только из tasks (type = 'writing', id 'task-<id>'), у TestDaF — ещё
// встроенные. Перед текстами у TOEFL — случайные реплики из частей.
// Сначала лёгкий индекс (id и тип), потом только выбранные темы.
// Тип без заданий пропускаем; нет ничего или не загрузилось — день без writing.
async function pickWriting(
    client: UserClient,
    exam: string,
): Promise<SessionPart | null> {
    const PAGE = 1000; // max_rows PostgREST по умолчанию
    const types = hasBuildSentence(exam)
        ? [WRITING_TASK_TYPE, BUILD_SENTENCE_TYPE]
        : [WRITING_TASK_TYPE];
    const rows: { id: number; type: string; task: string | null }[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await client
            .from('tasks')
            .select('id, type, task:content->>task')
            .eq('exam', exam)
            .in('type', types)
            .order('id')
            .range(from, from + PAGE - 1);
        if (error) {
            console.error('writing tasks load failed:', error.message);
            break;
        }
        rows.push(...data);
        if (data.length < PAGE) break;
    }

    const index = writingTopicIndex(
        exam,
        rows.filter(r => r.type === WRITING_TASK_TYPE),
    );
    const picked = await Promise.all(
        writingTypes(exam).map(type => pickWritingTask(client, exam, index, type)),
    );
    const tasks = [
        pickSentences(rows.filter(r => r.type === BUILD_SENTENCE_TYPE)),
        ...picked,
    ].filter(t => t !== null);
    if (!tasks.length) return null;
    return {
        key: 'writing',
        tasks,
        minutes: tasks.reduce((sum, t) => sum + t.minutes, 0),
    };
}

// Случайные реплики из частей; null — в базе их нет.
function pickSentences(rows: { id: number }[]) {
    if (!rows.length) return null;
    return {
        task: BUILD_SENTENCE_TYPE,
        task_ids: shuffle(rows.map(r => r.id)).slice(0, BUILD_SENTENCE_SIZE),
        minutes: BUILD_SENTENCE_MINUTES,
    };
}

// Случайная тема одного типа; null — тем нет или тема не загрузилась.
async function pickWritingTask(
    client: UserClient,
    exam: string,
    index: WritingTopicIndex,
    type: WritingTaskType,
) {
    const promptId = pickWritingTopic(index, type.key);
    if (!promptId) return null;

    let prompt = builtInWritingPrompt(exam, promptId) ?? null;
    const taskId = writingTaskId(promptId);
    if (!prompt && taskId) {
        const { data, error } = await client
            .from('tasks')
            .select('id, task_text, content')
            .eq('id', taskId)
            .maybeSingle();
        if (error) console.error('writing topic load failed:', error.message);
        prompt = data ? writingPromptFromTask(data) : null;
    }
    if (!prompt) return null;

    return {
        task: type.key,
        prompt_id: prompt.id,
        topic: writingPromptText(prompt),
        minutes: type.minutes,
    };
}
