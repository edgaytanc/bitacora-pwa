import {
  AlertTriangle,
  CalendarCheck2,
  ChevronRight,
  Clock,
  MapPin,
  PlayCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ServiceTypeBadge } from '../../components/StatusBadges';
import type { NextAssignmentSummary } from './types';

interface NextAssignmentCardProps {
  nextAssignment: NextAssignmentSummary | null;
  activeAssignmentsCount: number;
}

export function NextAssignmentCard({
  nextAssignment,
  activeAssignmentsCount,
}: NextAssignmentCardProps) {
  if (!nextAssignment || activeAssignmentsCount === 0) {
    return null;
  }

  const { assignment, urgency, urgencyLabel, hasDraft } = nextAssignment;
  const locationText = (assignment.locationNotes || assignment.clientAddress || '').trim();
  const launchPath = `/new?assignment=${encodeURIComponent(assignment.id)}`;

  const urgencyBadgeClasses =
    urgency === 'OVERDUE'
      ? 'border-bad/30 bg-bad-soft text-bad'
      : urgency === 'TODAY'
        ? 'border-cool/30 bg-cool-soft text-cool'
        : urgency === 'UPCOMING'
          ? 'border-rule-2 bg-paper-3 text-ink-2'
          : 'border-rule bg-paper-3 text-muted';

  const cardBorderClasses =
    urgency === 'OVERDUE'
      ? 'border-bad/40'
      : urgency === 'TODAY'
        ? 'border-cool/40'
        : 'border-rule';

  return (
    <section
      aria-label="Tu próxima visita"
      className={`surface-card overflow-hidden ${cardBorderClasses}`}
    >
      <div className="flex flex-col gap-3.5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="max-w-none text-sm font-medium tracking-normal text-ink">
              Tu próxima visita
            </h2>
            <span
              className={`measured inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${urgencyBadgeClasses}`}
            >
              {urgency === 'OVERDUE' ? (
                <AlertTriangle className="h-3 w-3 shrink-0" />
              ) : (
                <Clock className="h-3 w-3 shrink-0" />
              )}
              {urgencyLabel}
            </span>
            <ServiceTypeBadge type={assignment.serviceType} />
          </div>

          <p className="mt-2 truncate text-base font-medium text-ink">
            {assignment.clientName}
          </p>
          <p className="mt-0.5 truncate text-xs text-ink-2">{assignment.title}</p>

          {locationText && (
            <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-muted">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-muted" />
              <span className="truncate">{locationText}</span>
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            to={launchPath}
            className="btn-primary min-h-[44px] flex-1 px-4 py-2 text-xs sm:min-h-[38px] sm:flex-none"
          >
            <PlayCircle className="h-4 w-4 shrink-0" />
            <span>{hasDraft ? 'Continuar bitácora' : 'Iniciar bitácora'}</span>
          </Link>
          <Link
            to="/assignments"
            className="btn-secondary min-h-[44px] px-3.5 py-2 text-xs sm:min-h-[38px]"
          >
            <CalendarCheck2 className="h-4 w-4 shrink-0 text-cool" />
            <span>
              Ver agenda (<span className="measured">{activeAssignmentsCount}</span>)
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />
          </Link>
        </div>
      </div>
    </section>
  );
}
