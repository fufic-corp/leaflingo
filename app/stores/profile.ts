import type { Profile } from '~/types';

export const useProfileStore = defineStore('profile', () => {
    const supabase = useSupabaseClient();

    const profile = ref<Profile | null>(null);
    const pending = ref(true);

    async function fetchProfile(userId: string) {
        pending.value = true;
        const { data } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .single();
        profile.value = data;
        pending.value = false;
    }

    const isAdmin = computed(() => profile.value?.role === 'admin');
    const isTutor = computed(() => profile.value?.role === 'tutor');
    // Вести классы может викладач, а для тестирования — и админ.
    const canTeach = computed(() => isAdmin.value || isTutor.value);

    return { profile, pending, fetchProfile, isAdmin, isTutor, canTeach };
});
