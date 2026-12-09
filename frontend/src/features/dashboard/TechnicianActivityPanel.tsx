import { Users } from 'lucide-react';
import { formatShortDate, getInitials } from './formatters';
import type { TechnicianSummary } from './types';

interface TechnicianActivityPanelProps {
  technicians: TechnicianSummary[];
  technicianFilter: string | null;
  isOnline: boolean;
  onSelectTechnician: (technicianId: string | null) => void;
}

export function TechnicianActivityPanel({
  technicians,
  technicianFilter,
  isOnline,
  onSelectTechnician,
}: TechnicianActivityPanelProps) {
  return (
    <aside className="min-w-0 xl:col-span-4">
      <div className="surface-card overflow-hidden">
        <div className="flex items-start justify-between gap-2 border-b border-rule bg-paper-3/60 px-4 py-3">
          <div className="min-w-0">
            <h2 className="flex max-w-none items-center gap-2 text-sm font-medium tracking-normal text-ink">
              <Users className="h-4 w-4 shrink-0 text-accent" />
              <span>Actividad de Técnicos</span>
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Según bitácoras visibles en el tablero
            </p>
          </div>
          <span className="measured shrink-0 rounded-pill border border-rule bg-paper-2 px-2 py-0.5 text-xs font-medium text-ink-2">
            {technicians.length}
          </span>
        </div>

        <div className="divide-y divide-rule">
          {technicians.map((tech) => {
            const isSelected = technicianFilter === tech.id;
            return (
              <div
                key={tech.id}
                className={`px-4 py-3.5 transition-colors duration-micro ${
                  isSelected ? 'bg-accent-soft/50' : 'bg-paper-2'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="measured relative flex h-8 w-8 shrink-0 items-center justify-center rounded-pill border border-accent/30 bg-accent-soft text-xs font-medium text-accent">
                      {getInitials(tech.name)}
                      {tech.isCurrentUser && (
                        <span
                          title={isOnline ? 'Sesión activa en línea' : 'Sesión activa offline'}
                          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-paper-2 ${
                            isOnline ? 'bg-ok' : 'bg-accent'
                          }`}
                        />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-medium text-ink">{tech.name}</p>
                        {tech.isCurrentUser && (
                          <span className="shrink-0 rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent">
                            Tú
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted">
                        {tech.isCurrentUser
                          ? isOnline
                            ? 'Sesión activa (en línea)'
                            : 'Sesión activa (sin conexión)'
                          : tech.totalLogs > 0
                            ? 'Con registros en bitácora'
                            : 'Sin registros en el tablero'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectTechnician(isSelected ? null : tech.id)}
                    aria-pressed={isSelected}
                    aria-label={
                      isSelected
                        ? `Quitar filtro de ${tech.name}`
                        : `Filtrar por ${tech.name}`
                    }
                    className={`inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] sm:px-2.5 sm:py-1 ${
                      isSelected
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-rule-2 bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
                    }`}
                  >
                    {isSelected ? 'Activo' : 'Filtrar'}
                  </button>
                </div>

                <div className="panels mt-2.5 grid-cols-3 text-center">
                  <div className="py-1.5">
                    <p className="measured text-xs font-medium text-ink">{tech.totalLogs}</p>
                    <p className="text-xs text-muted">Visitas</p>
                  </div>
                  <div className="py-1.5">
                    <p className="measured text-xs font-medium text-accent">{tech.pendingLogs}</p>
                    <p className="text-xs text-muted">Locales</p>
                  </div>
                  <div className="py-1.5">
                    <p className="measured text-xs font-medium text-ok">{tech.signedLogs}</p>
                    <p className="text-xs text-muted">Firmadas</p>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
                  <span>Última actividad</span>
                  <span className="measured text-ink-2">
                    {tech.lastActivityAt ? formatShortDate(tech.lastActivityAt) : 'Sin registros'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
