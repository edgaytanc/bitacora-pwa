export type WorkshopStatus =
  | 'NEW'
  | 'IN_PROGRESS'
  | 'PENDING_APPROVAL'
  | 'READY_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type WorkshopKanbanStatus =
  | 'NEW'
  | 'IN_PROGRESS'
  | 'PENDING_APPROVAL'
  | 'READY_FOR_DELIVERY'
  | 'DELIVERED';

export type WorkshopPhotoType = 'INTAKE' | 'DIAGNOSIS' | 'DELIVERY';

export type WorkshopViewMode = 'kanban' | 'list';

export interface WorkshopOrderItem {
  id: string;
  order: string;
  description: string;
  quantity: string;
  unit_price: string;
  subtotal: string;
  created_at: string;
  updated_at: string;
}

export interface WorkshopOrderPhoto {
  id: string;
  order: string;
  image: string;
  photo_type: WorkshopPhotoType;
  caption: string;
  uploaded_at: string;
}

export interface WorkshopStatusHistoryEntry {
  id: string;
  order: string;
  from_status: WorkshopStatus | '';
  to_status: WorkshopStatus;
  changed_by: string | null;
  changed_by_name: string;
  notes: string;
  changed_at: string;
}

export interface WorkshopOrder {
  id: string;
  organization: string;
  order_number: string;
  barcode_value: string;
  client: string;
  client_name: string;
  client_phone: string;
  client_email?: string;
  client_contact_name: string;
  assigned_technician: string | null;
  assigned_technician_name: string;
  status: WorkshopStatus;
  status_display: string;
  is_urgent: boolean;
  device_model: string;
  serial_number: string;
  has_charger: boolean;
  has_bag: boolean;
  requires_backup: boolean;
  reported_fault: string;
  total_amount: string;
  cover_photo: string | null;
  items_count: number;
  photos_count: number;
  delivered_to_name: string;
  delivered_at: string | null;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  // Campos presentes en detalle completo
  device_password?: string;
  backup_notes?: string;
  physical_condition?: string;
  general_notes?: string;
  technical_diagnosis?: string;
  resolution_notes?: string;
  intake_signature?: string | null;
  intake_signed_by_name?: string;
  delivery_signature?: string | null;
  items?: WorkshopOrderItem[];
  photos?: WorkshopOrderPhoto[];
  status_history?: WorkshopStatusHistoryEntry[];
}

export interface WorkshopOrderDetail extends WorkshopOrder {
  device_password: string;
  backup_notes: string;
  physical_condition: string;
  general_notes: string;
  technical_diagnosis: string;
  resolution_notes: string;
  intake_signature: string | null;
  intake_signed_by_name: string;
  delivery_signature: string | null;
  items: WorkshopOrderItem[];
  photos: WorkshopOrderPhoto[];
  status_history: WorkshopStatusHistoryEntry[];
}

export interface WorkshopOrderFilters {
  status?: WorkshopStatus | WorkshopStatus[] | string;
  assigned_technician?: string;
  is_urgent?: boolean;
  search?: string;
  ordering?: string;
  page?: number;
}

export interface WorkshopSummary {
  active_count: number;
  new_count: number;
  in_progress_count: number;
  pending_approval_count: number;
  ready_for_delivery_count: number;
  urgent_active_count: number;
  delivered_this_month_count: number;
  active_total_amount: string;
  delivered_this_month_amount: string;
}

export interface CreateWorkshopOrderPayload {
  client: string;
  assigned_technician?: string | null;
  is_urgent: boolean;
  device_model: string;
  serial_number?: string;
  device_password?: string;
  has_charger: boolean;
  has_bag: boolean;
  requires_backup: boolean;
  backup_notes?: string;
  reported_fault: string;
  physical_condition?: string;
  general_notes?: string;
  technical_diagnosis?: string;
  resolution_notes?: string;
  intake_signature?: string | null;
  intake_signed_by_name?: string;
}

export type UpdateWorkshopOrderPayload = Partial<CreateWorkshopOrderPayload> & {
  status?: WorkshopStatus;
  delivered_to_name?: string;
  delivery_signature?: string | null;
};

export interface UpdateWorkshopOrderStatusPayload {
  status: WorkshopStatus;
  notes?: string;
  delivered_to_name?: string;
  delivery_signature?: string | null;
}

export interface CreateWorkshopOrderItemPayload {
  description: string;
  quantity: string | number;
  unit_price: string | number;
}

export type UpdateWorkshopOrderItemPayload = Partial<CreateWorkshopOrderItemPayload>;

export interface UploadWorkshopOrderPhotoPayload {
  blob: Blob;
  photo_type?: WorkshopPhotoType;
  caption?: string;
}

export const WORKSHOP_STATUS_LABELS: Record<WorkshopStatus, string> = {
  NEW: 'Nuevo',
  IN_PROGRESS: 'En progreso',
  PENDING_APPROVAL: 'Pendiente confirmación',
  READY_FOR_DELIVERY: 'Lista para entrega',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
};

export const WORKSHOP_PHOTO_TYPE_LABELS: Record<WorkshopPhotoType, string> = {
  INTAKE: 'Recepción',
  DIAGNOSIS: 'Diagnóstico',
  DELIVERY: 'Entrega',
};

export interface WorkshopKanbanColumnConfig {
  status: WorkshopKanbanStatus;
  label: string;
  fullLabel: string;
  dotClass: string;
  badgeClass: string;
}

export const WORKSHOP_KANBAN_COLUMNS: WorkshopKanbanColumnConfig[] = [
  {
    status: 'NEW',
    label: 'Nuevo',
    fullLabel: 'Nuevo',
    dotClass: 'bg-ink-2',
    badgeClass: 'border-rule-2 bg-paper-2 text-ink',
  },
  {
    status: 'IN_PROGRESS',
    label: 'En progreso',
    fullLabel: 'En progreso',
    dotClass: 'bg-cool',
    badgeClass: 'border-cool/35 bg-cool-soft text-cool',
  },
  {
    status: 'PENDING_APPROVAL',
    label: 'Pendiente confirmación',
    fullLabel: 'Pendiente confirmación',
    dotClass: 'bg-accent',
    badgeClass: 'border-accent/45 bg-accent-soft text-accent',
  },
  {
    status: 'READY_FOR_DELIVERY',
    label: 'Lista para entrega',
    fullLabel: 'Lista para entrega',
    dotClass: 'bg-ok',
    badgeClass: 'border-ok/35 bg-ok-soft text-ok',
  },
  {
    status: 'DELIVERED',
    label: 'Entregado',
    fullLabel: 'Entregado',
    dotClass: 'bg-muted',
    badgeClass: 'border-rule bg-paper-3 text-muted',
  },
];

export const WORKSHOP_ALL_STATUSES: WorkshopStatus[] = [
  'NEW',
  'IN_PROGRESS',
  'PENDING_APPROVAL',
  'READY_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
];
