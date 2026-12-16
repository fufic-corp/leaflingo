// POST /api/gpt/rec  { exam, task?, topic?, text, level?, recheck? }
// Sends the student's text to the GPT API and returns the correction object
// (mistakes + approximate level of the text on the exam's scale)
// consumed by app/components/WritingTask.vue. task — тип текста из
// shared/utils/writing.ts (эссе, письмо, пост в дискуссии).
// Результат идёт в user_stats (уровень writing и число текстов). recheck —
// повторная проверка того же задания: исправления и эталон уже показаны,
// поэтому в статистику она не попадает.
// Домашка: { text, assignment_id, task_id } — экзамен и тема берутся из БД, а
// текст с разбором сохраняется в task_attempts, где их видит викладач.

import { EXAM_LABELS, isExam, type ExamValue } from '#shared/utils/exams';
import { CEFR_LEVELS, type CefrLevel } from '#shared/utils/stats';
import {
    writingTypes,
    type WritingAssessment,
    type WritingReview,
} from '#shared/utils/writing';

// Шкалы оценки по экзаменам: подпись для клиента и правило для модели.
//  - IELTS Writing: band 0–9 с шагом 0.5.
//  - TOEFL iBT с 21.01.2026: band 1–6 с шагом 0.5 (привязан к CEFR).
//  - TestDaF: уровни TDN 3 / 4 / 5, ниже — «unter TDN 3».
const EXAM_SCALES: Record<ExamValue, { label: string; rule: string }> = {
    ielts: {
        label: 'IELTS band',
        rule: 'the IELTS Writing band from 1 to 9 in steps of 0.5, e.g. "6.5"',
    },
    toefl: {
        label: 'TOEFL band',
        rule: 'the TOEFL iBT writing band from 1 to 6 in steps of 0.5 (the score scale used since January 2026), e.g. "4.5"',
    },
    testdaf: {
        label: 'TestDaF',
        rule: 'the TestDaF level: exactly one of "unter TDN 3", "TDN 3", "TDN 4", "TDN 5"',
    },
};

// Configurable via env, with a sensible default.
const MODEL = process.env.GPT_MODEL ?? 'gpt-4o';

// Что проверять и на что обращать внимание — своё для каждого экзамена.
const EXAM_PROMPTS: Record<ExamValue, string> = {
    toefl: `You are a strict TOEFL iBT writing examiner.
The student writes in English: either an email (Write an Email) or a post
for a class discussion (Academic Discussion).
- Email: also flag wording whose tone does not suit the recipient
  (too casual for a professor or an office, or too stiff for a friend).
- Academic Discussion: the register is academic but conversational; flag
  slang, contractions overused in a formal context and vague wording.
- American and British spelling are both acceptable; flag mixing them.`,

    ielts: `You are a strict IELTS Academic writing examiner (Task 2 essay).
The student writes in English. Check the text the way the "Grammatical
Range and Accuracy" and "Lexical Resource" criteria are assessed:
- grammar, articles, prepositions, tenses, subject-verb agreement,
  sentence structure (run-ons, fragments, comma splices);
- word choice, collocations, word formation, spelling;
- informal language, contractions and slang that do not fit an academic essay.
British and American spelling are both acceptable; flag mixing them.`,

    testdaf: `You are a strict TestDaF (Schreiben) examiner.
The student writes an argumentative text in German. Check carefully:
- cases, articles and gender, adjective endings;
- verb position (V2 in main clauses, verb-final in subordinate clauses),
  separable verbs, Konjunktiv II, Passiv;
- prepositions with their cases, word choice, collocations;
- spelling (capitalisation of nouns, ß/ss) and punctuation (commas before
  subordinate clauses and infinitive clauses);
- informal language that does not fit an academic argumentative text.
Write "explanation" in English; keep "mistake" and "proposition" in German.`,
};

