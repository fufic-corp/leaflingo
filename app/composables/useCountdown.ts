// Обратный отсчёт для письменных заданий.
// Время считается от момента старта по Date.now(), а не по числу тиков:
// таймер не отстаёт, когда браузер притормаживает фоновую вкладку.
// На нуле останавливается сам. Дальше, в минус (время сверх лимита), идёт
// только после extend().
export function useCountdown() {
    const durationSec = ref(0);
    const startedAt = ref<number | null>(null);
    const stoppedAt = ref<number | null>(null);
    const now = ref(0);

    let timer: ReturnType<typeof setInterval> | null = null;
    function clear() {
        if (timer) clearInterval(timer);
        timer = null;
    }

    // Момент, дальше которого время не считаем; после extend() его нет.
    let limit = Infinity;

    function run(from: number, until: number) {
        clear();
        limit = until;
        startedAt.value = from;
        stoppedAt.value = null;
        now.value = Date.now();
        timer = setInterval(() => {
            now.value = Date.now();
            if (now.value >= limit) stop();
        }, 250);
    }

    // Запускать только на клиенте (onMounted / обработчики).
    function start(minutes: number) {
        durationSec.value = minutes * 60;
        const from = Date.now();
        run(from, from + durationSec.value * 1000);
    }

    // Продолжить сверх лимита: отсчёт идёт с нуля от этого момента, время
    // ожидания после остановки не считается.
    function extend() {
        if (!expired.value) return;
        run(Date.now() - durationSec.value * 1000, Infinity);
    }

    function stop() {
        if (startedAt.value === null || stoppedAt.value !== null) return;
        // Не позже лимита, даже если тик опоздал (фоновая вкладка, сон).
        stoppedAt.value = Math.min(Date.now(), limit);
        clear();
    }

    // Вернуть в исходное состояние, как до start().
    function reset() {
        clear();
        durationSec.value = 0;
        startedAt.value = null;
        stoppedAt.value = null;
    }

    onScopeDispose(clear);

    const elapsedSec = computed(() =>
        startedAt.value === null
            ? 0
            : Math.floor(((stoppedAt.value ?? now.value) - startedAt.value) / 1000),
    );
    // < 0 — время сверх лимита
    const remainingSec = computed(() => durationSec.value - elapsedSec.value);
    const expired = computed(
        () => startedAt.value !== null && remainingSec.value <= 0,
    );
    const running = computed(
        () => startedAt.value !== null && stoppedAt.value === null,
    );

    return { durationSec, elapsedSec, remainingSec, expired, running, start, extend, stop, reset };
}

// 425 → "7:05"
export function formatClock(totalSec: number): string {
    const s = Math.abs(totalSec);
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
}
