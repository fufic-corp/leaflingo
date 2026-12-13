// Мелкие хелперы страниц классов / домашек (автоимпорт из app/utils).

// Текст ошибки из $fetch: сервер кладёт его в statusMessage.
export function apiError(e: unknown, fallback = 'Something went wrong'): string {
    const err = e as {
        data?: { statusMessage?: string; message?: string };
        statusMessage?: string;
    };
    return err?.data?.statusMessage || err?.statusMessage || fallback;
}

export function formatDate(iso: string | null | undefined): string {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

export function formatDateTime(iso: string | null | undefined): string {
    if (!iso) return '';
    return new Date(iso).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
}

// "Due in 3 days" / "Overdue" — для дедлайнов домашек.
export function dueLabel(iso: string | null | undefined): string {
    if (!iso) return 'No deadline';
    const due = new Date(iso);
    if (due.getTime() < Date.now()) return `Overdue · ${formatDate(iso)}`;
    // Календарные дни: дедлайн послезавтра в 01:00 — это "in 2 days",
    // даже если до него меньше 48 часов.
    const startOfDay = (d: Date) =>
        new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((startOfDay(due) - startOfDay(new Date())) / 86_400_000);
    if (days === 0) return 'Due today';
    if (days === 1) return 'Due tomorrow';
    return `Due in ${days} days`;
}

export function isOverdue(iso: string | null | undefined): boolean {
    return !!iso && new Date(iso).getTime() < Date.now();
}

export function percent(part: number, total: number): number {
    return total > 0 ? Math.round((part / total) * 100) : 0;
}
