import type { ChecklistItem } from '../../types';

export type WizardStep = 1 | 2 | 3;

export type ValidationField = 'client' | 'findings' | 'signedByName';

export type FieldErrors = Partial<Record<ValidationField, string>>;

export interface WizardChecklistItem extends ChecklistItem {
  id: string;
  isDefault?: boolean;
}

export const FINDINGS_MAX_LENGTH = 2000;
export const WORK_DONE_MAX_LENGTH = 2000;
