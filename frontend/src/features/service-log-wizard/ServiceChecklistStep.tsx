import type { RefObject } from 'react';
import {
  Check,
  ClipboardList,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { SERVICE_TYPE_LABELS, type ServiceType } from '../../types';
import {
  FINDINGS_MAX_LENGTH,
  WORK_DONE_MAX_LENGTH,
  type WizardChecklistItem,
} from './types';

const SERVICE_TYPE_META: {
  type: ServiceType;
  desc: string;
  icon: typeof Wrench;
}[] = [
  { type: 'CORRECTIVE', desc: 'Falla o reparación', icon: Wrench },
  { type: 'PREVENTIVE', desc: 'Mantenimiento rutinario', icon: ShieldCheck },
  { type: 'INSTALLATION', desc: 'Despliegue / alta', icon: Settings },
  { type: 'SURVEY', desc: 'Inspección / diagnóstico', icon: ClipboardList },
];

interface ServiceChecklistStepProps {
  serviceType: ServiceType;
  onServiceTypeChange: (value: ServiceType) => void;
  checklist: WizardChecklistItem[];
  checkedCount: number;
  checklistProgress: number;
  customChecklistText: string;
  onCustomChecklistTextChange: (value: string) => void;
  onToggleChecklistItem: (id: string) => void;
  onToggleAllChecklist: () => void;
  onAddCustomChecklistItem: () => void;
  onRemoveChecklistItem: (id: string) => void;
  findings: string;
  onFindingsChange: (value: string) => void;
  findingsError?: string;
  findingsRef: RefObject<HTMLTextAreaElement>;
  workDone: string;
  onWorkDoneChange: (value: string) => void;
}

export function ServiceChecklistStep({
  serviceType,
  onServiceTypeChange,
  checklist,
  checkedCount,
  checklistProgress,
  customChecklistText,
  onCustomChecklistTextChange,
  onToggleChecklistItem,
  onToggleAllChecklist,
  onAddCustomChecklistItem,
  onRemoveChecklistItem,
  findings,
  onFindingsChange,
  findingsError,
  findingsRef,
  workDone,
  onWorkDoneChange,
}: ServiceChecklistStepProps) {
  const findingsNearLimit = findings.length >= FINDINGS_MAX_LENGTH * 0.9;
  const workDoneNearLimit = workDone.length >= WORK_DONE_MAX_LENGTH * 0.9;

  return (
    <section className="surface-card space-y-6 p-4 sm:p-6">
      {/* Tipo de servicio */}
      <div className="space-y-3">
        <h2 className="flex max-w-none items-center gap-2 text-base font-medium text-ink">
          <Wrench className="h-4 w-4 text-accent" />
          Tipo de servicio
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {SERVICE_TYPE_META.map(({ type, desc, icon: Icon }) => {
            const active = serviceType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => onServiceTypeChange(type)}
                aria-pressed={active}
                className={`flex min-h-[48px] flex-col items-start rounded-pill p-3.5 text-left ring-1 transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  active
                    ? 'bg-accent text-accent-ink ring-accent'
                    : 'bg-paper-3 text-ink ring-rule hover:bg-paper-2 hover:ring-rule-2'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? 'text-accent-ink' : 'text-accent'}`}
                />
                <span className="mt-2 text-xs font-medium">{SERVICE_TYPE_LABELS[type]}</span>
                <span
                  className={`mt-0.5 text-[11px] ${
                    active ? 'text-accent-ink' : 'text-muted'
                  }`}
                >
                  {desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Checklist interactivo con IDs estables (B-02) y targets >= 44px (A-01) */}
      <div className="space-y-3 border-t border-rule pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="max-w-none text-base font-medium text-ink">
              Checklist de inspección
            </h2>
            <p className="text-xs text-muted">
              <span className="measured text-ink">{checkedCount}</span> de{' '}
              <span className="measured text-ink">{checklist.length}</span> puntos verificados (
              <span className="measured text-ink">{checklistProgress}%</span>)
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleAllChecklist}
            className="min-h-[44px] whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-3 py-2 text-xs font-medium text-ink transition-colors duration-micro hover:border-muted hover:bg-paper-3 sm:min-h-[34px] sm:py-1.5"
          >
            {checkedCount === checklist.length && checklist.length > 0
              ? 'Desmarcar todo'
              : 'Marcar todo'}
          </button>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-pill bg-paper-3">
          <div
            className="h-full bg-ok transition-[width] duration-short ease-out"
            style={{ width: `${checklistProgress}%` }}
          />
        </div>

        <div className="space-y-2">
          {checklist.map((item) => (
            <div
              key={item.id}
              className={`flex items-center gap-2 rounded-pill border transition-colors duration-micro ${
                item.checked
                  ? 'border-ok bg-ok-soft'
                  : 'border-rule bg-paper-2 hover:bg-paper-3'
              }`}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={item.checked}
                onClick={() => onToggleChecklistItem(item.id)}
                className="flex min-h-[48px] flex-1 items-center gap-3 px-3.5 py-3 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors duration-micro ${
                    item.checked
                      ? 'border-ok bg-ok text-ok-ink'
                      : 'border-rule-2 bg-paper-3'
                  }`}
                >
                  {item.checked && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className={item.checked ? 'text-ink' : 'text-ink-2'}>
                  {item.label}
                </span>
              </button>

              {!item.isDefault && (
                <button
                  type="button"
                  onClick={() => onRemoveChecklistItem(item.id)}
                  aria-label={`Eliminar punto: ${item.label}`}
                  className="mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-bad-soft hover:text-bad sm:h-9 sm:w-9"
                >
                  <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-1">
          <input
            type="text"
            value={customChecklistText}
            onChange={(e) => onCustomChecklistTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onAddCustomChecklistItem();
              }
            }}
            maxLength={160}
            aria-label="Nuevo punto personalizado para el checklist"
            placeholder="Agregar punto personalizado al checklist…"
            className="field-input flex-1 sm:py-2 sm:text-xs"
          />
          <button
            type="button"
            onClick={onAddCustomChecklistItem}
            disabled={!customChecklistText.trim()}
            className="btn-secondary shrink-0 px-3 sm:py-2 sm:text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar
          </button>
        </div>
      </div>

      {/* Hallazgos y trabajo realizado con maxLength y contador sutil (M-05) */}
      <div className="space-y-4 border-t border-rule pt-5">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="log-findings"
              className="block text-xs font-medium text-ink-2"
            >
              Diagnóstico / Hallazgos <span className="text-bad">*</span>
            </label>
            <span
              className={`measured text-[11px] ${
                findingsNearLimit ? 'font-medium text-accent' : 'text-muted'
              }`}
            >
              {findings.length}/{FINDINGS_MAX_LENGTH}
            </span>
          </div>
          <textarea
            ref={findingsRef}
            id="log-findings"
            rows={3}
            maxLength={FINDINGS_MAX_LENGTH}
            value={findings}
            onChange={(e) => onFindingsChange(e.target.value)}
            placeholder="Describe el problema encontrado o el estado inicial del equipo…"
            required
            aria-invalid={Boolean(findingsError)}
            aria-describedby={findingsError ? 'findings-error' : undefined}
            className={`field-input resize-y ${
              findingsError ? 'border-bad focus-visible:border-bad' : ''
            }`}
          />
          {findingsError && (
            <p
              id="findings-error"
              role="alert"
              className="mt-1.5 text-xs font-medium text-bad"
            >
              {findingsError}
            </p>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="log-work-done"
              className="block text-xs font-medium text-ink-2"
            >
              Trabajo realizado
            </label>
            <span
              className={`measured text-[11px] ${
                workDoneNearLimit ? 'font-medium text-accent' : 'text-muted'
              }`}
            >
              {workDone.length}/{WORK_DONE_MAX_LENGTH}
            </span>
          </div>
          <textarea
            id="log-work-done"
            rows={3}
            maxLength={WORK_DONE_MAX_LENGTH}
            value={workDone}
            onChange={(e) => onWorkDoneChange(e.target.value)}
            placeholder="Acciones ejecutadas, refacciones aplicadas, recomendaciones…"
            className="field-input resize-y"
          />
        </div>
      </div>
    </section>
  );
}
