import { Download, FileSpreadsheet, Info, Loader2, RefreshCw } from 'lucide-react';
import type { ExecutiveReportChannel } from '../../types';

interface ReportsHeaderProps {
  organizationName: string;
  channel: ExecutiveReportChannel;
  isOnline: boolean;
  loading: boolean;
  exporting: 'pdf' | 'csv' | null;
  isDateRangeInvalid: boolean;
  totalServices: number;
  onRefresh: () => void;
  onExport: (format: 'pdf' | 'csv') => void;
}

export function ReportsHeader({
  organizationName,
  channel,
  isOnline,
  loading,
  exporting,
  isDateRangeInvalid,
  totalServices,
  onRefresh,
  onExport,
}: ReportsHeaderProps) {
  const hasNoResults = totalServices === 0;
  const showPdfLimitHint = totalServices > 200;

  const refreshDisabled = !isOnline || loading || isDateRangeInvalid;
  const refreshTitle = !isOnline
    ? 'Requiere conexión a internet para actualizar desde el servidor.'
    : isDateRangeInvalid
      ? "Corrige el rango de fechas ('Desde' no puede ser posterior a 'Hasta')."
      : undefined;

  const exportDisabled = !isOnline || exporting !== null || isDateRangeInvalid || hasNoResults;
  const exportDisabledTitle = !isOnline
    ? 'Requiere conexión a internet para exportar el reporte.'
    : isDateRangeInvalid
      ? "Corrige el rango de fechas ('Desde' no puede ser posterior a 'Hasta') antes de exportar."
      : hasNoResults
        ? 'No hay registros para exportar con los filtros actuales.'
        : undefined;

  const scopeDescription =
    channel === 'FIELD'
      ? 'Servicio en Sitio (Bitácoras)'
      : channel === 'WORKSHOP'
        ? 'Taller Interno'
        : 'Servicio en Sitio y Taller Interno';

  return (
    <header className="space-y-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="max-w-none text-2xl font-medium tracking-[-0.03em] text-ink">
              Reportes Ejecutivos
            </h1>
            <span className="inline-flex items-center rounded-pill border border-rule bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent lg:hidden">
              Admin
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Indicadores consolidados de{' '}
            <span className="font-medium text-ink-2">{scopeDescription}</span> de{' '}
            <span className="text-ink-2">{organizationName}</span>.
          </p>
        </div>

        {/* Móvil (< sm): PDF prominente a ancho completo arriba y CSV + Actualizar en par; sm+: fila horizontal */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => onExport('pdf')}
            disabled={exportDisabled}
            title={exportDisabledTitle}
            className="btn-primary col-span-2 min-h-[44px] w-full whitespace-nowrap sm:order-3 sm:col-span-1 sm:min-h-[40px] sm:w-auto"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Descargar PDF</span>
          </button>

          <button
            type="button"
            onClick={() => onExport('csv')}
            disabled={exportDisabled}
            title={exportDisabledTitle}
            className="btn-secondary min-h-[44px] w-full whitespace-nowrap sm:order-2 sm:min-h-[40px] sm:w-auto"
          >
            {exporting === 'csv' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 text-ok" />
            )}
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshDisabled}
            title={refreshTitle}
            className="btn-secondary min-h-[44px] w-full whitespace-nowrap sm:order-1 sm:min-h-[40px] sm:w-auto"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {!isOnline && (
        <p className="text-xs text-muted sm:text-right">
          La exportación en PDF y CSV requiere conexión a internet.
        </p>
      )}

      {showPdfLimitHint && (
        <p className="flex items-start gap-1.5 text-xs text-muted sm:justify-end">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cool" />
          <span>
            El PDF incluye resumen completo y detalle de hasta 200 registros; usa CSV para el
            listado íntegro.
          </span>
        </p>
      )}
    </header>
  );
}
