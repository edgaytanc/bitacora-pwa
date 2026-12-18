import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type {
  AssignmentStatus,
  Client,
  ClientPayload,
  CreateUserPayload,
  ExecutiveReportFilters,
  ExecutiveReportResponse,
  LogStatus,
  LoginResponse,
  Organization,
  OrganizationUser,
  PaginatedResponse,
  PhotoTag,
  RemoteServiceAssignment,
  RemoteServiceLog,
  RemoteServicePhoto,
  ServiceAssignmentPayload,
  UpdateOrganizationPayload,
  UpdateUserPayload,
  UpsertServiceLogPayload,
  User,
} from '../types';
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  setAuthNotice,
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
  setAuthNotice('expired');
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
    notifyAuthExpired();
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

    // Nunca cerrar sesión ante errores de red / offline / cancelación (sin response HTTP)
    if (!error.response || !originalRequest) {
      return Promise.reject(error);
    }

    const isAuthEndpoint =
      originalRequest.url?.includes('/auth/login/') ||
      originalRequest.url?.includes('/auth/refresh/') ||
      originalRequest.url?.includes('/auth/logout/');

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
        // Expirar la sesión únicamente si el backend rechazó explícitamente el refresh token (400/401/403),
        // preservando la sesión local ante errores temporales 5xx o caídas de red.
        if (
          axios.isAxiosError(refreshError) &&
          refreshError.response &&
          [400, 401, 403].includes(refreshError.response.status)
        ) {
          notifyAuthExpired();
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

const API_FIELD_LABELS: Record<string, string> = {
  client: 'Cliente',
  technician: 'Técnico asignado',
  title: 'Título del servicio',
  summary: 'Descripción / Instrucciones',
  location_notes: 'Ubicación / Referencia',
  scheduled_for: 'Fecha y hora programada',
  equipment_info: 'Información del equipo',
  status: 'Estado de la asignación',
  findings: 'Diagnóstico / Hallazgos',
  work_done: 'Trabajo realizado',
  signed_by_name: 'Nombre de quien firma',
  signature_image: 'Firma',
  service_type: 'Tipo de servicio',
  name: 'Nombre',
  tax_id: 'NIT / RFC',
  logo: 'Logotipo',
  contact_name: 'Nombre de contacto',
  contact_email: 'Correo de contacto',
  phone: 'Teléfono',
  address: 'Dirección',
  image: 'Fotografía',
  username: 'Nombre de usuario',
  password: 'Contraseña',
  email: 'Correo electrónico',
  first_name: 'Nombre',
  last_name: 'Apellido',
  role: 'Rol',
  is_active: 'Estado de la cuenta',
  channel: 'Canal',
  non_field_errors: 'Validación',
};

function looksLikeHtml(value: string): boolean {
  const trimmed = value.trim();
  return (
    /^<!doctype\s+html/i.test(trimmed) ||
    /<(?:html|head|body|title|h1|h2|div|p|center|script|style)\b[^>]*>/i.test(trimmed)
  );
}

export function isAbortError(error: unknown): boolean {
  if (axios.isCancel(error)) return true;
  if (axios.isAxiosError(error) && error.code === 'ERR_CANCELED') return true;
  return error instanceof DOMException && error.name === 'AbortError';
}

function extractPayloadError(status: number, data: unknown): string {
  if (typeof data === 'string' && data.trim()) {
    if (looksLikeHtml(data)) {
      return `El servidor no respondió correctamente (HTTP ${status}). Intenta de nuevo en unos momentos.`;
    }
    return data.trim().slice(0, 260);
  }
  if (data && typeof data === 'object' && !(data instanceof Blob)) {
    const record = data as Record<string, unknown>;
    if (typeof record.detail === 'string' && !looksLikeHtml(record.detail)) {
      return record.detail;
    }
    const firstEntry = Object.entries(record)[0];
    if (firstEntry) {
      const [field, value] = firstEntry;
      const label = API_FIELD_LABELS[field] || field;
      if (Array.isArray(value) && value.length > 0) {
        const msg = String(value[0]);
        return field === 'non_field_errors' ? msg : `${label}: ${msg}`;
      }
      if (typeof value === 'string' && !looksLikeHtml(value)) {
        return field === 'non_field_errors' ? value : `${label}: ${value}`;
      }
    }
  }
  return `Error del servidor (HTTP ${status}).`;
}

export function extractApiError(error: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (isAbortError(error)) {
    return 'Operación cancelada.';
  }
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Sin conexión con el servidor. Verifica tu red.';
    }
    return extractPayloadError(error.response.status, error.response.data);
  }
  if (error instanceof Error && error.message && !looksLikeHtml(error.message)) {
    return error.message;
  }
  return fallback;
}

