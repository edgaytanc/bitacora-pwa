import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, FileEdit, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { deleteServiceLogDraft, type LocalServiceLogDraft } from '../../db/indexedDb';
import { ServiceTypeBadge } from '../../components/StatusBadges';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { formatShortDate } from './formatters';

interface DraftsBannerProps {
  drafts: LocalServiceLogDraft[];
  assignmentTitleById: Map<string, string>;
}

export function DraftsBanner({ drafts, assignmentTitleById }: DraftsBannerProps) {
  const [draftToDiscard, setDraftToDiscard] = useState<LocalServiceLogDraft | null>(null);
  const [discardingDraft, setDiscardingDraft] = useState(false);
  const discardDialogRef = useRef<HTMLDivElement | null>(null);
  const discardCancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogA11y({
    open: Boolean(draftToDiscard),
    containerRef: discardDialogRef,
    initialFocusRef: discardCancelBtnRef,
    escapeDisabled: discardingDraft,
    onEscape: () => setDraftToDiscard(null),
  });

  const getDraftTitle = (draft: LocalServiceLogDraft): string => {
    if (draft.selectedClient?.name) return draft.selectedClient.name;
    if (draft.assignmentId) {
      return assignmentTitleById.get(draft.assignmentId) || 'Asignación vinculada';
    }
    return 'Bitácora sin cliente seleccionado';
  };

  const getDraftSubtitle = (draft: LocalServiceLogDraft): string | null => {
    if (draft.selectedClient?.name && draft.assignmentId) {
      return assignmentTitleById.get(draft.assignmentId) || 'Asignación vinculada';
    }
    return null;
  };

  const handleConfirmDiscardDraft = async () => {
    if (!draftToDiscard || discardingDraft) return;
    setDiscardingDraft(true);
    try {
      await deleteServiceLogDraft(draftToDiscard.key);
      setDraftToDiscard(null);
    } finally {
      setDiscardingDraft(false);
    }
  };

  if (drafts.length === 0) {
    return null;
  }

  return (
    <>
      <section
        id="dashboard-drafts"
        aria-label="Borradores en progreso"
        className="surface-card overflow-hidden border-accent/40"
      >
        <div className="flex items-center justify-between gap-2 border-b border-rule bg-accent-soft/60 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <FileEdit className="h-4 w-4 shrink-0 text-accent" />
            <h2 className="max-w-none truncate text-sm font-medium tracking-normal text-ink">
              Borradores en progreso (<span className="measured">{drafts.length}</span>)
            </h2>
          </div>
          <span className="shrink-0 text-xs text-muted">Guardados en este dispositivo</span>
        </div>

        <div className="divide-y divide-rule">
          {drafts.map((draft) => {
            const title = getDraftTitle(draft);
            const subtitle = getDraftSubtitle(draft);
            const resumePath = draft.assignmentId
              ? `/new?assignment=${encodeURIComponent(draft.assignmentId)}`
              : '/new';
            const photosCount = Array.isArray(draft.photos) ? draft.photos.length : 0;

            return (
              <div
                key={draft.key}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="measured rounded border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                      Paso {draft.step} de 3
                    </span>
                    <ServiceTypeBadge type={draft.serviceType} />
                    <span className="inline-flex items-center gap-1 text-xs text-muted">
                      <Camera className="h-3.5 w-3.5 shrink-0" />
                      <span className="measured text-ink-2">{photosCount}</span> foto
                      {photosCount === 1 ? '' : 's'}
                    </span>
                  </div>

                  <p className="mt-1.5 truncate text-sm font-medium text-ink">{title}</p>
                  {subtitle && <p className="mt-0.5 truncate text-xs text-ink-2">{subtitle}</p>}

                  <p className="mt-1 text-xs text-muted">
                    Última edición:{' '}
                    <span className="measured text-ink-2">
                      {formatShortDate(draft.updatedAt)}
                    </span>
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    to={resumePath}
                    className="btn-primary min-h-[44px] px-3.5 py-2 text-xs sm:min-h-[36px]"
                  >
                    <FileEdit className="h-3.5 w-3.5" />
                    <span>Continuar</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDraftToDiscard(draft)}
                    className="btn-danger min-h-[44px] px-3 py-2 text-xs sm:min-h-[36px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Descartar</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {draftToDiscard &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="discard-draft-title"
            onClick={() => {
              if (!discardingDraft) setDraftToDiscard(null);
            }}
            className="fixed inset-0 z-modal flex items-center justify-center bg-scrim/50 p-4 backdrop-blur-[1px]"
          >
            <div
              ref={discardDialogRef}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-card border border-rule-2 bg-paper-2 p-5 text-ink focus:outline-none"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-bad/40 bg-bad-soft text-bad">
                    <Trash2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id="discard-draft-title"
                      className="max-w-none text-base font-medium text-ink"
                    >
                      ¿Descartar borrador local?
                    </h2>
                    <p className="truncate text-xs text-muted">{getDraftTitle(draftToDiscard)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={discardingDraft}
                  onClick={() => setDraftToDiscard(null)}
                  aria-label="Cancelar descarte de borrador"
                  className="flex h-11 w-11 items-center justify-center rounded-pill text-muted hover:bg-paper-3 hover:text-ink lg:h-9 lg:w-9"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-muted">
                Esta acción eliminará de forma permanente los datos capturados en este dispositivo
                (paso <span className="measured text-ink-2">{draftToDiscard.step}</span> de 3
                {Array.isArray(draftToDiscard.photos) && draftToDiscard.photos.length > 0 ? (
                  <>
                    {' '}
                    y{' '}
                    <span className="measured text-ink-2">{draftToDiscard.photos.length}</span>{' '}
                    foto{draftToDiscard.photos.length === 1 ? '' : 's'}
                  </>
                ) : null}
                ). No se puede deshacer.
              </p>

              <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-rule pt-4">
                <button
                  ref={discardCancelBtnRef}
                  type="button"
                  disabled={discardingDraft}
                  onClick={() => setDraftToDiscard(null)}
                  className="btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={discardingDraft}
                  onClick={() => void handleConfirmDiscardDraft()}
                  className="btn-danger"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{discardingDraft ? 'Descartando…' : 'Descartar borrador'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
