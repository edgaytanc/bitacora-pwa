import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type {
  AssignmentStatus,
  Client,
  ClientPayload,
  CreateUserPayload,
  ExecutiveReportFilters,
  ExecutiveReportResponse,
  LoginResponse,
  OrganizationUser,
  PaginatedResponse,
  PhotoTag,
  RemoteServiceAssignment,
  RemoteServiceLog,
  RemoteServicePhoto,
  ServiceAssignmentPayload,
  UpdateUserPayload,
  UpsertServiceLogPayload,
  User,
} from '../types';
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  updateTokens,
} from './authStorage';

function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!configured) {
    return '/api/v1';
  }
  return configured.replace(/\/+$/, '') || '/api/v1';
}

export const API_BASE_URL = resolveApiBaseUrl();

type AuthExpiredListener = () => void;
const authExpiredListeners = new Set<AuthExpiredListener>();

export function onAuthExpired(listener: AuthExpiredListener): () => void {
  authExpiredListeners.add(listener);
  return () => {
    authExpiredListeners.delete(listener);
  };
}

function notifyAuthExpired(): void {
  clearSession();
  authExpiredListeners.forEach((listener) => listener());
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

// Adjuntar JWT Access Token en cada petición
api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Evitar carreras de refresh cuando hay múltiples peticiones concurrentes con 401
let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const refresh = getRefreshToken();
  if (!refresh) {
    throw new Error('No hay refresh token disponible.');
  }
  const response = await axios.post<{ access: string; refresh?: string }>(
    `${API_BASE_URL}/auth/refresh/`,
    { refresh },
    { timeout: 15000 }
  );
  const { access, refresh: rotatedRefresh } = response.data;
  updateTokens(access, rotatedRefresh);
  return access;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    // Nunca cerrar sesión ante errores de red / offline (sin response HTTP)
    if (!error.response || !originalRequest) {
      return Promise.reject(error);
    }

    const isAuthEndpoint =
      originalRequest.url?.includes('/auth/login/') ||
      originalRequest.url?.includes('/auth/refresh/');

    if (error.response.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = refreshAccessToken().finally(() => {
            refreshPromise = null;
          });
        }
        const newAccessToken = await refreshPromise;
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        }
        return api(originalRequest);
      } catch (refreshError) {
        // Solo expirar la sesión si el backend rechazó el refresh token (no por caída de red)
        if (axios.isAxiosError(refreshError) && refreshError.response) {
          notifyAuthExpired();
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiError(error: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Sin conexión con el servidor. Verifica tu red.';
    }
    const data = error.response.data as Record<string, unknown> | string | undefined;
    if (typeof data === 'string' && data.trim()) {
      return data;
    }
    if (data && typeof data === 'object') {
      if (typeof data.detail === 'string') {
        return data.detail;
      }
      const firstEntry = Object.entries(data)[0];
      if (firstEntry) {
        const [field, value] = firstEntry;
        if (Array.isArray(value) && value.length > 0) {
          return `${field}: ${String(value[0])}`;
        }
        if (typeof value === 'string') {
          return `${field}: ${value}`;
        }
      }
    }
    return `Error del servidor (HTTP ${error.response.status}).`;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

// --- Auth ---

export async function loginRequest(username: string, password: string): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>('/auth/login/', { username, password });
  return data;
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get<User>('/auth/me/');
  return data;
}

// --- Clients ---

export async function fetchAllClients(): Promise<Client[]> {
  const clients: Client[] = [];
  let page = 1;
  let hasNext = true;

  while (hasNext && page <= 50) {
    const { data } = await api.get<PaginatedResponse<Client>>('/clients/', {
      params: { page },
    });
    clients.push(...data.results);
    hasNext = Boolean(data.next);
    page += 1;
  }

  return clients;
}

export async function createClient(payload: ClientPayload): Promise<Client> {
  const { data } = await api.post<Client>('/clients/', payload);
  return data;
}

export async function updateClient(
  id: string,
  payload: Partial<ClientPayload>
): Promise<Client> {
  const { data } = await api.patch<Client>(`/clients/${id}/`, payload);
  return data;
}

export async function fetchOrganizationTechnicians(): Promise<OrganizationUser[]> {
  const { data } = await api.get<OrganizationUser[]>('/technicians/');
  return data;
}

// --- Users (ADMIN) ---

export async function fetchOrganizationUsers(): Promise<OrganizationUser[]> {
  const { data } = await api.get<OrganizationUser[]>('/users/');
  return data;
}

export async function createOrganizationUser(
  payload: CreateUserPayload
): Promise<OrganizationUser> {
  const { data } = await api.post<OrganizationUser>('/users/', payload);
  return data;
}

export async function updateOrganizationUser(
  id: string,
  payload: UpdateUserPayload
): Promise<OrganizationUser> {
  const { data } = await api.patch<OrganizationUser>(`/users/${id}/`, payload);
  return data;
}

export async function resetOrganizationUserPassword(
  id: string,
  password: string
): Promise<{ detail: string }> {
  const { data } = await api.post<{ detail: string }>(`/users/${id}/reset-password/`, {
    password,
  });
  return data;
}

// --- Service Assignments ---

export async function fetchAllAssignments(): Promise<RemoteServiceAssignment[]> {
  const items: RemoteServiceAssignment[] = [];
  let page = 1;
  let hasNext = true;

  while (hasNext && page <= 20) {
    const { data } = await api.get<PaginatedResponse<RemoteServiceAssignment>>('/assignments/', {
      params: { page },
    });
    items.push(...data.results);
    hasNext = Boolean(data.next);
    page += 1;
  }

  return items;
}

export async function createAssignment(
  payload: ServiceAssignmentPayload
): Promise<RemoteServiceAssignment> {
  const { data } = await api.post<RemoteServiceAssignment>('/assignments/', payload);
  return data;
}

export async function updateAssignment(
  id: string,
  payload: Partial<ServiceAssignmentPayload>
): Promise<RemoteServiceAssignment> {
  const { data } = await api.patch<RemoteServiceAssignment>(`/assignments/${id}/`, payload);
  return data;
}

export async function updateAssignmentStatus(
  id: string,
  status: AssignmentStatus
): Promise<RemoteServiceAssignment> {
  const { data } = await api.patch<RemoteServiceAssignment>(`/assignments/${id}/`, { status });
  return data;
}

// --- Service Logs ---

export async function fetchServiceLogs(page = 1): Promise<PaginatedResponse<RemoteServiceLog>> {
  const { data } = await api.get<PaginatedResponse<RemoteServiceLog>>('/service-logs/', {
    params: { page },
  });
  return data;
}

export async function fetchServiceLogById(id: string): Promise<RemoteServiceLog> {
  const { data } = await api.get<RemoteServiceLog>(`/service-logs/${id}/`);
  return data;
}

export async function upsertServiceLog(
  payload: UpsertServiceLogPayload
): Promise<RemoteServiceLog> {
  const { data } = await api.put<RemoteServiceLog>(`/service-logs/${payload.id}/`, payload);
  return data;
}

export async function uploadServicePhoto(
  serviceLogId: string,
  photo: { id: string; blob: Blob; tag: PhotoTag; caption: string }
): Promise<RemoteServicePhoto> {
  const formData = new FormData();
  formData.append('id', photo.id);
  const ext = photo.blob.type === 'image/png' ? 'png' : 'jpg';
  formData.append('image', photo.blob, `photo_${photo.id}.${ext}`);
  formData.append('tag', photo.tag);
  formData.append('caption', photo.caption || '');

  const { data } = await api.post<RemoteServicePhoto>(
    `/service-logs/${serviceLogId}/upload-photo/`,
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 45000,
    }
  );
  return data;
}