export async function extractBlobApiError(
  error: unknown,
  fallback = 'Ocurrió un error inesperado.'
): Promise<string> {
  if (isAbortError(error)) {
    return 'Operación cancelada.';
  }
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Sin conexión con el servidor. Verifica tu red.';
    }
    const status = error.response.status;
    const rawData = error.response.data;
    if (rawData instanceof Blob) {
      try {
        const text = (await rawData.text()).trim();
        if (text) {
          const isJsonCandidate =
            rawData.type.toLowerCase().includes('json') ||
            text.startsWith('{') ||
            text.startsWith('[');
          if (isJsonCandidate) {
            try {
              const parsed: unknown = JSON.parse(text);
              return extractPayloadError(status, parsed);
            } catch {
              // Caer a interpretación de texto plano si el JSON está truncado
            }
          }
          return extractPayloadError(status, text);
        }
      } catch {
        // Si falla la lectura del Blob, continuar con el mensaje HTTP estándar
      }
      return `Error del servidor (HTTP ${status}).`;
    }
    return extractPayloadError(status, rawData);
  }
  return extractApiError(error, fallback);
}

// --- Auth ---

export async function loginRequest(
  username: string,
  password: string,
  signal?: AbortSignal
): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>(
    '/auth/login/',
    { username, password },
    { signal }
  );
  return data;
}

export async function fetchMe(signal?: AbortSignal): Promise<User> {
  const { data } = await api.get<User>('/auth/me/', { signal });
  return data;
}

export async function logoutRequest(refreshToken: string): Promise<void> {
  await api.post(
    '/auth/logout/',
    { refresh: refreshToken },
    { timeout: 5000 }
  );
}

// --- Organization ---

export async function fetchOrganization(signal?: AbortSignal): Promise<Organization> {
  const { data } = await api.get<Organization>('/organization/', { signal });
  return data;
}

export async function updateOrganization(
  payload: UpdateOrganizationPayload,
  signal?: AbortSignal
): Promise<Organization> {
  const usesMultipart = payload.logo instanceof File || Boolean(payload.remove_logo);

  if (usesMultipart) {
    const formData = new FormData();
    if (payload.name !== undefined) formData.append('name', payload.name);
    if (payload.tax_id !== undefined) formData.append('tax_id', payload.tax_id);
    if (payload.address !== undefined) formData.append('address', payload.address);
    if (payload.phone !== undefined) formData.append('phone', payload.phone);
    if (payload.email !== undefined) formData.append('email', payload.email);
    if (payload.logo instanceof File) {
      formData.append('logo', payload.logo);
    } else if (payload.remove_logo) {
      formData.append('remove_logo', 'true');
    }

    const { data } = await api.patch<Organization>('/organization/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
      signal,
    });
    return data;
  }

  const body: Record<string, unknown> = {};
  if (payload.name !== undefined) body.name = payload.name;
  if (payload.tax_id !== undefined) body.tax_id = payload.tax_id;
  if (payload.address !== undefined) body.address = payload.address;
  if (payload.phone !== undefined) body.phone = payload.phone;
  if (payload.email !== undefined) body.email = payload.email;
  if (payload.logo === null) body.logo = null;

  const { data } = await api.patch<Organization>('/organization/', body, { signal });
  return data;
}

// --- Clients ---

