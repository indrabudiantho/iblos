import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type {
  AuthMeResponse,
  LoginRequest,
  LoginResponse,
  MenuTreeNodeDto,
} from '@iblos/shared';
import { apiFetch, getStoredToken, setStoredToken } from '../lib/api';

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(getStoredToken());
  const profile = ref<AuthMeResponse | null>(null);
  const loading = ref(false);

  const isAuthenticated = computed(() => Boolean(token.value && profile.value));
  const permissions = computed<string[]>(() => profile.value?.permissions ?? []);
  const menus = computed<MenuTreeNodeDto[]>(() => profile.value?.menus ?? []);

  function hasPermission(code: string): boolean {
    return permissions.value.includes(code);
  }

  async function login(payload: LoginRequest): Promise<void> {
    loading.value = true;
    try {
      const response = await apiFetch<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      token.value = response.accessToken;
      setStoredToken(response.accessToken);
      profile.value = response.profile;
    } finally {
      loading.value = false;
    }
  }

  async function fetchMe(): Promise<void> {
    if (!token.value) {
      profile.value = null;
      return;
    }
    loading.value = true;
    try {
      profile.value = await apiFetch<AuthMeResponse>('/api/auth/me');
    } catch {
      logout();
    } finally {
      loading.value = false;
    }
  }

  function logout(): void {
    token.value = null;
    profile.value = null;
    setStoredToken(null);
  }

  return {
    token,
    profile,
    loading,
    isAuthenticated,
    permissions,
    menus,
    hasPermission,
    login,
    fetchMe,
    logout,
  };
});
