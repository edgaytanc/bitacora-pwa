import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  PenTool,
  RefreshCw,
  Settings,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  LOG_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type LogStatus,
  type ServiceType,
  type SyncStatus,
} from '../types';

interface SyncBadgeProps {
  syncStatus: SyncStatus;
  logStatus?: LogStatus;
}

export function LogStatusBadge({ syncStatus, logStatus }: SyncBadgeProps) {
  if (syncStatus === 'SYNCING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 ring-1 ring-cyan-500/30 dark:text-cyan-300">
        <RefreshCw className="h-3 w-3 animate-spin" />
        Sincronizando
      </span>
    );
  }

  if (syncStatus === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-500/30 dark:text-amber-300">
        <Clock className="h-3 w-3" />
        Pendiente / Offline
      </span>
    );
  }

  if (syncStatus === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300">
        <AlertTriangle className="h-3 w-3" />
        Error sync
      </span>
    );
  }

  if (logStatus === 'CLOSED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-500/30 dark:text-indigo-300">
        <Lock className="h-3 w-3" />
        {LOG_STATUS_LABELS.CLOSED}
      </span>
    );
  }

  if (logStatus === 'SIGNED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
        <PenTool className="h-3 w-3" />
        {LOG_STATUS_LABELS.SIGNED}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-300">
      <CheckCircle2 className="h-3 w-3" />
      Sincronizada
    </span>
  );
}

const SERVICE_TYPE_STYLES: Record<
  ServiceType,
  { icon: typeof Wrench; classes: string }
> = {
  CORRECTIVE: {
    icon: Wrench,
    classes:
      'bg-rose-50 text-rose-700 ring-rose-200/80 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/25',
  },
  PREVENTIVE: {
    icon: ShieldCheck,
    classes:
      'bg-cyan-50 text-cyan-700 ring-cyan-200/80 dark:bg-cyan-500/10 dark:text-cyan-300 dark:ring-cyan-500/25',
  },
  INSTALLATION: {
    icon: Settings,
    classes:
      'bg-indigo-50 text-indigo-700 ring-indigo-200/80 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/25',
  },
  SURVEY: {
    icon: ClipboardList,
    classes:
      'bg-violet-50 text-violet-700 ring-violet-200/80 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/25',
  },
};

export function ServiceTypeBadge({ type }: { type: ServiceType }) {
  const config = SERVICE_TYPE_STYLES[type];
  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ring-1 ${config.classes}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {SERVICE_TYPE_LABELS[type]}
    </span>
  );
}