// Общая часть: формат ответа одинаков для всех экзаменов, меняется только
// шкала оценки.
function responseRules(exam: ExamValue): string {
    return `Do two things.

1. Find every language mistake (grammar, vocabulary, spelling, word order,
   punctuation). List only language mistakes: do not list content,
   structure or length problems as mistakes.

2. Estimate the approximate level of the whole text, the way an examiner
   would score this task: range and accuracy of grammar and vocabulary,
   how fully the text completes the task, organisation and coherence, and
   length against the word requirement. Short or off-topic texts score
   lower even if they have few mistakes. Give your single best estimate.

Reply with ONLY a JSON object of exactly this shape:
{
  "text_with_ankors": string,
  "mistakes": [
    { "mistake": string, "explanation": string, "proposition": string }
  ],
  "assessment": { "cefr": string, "score": string, "comment": string }
}

Rules:
- "text_with_ankors" is the original text with an anchor "{n}" inserted
  immediately after each mistake, numbered sequentially starting from 1.
- The number in every "{n}" anchor must match the 1-based position of the
  corresponding item in the "mistakes" array.
- "mistake" is the erroneous fragment, "explanation" says why it is wrong,
  "proposition" is the corrected version.
- If there are no mistakes, return the original text and an empty array.
- "assessment.cefr" is one of ${CEFR_LEVELS.map(l => `"${l}"`).join(', ')}.
- "assessment.score" is ${EXAM_SCALES[exam].rule}. It must agree with
  "assessment.cefr".
- "assessment.comment" is one or two short sentences in English: what keeps
  the text at this level and the single most useful thing to improve.
- Do not add any commentary outside the JSON.`;
}

// Уровень самого студента — заготовка: в промпт он пока не попадает.
// TODO: включить вместе с установкой уровня в обработчике.
// const LEVEL_PROMPTS: Record<CefrLevel, string> = {
//     A1: 'Beginner. Explain each mistake in very simple words; mark only basic grammar and spelling.',
//     A2: 'Elementary. Use simple explanations; focus on basic grammar, word order and common words.',
//     B1: 'Intermediate. Mark all grammar mistakes; mention unnatural wording briefly.',
//     B2: 'Upper-intermediate. Mark all mistakes, including collocations and register.',
//     C1: 'Advanced. Be strict: also mark unnatural phrasing, weak collocations and style.',
//     C2: 'Proficient. Hold the text to a native academic standard; mark every imprecision.',
// };

function buildSystemPrompt(exam: ExamValue, level: CefrLevel | null): string {
    const parts = [EXAM_PROMPTS[exam], responseRules(exam)];

    // TODO: учитывать уровень студента, когда он появится.
    // if (level) {
    //     parts.push(`Student level: ${level} (CEFR). ${LEVEL_PROMPTS[level]}`);
    // }

    return parts.join('\n\n');
}

type ChatCompletion = {
    choices: { message: { content: string } }[];
};

