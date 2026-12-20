// Типы письменных заданий по экзаменам: время и объём как в реальных тестах.
// Общие для клиента (таймер, свободная тренировка) и сервера (дневная
// сессия, проверка текста).
//
// Темы (сами задания с эталонами):
//  - IELTS и TOEFL — только из БД: задания tasks с type = 'writing'.
//    Тема выбирается случайно по индексу id (writingTopicIndex) и
//    загружается одна, по id — не все темы экзамена сразу.
//  - TestDaF — пока встроенные (prompts ниже) плюс темы из tasks, если есть.
//
// Источники (декабрь 2026):
//  - TOEFL iBT (формат с 21.01.2026): Write an Email — 7 мин, минимума слов
//    ETS не задаёт («write as much as you can»); Academic Discussion — 10 мин,
//    от 100 слов.
//  - IELTS: Task 2 (эссе) — рекомендовано 40 мин из 60, минимум 250 слов;
//    за меньший объём снижается балл. Task 1 Academic (описание графика) не
//    берём: для неё нужна картинка.
//  - Digitaler TestDaF, Schreiben: Aufgabe 1 (аргументативный текст) — 30 мин,
//    ориентир от 200 слов. Aufgabe 2 (пересказ текста и графика) не берём:
//    нужна графика.
import type { ExamValue } from './exams';
import type { CefrLevel } from './stats';

export type WritingPrompt = {
    id: string;
    text: string;
    // TOEFL email: что обязательно упомянуть в письме
    points?: string[];
    // TOEFL discussion: ответы других студентов на вопрос преподавателя
    posts?: { author: string; text: string }[];
    // Эталонный ответ высокого уровня на эту тему: показывается после
    // проверки, под исправлениями. Абзацы разделены пустой строкой.
    // Нет только у старых сессий, где сохранена одна формулировка темы.
    sample?: string;
};

export type WritingTaskType = {
    key: string;
    label: string;
    // что делает студент — показывается над заданием
    instructions: string;
    placeholder: string;
    minutes: number;
    // официальный минимум (меньше — штраф к баллу)
    minWords?: number;
    // неофициальный ориентир, если минимума нет
    targetWords?: number;
    // что ещё есть у задания этого типа, кроме текста: пункты письма
    // (points) или ответы других студентов (posts) — для формы админки
    // и проверки импорта
    extra?: 'points' | 'posts';
    // встроенные темы; у IELTS и TOEFL пусто — их темы только в tasks
    prompts: WritingPrompt[];
};

// Темы writing в БД — задания в общей таблице tasks: skill и type =
// 'writing', текст задания — task_text, остальное — content
// (WritingTaskContent). Добавляет их админ на /admin/tasks/add.
export const WRITING_TASK_TYPE = 'writing';

// tasks.content темы writing.
export type WritingTaskContent = {
    task: string; // ключ типа текста (WritingTaskType.key)
    points?: string[]; // TOEFL email: что упомянуть в письме
    posts?: { author: string; text: string }[]; // TOEFL discussion
    sample: string; // эталонный ответ
};

// id темы из tasks на клиенте и в дневной сессии: 'task-<id>'. Не
// пересекается со встроенными ('testdaf-arg-1').
export const TASK_PROMPT_PREFIX = 'task-';

// 'task-123' -> 123; встроенная тема или мусор -> null.
export function writingTaskId(promptId: string | null | undefined): number | null {
    if (!promptId?.startsWith(TASK_PROMPT_PREFIX)) return null;
    const id = Number(promptId.slice(TASK_PROMPT_PREFIX.length));
    return Number.isInteger(id) && id > 0 ? id : null;
}

// Эталон по абзацам: так тексты читаются в коде без длинных строк с \n.
const paras = (...paragraphs: string[]) => paragraphs.join('\n\n');

