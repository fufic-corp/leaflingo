// Состояние бокового меню.
//  - mobileOpen: выезжающее меню на телефоне/планшете (< lg), по умолчанию закрыто;
//  - collapsed: меню свёрнуто в бургер на десктопе (≥ lg). Хранится в cookie,
//    чтобы после перезагрузки SSR сразу отрисовал нужный вид без мигания.
const DESKTOP_QUERY = '(min-width: 1024px)'; // брейкпоинт lg в Tailwind

export function useSidebar() {
    const mobileOpen = useState('sidebar-mobile-open', () => false);

    const cookie = useCookie<boolean>('sidebar-collapsed', {
        default: () => false,
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
    });
    const collapsed = useState('sidebar-collapsed', () => cookie.value === true);

    function setCollapsed(value: boolean) {
        collapsed.value = value;
        cookie.value = value;
    }

    // Кнопки работают по-разному в зависимости от ширины экрана:
    // на десктопе сворачивают/разворачивают меню, на мобильном — выдвигают его.
    const isDesktop = () =>
        import.meta.client && window.matchMedia(DESKTOP_QUERY).matches;

    function show() {
        if (isDesktop()) setCollapsed(false);
        else mobileOpen.value = true;
    }

    function hide() {
        if (isDesktop()) setCollapsed(true);
        else mobileOpen.value = false;
    }

    return { mobileOpen, collapsed, show, hide };
}
