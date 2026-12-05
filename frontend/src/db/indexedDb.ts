import Dexie, { type EntityTable } from 'dexie';
import type {
  AssignmentStatus,
  ChecklistItem,
  Client,
  EquipmentInfo,
  LogStatus,
  PhotoTag,
  RemoteServiceAssignment,
  RemoteServicePhoto,
  ServiceType,
  SyncStatus,
} from '../types';

export interface LocalClient {
  id: string;
  organization: string;
  name: string;
  contactName: string;
  contactEmail: string;
  phone: string;
  address: string;
  isActive: boolean;
  updatedAt: string;
}

export interface LocalServiceLog {
  id: string;
  correlative?: number;
  clientId: string;
  clientName: string;
  technicianId?: string;
  technicianName?: string;
  assignmentId?: string | null;
  assignmentTitle?: string | null;
  serviceType: ServiceType;
  equipmentInfo: EquipmentInfo;
  checklist: ChecklistItem[];
  findings: string;
  workDone: string;
  status: LogStatus;
  startedAt: string;
  finishedAt: string | null;
  signedByName: string;
  signatureBlob?: Blob;
  signatureUrl?: string | null;
  signatureUploaded: boolean;
  remotePhotos?: RemoteServicePhoto[];
  syncStatus: SyncStatus;
  syncError?: string | null;
  updatedAt: string;
  syncedAt?: string | null;
}

export interface LocalServicePhoto {
  id: string;
  serviceLogId: string;
  blob: Blob;
  tag: PhotoTag;
  caption: string;
  uploaded: boolean;
  remoteUrl?: string | null;
  createdAt: string;
}

export interface LocalServiceAssignment {
  id: string;
  organization: string;
  clientId: string;
  clientName: string;
  clientAddress: string;
  clientContactName: string;
  clientPhone: string;
  technicianId: string;
  technicianName: string;
  createdById: string | null;
  createdByName: string;
  serviceType: ServiceType;
  title: string;
  summary: string;
  locationNotes: string;
  scheduledFor: string | null;
  equipmentInfo: EquipmentInfo;
  status: AssignmentStatus;
  latestServiceLogId: string | null;
  syncStatus: SyncStatus;
  pendingStatus?: AssignmentStatus | null;
  syncError?: string | null;
  createdAt: string;
  updatedAt: string;
}

class BitacoraDatabase extends Dexie {
  clients!: EntityTable<LocalClient, 'id'>;
  serviceLogs!: EntityTable<LocalServiceLog, 'id'>;
  servicePhotos!: EntityTable<LocalServicePhoto, 'id'>;
  serviceAssignments!: EntityTable<LocalServiceAssignment, 'id'>;

  constructor() {
    super('bitacora_pwa_db');
    this.version(1).stores({
      clients: 'id, name, updatedAt',
      serviceLogs: 'id, syncStatus, updatedAt, clientId, startedAt',
      servicePhotos: 'id, serviceLogId, tag, uploaded, createdAt',
    });
    this.version(2).stores({
      clients: 'id, name, updatedAt',
      serviceLogs: 'id, syncStatus, updatedAt, clientId, startedAt, assignmentId',
      servicePhotos: 'id, serviceLogId, tag, uploaded, createdAt',
      serviceAssignments:
        'id, status, syncStatus, technicianId, clientId, scheduledFor, updatedAt',
    });
  }
}

export const db = new BitacoraDatabase();

export function mapRemoteClientToLocal(
  client: Client,
  updatedAt = new Date().toISOString()
): LocalClient {
  return {
    id: client.id,
    organization: client.organization,
    name: client.name,
    contactName: client.contact_name,
    contactEmail: client.contact_email,
    phone: client.phone,
    address: client.address,
    isActive: client.is_active !== false,
    updatedAt,
  };
}

export async function upsertLocalClient(client: Client): Promise<LocalClient> {
  const local = mapRemoteClientToLocal(client);
  await db.clients.put(local);
  return local;
}

export function mapRemoteAssignmentToLocal(
  remote: RemoteServiceAssignment
): LocalServiceAssignment {
  return {
    id: remote.id,
    organization: remote.organization,
    clientId: remote.client,
    clientName: remote.client_name,
    clientAddress: remote.client_address || '',
    clientContactName: remote.client_contact_name || '',
    clientPhone: remote.client_phone || '',
    technicianId: remote.technician,
    technicianName: remote.technician_name,
    createdById: remote.created_by,
    createdByName: remote.created_by_name || '',
    serviceType: remote.service_type,
    title: remote.title,
    summary: remote.summary || '',
    locationNotes: remote.location_notes || '',
    scheduledFor: remote.scheduled_for,
    equipmentInfo: remote.equipment_info || {},
    status: remote.status,
    latestServiceLogId: remote.latest_service_log_id,
    syncStatus: 'SYNCED',
    pendingStatus: null,
    syncError: null,
    createdAt: remote.created_at,
    updatedAt: remote.updated_at || remote.created_at,
  };
}

export async function upsertLocalAssignment(
  assignment: RemoteServiceAssignment
): Promise<LocalServiceAssignment> {
  const local = mapRemoteAssignmentToLocal(assignment);
  await db.serviceAssignments.put(local);
  return local;
}

export async function clearOfflineData(): Promise<void> {
  await db.transaction(
    'rw',
    db.clients,
    db.serviceLogs,
    db.servicePhotos,
    db.serviceAssignments,
    async () => {
      await db.servicePhotos.clear();
      await db.serviceLogs.clear();
      await db.serviceAssignments.clear();
      await db.clients.clear();
    }
  );
}
