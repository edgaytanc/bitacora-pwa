import type { ExecutiveReportFilters } from '../../types';

export type DatePresetId = 'today' | '7d' | 'this_month' | 'prev_month' | 'all';

export interface DatePresetOption {
  id: DatePresetId;
  label: string;
  dateFrom: string;
  dateTo: string;
}

export interface TechnicianOption {
  id: string;
  label: string;
}

export interface ClientOption {
  id: string;
  label: string;
}

export type TechnicianSortKey =
  | 'total_count'
  | 'field_count'
  | 'workshop_count'
  | 'open_or_pending'
  | 'last_activity';

export type ClientSortKey =
  | 'total_count'
  | 'field_count'
  | 'workshop_count'
  | 'workshop_amount'
  | 'last_activity';

export interface ReportFeedback {
  type: 'ok' | 'err';
  text: string;
}

export type ReportDataSource = 'server' | 'offline_cache';

export type ScopeFilterKey = keyof ExecutiveReportFilters | 'date_range';

export interface ScopeChip {
  key: ScopeFilterKey;
  label: string;
  value: string;
}
