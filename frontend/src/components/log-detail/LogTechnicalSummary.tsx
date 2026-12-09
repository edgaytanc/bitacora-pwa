import { Link } from 'react-router-dom';
import { CalendarCheck2, CheckCircle2, Circle, Cpu } from 'lucide-react';
import type { LocalServiceLog } from '../../db/indexedDb';
import { ServiceTypeBadge } from '../StatusBadges';
import { formatDateTime } from './formatters';

interface LogTechnicalSummaryProps {
  log: LocalServiceLog;
  checkedCount: number;
  totalChecklist: number;
  checklistPct: number;
}

export function LogTechnicalSummary({
  log,
  checkedCount,
  totalChecklist,
  checklistPct,
}: LogTechnicalSummaryProps) {
  const equipmentEntries = [
    { label: 'Marca', value: log.equipmentInfo?.brand },
    { label: 'Modelo', value: log.equipmentInfo?.model },
    { label: 'Serie', value: log.equipmentInfo?.serial, mono: true },
    { label: 'Etiqueta / Activo', value: log.equipmentInfo?.asset_tag, mono: true },
    { label: 'Ubicación', value: log.equipmentInfo?.location },
  ].filter((entry) => Boolean(entry.value));

  return (
    <>
      <div className="border-b border-rule pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <ServiceTypeBadge type={log.serviceType} />
          {log.assignmentTitle && (
            <Link
              to="/assignments"
              className="inline-flex items-center gap-1.5 rounded border border-cool/30 bg-cool-soft px-2 py-0.5 text-xs font-medium text-cool transition-colors duration-micro hover:border-cool focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <CalendarCheck2 className="h-3 w-3 shrink-0" />
              <span>Asignación: {log.assignmentTitle}</span>
            </Link>
          )}
        </div>
        <h1 className="mt-2.5 max-w-none text-xl font-medium tracking-[-0.02em] text-ink">
          {log.clientName}
        </h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span>
            Iniciado el{' '}
            <span className="measured text-ink-2">{formatDateTime(log.startedAt)}</span>
          </span>
          {log.technicianName && (
            <span>
              Técnico: <span className="text-ink-2">{log.technicianName}</span>
            </span>
          )}
        </div>
      </div>

      {/* Datos del equipo (sin celda huérfana cuando el número de campos es impar) */}
      {equipmentEntries.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="flex max-w-none items-center gap-1.5 text-sm font-medium text-ink">
            <Cpu className="h-4 w-4 text-cool" />
            Equipo intervenido
          </h2>
          <div className="panels grid-cols-1 sm:grid-cols-2">
            {equipmentEntries.map((item) => (
              <div
                key={item.label}
                className="space-y-0.5 px-3.5 py-2.5 sm:last:odd:col-span-2"
              >
                <p className="text-xs text-muted">{item.label}</p>
                <p
                  className={`text-sm font-medium text-ink ${
                    item.mono ? 'measured' : ''
                  }`}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hallazgos y trabajo realizado */}
      <div className="space-y-4">
        <div className="rounded-pill bg-paper-3 p-4">
          <h2 className="max-w-none text-sm font-medium text-ink">
            Diagnóstico / Hallazgos
          </h2>
          <p className="mt-2 max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2">
            {log.findings}
          </p>
        </div>

        <div className="rounded-pill bg-paper-3 p-4">
          <h2 className="max-w-none text-sm font-medium text-ink">
            Trabajo realizado
          </h2>
          {log.workDone?.trim() ? (
            <p className="mt-2 max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2">
              {log.workDone}
            </p>
          ) : (
            <p className="mt-2 text-xs italic text-muted">
              Sin trabajo realizado registrado todavía.
            </p>
          )}
        </div>
      </div>

      {/* Checklist auditado (sin line-through invertido y mostrando notas por ítem) */}
      {totalChecklist > 0 && (
        <div className="space-y-3 border-t border-rule pt-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="max-w-none text-sm font-medium text-ink">
              Checklist auditado
            </h2>
            <span className="measured rounded border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
              {checkedCount}/{totalChecklist} ({checklistPct}%)
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-3">
            <div
              className="h-full rounded-full bg-ok"
              style={{ width: `${checklistPct}%` }}
            />
          </div>

          <ul className="space-y-1.5">
            {log.checklist.map((item, idx) => (
              <li
                key={`${item.label}-${idx}`}
                className={`rounded-pill border px-3 py-2 text-sm ${
                  item.checked
                    ? 'border-rule bg-paper-3 text-ink'
                    : 'border-rule/60 bg-paper-2 text-muted'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5">
                    {item.checked ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                    )}
                    <span className={item.checked ? 'font-medium text-ink' : 'text-muted'}>
                      {item.label}
                    </span>
                  </div>
                  {!item.checked && (
                    <span className="shrink-0 text-xs text-muted">
                      No realizado
                    </span>
                  )}
                </div>
                {item.note?.trim() && (
                  <p className="mt-1 pl-6 text-xs leading-relaxed text-muted">
                    {item.note.trim()}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