export const WRITING_TASKS: Record<ExamValue, WritingTaskType[]> = {
    toefl: [
        {
            key: 'email',
            label: 'Write an Email',
            instructions:
                'Write an email that covers every point below. Write as much as you can, in complete sentences.',
            placeholder: 'Write your email here…',
            minutes: 7,
            extra: 'points',
            prompts: [],
        },
        {
            key: 'academic_discussion',
            label: 'Academic Discussion',
            instructions:
                "Your professor has posted a question in a class discussion. Write a post that answers the question, states and supports your opinion, and adds something new to the discussion.",
            placeholder: 'Write your post here…',
            minutes: 10,
            minWords: 100,
            extra: 'posts',
            prompts: [],
        },
    ],

    ielts: [
        {
            key: 'essay',
            label: 'Task 2: Essay',
            instructions:
                'Write an essay in response to the question. Give reasons for your answer and include relevant examples from your own knowledge or experience.',
            placeholder: 'Write your essay here…',
            minutes: 40,
            minWords: 250,
            prompts: [],
        },
    ],

    testdaf: [
        {
            key: 'argumentation',
            label: 'Argumentativer Text',
            instructions:
                'Write in German. Weigh the arguments for and against, take a clear position and support it with reasons and examples.',
            placeholder: 'Schreiben Sie Ihren Text hier…',
            minutes: 30,
            targetWords: 200,
            prompts: [
                {
                    id: 'testdaf-arg-1',
                    text: 'In vielen Ländern wird darüber diskutiert, ob Studiengebühren abgeschafft werden sollten. Welche Argumente sprechen dafür, welche dagegen? Nehmen Sie Stellung und begründen Sie Ihre Meinung.',
                    sample: paras(
                        'In vielen Ländern wird seit Jahren darüber gestritten, ob Studierende für ihr Studium bezahlen sollten. Im Folgenden möchte ich die wichtigsten Argumente für und gegen die Abschaffung von Studiengebühren abwägen.',
                        'Für die Abschaffung spricht vor allem die Chancengleichheit. Wenn ein Studium Geld kostet, entscheiden sich junge Menschen aus einkommensschwachen Familien häufig gegen eine Hochschulausbildung, obwohl sie die nötigen Fähigkeiten besitzen. Außerdem profitiert die gesamte Gesellschaft von gut ausgebildeten Fachkräften, sodass es gerechtfertigt erscheint, die Kosten über Steuern zu finanzieren. Hinzu kommt, dass viele Studierende neben dem Studium arbeiten müssen, um Gebühren und Lebenshaltungskosten zu bezahlen, was ihre Studienleistungen beeinträchtigen kann.',
                        'Andererseits wird oft argumentiert, dass Studiengebühren die Qualität der Lehre verbessern. Mit zusätzlichen Einnahmen könnten Hochschulen mehr Lehrpersonal einstellen, Bibliotheken modernisieren und kleinere Seminare anbieten. Gegner der Abschaffung weisen außerdem darauf hin, dass Akademiker später meist überdurchschnittlich verdienen und daher einen Beitrag zu ihrer Ausbildung leisten könnten.',
                        'Meiner Meinung nach überwiegen die Argumente für die Abschaffung. Bildung sollte nicht vom Einkommen der Eltern abhängen, denn sonst gehen der Gesellschaft viele Talente verloren. Die Finanzierung der Hochschulen ist zwar ein berechtigtes Anliegen, doch sie sollte durch staatliche Investitionen gesichert werden. Wer nach dem Studium gut verdient, zahlt ohnehin höhere Steuern und trägt so indirekt zur Finanzierung bei.',
                        'Zusammenfassend lässt sich sagen, dass ein gebührenfreies Studium langfristig sowohl dem Einzelnen als auch der Gesellschaft nützt.',
                    ),
                },
                {
                    id: 'testdaf-arg-2',
                    text: 'Immer mehr Hochschulen bieten Lehrveranstaltungen ausschließlich online an. Wägen Sie die Vor- und Nachteile ab und nehmen Sie Stellung.',
                    sample: paras(
                        'Seit der Corona-Pandemie bieten immer mehr Hochschulen ihre Lehrveranstaltungen ausschließlich online an. Diese Entwicklung hat sowohl Vor- als auch Nachteile, die im Folgenden gegeneinander abgewogen werden.',
                        'Ein wichtiger Vorteil der Online-Lehre ist die Flexibilität. Studierende können Vorlesungen von zu Hause aus verfolgen und Aufzeichnungen zu einem Zeitpunkt ansehen, der ihnen passt. Das ist besonders für Studierende mit Kindern oder einem Nebenjob von großer Bedeutung. Darüber hinaus sparen sie Fahrtkosten und Zeit, und die Hochschulen benötigen weniger Räume, was wiederum Kosten senkt. Nicht zuletzt ermöglicht die digitale Lehre auch Menschen aus entfernten Regionen oder aus dem Ausland den Zugang zu bestimmten Studiengängen.',
                        'Dem stehen jedoch erhebliche Nachteile gegenüber. Vielen Studierenden fällt es schwer, sich ohne feste Struktur zu motivieren, sodass die Gefahr eines Studienabbruchs steigt. Außerdem fehlt der persönliche Austausch mit Kommilitonen und Lehrenden, der für das Verständnis komplexer Inhalte und für den Aufbau eines beruflichen Netzwerks wichtig ist. Hinzu kommt, dass praktische Fächer wie Chemie oder Medizin auf Laborarbeit angewiesen sind, die sich kaum digital ersetzen lässt.',
                        'Meiner Ansicht nach ist eine ausschließlich digitale Lehre nicht sinnvoll. Online-Angebote sind eine wertvolle Ergänzung, doch das Studium lebt vom direkten Dialog und von gemeinsamen Erfahrungen. Am besten wäre daher ein hybrides Modell, in dem Vorlesungen online angeboten werden, während Seminare, Übungen und Laborpraktika in Präsenz stattfinden.',
                        'Zusammenfassend lässt sich sagen, dass die Digitalisierung die Lehre bereichern, aber nicht vollständig ersetzen sollte.',
                    ),
                },
                {
                    id: 'testdaf-arg-3',
                    text: 'Sollten Studierende während des Studiums ein Pflichtpraktikum in einem Unternehmen absolvieren? Diskutieren Sie Argumente dafür und dagegen und begründen Sie Ihren Standpunkt.',
                    sample: paras(
                        'Ob Studierende während ihres Studiums ein Pflichtpraktikum in einem Unternehmen absolvieren sollten, ist eine viel diskutierte Frage. Im Folgenden werden die wichtigsten Argumente dafür und dagegen dargestellt.',
                        'Für ein Pflichtpraktikum spricht in erster Linie der Praxisbezug. An der Universität erwerben Studierende vor allem theoretisches Wissen, während sie im Praktikum erfahren, wie dieses Wissen im Berufsalltag angewendet wird. Dadurch können sie besser einschätzen, welcher Beruf zu ihnen passt, und ihre Studienschwerpunkte gezielter wählen. Außerdem knüpfen Praktikanten wertvolle Kontakte, die ihnen später den Berufseinstieg erleichtern. Viele Arbeitgeber erwarten heute ohnehin praktische Erfahrung von Bewerberinnen und Bewerbern.',
                        'Gegen eine Verpflichtung lässt sich jedoch einwenden, dass Praktika das Studium oft verlängern. Zudem sind viele Praktika schlecht oder gar nicht bezahlt, was vor allem Studierende aus finanziell schwächeren Familien benachteiligt. Ein weiteres Problem besteht darin, dass es nicht in allen Regionen und Fachrichtungen genügend Praktikumsplätze gibt. Schließlich werden Praktikanten in manchen Unternehmen nur für einfache Hilfsarbeiten eingesetzt, sodass der Lerneffekt gering bleibt.',
                        'Ich bin der Meinung, dass ein Pflichtpraktikum grundsätzlich sinnvoll ist, weil die Verbindung von Theorie und Praxis für eine gute Ausbildung unverzichtbar ist. Allerdings sollten Hochschulen dafür sorgen, dass die Praktika angemessen vergütet und fachlich betreut werden. Außerdem sollte das Praktikum so in den Studienplan integriert werden, dass sich die Studienzeit nicht verlängert.',
                        'Insgesamt überwiegen also die Vorteile, sofern die Rahmenbedingungen stimmen.',
                    ),
                },
                {
                    id: 'testdaf-arg-4',
                    text: 'Einige Städte sperren ihre Innenstädte für Autos. Ist das ein sinnvoller Weg, um Umweltprobleme zu lösen? Nehmen Sie Stellung.',
                    sample: paras(
                        'Immer mehr Städte sperren ihre Innenstädte ganz oder teilweise für den Autoverkehr. Ob diese Maßnahme ein sinnvoller Weg ist, um Umweltprobleme zu lösen, ist allerdings umstritten.',
                        'Befürworter argumentieren, dass autofreie Innenstädte die Luftqualität deutlich verbessern. Weniger Abgase bedeuten weniger Feinstaub und Stickoxide, was sich positiv auf die Gesundheit der Bewohner auswirkt. Darüber hinaus sinkt der Lärmpegel, und die frei gewordenen Flächen können für Fußwege, Radwege und Grünanlagen genutzt werden. Dadurch wird die Innenstadt attraktiver, und die Menschen verbringen dort gern mehr Zeit. Nicht zuletzt trägt eine solche Maßnahme dazu bei, den Ausstoß von CO₂ zu verringern.',
                        'Kritiker befürchten hingegen, dass Geschäfte in der Innenstadt Kunden verlieren, wenn diese nicht mehr mit dem Auto anreisen können. Außerdem verlagert sich der Verkehr häufig nur in die umliegenden Stadtteile, wo dann mehr Staus und Abgase entstehen. Für ältere Menschen, Menschen mit Behinderung und Pendler aus ländlichen Gebieten kann ein Autoverbot zudem erhebliche Nachteile mit sich bringen.',
                        'Meiner Meinung nach sind autofreie Innenstädte ein sinnvoller Schritt, allerdings nur dann, wenn sie Teil eines umfassenden Verkehrskonzepts sind. Die Städte müssen gleichzeitig den öffentlichen Nahverkehr ausbauen, Park-and-Ride-Plätze am Stadtrand schaffen und Ausnahmen für Lieferverkehr und Menschen mit eingeschränkter Mobilität zulassen. Ein Autoverbot allein löst die Umweltprobleme nicht, es kann jedoch einen wichtigen Beitrag leisten.',
                        'Zusammenfassend lässt sich festhalten, dass die Sperrung der Innenstädte nur in Verbindung mit guten Alternativen zum Auto erfolgreich sein kann.',
                    ),
                },
            ],
        },
    ],
};

