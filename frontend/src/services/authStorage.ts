import type { User } from '../types';

const ACCESS_TOKEN_KEY = 'bitacora_access_token';
const REFRESH_TOKEN_KEY = 'bitacora_refresh_token';
const USER_KEY = 'bitacora_user';
const LAST_OFFLINE_OWNER_ID_KEY = 'bitacora_last_offline_owner_id';
const AUTH_NOTICE_KEY = 'bitacora_auth_notice';

export type AuthNoticeType = 'expired';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export function getAccessToken(): string | null {
  try {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getRefreshToken(): string | null {
  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function getLastOfflineOwnerId(): string | null {
  try {
    return localStorage.getItem(LAST_OFFLINE_OWNER_ID_KEY);
  } catch {
    return null;
  }
}

export function setLastOfflineOwnerId(userId: string): void {
  try {
    localStorage.setItem(LAST_OFFLINE_OWNER_ID_KEY, userId);
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

export function clearLastOfflineOwnerId(): void {
  try {
    localStorage.removeItem(LAST_OFFLINE_OWNER_ID_KEY);
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function setAuthNotice(notice: AuthNoticeType): void {
  try {
    sessionStorage.setItem(AUTH_NOTICE_KEY, notice);
  } catch {
    // Ignorar errores de almacenamiento en modo privado
  }
}

export function getAuthNotice(): AuthNoticeType | null {
  try {
    const raw = sessionStorage.getItem(AUTH_NOTICE_KEY);
    return raw === 'expired' ? 'expired' : null;
  } catch {
    return null;
  }
}

export function clearAuthNotice(): void {
  try {
    sessionStorage.removeItem(AUTH_NOTICE_KEY);
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function saveSession(session: StoredSession): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(session.user));
  setLastOfflineOwnerId(session.user.id);
}

export function updateTokens(accessToken: string, refreshToken?: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }
}

export function updateStoredUser(user: User): void {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  // Nota intencional: LAST_OFFLINE_OWNER_ID_KEY NO se borra aquí; solo al limpiar IndexedDB,
  // para garantizar que si inicia sesión otra cuenta tras logout(false) se purgue el caché local.
}
