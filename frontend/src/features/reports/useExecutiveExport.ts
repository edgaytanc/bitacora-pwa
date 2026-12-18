import { useCallback, useEffect, useRef, useState } from 'react';
import {
  downloadExecutiveReport,
  extractBlobApiError,
  isAbortError,
} from '../../services/api';
import type { ExecutiveReportFilters } from '../../types';
import { toLocalDateKey } from '../../utils/dateLocal';
import type { ReportFeedback } from './types';

interface UseExecutiveExportParams {
  isOnline: boolean;
  isDateRangeInvalid: boolean;
  totalServices: number;
  filters: ExecutiveReportFilters;
}

export function useExecutiveExport({
  isOnline,
  isDateRangeInvalid,
  totalServices,
  filters,
}: UseExecutiveExportParams) {
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null);
  const [exportFeedback, setExportFeedback] = useState<ReportFeedback | null>(null);

  const exportLockRef = useRef(false);
  const exportAbortRef = useRef<AbortController | null>(null);
  const exportRevokeTimersRef = useRef<Array<{ timerId: number; url: string }>>([]);

  const scheduleObjectUrlRevoke = useCallback((url: string, delayMs = 10_000) => {
    const entry = { timerId: 0, url };
    entry.timerId = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      exportRevokeTimersRef.current = exportRevokeTimersRef.current.filter(
        (item) => item !== entry
      );
    }, delayMs);
    exportRevokeTimersRef.current.push(entry);
  }, []);

  useEffect(() => {
    return () => {
      exportAbortRef.current?.abort();
      exportAbortRef.current = null;
      exportLockRef.current = false;

      for (const entry of exportRevokeTimersRef.current) {
        window.clearTimeout(entry.timerId);
        URL.revokeObjectURL(entry.url);
      }
      exportRevokeTimersRef.current = [];
    };
  }, []);

  const handleExport = useCallback(
    async (format: 'pdf' | 'csv') => {
      if (exportLockRef.current) return;

      if (!isOnline) {
        setExportFeedback({
          type: 'err',
          text: 'Se requiere conexión a internet para descargar el reporte ejecutivo.',
        });
        return;
      }

      if (isDateRangeInvalid) {
        setExportFeedback({
          type: 'err',
          text: "La fecha 'Desde' no puede ser posterior a 'Hasta'. Corrige el rango antes de exportar.",
        });
        return;
      }

      if (totalServices === 0) {
        setExportFeedback({
          type: 'err',
          text: 'No hay registros para exportar con los filtros actuales.',
        });
        return;
      }

      exportLockRef.current = true;
      setExporting(format);
      setExportFeedback(null);

      exportAbortRef.current?.abort();
      const controller = new AbortController();
      exportAbortRef.current = controller;

      try {
        const blob = await downloadExecutiveReport(format, filters, controller.signal);
        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const stamp = toLocalDateKey(new Date()).replace(/-/g, '');
        link.href = url;
        link.download = `trazix_reporte_ejecutivo_${stamp}.${format}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        scheduleObjectUrlRevoke(url, 10_000);

        setExportFeedback({
          type: 'ok',
          text:
            format === 'pdf'
              ? 'Reporte ejecutivo PDF descargado correctamente.'
              : 'Reporte ejecutivo CSV descargado correctamente.',
        });
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        const message = await extractBlobApiError(
          err,
          `No se pudo exportar el reporte en formato ${format.toUpperCase()}.`
        );
        if (controller.signal.aborted) return;
        setExportFeedback({
          type: 'err',
          text: message,
        });
      } finally {
        if (exportAbortRef.current === controller) {
          exportAbortRef.current = null;
        }
        exportLockRef.current = false;
        setExporting(null);
      }
    },
    [isOnline, isDateRangeInvalid, totalServices, filters, scheduleObjectUrlRevoke]
  );

  const clearExportFeedback = useCallback(() => {
    setExportFeedback(null);
  }, []);

  return {
    exporting,
    exportFeedback,
    clearExportFeedback,
    handleExport,
  };
}