export async function uploadServiceSignature(
  serviceLogId: string,
  signatureBlob: Blob,
  signedByName: string
): Promise<RemoteServiceLog> {
  const formData = new FormData();
  formData.append('signature_image', signatureBlob, `signature_${serviceLogId}.png`);
  formData.append('signed_by_name', signedByName.trim());

  const { data } = await api.post<RemoteServiceLog>(
    `/service-logs/${serviceLogId}/upload-signature/`,
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    }
  );
  return data;
}

// --- Reports ---

export async function downloadServiceLogPdf(serviceLogId: string): Promise<Blob> {
  const { data } = await api.get<Blob>(`/service-logs/${serviceLogId}/pdf/`, {
    responseType: 'blob',
    timeout: 60000,
  });
  return data;
}

export async function notifyServiceLog(serviceLogId: string, email?: string): Promise<void> {
  await api.post(`/reports/service-logs/${serviceLogId}/notify/`, email ? { email } : {});
}

function cleanReportParams(
  filters?: ExecutiveReportFilters,
  exportFormat?: 'json' | 'csv' | 'pdf'
): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters?.date_from) params.date_from = filters.date_from;
  if (filters?.date_to) params.date_to = filters.date_to;
  if (filters?.technician) params.technician = filters.technician;
  if (filters?.client) params.client = filters.client;
  if (filters?.status) params.status = filters.status;
  if (filters?.service_type) params.service_type = filters.service_type;
  if (exportFormat) params.export = exportFormat;
  return params;
}

export async function fetchExecutiveReport(
  filters?: ExecutiveReportFilters
): Promise<ExecutiveReportResponse> {
  const { data } = await api.get<ExecutiveReportResponse>('/reports/executive/', {
    params: cleanReportParams(filters, 'json'),
  });
  return data;
}

export async function downloadExecutiveReport(
  exportFormat: 'csv' | 'pdf',
  filters?: ExecutiveReportFilters
): Promise<Blob> {
  const { data } = await api.get<Blob>('/reports/executive/', {
    params: cleanReportParams(filters, exportFormat),
    responseType: 'blob',
    timeout: 60000,
  });
  return data;
}
