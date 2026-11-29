export type UserRole = 'ADMIN' | 'TECHNICIAN';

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

export interface User {
  id: string;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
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
}

export interface ExecutiveReportFilters {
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
}

export interface ExecutiveTechnicianRow {
  technician_id: string;
  username: string;
  technician_name: string;
  total_logs: number;
  closed_or_signed: number;
  open_or_pending: number;
  completion_rate: number;
  last_activity: string | null;
}

export interface ExecutiveClientRow {
  client_id: string;
  client_name: string;
  is_active: boolean;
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

export const DEFAULT_CHECKLIST_ITEMS: ChecklistItem[] = [
  { label: 'Limpieza física y verificación visual', checked: false },
  { label: 'Respaldo de información verificado', checked: false },
  { label: 'Pruebas de red y alimentación eléctrica', checked: false },
  { label: 'Actualizaciones de firmware / software', checked: false },
  { label: 'Pruebas funcionales con usuario final', checked: false },
];
