import type { PaginatedResponse } from '../types';
import type {
  CreateWorkshopOrderItemPayload,
  CreateWorkshopOrderPayload,
  UpdateWorkshopOrderItemPayload,
  UpdateWorkshopOrderPayload,
  UpdateWorkshopOrderStatusPayload,
  UploadWorkshopOrderPhotoPayload,
  WorkshopOrder,
  WorkshopOrderDetail,
  WorkshopOrderFilters,
  WorkshopOrderItem,
  WorkshopOrderPhoto,
  WorkshopSummary,
} from '../types/workshop';
import { API_BASE_URL, api } from './api';

/**
 * Resuelve la URL base del módulo de Taller (`/api/workshop`) a partir de `API_BASE_URL`
 * reutilizando la instancia `api` de Axios (y todos sus interceptores JWT / refresh).
 */
function resolveWorkshopBaseUrl(): string {
  const normalized = API_BASE_URL.replace(/\/+$/, '');
  if (normalized.endsWith('/v1')) {
    return `${normalized.slice(0, -3)}/workshop`;
  }
  if (normalized.endsWith('/api')) {
    return `${normalized}/workshop`;
  }
  return '/api/workshop';
}

export const WORKSHOP_API_BASE_URL = resolveWorkshopBaseUrl();

function buildOrderParams(filters?: WorkshopOrderFilters): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (!filters) return params;

  if (filters.status) {
    params.status = Array.isArray(filters.status)
      ? filters.status.join(',')
      : filters.status;
  }
  if (filters.assigned_technician) {
    params.assigned_technician = filters.assigned_technician;
  }
  if (typeof filters.is_urgent === 'boolean') {
    params.is_urgent = filters.is_urgent ? 'true' : 'false';
  }
  if (filters.search?.trim()) {
    params.search = filters.search.trim();
  }
  if (filters.ordering) {
    params.ordering = filters.ordering;
  }
  if (filters.page) {
    params.page = filters.page;
  }

  return params;
}

// --- Órdenes de Taller ---

