// Сводка результатов пользователя (таблица user_stats): общие типы и
// константы для сервера (server/utils/user-stats.ts) и страницы /analytics.

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const SKILLS = ['reading', 'listening', 'writing', 'speaking'] as const;
export type Skill = (typeof SKILLS)[number];

// Колонки user_stats: reading_level, reading_completed, ...
export type UserStats = { [S in Skill as `${S}_level`]: CefrLevel | null } & {
    [S in Skill as `${S}_completed`]: number;
};

// Reading / listening: уровень появляется после стольких заданий...
export const MIN_TASKS_FOR_LEVEL = 5;
// ...и считается по последним заданиям (40 — объём секции IELTS).
export const LEVEL_WINDOW = 40;
