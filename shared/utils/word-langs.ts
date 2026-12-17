// Языки перевода слова — ключи JSON-поля words.translation
// ({ "eng": "...", "ger": "...", "rus": "..." }). Общие для админки
// (форма добавления) и сервера (проверка импорта из файла).
export const WORD_LANGS = [
    { value: 'eng', label: 'English (eng)' },
    { value: 'ger', label: 'German (ger)' },
    { value: 'rus', label: 'Russian (rus)' },
] as const;

export type WordLang = (typeof WORD_LANGS)[number]['value'];
