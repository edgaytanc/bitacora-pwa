import { ArrowLeft, CheckCircle2, Clock } from 'lucide-react';
import type { LocalServiceLog } from '../../db/indexedDb';
import { LogBusinessStatusBadge, LogSyncStateBadge } from '../StatusBadges';
import { formatDurationBetween, formatShortTime } from './formatters';

interface LogDetailHeaderProps {
  log: LocalServiceLog;
  hasSignature: boolean;
  checkedCount: number;
  totalChecklist: number;
  checklistPct: number;
  photoCount: number;
  localPendingPhotoCount: number;
  onBack: () => void;
}

export function LogDetailHeader({
  log,
  hasSignature,
  checkedCount,
  totalChecklist,
  checklistPct,
  photoCount,
  localPendingPhotoCount,
  onBack,
}: LogDetailHeaderProps) {
  const durationLabel = formatDurationBetween(log.startedAt, log.finishedAt);
  const finishedTime = formatShortTime(log.finishedAt);

  return (
    <>
      {/* Navegación superior, folio y badges separados (negocio vs sincronización) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-1.5 text-sm font-medium text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Bitácoras</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-pill border border-cool/30 bg-cool-soft px-2.5 py-1 text-xs font-medium text-cool">
            {log.correlative ? (
              <>
                <span>Folio</span>
                <span className="measured">#{String(log.correlative).padStart(4, '0')}</span>
              </>
            ) : (
              <span>Pendiente de folio</span>
            )}
          </span>
          <LogBusinessStatusBadge logStatus={log.status} hasSignature={hasSignature} />
          <LogSyncStateBadge syncStatus={log.syncStatus} />
        </div>
      </div>

      {/* Franja de 4 métricas clave rebalanceada (sin duplicar Folio ni Inicio) */}
      <div className="panels grid-cols-2 sm:grid-cols-4">
        <div className="px-4 py-3">
          <p className="text-xs text-muted">Estado de firma</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
            {hasSignature ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ok" />
                <span className="truncate text-ink">
                  {log.signedByName || 'Firmada'}
                </span>
              </>
            ) : (
              <>
                <Clock className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="text-accent">Pendiente</span>
              </>
            )}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-xs text-muted">Duración / Cierre</p>
          <p className="mt-1 text-sm font-medium text-ink">
            {durationLabel ? (
              <>
                <span className="measured">{durationLabel}</span>
                {finishedTime && (
                  <span className="measured ml-1.5 text-xs font-normal text-muted">
                    · {finishedTime}
                  </span>
                )}
              </>
            ) : log.finishedAt ? (
              <span className="measured">{finishedTime || 'Finalizada'}</span>
            ) : (
              <span className="text-muted">En curso</span>
            )}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-xs text-muted">Checklist</p>
          <p className="measured mt-1 text-sm font-medium text-ink">
            {totalChecklist > 0 ? `${checkedCount}/${totalChecklist} (${checklistPct}%)` : '—'}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-xs text-muted">Evidencia</p>
          <p className="mt-1 text-sm font-medium text-ink">
            <span className="measured">{photoCount}</span>{' '}
            <span className="text-xs font-normal text-muted">
              {photoCount === 1 ? 'foto' : 'fotos'}
            </span>
            {localPendingPhotoCount > 0 && (
              <span className="measured ml-1.5 text-xs font-normal text-accent">
                ({localPendingPhotoCount} local)
              </span>
            )}
          </p>
        </div>
      </div>
    </>
  );
}
