import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Save, X } from 'lucide-react';
import {
  FINDINGS_MAX_LENGTH,
  WORK_DONE_MAX_LENGTH,
} from '../../features/service-log-wizard/types';

interface LogEditPanelProps {
  findings: string;
  workDone: string;
  isDirty: boolean;
  isSaving: boolean;
  findingsError: string | null;
  pendingDiscardTarget: 'close' | 'switch-to-sign' | null;
  onFindingsChange: (value: string) => void;
  onWorkDoneChange: (value: string) => void;
  onRequestCancel: () => void;
  onConfirmDiscard: () => void;
  onKeepEditing: () => void;
  onSave: () => void;
}

export function LogEditPanel({
  findings,
  workDone,
  isDirty,
  isSaving,
  findingsError,
  pendingDiscardTarget,
  onFindingsChange,
  onWorkDoneChange,
  onRequestCancel,
  onConfirmDiscard,
  onKeepEditing,
  onSave,
}: LogEditPanelProps) {
  const findingsRef = useRef<HTMLTextAreaElement | null>(null);
  const [localConfirmDiscard, setLocalConfirmDiscard] = useState(false);

  const showDiscardConfirm = localConfirmDiscard || pendingDiscardTarget !== null;

  useEffect(() => {
    if (findingsError) {
      findingsRef.current?.focus();
    }
  }, [findingsError]);

  useEffect(() => {
    if (!isDirty) {
      setLocalConfirmDiscard(false);
    }
  }, [isDirty]);

  const handleCancelClick = () => {
    if (isSaving) return;
    if (isDirty) {
      setLocalConfirmDiscard(true);
      return;
    }
    onRequestCancel();
  };

  return (
    <section
      aria-label="Editar diagnóstico y trabajo realizado"
      className="surface-card space-y-4 border-accent/40 p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="max-w-none text-sm font-medium text-ink">
          Editar diagnóstico y trabajo realizado
        </h2>
        <button
          type="button"
          onClick={handleCancelClick}
          disabled={isSaving}
          aria-label="Cerrar edición"
          className="-mr-1.5 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px] sm:min-w-[36px]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {showDiscardConfirm && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-pill border border-accent/50 bg-accent-soft px-3.5 py-2.5 text-xs text-accent"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="font-medium">
              {pendingDiscardTarget === 'switch-to-sign'
                ? 'Tienes cambios sin guardar en la edición. ¿Descartarlos para abrir el panel de firma?'
                : 'Tienes cambios sin guardar. ¿Seguro que deseas descartar la edición?'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLocalConfirmDiscard(false);
                onKeepEditing();
              }}
              className="btn-secondary min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[34px]"
            >
              Seguir editando
            </button>
            <button
              type="button"
              onClick={() => {
                setLocalConfirmDiscard(false);
                onConfirmDiscard();
              }}
              className="btn-danger min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[34px]"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="edit-findings"
              className="block text-xs font-medium text-ink-2"
            >
              Diagnóstico / Hallazgos *
            </label>
            <span
              className={`measured text-[11px] ${
                findings.length >= FINDINGS_MAX_LENGTH * 0.9
                  ? 'font-medium text-accent'
                  : 'text-muted'
              }`}
            >
              {findings.length}/{FINDINGS_MAX_LENGTH}
            </span>
          </div>
          <textarea
            ref={findingsRef}
            id="edit-findings"
            rows={3}
            maxLength={FINDINGS_MAX_LENGTH}
            value={findings}
            disabled={isSaving}
            onChange={(e) => onFindingsChange(e.target.value)}
            aria-invalid={Boolean(findingsError)}
            aria-describedby={findingsError ? 'edit-findings-error' : undefined}
            className={`field-input resize-y ${
              findingsError ? 'border-bad focus-visible:border-bad' : ''
            }`}
          />
          {findingsError && (
            <p
              id="edit-findings-error"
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
              htmlFor="edit-work-done"
              className="block text-xs font-medium text-ink-2"
            >
              Trabajo realizado
            </label>
            <span
              className={`measured text-[11px] ${
                workDone.length >= WORK_DONE_MAX_LENGTH * 0.9
                  ? 'font-medium text-accent'
                  : 'text-muted'
              }`}
            >
              {workDone.length}/{WORK_DONE_MAX_LENGTH}
            </span>
          </div>
          <textarea
            id="edit-work-done"
            rows={3}
            maxLength={WORK_DONE_MAX_LENGTH}
            value={workDone}
            disabled={isSaving}
            onChange={(e) => onWorkDoneChange(e.target.value)}
            className="field-input resize-y"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={handleCancelClick}
          disabled={isSaving}
          className="btn-secondary whitespace-nowrap"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          className="btn-primary whitespace-nowrap"
        >
          {isSaving ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          <span>Guardar cambios</span>
        </button>
      </div>
    </section>
  );
}
