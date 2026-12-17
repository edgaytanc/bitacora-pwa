import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, RefreshCw, WifiOff, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isAbortError } from '../../services/api';
import { fetchWorkshopSummary } from '../../services/workshopApi';
import type { WorkshopSummary } from '../../types/workshop';
import { formatQuetzales } from '../workshop/utils';

interface WorkshopSummaryWidgetProps {
  isAdmin: boolean;
  isOnline: boolean;
}

export function WorkshopSummaryWidget({ isAdmin, isOnline }: WorkshopSummaryWidgetProps) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [summary, setSummary] = useState<WorkshopSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(isOnline && userId));
  const [hasError, setHasError] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const lastUserIdRef = useRef<string | null>(userId);

  const loadSummary = useCallback(async () => {
    abortRef.current?.abort();
    abortRef.current = null;

    if (!userId || !isOnline) {
      setIsLoading(false);
      setHasError(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setHasError(false);

    try {
      const data = await fetchWorkshopSummary(controller.signal);
      if (controller.signal.aborted) return;
      setSummary(data);
      setHasError(false);
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setHasError(true);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsLoading(false);
      }
    }
  }, [isOnline, userId]);

  useEffect(() => {
    if (lastUserIdRef.current !== userId) {
      lastUserIdRef.current = userId;
      setSummary(null);
    }
    void loadSummary();

    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [loadSummary, userId]);

  const showSkeleton = isLoading && !summary;
  const deliveredMonthFormatted = summary
    ? formatQuetzales(summary.delivered_this_month_amount)
    : formatQuetzales(0);
  const activeTotalFormatted = summary
    ? formatQuetzales(summary.active_total_amount)
    : formatQuetzales(0);
  const activeBreakdownTitle = summary
    ? `${summary.new_count} nuevas · ${summary.in_progress_count} en proceso · ${summary.pending_approval_count} pendientes de aprobación · ${summary.ready_for_delivery_count} listas para entrega`
    : undefined;

  return (
    <section
      aria-label="Resumen de taller interno"
      className="surface-card overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-paper-3/60 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill border border-accent/30 bg-accent-soft text-accent">
            <Wrench className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="max-w-none text-sm font-medium tracking-normal text-ink">
                Taller Interno
              </h2>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 rounded border border-rule-2 bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-muted">
                  <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Sin conexión
                </span>
              )}
            </div>
            <p className="truncate text-xs text-muted">
              {isAdmin ? 'Resumen de órdenes activas' : 'Tus órdenes asignadas'}
            </p>
          </div>
        </div>

        <Link
          to="/workshop"
          className="btn-secondary min-h-[44px] shrink-0 px-3 py-1.5 text-xs sm:min-h-[34px]"
        >
          <span>Ir al Taller</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
        </Link>
      </div>

      {showSkeleton ? (
        <div
          aria-busy="true"
          aria-label="Cargando resumen de taller"
          className="grid grid-cols-2 gap-px bg-rule lg:grid-cols-4"
        >
          {[1, 2, 3, 4].map((slot) => (
            <div
              key={slot}
              className="min-w-0 animate-pulse bg-paper-2 p-3.5 motion-reduce:animate-none sm:px-4 sm:py-3.5"
            >
              <div className="h-4 w-24 max-w-full rounded bg-paper-3" />
              <div className="mt-2 h-7 w-16 rounded bg-paper-3 sm:h-8" />
              <div className="mt-2 h-3.5 w-32 max-w-full rounded bg-paper-3" />
            </div>
          ))}
        </div>
      ) : summary ? (
        <div className="grid grid-cols-2 gap-px bg-rule lg:grid-cols-4">
          <div className="min-w-0 bg-paper-2 p-3.5 sm:px-4 sm:py-3.5">
            <div className="flex items-center justify-between gap-1.5">
              <p className="truncate text-xs text-muted">Activas</p>
              {summary.urgent_active_count > 0 && (
                <span className="measured inline-flex shrink-0 items-center gap-1 rounded border border-bad/35 bg-bad-soft px-1.5 py-0.5 text-[11px] font-medium leading-none text-bad">
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {summary.urgent_active_count}{' '}
                  {summary.urgent_active_count === 1 ? 'urgente' : 'urgentes'}
                </span>
              )}
            </div>
            <p className="measured mt-1.5 text-xl font-medium text-ink sm:text-2xl">
              {summary.active_count}
            </p>
            <p className="mt-1 truncate text-xs text-muted" title={activeBreakdownTitle}>
              {summary.active_count === 0 ? (
                isAdmin ? (
                  'Sin órdenes abiertas'
                ) : (
                  'Sin órdenes asignadas'
                )
              ) : summary.new_count +
                  summary.in_progress_count +
                  summary.pending_approval_count ===
                0 ? (
                'Todas listas para entrega'
              ) : (
                <>
                  <span className="measured text-ink-2">{summary.new_count}</span> nuevas ·{' '}
                  <span className="measured text-cool">{summary.in_progress_count}</span> en
                  proc. ·{' '}
                  <span className="measured text-accent">{summary.pending_approval_count}</span>{' '}
                  pend.
                </>
              )}
            </p>
          </div>

          <div className="min-w-0 bg-paper-2 p-3.5 sm:px-4 sm:py-3.5">
            <p className="truncate text-xs text-muted">Listas para entrega</p>
            <p
              className={`measured mt-1.5 text-xl font-medium sm:text-2xl ${
                summary.ready_for_delivery_count > 0 ? 'text-ok' : 'text-ink'
              }`}
            >
              {summary.ready_for_delivery_count}
            </p>
            <p className="mt-1 truncate text-xs text-muted">
              {summary.ready_for_delivery_count > 0
                ? 'Pendientes de retiro'
                : 'Ninguna por entregar'}
            </p>
          </div>

          <div className="min-w-0 bg-paper-2 p-3.5 sm:px-4 sm:py-3.5">
            <p className="truncate text-xs text-muted">Entregadas (mes)</p>
            <p className="measured mt-1.5 text-xl font-medium text-ink sm:text-2xl">
              {summary.delivered_this_month_count}
            </p>
            <p className="mt-1 truncate text-xs text-muted">
              {summary.delivered_this_month_count > 0
                ? 'Completadas este mes'
                : 'Sin entregas este mes'}
            </p>
          </div>

          <div className="min-w-0 bg-paper-2 p-3.5 sm:px-4 sm:py-3.5">
            <p className="truncate text-xs text-muted">Facturación taller (mes)</p>
            <p
              className="measured mt-1.5 truncate text-xl font-medium text-ink sm:text-2xl"
              title={deliveredMonthFormatted}
            >
              {deliveredMonthFormatted}
            </p>
            <p
              className="mt-1 truncate text-xs text-muted"
              title={`En órdenes activas: ${activeTotalFormatted}`}
            >
              Activas:{' '}
              <span className="measured text-ink-2">{activeTotalFormatted}</span>
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-paper-2 px-4 py-3 text-xs text-muted">
          <p className="flex min-w-0 items-center gap-2">
            {!isOnline ? (
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            )}
            <span>
              {!isOnline
                ? 'Sin conexión — el resumen de taller se actualizará automáticamente al reconectar.'
                : 'No se pudo cargar el resumen de taller en este momento.'}
            </span>
          </p>
          {isOnline && hasError && (
            <button
              type="button"
              onClick={() => void loadSummary()}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-pill border border-rule-2 bg-paper-2 px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:min-h-[34px]"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Reintentar</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