export async function fetchAllClients(signal?: AbortSignal): Promise<Client[]> {
  const clients: Client[] = [];
  let page = 1;
  let hasNext = true;

  while (hasNext && page <= 50) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const { data } = await api.get<PaginatedResponse<Client>>('/clients/', {
      params: { page },
      signal,
    });
    clients.push(...data.results);
    hasNext = Boolean(data.next);
    page += 1;
  }

  return clients;
}

export async function createClient(
  payload: ClientPayload,
  signal?: AbortSignal
): Promise<Client> {
  const { data } = await api.post<Client>('/clients/', payload, { signal });
  return data;
}

export async function updateClient(
  id: string,
  payload: Partial<ClientPayload>,
  signal?: AbortSignal
): Promise<Client> {
  const { data } = await api.patch<Client>(`/clients/${id}/`, payload, { signal });
  return data;
}

export async function fetchOrganizationTechnicians(
  signal?: AbortSignal
): Promise<OrganizationUser[]> {
  const { data } = await api.get<OrganizationUser[]>('/technicians/', { signal });
  return data;
}

// --- Users (ADMIN) ---

export async function fetchOrganizationUsers(signal?: AbortSignal): Promise<OrganizationUser[]> {
  const { data } = await api.get<OrganizationUser[]>('/users/', { signal });
  return data;
}

export async function createOrganizationUser(
  payload: CreateUserPayload,
  signal?: AbortSignal
): Promise<OrganizationUser> {
  const { data } = await api.post<OrganizationUser>('/users/', payload, { signal });
  return data;
}

export async function updateOrganizationUser(
  id: string,
  payload: UpdateUserPayload,
  signal?: AbortSignal
): Promise<OrganizationUser> {
  const { data } = await api.patch<OrganizationUser>(`/users/${id}/`, payload, { signal });
  return data;
}

export async function resetOrganizationUserPassword(
  id: string,
  password: string,
  signal?: AbortSignal
): Promise<{ detail: string }> {
  const { data } = await api.post<{ detail: string }>(
    `/users/${id}/reset-password/`,
    { password },
    { signal }
  );
  return data;
}

// --- Service Assignments ---

export interface FetchAllAssignmentsResult {
  items: RemoteServiceAssignment[];
  complete: boolean;
}

export async function fetchAllAssignments(
  signal?: AbortSignal
): Promise<FetchAllAssignmentsResult> {
  const items: RemoteServiceAssignment[] = [];
  let page = 1;
  let hasNext = true;

  while (hasNext && page <= 20) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const { data } = await api.get<PaginatedResponse<RemoteServiceAssignment>>('/assignments/', {
      params: { page },
      signal,
    });
    items.push(...data.results);
    hasNext = Boolean(data.next);
    page += 1;
  }

  return { items, complete: !hasNext };
}

export async function createAssignment(
  payload: ServiceAssignmentPayload,
  signal?: AbortSignal
): Promise<RemoteServiceAssignment> {
  const { data } = await api.post<RemoteServiceAssignment>('/assignments/', payload, { signal });
  return data;
}

export async function updateAssignment(
  id: string,
  payload: Partial<ServiceAssignmentPayload>,
  signal?: AbortSignal
): Promise<RemoteServiceAssignment> {
  const { data } = await api.patch<RemoteServiceAssignment>(`/assignments/${id}/`, payload, {
    signal,
  });
  return data;
}

export async function updateAssignmentStatus(
  id: string,
  status: AssignmentStatus,
  signal?: AbortSignal
): Promise<RemoteServiceAssignment> {
  const { data } = await api.patch<RemoteServiceAssignment>(
    `/assignments/${id}/`,
    { status },
    { signal }
  );
  return data;
}

// --- Service Logs ---

export async function fetchServiceLogs(
  page = 1,
  signal?: AbortSignal
): Promise<PaginatedResponse<RemoteServiceLog>> {
  const { data } = await api.get<PaginatedResponse<RemoteServiceLog>>('/service-logs/', {
    params: { page },
    signal,
  });
  return data;
}

