// Обратный отсчёт для письменных заданий.
// Время считается от момента старта по Date.now(), а не по числу тиков:
// таймер не отстаёт, когда браузер притормаживает фоновую вкладку.
// После нуля продолжает идти в минус — это время сверх лимита.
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

    // Запускать только на клиенте (onMounted / обработчики).
    function start(minutes: number) {
        clear();
        durationSec.value = minutes * 60;
        startedAt.value = Date.now();
        stoppedAt.value = null;
        now.value = startedAt.value;
        timer = setInterval(() => (now.value = Date.now()), 250);
    }

    function stop() {
        if (startedAt.value === null || stoppedAt.value !== null) return;
        stoppedAt.value = Date.now();
        clear();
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

    return { durationSec, elapsedSec, remainingSec, expired, running, start, stop };
}

// 425 → "7:05"
export function formatClock(totalSec: number): string {
    const s = Math.abs(totalSec);
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
}