// Типы текста экзамена.
export function writingTypes(exam: string): WritingTaskType[] {
    return WRITING_TASKS[exam as ExamValue] ?? WRITING_TASKS.ielts;
}

export function findWritingType(exam: string, key?: string | null) {
    const types = writingTypes(exam);
    return types.find(t => t.key === key) ?? types[0]!;
}

// Индекс тем экзамена: ключ типа текста -> id тем ('testdaf-arg-1',
// 'task-123'). Встроенные + строки tasks (только id и тип — без текстов и
// эталонов, поэтому запрос лёгкий даже при сотнях тем).
export type WritingTopicIndex = Record<string, string[]>;

export function writingTopicIndex(
    exam: string,
    rows: { id: number; task: string | null }[] = [],
): WritingTopicIndex {
    const index: WritingTopicIndex = {};
    for (const t of writingTypes(exam)) index[t.key] = t.prompts.map(p => p.id);
    for (const r of rows)
        if (r.task && index[r.task]) index[r.task]!.push(`${TASK_PROMPT_PREFIX}${r.id}`);
    return index;
}

// Случайная тема типа из индекса, по возможности не текущая.
export function pickWritingTopic(
    index: WritingTopicIndex,
    taskKey: string,
    exceptId?: string | null,
): string | null {
    const ids = index[taskKey] ?? [];
    const pool = ids.length > 1 ? ids.filter(id => id !== exceptId) : ids;
    return pool.length ? pool[Math.floor(Math.random() * pool.length)]! : null;
}