export async function fetchWorkshopSummary(
  signal?: AbortSignal
): Promise<WorkshopSummary> {
  const { data } = await api.get<WorkshopSummary>('/orders/summary/', {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
  return data;
}

export async function fetchWorkshopOrders(
  filters?: WorkshopOrderFilters,
  signal?: AbortSignal
): Promise<PaginatedResponse<WorkshopOrder>> {
  const { data } = await api.get<PaginatedResponse<WorkshopOrder>>('/orders/', {
    baseURL: WORKSHOP_API_BASE_URL,
    params: buildOrderParams(filters),
    signal,
  });
  return data;
}

export interface FetchAllWorkshopOrdersResult {
  items: WorkshopOrder[];
  complete: boolean;
  totalCount: number;
}

export async function fetchAllWorkshopOrders(
  filters?: Omit<WorkshopOrderFilters, 'page'>,
  signal?: AbortSignal
): Promise<FetchAllWorkshopOrdersResult> {
  const items: WorkshopOrder[] = [];
  let page = 1;
  let hasNext = true;
  let totalCount = 0;

  while (hasNext && page <= 25) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const data = await fetchWorkshopOrders({ ...filters, page }, signal);
    items.push(...data.results);
    totalCount = data.count;
    hasNext = Boolean(data.next);
    page += 1;
  }

  return {
    items,
    complete: !hasNext,
    totalCount: Math.max(totalCount, items.length),
  };
}

export async function fetchWorkshopOrderById(
  id: string,
  signal?: AbortSignal
): Promise<WorkshopOrderDetail> {
  const { data } = await api.get<WorkshopOrderDetail>(`/orders/${id}/`, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
  return data;
}

export async function createWorkshopOrder(
  payload: CreateWorkshopOrderPayload,
  signal?: AbortSignal
): Promise<WorkshopOrderDetail> {
  const { data } = await api.post<WorkshopOrderDetail>('/orders/', payload, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
  return data;
}

export async function updateWorkshopOrder(
  id: string,
  payload: UpdateWorkshopOrderPayload,
  signal?: AbortSignal
): Promise<WorkshopOrderDetail> {
  const { data } = await api.patch<WorkshopOrderDetail>(`/orders/${id}/`, payload, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
  return data;
}

export async function deleteWorkshopOrder(id: string, signal?: AbortSignal): Promise<void> {
  await api.delete(`/orders/${id}/`, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
}

export async function updateWorkshopOrderStatus(
  id: string,
  payload: UpdateWorkshopOrderStatusPayload,
  signal?: AbortSignal
): Promise<WorkshopOrderDetail> {
  const { data } = await api.patch<WorkshopOrderDetail>(`/orders/${id}/status/`, payload, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
  return data;
}

// --- Ítems de Cotización / Reparación ---

export async function fetchWorkshopOrderItems(
  orderId: string,
  signal?: AbortSignal
): Promise<WorkshopOrderItem[]> {
  const { data } = await api.get<WorkshopOrderItem[]>(`/orders/${orderId}/items/`, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
  return data;
}

export async function createWorkshopOrderItem(
  orderId: string,
  payload: CreateWorkshopOrderItemPayload,
  signal?: AbortSignal
): Promise<WorkshopOrderItem> {
  const { data } = await api.post<WorkshopOrderItem>(`/orders/${orderId}/items/`, payload, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
  return data;
}

export async function updateWorkshopOrderItem(
  orderId: string,
  itemId: string,
  payload: UpdateWorkshopOrderItemPayload,
  signal?: AbortSignal
): Promise<WorkshopOrderItem> {
  const { data } = await api.patch<WorkshopOrderItem>(
    `/orders/${orderId}/items/${itemId}/`,
    payload,
    {
      baseURL: WORKSHOP_API_BASE_URL,
      signal,
    }
  );
  return data;
}

export async function deleteWorkshopOrderItem(
  orderId: string,
  itemId: string,
  signal?: AbortSignal
): Promise<void> {
  await api.delete(`/orders/${orderId}/items/${itemId}/`, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
}

// --- Fotografías ---

export async function fetchWorkshopOrderPhotos(
  orderId: string,
  signal?: AbortSignal
): Promise<WorkshopOrderPhoto[]> {
  const { data } = await api.get<WorkshopOrderPhoto[]>(`/orders/${orderId}/photos/`, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
  return data;
}

export async function uploadWorkshopOrderPhoto(
  orderId: string,
  payload: UploadWorkshopOrderPhotoPayload,
  signal?: AbortSignal
): Promise<WorkshopOrderPhoto> {
  const formData = new FormData();
  const ext = payload.blob.type === 'image/png' ? 'png' : 'jpg';
  formData.append('image', payload.blob, `workshop_${Date.now()}.${ext}`);
  formData.append('photo_type', payload.photo_type ?? 'INTAKE');
  formData.append('caption', payload.caption?.trim() || '');

  const { data } = await api.post<WorkshopOrderPhoto>(`/orders/${orderId}/photos/`, formData, {
    baseURL: WORKSHOP_API_BASE_URL,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 45000,
    signal,
  });
  return data;
}

export async function deleteWorkshopOrderPhoto(
  orderId: string,
  photoId: string,
  signal?: AbortSignal
): Promise<void> {
  await api.delete(`/orders/${orderId}/photos/${photoId}/`, {
    baseURL: WORKSHOP_API_BASE_URL,
    signal,
  });
}

// --- Boleta PDF ---

export async function downloadWorkshopOrderPdf(
  orderId: string,
  options?: { download?: boolean; signal?: AbortSignal }
): Promise<Blob> {
  const { data } = await api.get<Blob>(`/orders/${orderId}/pdf/`, {
    baseURL: WORKSHOP_API_BASE_URL,
    params: options?.download ? { download: '1' } : undefined,
    responseType: 'blob',
    timeout: 60000,
    signal: options?.signal,
  });
  return data;
}
