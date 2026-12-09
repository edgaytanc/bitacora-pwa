import { useEffect, useRef, useState } from 'react';
import { CalendarClock, Check, Copy, UserCheck } from 'lucide-react';
import type { LocalServiceLog } from '../../db/indexedDb';
import { formatDateTime } from './formatters';

interface LogAuditSidebarProps {
  log: LocalServiceLog;
}

async function copyTextWithFallback(value: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Continuar con fallback de textarea si clipboard falla (ej. contexto HTTP no seguro)
    }
  }

  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  document.body.appendChild(textarea);
  textarea.select();
  textarea.setSelectionRange(0, value.length);
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  } finally {
    textarea.remove();
  }
  return copied;
}

export function LogAuditSidebar({ log }: LogAuditSidebarProps) {
  const [copied, setCopied] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopied(false);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, [log.id]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleCopyUuid = async () => {
    const ok = await copyTextWithFallback(log.id);
    if (!ok) return;
    setCopied(true);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      resetTimerRef.current = null;
    }, 2200);
  };

  return (
    <aside className="space-y-4 lg:col-span-4">
      <div className="surface-card space-y-4 p-5">
        <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
          <CalendarClock className="h-4 w-4 text-cool" />
          Trazabilidad del Servicio
        </h2>

        <dl className="space-y-3 text-xs">
          <div className="flex items-start justify-between gap-2 border-b border-rule pb-2.5">
            <dt className="text-muted">Inicio</dt>
            <dd className="measured text-right font-medium text-ink">
              {formatDateTime(log.startedAt)}
            </dd>
          </div>

          <div className="flex items-start justify-between gap-2 border-b border-rule pb-2.5">
            <dt className="text-muted">Finalización</dt>
            <dd className="measured text-right font-medium text-ink">
              {formatDateTime(log.finishedAt)}
            </dd>
          </div>

          <div className="flex items-start justify-between gap-2 border-b border-rule pb-2.5">
            <dt className="text-muted">Sincronización</dt>
            <dd className="measured text-right font-medium text-ink">
              {formatDateTime(log.syncedAt)}
            </dd>
          </div>

          {log.technicianName && (
            <div className="flex items-start justify-between gap-2 border-b border-rule pb-2.5">
              <dt className="inline-flex items-center gap-1 text-muted">
                <UserCheck className="h-3.5 w-3.5" />
                Técnico
              </dt>
              <dd className="text-right font-medium text-ink">
                {log.technicianName}
              </dd>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">UUID del registro</dt>
              <button
                type="button"
                onClick={() => void handleCopyUuid()}
                aria-label="Copiar UUID del registro"
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[30px] ${
                  copied
                    ? 'border-ok/40 bg-ok-soft text-ok'
                    : 'border-rule-2 bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
            <dd className="measured break-all rounded-pill border border-rule bg-paper-3 px-2.5 py-1.5 text-xs text-ink-2">
              {log.id}
            </dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}
