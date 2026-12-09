import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cloud,
  FileEdit,
  Lock,
  PenTool,
  PlayCircle,
  RefreshCw,
  Settings,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  ASSIGNMENT_STATUS_LABELS,
  LOG_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type AssignmentStatus,
  type LogStatus,
  type ServiceType,
  type SyncStatus,
} from '../types';

interface SyncBadgeProps {
  syncStatus: SyncStatus;
  logStatus?: LogStatus;
}

interface LogBusinessStatusBadgeProps {
  logStatus: LogStatus;
  hasSignature?: boolean;
}

interface LogSyncStateBadgeProps {
  syncStatus: SyncStatus;
}

/**
 * Chip dedicado exclusivamente al estado de negocio del servicio
 * (independiente de si la bitácora ya subió al servidor o sigue en cola offline).
 */
export function LogBusinessStatusBadge({
  logStatus,
  hasSignature = false,
}: LogBusinessStatusBadgeProps) {
  if (logStatus === 'CLOSED') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-rule-2 bg-paper-3 px-2 py-0.5 text-xs font-medium text-ink-2">
        <Lock className="h-3 w-3 shrink-0" />
        {LOG_STATUS_LABELS.CLOSED}
      </span>
    );
  }

  if (logStatus === 'SIGNED' || hasSignature) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
        <PenTool className="h-3 w-3 shrink-0" />
        {LOG_STATUS_LABELS.SIGNED}
      </span>
    );
  }

  if (logStatus === 'DRAFT') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
        <FileEdit className="h-3 w-3 shrink-0" />
        {LOG_STATUS_LABELS.DRAFT}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
      <PenTool className="h-3 w-3 shrink-0" />
      Sin firma
    </span>
  );
}

/**
 * Chip dedicado exclusivamente al estado de sincronización Offline-First.
 */
export function LogSyncStateBadge({ syncStatus }: LogSyncStateBadgeProps) {
  if (syncStatus === 'SYNCING') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-cool/30 bg-cool-soft px-2 py-0.5 text-xs font-medium text-cool">
        <RefreshCw className="h-3 w-3 shrink-0 animate-spin motion-reduce:animate-none" />
        Sincronizando…
      </span>
    );
  }

  if (syncStatus === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
        <Clock className="h-3 w-3 shrink-0" />
        Pendiente de subir
      </span>
    );
  }

  if (syncStatus === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-bad/30 bg-bad-soft px-2 py-0.5 text-xs font-medium text-bad">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        Error al subir
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
      <Cloud className="h-3 w-3 shrink-0" />
      En servidor
    </span>
  );
}

/**
 * Badge compacto combinado (mantiene compatibilidad con listados como DashboardPage).
 */
export function LogStatusBadge({ syncStatus, logStatus }: SyncBadgeProps) {
  if (syncStatus === 'SYNCING') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-cool/30 bg-cool-soft px-2 py-0.5 text-xs font-medium text-cool">
        <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none" />
        Sincronizando
      </span>
    );
  }

  if (syncStatus === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
        <Clock className="h-3 w-3" />
        Pendiente / Offline
      </span>
    );
  }

  if (syncStatus === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-bad/30 bg-bad-soft px-2 py-0.5 text-xs font-medium text-bad">
        <AlertTriangle className="h-3 w-3" />
        Error sync
      </span>
    );
  }

  if (logStatus === 'CLOSED') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-rule-2 bg-paper-3 px-2 py-0.5 text-xs font-medium text-ink-2">
        <Lock className="h-3 w-3" />
        {LOG_STATUS_LABELS.CLOSED}
      </span>
    );
  }

  if (logStatus === 'SIGNED') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
        <PenTool className="h-3 w-3" />
        {LOG_STATUS_LABELS.SIGNED}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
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
    classes: 'border-bad/30 bg-bad-soft text-bad',
  },
  PREVENTIVE: {
    icon: ShieldCheck,
    classes: 'border-cool/30 bg-cool-soft text-cool',
  },
  INSTALLATION: {
    icon: Settings,
    classes: 'border-accent/30 bg-accent-soft text-accent',
  },
  SURVEY: {
    icon: ClipboardList,
    classes: 'border-rule-2 bg-paper-3 text-ink-2',
  },
};

export function ServiceTypeBadge({ type }: { type: ServiceType }) {
  const config = SERVICE_TYPE_STYLES[type];
  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${config.classes}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {SERVICE_TYPE_LABELS[type]}
    </span>
  );
}

const ASSIGNMENT_STATUS_STYLES: Record<
  AssignmentStatus,
  { icon: typeof Clock; classes: string }
> = {
  PENDING: {
    icon: Clock,
    classes: 'border-accent/30 bg-accent-soft text-accent',
  },
  IN_PROGRESS: {
    icon: PlayCircle,
    classes: 'border-cool/30 bg-cool-soft text-cool',
  },
  COMPLETED: {
    icon: CheckCircle2,
    classes: 'border-ok/30 bg-ok-soft text-ok',
  },
  CANCELLED: {
    icon: XCircle,
    classes: 'border-rule-2 bg-paper-3 text-muted',
  },
};

export function AssignmentStatusBadge({ status }: { status: AssignmentStatus }) {
  const config = ASSIGNMENT_STATUS_STYLES[status];
  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${config.classes}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {ASSIGNMENT_STATUS_LABELS[status]}
    </span>
  );
}

interface AssignmentSyncStateBadgeProps {
  syncStatus: SyncStatus;
}

/**
 * Chip dedicado al estado de sincronización Offline-First de una asignación.
 * Se oculta cuando el registro ya está sincronizado ('SYNCED').
 */
export function AssignmentSyncStateBadge({ syncStatus }: AssignmentSyncStateBadgeProps) {
  if (syncStatus === 'SYNCED') {
    return null;
  }

  if (syncStatus === 'SYNCING') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-cool/30 bg-cool-soft px-2 py-0.5 text-xs font-medium text-cool">
        <RefreshCw className="h-3 w-3 shrink-0 animate-spin motion-reduce:animate-none" />
        Sincronizando…
      </span>
    );
  }

  if (syncStatus === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-bad/30 bg-bad-soft px-2 py-0.5 text-xs font-medium text-bad">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        Error de sync
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
      <Clock className="h-3 w-3 shrink-0" />
      Sync pendiente
    </span>
  );
}