export function builtInWritingPrompt(
    exam: string,
    promptId: string,
): WritingPrompt | undefined {
    for (const t of writingTypes(exam)) {
        const found = t.prompts.find(p => p.id === promptId);
        if (found) return found;
    }
    return undefined;
}

// Строка tasks -> тема для экрана. content — jsonb как есть, поэтому
// points / posts фильтруем по форме; без текста задания темы нет.
export function writingPromptFromTask(row: {
    id: number;
    task_text: string | null;
    content: unknown;
}): WritingPrompt | null {
    const text = row.task_text?.trim();
    if (!text) return null;
    const c =
        row.content && typeof row.content === 'object' && !Array.isArray(row.content)
            ? (row.content as Record<string, unknown>)
            : {};
    const points = Array.isArray(c.points)
        ? c.points.filter((p): p is string => typeof p === 'string' && !!p.trim())
        : [];
    const posts = Array.isArray(c.posts)
        ? c.posts.filter(
              (p): p is { author: string; text: string } =>
                  typeof p?.author === 'string' && typeof p?.text === 'string',
          )
        : [];
    return {
        id: `${TASK_PROMPT_PREFIX}${row.id}`,
        text,
        ...(points.length ? { points } : {}),
        ...(posts.length ? { posts } : {}),
        ...(typeof c.sample === 'string' && c.sample.trim() ? { sample: c.sample } : {}),
    };
}