export async function fetchServiceLogById(
  id: string,
  signal?: AbortSignal
): Promise<RemoteServiceLog> {
  const { data } = await api.get<RemoteServiceLog>(`/service-logs/${id}/`, { signal });
  return data;
}

export async function upsertServiceLog(
  payload: UpsertServiceLogPayload
): Promise<RemoteServiceLog> {
  const { data } = await api.put<RemoteServiceLog>(`/service-logs/${payload.id}/`, payload);
  return data;
}

export async function patchServiceLogStatus(
  serviceLogId: string,
  status: LogStatus
): Promise<RemoteServiceLog> {
  const { data } = await api.patch<RemoteServiceLog>(`/service-logs/${serviceLogId}/`, {
    status,
  });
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

export async function downloadServiceLogPdf(
  serviceLogId: string,
  signal?: AbortSignal
): Promise<Blob> {
  const { data } = await api.get<Blob>(`/service-logs/${serviceLogId}/pdf/`, {
    responseType: 'blob',
    timeout: 60000,
    signal,
  });

  if (!(data instanceof Blob) || data.size === 0 || !data.type.toLowerCase().includes('pdf')) {
    throw new Error(
      'El servidor no devolvió un documento PDF válido. Verifica tu sesión e intenta de nuevo.'
    );
  }

  return data;
}

export async function notifyServiceLog(serviceLogId: string, email?: string): Promise<void> {
  await api.post(`/reports/service-logs/${serviceLogId}/notify/`, email ? { email } : {});
}

function resolveBrowserTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.trim() ? tz.trim() : null;
  } catch {
    return null;
  }
}

function cleanReportParams(
  filters?: ExecutiveReportFilters,
  exportFormat?: 'json' | 'csv' | 'pdf'
): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters?.channel) params.channel = filters.channel;
  if (filters?.date_from) params.date_from = filters.date_from;
  if (filters?.date_to) params.date_to = filters.date_to;
  if (filters?.technician) params.technician = filters.technician;
  if (filters?.client) params.client = filters.client;
  if (filters?.status) params.status = filters.status;
  if (filters?.service_type) params.service_type = filters.service_type;
  const tz = resolveBrowserTimeZone();
  if (tz) params.tz = tz;
  if (exportFormat) params.export = exportFormat;
  return params;
}

export async function fetchExecutiveReport(
  filters?: ExecutiveReportFilters,
  signal?: AbortSignal
): Promise<ExecutiveReportResponse> {
  const { data } = await api.get<ExecutiveReportResponse>('/reports/executive/', {
    params: cleanReportParams(filters, 'json'),
    signal,
  });
  return data;
}

export async function downloadExecutiveReport(
  exportFormat: 'csv' | 'pdf',
  filters?: ExecutiveReportFilters,
  signal?: AbortSignal
): Promise<Blob> {
  const { data } = await api.get<Blob>('/reports/executive/', {
    params: cleanReportParams(filters, exportFormat),
    responseType: 'blob',
    timeout: 60000,
    signal,
  });

  if (!(data instanceof Blob) || data.size === 0) {
    throw new Error(
      `El servidor no devolvió un archivo ${exportFormat.toUpperCase()} válido. Verifica tu sesión e intenta de nuevo.`
    );
  }

  const contentType = data.type.toLowerCase();
  const isUnexpectedPayload = contentType.includes('html') || contentType.includes('json');

  if (exportFormat === 'pdf') {
    if (isUnexpectedPayload || !contentType.includes('pdf')) {
      throw new Error(
        'El servidor no devolvió un documento PDF válido. Verifica tu sesión e intenta de nuevo.'
      );
    }
  } else {
    const isValidCsvMime = contentType.includes('csv') || contentType.includes('text/plain');
    if (isUnexpectedPayload || !isValidCsvMime) {
      throw new Error(
        'El servidor no devolvió un archivo CSV válido. Verifica tu sesión e intenta de nuevo.'
      );
    }
  }

  return data;
}