export default defineEventHandler(async (event): Promise<WritingReview> => {
    const { client, userId } = await userClient(event);

    const apiKey = process.env.GPT_API_SECRETE_KEY;
    if (!apiKey) {
        throw createError({
            statusCode: 500,
            statusMessage: 'GPT API key is not configured',
        });
    }

    const body = await readBody<{
        text?: string;
        topic?: string;
        exam?: string;
        task?: string;
        level?: string; // A1–C2, пока не используется
        recheck?: boolean;
        assignment_id?: unknown;
        task_id?: unknown;
    }>(event);
    const text = body?.text?.trim();
    if (!text) {
        throw createError({ statusCode: 400, statusMessage: 'text is required' });
    }

    const homework =
        body.assignment_id == null
            ? null
            : await loadHomeworkWriting(
                  client,
                  userId,
                  parseId(body.assignment_id, 'assignment_id'),
                  parseId(body.task_id, 'task_id'),
              );

    const exam: ExamValue =
        homework?.exam ?? (isExam(body.exam) ? body.exam : 'ielts');
    const taskKey = homework ? homework.task : body.task;
    const topic = homework ? homework.topic : body.topic;
    const taskType = writingTypes(exam).find(t => t.key === taskKey);

    // Уровень студента (A1–C2). Пока всегда null — блок ниже выключен.
    let level: CefrLevel | null = null;
    // TODO: брать уровень из профиля студента или из тела запроса.
    // const fromBody = body.level?.toUpperCase();
    // if (fromBody && ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(fromBody)) {
    //     level = fromBody as CefrLevel;
    // }

    // Объём — для оценки уровня: короткий текст на экзамене теряет баллы.
    const wordCount = text.split(/\s+/).length;
    let wordRule = 'no official word minimum';
    if (taskType?.minWords)
        wordRule = `at least ${taskType.minWords} words (official minimum)`;
    else if (taskType?.targetWords)
        wordRule = `about ${taskType.targetWords}+ words (recommended)`;

    const userPrompt = [
        `Exam: ${EXAM_LABELS[exam]}`,
        taskType ? `Task type: ${taskType.label}` : null,
        taskType
            ? `Time limit: ${taskType.minutes} min; length: ${wordRule}`
            : null,
        topic ? `Task: ${topic}` : null,
        `Word count of the student text: ${wordCount}`,
        '',
        'Student text:',
        text,
    ]
        .filter(line => line !== null)
        .join('\n');

    let completion: ChatCompletion;
    try {
        completion = await $fetch<ChatCompletion>(
            'https://api.openai.com/v1/chat/completions',
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                },
                body: {
                    model: MODEL,
                    temperature: 0.2,
                    response_format: { type: 'json_object' },
                    messages: [
                        { role: 'system', content: buildSystemPrompt(exam, level) },
                        { role: 'user', content: userPrompt },
                    ],
                },
            },
        );
    } catch (err) {
        throw createError({
            statusCode: 502,
            statusMessage: 'GPT request failed',
            data: err,
        });
    }

    const content = completion.choices?.[0]?.message?.content;
    if (!content) {
        throw createError({
            statusCode: 502,
            statusMessage: 'Empty GPT response',
        });
    }

    let parsed: Partial<Omit<WritingReview, 'assessment'>> & {
        assessment?: { cefr?: unknown; score?: unknown; comment?: unknown };
    };
    try {
        parsed = JSON.parse(content);
    } catch {
        throw createError({
            statusCode: 502,
            statusMessage: 'GPT returned invalid JSON',
        });
    }

    // Normalize to the contract shape so the client always gets valid data.
    const review: WritingReview = {
        text_with_ankors: String(parsed.text_with_ankors ?? ''),
        mistakes: Array.isArray(parsed.mistakes)
            ? parsed.mistakes.map(m => ({
                  mistake: String(m.mistake ?? ''),
                  explanation: String(m.explanation ?? ''),
                  proposition: String(m.proposition ?? ''),
              }))
            : [],
        assessment: normalizeAssessment(exam, parsed.assessment),
    };

    // Не сохранилось — это ошибка: ученик должен знать, что текст не сдан.
    if (homework) await saveHomeworkWriting(event, userId, homework, text, review);

    const counts = homework
        ? homework.firstTry
        : isExam(body.exam) && !body.recheck;
    if (counts)
        await quietly(
            addWritingResult(event, userId, exam, review.assessment?.cefr ?? null),
        );
    return review;
});

// Оценка от модели -> строгий формат. Что не похоже на шкалу — null;
// если не распознано ни CEFR, ни балл, оценки нет вовсе.
function normalizeAssessment(
    exam: ExamValue,
    raw: { cefr?: unknown; score?: unknown; comment?: unknown } | undefined,
): WritingAssessment | null {
    if (!raw || typeof raw !== 'object') return null;

    const cefrRaw = String(raw.cefr ?? '').trim().toUpperCase();
    const cefr = (CEFR_LEVELS as readonly string[]).includes(cefrRaw)
        ? (cefrRaw as CefrLevel)
        : null;
    const score = normalizeScore(exam, String(raw.score ?? ''));
    if (!cefr && !score) return null;

    return {
        cefr,
        score,
        scale: EXAM_SCALES[exam].label,
        comment: String(raw.comment ?? '').trim(),
    };
}

function normalizeScore(exam: ExamValue, raw: string): string | null {
    if (exam === 'testdaf') {
        if (/unter|below/i.test(raw)) return 'unter TDN 3';
        const tdn = /TDN\s*([345])/i.exec(raw);
        return tdn ? `TDN ${tdn[1]}` : null;
    }
    const [min, max] = exam === 'ielts' ? [1, 9] : [1, 6];
    const n = Number.parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(n)) return null;
    const band = Math.min(max, Math.max(min, Math.round(n * 2) / 2));
    return band.toFixed(1);
}