import {
    builtInWritingPrompt,
    WRITING_TASK_TYPE,
    writingPromptFromTask,
    writingTaskId,
    writingTopicIndex,
    type WritingPrompt,
    type WritingTopicIndex,
} from '#shared/utils/writing';
import type { Database } from '~/types/database.types';

// Темы writing: индекс (какие темы есть у каждого типа текста) и сами темы
// по id. У IELTS и TOEFL темы только в БД (tasks, type = 'writing'), у
// TestDaF — ещё и встроенные.
// Индекс — лёгкий запрос (только id и тип) один раз на экзамен за визит:
// страница сессии запускает его заранее, пока виден экран «Do you want to
// start?», а WritingTask дожидается того же промиса. Текст темы с эталоном
// грузится один, когда тему выбрали.
// Только на клиенте: кэш в модуле общий для всех запросов SSR.
const indexCache = new Map<string, Promise<WritingTopicIndex>>();
const topicCache = new Map<string, Promise<WritingPrompt | null>>();

// PostgREST отдаёт за запрос не больше max_rows строк (по умолчанию 1000).
const PAGE = 1000;

export function useWritingTopics() {
    const supabase = useSupabaseClient<Database>();

    function index(exam: string): Promise<WritingTopicIndex> {
        let pending = indexCache.get(exam);
        if (!pending) {
            pending = (async () => {
                const rows: { id: number; task: string | null }[] = [];
                for (let from = 0; ; from += PAGE) {
                    const { data, error } = await supabase
                        .from('tasks')
                        .select('id, task:content->>task')
                        .eq('exam', exam)
                        .eq('type', WRITING_TASK_TYPE)
                        .order('id')
                        .range(from, from + PAGE - 1);
                    if (error) {
                        // Остаются встроенные темы; следующий визит спросит снова.
                        console.error('writing topics load failed:', error.message);
                        indexCache.delete(exam);
                        break;
                    }
                    rows.push(...data);
                    if (data.length < PAGE) break;
                }
                return writingTopicIndex(exam, rows);
            })();
            indexCache.set(exam, pending);
        }
        return pending;
    }

    // Тема по id: встроенная — сразу, из tasks — запросом.
    function topic(exam: string, promptId: string): Promise<WritingPrompt | null> {
        const builtIn = builtInWritingPrompt(exam, promptId);
        if (builtIn) return Promise.resolve(builtIn);
        const id = writingTaskId(promptId);
        if (!id) return Promise.resolve(null);

        let pending = topicCache.get(promptId);
        if (!pending) {
            pending = (async () => {
                const { data, error } = await supabase
                    .from('tasks')
                    .select('id, task_text, content')
                    .eq('id', id)
                    .eq('type', WRITING_TASK_TYPE)
                    .maybeSingle();
                if (error) console.error('writing topic load failed:', error.message);
                const found = data ? writingPromptFromTask(data) : null;
                if (!found) topicCache.delete(promptId);
                return found;
            })();
            topicCache.set(promptId, pending);
        }
        return pending;
    }

    // После добавления тем в админке — чтобы практика увидела их без
    // перезагрузки страницы.
    function forget(exam?: string) {
        if (exam) indexCache.delete(exam);
        else indexCache.clear();
    }

    return { index, topic, forget };
}
