import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck2,
  Check,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import type { LocalServiceAssignment } from '../../db/indexedDb';
import type { AssignmentLoadState } from './useServiceLogWizard';
import type { WizardStep } from './types';

interface WizardHeaderProps {
  step: WizardStep;
  saving: boolean;
  isOnline: boolean;
  linkedAssignment: LocalServiceAssignment | null;
  assignmentLoadState: AssignmentLoadState;
  retryingAssignment: boolean;
  assignmentSyncError: string | null;
  isManualAssignment: boolean;
  draftRestoredAt: string | null;
  error: string | null;
  onBack: () => void;
  onGoToStep: (step: WizardStep) => void;
  onDiscardDraft: () => void;
  onUnlinkManualAssignment: () => void;
  onRetryAssignmentSync: () => void;
  onContinueWithoutAssignment: () => void;
}

const STEPS: { num: WizardStep; label: string; short: string }[] = [
  { num: 1, label: 'Cliente y Equipo', short: 'Cliente' },
  { num: 2, label: 'Servicio y Checklist', short: 'Servicio' },
  { num: 3, label: 'Evidencia y Firma', short: 'Evidencia' },
];

function formatDraftTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '--:--';
  }
}

export function WizardHeader({
  step,
  saving,
  isOnline,
  linkedAssignment,
  assignmentLoadState,
  retryingAssignment,
  assignmentSyncError,
  isManualAssignment,
  draftRestoredAt,
  error,
  onBack,
  onGoToStep,
  onDiscardDraft,
  onUnlinkManualAssignment,
  onRetryAssignmentSync,
  onContinueWithoutAssignment,
}: WizardHeaderProps) {
  return (
    <div className="space-y-4">
      <h1 className="sr-only">Nueva Bitácora de Servicio</h1>
      {/* Cabecera superior */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill border border-transparent px-3 py-2 text-sm font-medium text-ink-2 transition-colors duration-micro hover:border-rule hover:bg-paper-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[36px] sm:px-2.5 sm:py-1.5"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{linkedAssignment ? 'Volver a asignaciones' : 'Volver al tablero'}</span>
        </button>

        <span className="inline-flex items-center gap-1 rounded-pill border border-rule bg-paper-2 px-2.5 py-1 text-xs font-medium text-ink-2">
          <span>Paso</span>
          <span className="measured text-ink">{step}</span>
          <span>de</span>
          <span className="measured text-ink">3</span>
        </span>
      </div>

      {/* Estado de carga o error para deep-link ?assignment=<id> (A-04) */}
      {assignmentLoadState === 'loading' && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-card border border-cool/40 bg-cool-soft px-4 py-3 text-xs font-medium text-cool"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" />
          <span>Cargando asignación…</span>
        </div>
      )}

      {assignmentLoadState === 'not_found' && (
        <div
          role="alert"
          className="space-y-2.5 rounded-card border border-bad/40 bg-bad-soft px-4 py-3 text-xs text-bad"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">No encontrada en caché local</p>
              <p className="mt-0.5 text-ink-2">
                {assignmentSyncError ||
                  'Esta asignación no está disponible en este dispositivo. Sincroniza para descargarla o continúa capturando una bitácora libre.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!isOnline || retryingAssignment}
              onClick={onRetryAssignmentSync}
              className="btn-primary min-h-[44px] px-3 py-2 text-xs sm:min-h-[36px] sm:py-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  retryingAssignment ? 'animate-spin motion-reduce:animate-none' : ''
                }`}
              />
              <span>
                {retryingAssignment ? 'Sincronizando…' : 'Sincronizar y reintentar'}
              </span>
            </button>
            <button
              type="button"
              onClick={onContinueWithoutAssignment}
              className="btn-secondary min-h-[44px] px-3 py-2 text-xs sm:min-h-[36px] sm:py-1.5"
            >
              Continuar sin asignación
            </button>
          </div>
        </div>
      )}

      {/* Banner no intrusivo de borrador recuperado */}
      {draftRestoredAt && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-cool/40 bg-cool-soft px-4 py-2.5 text-xs text-cool"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Se recuperó tu borrador de las{' '}
              <span className="measured">{formatDraftTime(draftRestoredAt)}</span>
            </span>
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={onDiscardDraft}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-pill border border-cool/40 bg-paper-2 px-3 py-2 text-xs font-medium text-ink transition-colors duration-micro hover:bg-paper-3 disabled:opacity-50 sm:min-h-[32px] sm:py-1"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Descartar borrador</span>
          </button>
        </div>
      )}

      {/* Resumen compacto de asignación vinculada */}
      {linkedAssignment && (
        <div className="flex items-start justify-between gap-3 rounded-card border border-accent/40 bg-accent-soft px-4 py-3 text-xs">
          <div className="min-w-0 space-y-1">
            <p className="flex items-center gap-1.5 font-medium text-ink">
              <CalendarCheck2 className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="truncate">
                Atendiendo asignación: {linkedAssignment.title}
              </span>
            </p>
            {linkedAssignment.summary && (
              <p className="text-ink-2">{linkedAssignment.summary}</p>
            )}
            {(linkedAssignment.locationNotes || linkedAssignment.clientAddress) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                {linkedAssignment.locationNotes && (
                  <span>{linkedAssignment.locationNotes}</span>
                )}
                {linkedAssignment.clientAddress && (
                  <span>{linkedAssignment.clientAddress}</span>
                )}
              </div>
            )}
          </div>
          {isManualAssignment && (
            <button
              type="button"
              disabled={saving}
              onClick={onUnlinkManualAssignment}
              title="Desvincular asignación"
              aria-label="Desvincular asignación"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-2 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink disabled:opacity-50 sm:h-8 sm:w-8"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Stepper visual clicable */}
      <div className="space-y-2">
        <div className="panels grid-cols-3">
          {STEPS.map((item) => {
            const isCurrent = step === item.num;
            const isDone = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                disabled={saving}
                onClick={() => onGoToStep(item.num)}
                aria-current={isCurrent ? 'step' : undefined}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-xs font-medium transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[40px] ${
                  isCurrent
                    ? 'bg-accent text-accent-ink'
                    : isDone
                      ? 'bg-ok-soft text-ok'
                      : 'bg-paper-2 text-muted hover:bg-paper-3 hover:text-ink'
                }`}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <span className="measured text-[11px]">{item.num}</span>
                )}
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">{item.short}</span>
              </button>
            );
          })}
        </div>
        <div className="h-1 w-full overflow-hidden rounded-pill bg-paper-3">
          <div
            className="h-full bg-accent transition-[width] duration-short ease-out"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>
      </div>

      {/* Error global de guardado (ej. cuota de almacenamiento) */}
      {error && (
        <div
          role="alert"
          className="rounded-card border border-bad bg-bad-soft px-4 py-3 text-xs font-medium text-bad"
        >
          {error}
        </div>
      )}
    </div>
  );
}
