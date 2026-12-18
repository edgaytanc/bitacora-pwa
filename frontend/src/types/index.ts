import type { WorkshopStatus } from './workshop';

export type UserRole = 'ADMIN' | 'TECHNICIAN' | 'RECEPTION';

export interface Organization {
  id: string;
  name: string;
  tax_id: string;
  phone: string;
  email: string;
  address: string;
  logo: string | null;
  webhook_url: string;
  created_at: string;
}

export interface UpdateOrganizationPayload {
  name?: string;
  tax_id?: string;
  phone?: string;
  email?: string;
  address?: string;
  logo?: File | null;
  remove_logo?: boolean;
}

export interface User {
  id: string;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  is_superuser?: boolean;
  organization: Organization | null;
}

export interface LoginResponse {
  access: string;
  refresh: string;
  user: User;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Client {
  id: string;
  organization: string;
  name: string;
  contact_name: string;
  contact_email: string;
  phone: string;
  address: string;
  is_active: boolean;
  created_at: string;
}

export interface ClientPayload {
  name: string;
  contact_name: string;
  contact_email: string;
  phone: string;
  address: string;
  is_active?: boolean;
}

export interface OrganizationUser {
  id: string;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  date_joined?: string;
  last_login?: string | null;
}

export interface CreateUserPayload {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  password: string;
  role: UserRole;
  is_active?: boolean;
}

export interface UpdateUserPayload {
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: UserRole;
  is_active?: boolean;
}

export type AssignmentStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface RemoteServiceAssignment {
  id: string;
  organization: string;
  client: string;
  client_name: string;
  client_address: string;
  client_contact_name: string;
  client_phone: string;
  technician: string;
  technician_name: string;
  created_by: string | null;
  created_by_name: string;
  service_type: ServiceType;
  title: string;
  summary: string;
  location_notes: string;
  scheduled_for: string | null;
  equipment_info: EquipmentInfo;
  status: AssignmentStatus;
  service_log_ids: string[];
  latest_service_log_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceAssignmentPayload {
  client: string;
  technician: string;
  service_type: ServiceType;
  title: string;
  summary: string;
  location_notes: string;
  scheduled_for: string | null;
  equipment_info: EquipmentInfo;
  status?: AssignmentStatus;
}

export type ExecutiveReportChannel = 'ALL' | 'FIELD' | 'WORKSHOP';

export const EXECUTIVE_CHANNEL_LABELS: Record<ExecutiveReportChannel, string> = {
  ALL: 'Todos',
  FIELD: 'En sitio',
  WORKSHOP: 'Taller',
};

export interface ExecutiveReportFilters {
  channel?: ExecutiveReportChannel;
  date_from?: string;
  date_to?: string;
  technician?: string;
  client?: string;
  status?: LogStatus | '';
  service_type?: ServiceType | '';
}

export interface ExecutiveReportSummary {
  total_logs: number;
  closed_or_signed: number;
  open_or_pending: number;
  signed_count: number;
  closed_count: number;
  draft_count: number;
  synced_count: number;
  completion_rate: number;
  active_clients_count: number;
  clients_served_count: number;
  technicians_active_count: number;
  total_services: number;
  field_logs_count: number;
  workshop_orders_count: number;
  workshop_delivered_count: number;
  workshop_open_count?: number;
  workshop_urgent_count: number;
  workshop_total_amount: string;
  workshop_delivered_amount: string;
}

export interface ExecutiveTechnicianRow {
  technician_id: string;
  username: string;
  technician_name: string;
  total_count: number;
  field_count: number;
  workshop_count: number;
  workshop_delivered_count: number;
  total_logs: number;
  closed_or_signed: number;
  open_or_pending: number;
  completion_rate: number;
  last_service_at?: string | null;
  last_activity: string | null;
}

export interface ExecutiveClientRow {
  client_id: string;
  client_name: string;
  is_active: boolean;
  total_count: number;
  field_count: number;
  workshop_count: number;
  workshop_delivered_count?: number;
  workshop_amount: string;
  last_service_at: string | null;
  total_logs: number;
  closed_or_signed: number;
  open_or_pending: number;
  last_activity: string | null;
}

export interface ExecutiveServiceTypeRow {
  service_type: ServiceType;
  label: string;
  count: number;
  closed_or_signed: number;
  open_or_pending: number;
  percentage: number;
}

export interface ExecutiveStatusRow {
  status: LogStatus;
  label: string;
  count: number;
  percentage: number;
}

export interface ExecutiveWorkshopStatusRow {
  status: WorkshopStatus;
  label: string;
  count: number;
  amount?: string;
  percentage: number;
}

export interface ExecutiveReportResponse {
  organization: {
    id: string;
    name: string;
    tax_id: string;
  };
  generated_at: string;
  filters: Record<string, string | null>;
  summary: ExecutiveReportSummary;
  by_technician: ExecutiveTechnicianRow[];
  by_client: ExecutiveClientRow[];
  by_service_type: ExecutiveServiceTypeRow[];
  by_status: ExecutiveStatusRow[];
  by_workshop_status: ExecutiveWorkshopStatusRow[];
}

export type ServiceType = 'PREVENTIVE' | 'CORRECTIVE' | 'INSTALLATION' | 'SURVEY';

export type LogStatus = 'DRAFT' | 'SYNCED' | 'SIGNED' | 'CLOSED';

export type SyncStatus = 'PENDING' | 'SYNCING' | 'SYNCED' | 'ERROR';

export type PhotoTag = 'BEFORE' | 'AFTER' | 'EVIDENCE';

export interface EquipmentInfo {
  brand?: string;
  model?: string;
  serial?: string;
  asset_tag?: string;
  location?: string;
}

export interface ChecklistItem {
  label: string;
  checked: boolean;
  note?: string;
}

export interface RemoteServicePhoto {
  id: string;
  service_log: string;
  image: string;
  tag: PhotoTag;
  caption: string;
  created_at: string;
}

export interface RemoteServiceLog {
  id: string;
  correlative: number;
  organization: string;
  client: string;
  client_name: string;
  technician: string;
  technician_name: string;
  assignment?: string | null;
  assignment_title?: string | null;
  service_type: ServiceType;
  equipment_info: EquipmentInfo;
  checklist: ChecklistItem[];
  findings: string;
  work_done: string;
  status: LogStatus;
  started_at: string;
  finished_at: string | null;
  synced_at: string;
  signature_image: string | null;
  signed_by_name: string;
  photos: RemoteServicePhoto[];
}

export interface UpsertServiceLogPayload {
  id: string;
  client: string;
  assignment?: string | null;
  service_type: ServiceType;
  equipment_info: EquipmentInfo;
  checklist: ChecklistItem[];
  findings: string;
  work_done: string;
  status: LogStatus;
  started_at: string;
  finished_at: string | null;
  signed_by_name: string;
}

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  PREVENTIVE: 'Preventivo',
  CORRECTIVE: 'Correctivo',
  INSTALLATION: 'Instalación',
  SURVEY: 'Levantamiento',
};

export const PHOTO_TAG_LABELS: Record<PhotoTag, string> = {
  BEFORE: 'Antes',
  AFTER: 'Después',
  EVIDENCE: 'Evidencia',
};

export const LOG_STATUS_LABELS: Record<LogStatus, string> = {
  DRAFT: 'Borrador',
  SYNCED: 'Sincronizada',
  SIGNED: 'Firmada',
  CLOSED: 'Cerrada',
};

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En progreso',
  COMPLETED: 'Completada',
  CANCELLED: 'Cancelada',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador',
  TECHNICIAN: 'Técnico',
  RECEPTION: 'Recepción',
};

export const DEFAULT_CHECKLIST_ITEMS: ChecklistItem[] = [
  { label: 'Limpieza física y verificación visual', checked: false },
  { label: 'Respaldo de información verificado', checked: false },
  { label: 'Pruebas de red y alimentación eléctrica', checked: false },
  { label: 'Actualizaciones de firmware / software', checked: false },
  { label: 'Pruebas funcionales con usuario final', checked: false },
];
