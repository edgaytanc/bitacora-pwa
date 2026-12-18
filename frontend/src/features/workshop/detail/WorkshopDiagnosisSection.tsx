import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Stethoscope,
} from 'lucide-react';
import type { WorkshopOrderDetail } from '../../../types/workshop';

interface WorkshopDiagnosisSectionProps {
  order: WorkshopOrderDetail;
  canEdit: boolean;
  isOnline: boolean;
  isSaving: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onSaveDiagnosis: (payload: {
    technical_diagnosis: string;
    resolution_notes: string;
  }) => Promise<boolean>;
}

export function WorkshopDiagnosisSection({
  order,
  canEdit,
  isOnline,
  isSaving,
  onDirtyChange,
  onSaveDiagnosis,
}: WorkshopDiagnosisSectionProps) {
  const [technicalDiagnosis, setTechnicalDiagnosis] = useState(
    order.technical_diagnosis || ''
  );
  const [resolutionNotes, setResolutionNotes] = useState(
    order.resolution_notes || ''
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setTechnicalDiagnosis(order.technical_diagnosis || '');
    setResolutionNotes(order.resolution_notes || '');
    setFormError(null);
    setDiscardConfirmOpen(false);
  }, [order.id, order.technical_diagnosis, order.resolution_notes]);

  const isDirty = useMemo(() => {
    return (
      technicalDiagnosis.trim() !== (order.technical_diagnosis || '').trim() ||
      resolutionNotes.trim() !== (order.resolution_notes || '').trim()
    );
  }, [
    technicalDiagnosis,
    resolutionNotes,
    order.technical_diagnosis,
    order.resolution_notes,
  ]);

  useEffect(() => {
    onDirtyChange?.(canEdit && isDirty);
  }, [canEdit, isDirty, onDirtyChange]);

  useEffect(() => {
    if (!isDirty && discardConfirmOpen) {
      setDiscardConfirmOpen(false);
    }
  }, [isDirty, discardConfirmOpen]);

  useEffect(() => {
    if (!discardConfirmOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      keepEditingBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [discardConfirmOpen]);

  const handleConfirmReset = () => {
    setTechnicalDiagnosis(order.technical_diagnosis || '');
    setResolutionNotes(order.resolution_notes || '');
    setFormError(null);
    setDiscardConfirmOpen(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || isSaving) return;
    setFormError(null);

    if (!isOnline) {
      setFormError(
        'Sin conexión a internet. Conéctate para guardar el diagnóstico y la resolución técnica.'
      );
      return;
    }

    await onSaveDiagnosis({
      technical_diagnosis: technicalDiagnosis.trim(),
      resolution_notes: resolutionNotes.trim(),
    });
  };

  const hasSavedContent = Boolean(
    (order.technical_diagnosis || '').trim() || (order.resolution_notes || '').trim()
  );

  return (
    <section className="space-y-4 border-t border-rule pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
            <Stethoscope className="h-4 w-4 shrink-0 text-cool" />
            <span>Diagnóstico y Resolución del Técnico</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Documenta los hallazgos técnicos y la solución aplicada. Si tienen contenido, se incluirán automáticamente en la boleta PDF.
          </p>
        </div>

        {canEdit ? (
          isDirty ? (
            <span className="inline-flex items-center rounded border border-accent/40 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
              Cambios sin guardar
            </span>
          ) : hasSavedContent ? (
            <span className="inline-flex items-center gap-1 rounded border border-ok/35 bg-ok-soft px-2 py-0.5 text-[11px] font-medium text-ok">
              <CheckCircle2 className="h-3 w-3" />
              <span>Guardado</span>
            </span>
          ) : null
        ) : (
          <span className="inline-flex items-center gap-1 rounded border border-rule bg-paper-3 px-2 py-0.5 text-[11px] font-medium text-muted">
            <Lock className="h-3 w-3" />
            <span>
              {order.status === 'DELIVERED' ? 'Solo lectura (entregada)' : 'Solo lectura'}
            </span>
          </span>
        )}
      </div>

      {canEdit ? (
        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="workshop-technical-diagnosis"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted"
              >
                <Stethoscope className="h-3.5 w-3.5 text-cool" />
                <span>Diagnóstico técnico / Hallazgos</span>
              </label>
              <textarea
                id="workshop-technical-diagnosis"
                rows={4}
                value={technicalDiagnosis}
                onChange={(e) => setTechnicalDiagnosis(e.target.value)}
                disabled={isSaving}
                placeholder="Describe qué se encontró en la revisión, pruebas realizadas, fallas detectadas o componentes dañados…"
                className="field-input resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="workshop-resolution-notes"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-ok" />
                <span>Trabajo realizado / Solución aplicada</span>
              </label>
              <textarea
                id="workshop-resolution-notes"
                rows={4}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                disabled={isSaving}
                placeholder="Detalla la reparación efectuada, repuestos instalados, limpieza, pruebas finales o recomendaciones…"
                className="field-input resize-y"
              />
            </div>
          </div>

          {isDirty && discardConfirmOpen && (
            <div
              role="alert"
              className="flex flex-col gap-2.5 rounded-card border border-accent/45 bg-accent-soft px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2 font-medium text-ink">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>¿Descartar los cambios no guardados del diagnóstico y resolución?</span>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  ref={keepEditingBtnRef}
                  type="button"
                  onClick={() => setDiscardConfirmOpen(false)}
                  disabled={isSaving}
                  className="btn-secondary min-h-[44px] px-3 py-1 text-xs lg:min-h-[32px]"
                >
                  Seguir editando
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  disabled={isSaving}
                  className="btn-danger min-h-[44px] px-3 py-1 text-xs lg:min-h-[32px]"
                >
                  Sí, descartar
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {isDirty && !discardConfirmOpen && (
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(true)}
                disabled={isSaving}
                className="btn-secondary text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Descartar</span>
              </button>
            )}

            <button
              type="submit"
              disabled={!isDirty || isSaving || !isOnline}
              className="btn-primary text-xs"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                  <span>Guardando…</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>Guardar diagnóstico</span>
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-card border border-rule bg-paper-3 p-3.5">
            <p className="flex items-center gap-1.5 font-medium text-muted">
              <Stethoscope className="h-3.5 w-3.5 text-cool" />
              <span>Diagnóstico técnico / Hallazgos</span>
            </p>
            {order.technical_diagnosis?.trim() ? (
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {order.technical_diagnosis}
              </p>
            ) : (
              <p className="mt-1.5 italic text-muted">
                Sin diagnóstico técnico registrado.
              </p>
            )}
          </div>

          <div className="rounded-card border border-rule bg-paper-3 p-3.5">
            <p className="flex items-center gap-1.5 font-medium text-muted">
              <ClipboardCheck className="h-3.5 w-3.5 text-ok" />
              <span>Trabajo realizado / Solución aplicada</span>
            </p>
            {order.resolution_notes?.trim() ? (
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {order.resolution_notes}
              </p>
            ) : (
              <p className="mt-1.5 italic text-muted">
                Sin resolución técnica registrada.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
