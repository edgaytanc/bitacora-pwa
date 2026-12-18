import type { WorkshopOrder, WorkshopStatus } from '../../types/workshop';

export function formatQuetzales(amount: string | number | null | undefined): string {
  const numeric = typeof amount === 'number' ? amount : Number.parseFloat(String(amount ?? '0'));
  const safeValue = Number.isFinite(numeric) ? numeric : 0;
  const formatted = new Intl.NumberFormat('es-GT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeValue);
  return `Q ${formatted}`;
}

export function formatWorkshopDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-GT', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatOrderCode(orderNumber: string): string {
  const trimmed = (orderNumber || '').trim();
  if (!trimmed) return '#—';
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

export function canModifyWorkshopOrder(
  order: WorkshopOrder,
  currentUserId: string | undefined,
  isAdmin: boolean,
  isReception = false
): boolean {
  if (isAdmin || isReception) return true;
  if (!currentUserId) return false;
  return (
    order.assigned_technician === null ||
    order.assigned_technician === currentUserId ||
    order.created_by === currentUserId
  );
}

export function getWorkshopStatusBadgeClasses(status: WorkshopStatus): string {
  switch (status) {
    case 'NEW':
      return 'border-rule-2 bg-paper-3 text-ink';
    case 'IN_PROGRESS':
      return 'border-cool/35 bg-cool-soft text-cool';
    case 'PENDING_APPROVAL':
      return 'border-accent/45 bg-accent-soft text-accent';
    case 'READY_FOR_DELIVERY':
      return 'border-ok/35 bg-ok-soft text-ok';
    case 'DELIVERED':
      return 'border-rule bg-paper-3 text-muted';
    case 'CANCELLED':
      return 'border-bad/35 bg-bad-soft text-bad';
  }
}

export function sanitizePhoneHref(phone: string | null | undefined): string | null {
  const cleaned = (phone || '').replace(/[^\d+]/g, '');
  return cleaned.length >= 4 ? `tel:${cleaned}` : null;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo convertir la firma a formato base64.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('Error al leer la imagen de la firma.'));
    };
    reader.readAsDataURL(blob);
  });
}