// Задание одной строкой — для проверки текста моделью.
export function writingPromptText(prompt: WritingPrompt): string {
    const lines = [prompt.text];
    for (const p of prompt.points ?? []) lines.push(`- ${p}`);
    for (const p of prompt.posts ?? []) lines.push(`${p.author}: ${p.text}`);
    return lines.join('\n');
}

// Разбор текста: ответ POST /api/gpt/rec и task_attempts.review в домашках.
export type WritingMistake = {
    mistake: string; // ошибочный фрагмент
    explanation: string; // почему это ошибка
    proposition: string; // как исправить
};
// Примерный уровень всего текста: CEFR + балл по шкале экзамена.
export type WritingAssessment = {
    cefr: CefrLevel | null;
    score: string | null; // "6.5", "4.5", "TDN 4"
    scale: string; // подпись шкалы: «IELTS band», «TOEFL band», «TestDaF»
    comment: string; // что держит текст на этом уровне и что улучшить
};
export type WritingReview = {
    text_with_ankors: string; // текст с метками {n} после каждой ошибки
    mistakes: WritingMistake[];
    assessment: WritingAssessment | null;
};

// Одно задание writing в дневной сессии (daily_sessions.parts).
export type DailyWritingTask = {
    // тип текста (или BUILD_SENTENCE_TYPE — реплики из частей, без темы)
    task?: string;
    // реплики: id заданий из tasks
    task_ids?: number[];
    // id темы: встроенной или 'task-<id>' из tasks
    prompt_id?: string;
    // текст задания — запасной вариант, если тему удалили
    topic?: string;
    minutes?: number;
};

// Задания куска writing по порядку (у TOEFL — реплики из частей, письмо,
// дискуссия).
// Сессии, созданные до появления tasks, хранят одно задание прямо в куске.
export function dailyWritingTasks(
    part: (DailyWritingTask & { tasks?: DailyWritingTask[] }) | null | undefined,
): DailyWritingTask[] {
    if (!part) return [];
    if (part.tasks?.length) return part.tasks;
    const { task, prompt_id, topic, minutes } = part;
    return [{ task, prompt_id, topic, minutes }];
}
