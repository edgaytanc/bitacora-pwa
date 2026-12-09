import type { LocalServiceAssignment, LocalServiceLog } from '../../db/indexedDb';
import type { ServiceType } from '../../types';

export type FilterTab = 'ALL' | 'PENDING' | 'UNSIGNED' | 'SYNCED' | 'SIGNED' | 'ERROR';
export type ViewMode = 'list' | 'timeline';
export type AssignmentUrgency = 'OVERDUE' | 'TODAY' | 'UPCOMING' | 'UNSCHEDULED';

export const SERVICE_TYPE_OPTIONS: ServiceType[] = [
  'PREVENTIVE',
  'CORRECTIVE',
  'INSTALLATION',
  'SURVEY',
];

export interface DashboardKpis {
  total: number;
  synced: number;
  signedOrClosed: number;
  unsigned: number;
  todayCount: number;
  monthCount: number;
  signedRate: number;
  syncRate: number | null;
  checklistCompletion: number;
}

export interface TechnicianSummary {
  id: string;
  name: string;
  isCurrentUser: boolean;
  roleLabel?: string;
  totalLogs: number;
  pendingLogs: number;
  signedLogs: number;
  lastActivityAt: string | null;
}

export interface TimelineGroup {
  dateKey: string;
  label: string;
  items: LocalServiceLog[];
}

export interface FilterOption {
  id: FilterTab;
  label: string;
  count: number;
}

export interface NextAssignmentSummary {
  assignment: LocalServiceAssignment;
  urgency: AssignmentUrgency;
  urgencyLabel: string;
  hasDraft: boolean;
}
