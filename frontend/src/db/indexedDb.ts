import Dexie, { type EntityTable } from 'dexie';
import type {
  ChecklistItem,
  Client,
  EquipmentInfo,
  LogStatus,
  PhotoTag,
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

class BitacoraDatabase extends Dexie {
  clients!: EntityTable<LocalClient, 'id'>;
  serviceLogs!: EntityTable<LocalServiceLog, 'id'>;
  servicePhotos!: EntityTable<LocalServicePhoto, 'id'>;

  constructor() {
    super('bitacora_pwa_db');
    this.version(1).stores({
      clients: 'id, name, updatedAt',
      serviceLogs: 'id, syncStatus, updatedAt, clientId, startedAt',
      servicePhotos: 'id, serviceLogId, tag, uploaded, createdAt',
    });
  }
}

export const db = new BitacoraDatabase();

export function mapRemoteClientToLocal(client: Client, updatedAt = new Date().toISOString()): LocalClient {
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

export async function clearOfflineData(): Promise<void> {
  await db.transaction('rw', db.clients, db.serviceLogs, db.servicePhotos, async () => {
    await db.servicePhotos.clear();
    await db.serviceLogs.clear();
    await db.clients.clear();
  });
}
