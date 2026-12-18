import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Check,
  Clock,
  CloudOff,
  Copy,
  Cpu,
  Edit3,
  ExternalLink,
  FileEdit,
  FileText,
  Loader2,
  MapPin,
  Phone,
  Play,
  RefreshCw,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import type { LocalServiceAssignment, LocalServiceLogDraft } from '../../db/indexedDb';
import {
  AssignmentStatusBadge,
  AssignmentSyncStateBadge,
  ServiceTypeBadge,
} from '../StatusBadges';
import {
  formatScheduled,
  getScheduleUrgency,
  type ScheduleUrgencyInfo,
} from '../../utils/assignmentSchedule';
import { copyTextWithFallback } from '../../utils/clipboard';

interface AssignmentCardProps {
  item: LocalServiceAssignment;
  isAdmin: boolean;
  isOnline: boolean;
  currentUserId?: string;
  isBusy: boolean;
  draft?: LocalServiceLogDraft;
  now: Date;
  onStartServiceLog: (item: LocalServiceAssignment) => void;
  onMarkInProgress: (item: LocalServiceAssignment) => void;
  onRetrySync: (item: LocalServiceAssignment) => void;
  onEdit: (item: LocalServiceAssignment) => void;
  onRequestCancel: (item: LocalServiceAssignment) => void;
}

function sanitizeTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

function buildMapsHref(locationNotes: string, clientAddress: string, clientName: string): string {
  const queryParts = [locationNotes.trim(), clientAddress.trim()].filter(Boolean);
  const query = queryParts.length > 0 ? queryParts.join(', ') : clientName.trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function UrgencyBadge({ urgency }: { urgency: ScheduleUrgencyInfo }) {
  if (urgency.level === 'UPCOMING') {
    return null;
  }

  if (urgency.level === 'OVERDUE') {
    return (
      <span className="measured inline-flex items-center gap-1 rounded border border-bad/40 bg-bad-soft px-2 py-0.5 text-xs font-medium text-bad">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        <span>{urgency.label}</span>
      </span>
    );
  }

  if (urgency.level === 'TODAY') {
    return (
      <span className="measured inline-flex items-center gap-1 rounded border border-accent/40 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
        <CalendarClock className="h-3 w-3 shrink-0" />
        <span>{urgency.label}</span>
      </span>
    );
  }

  if (urgency.level === 'TOMORROW') {
    return (
      <span className="measured inline-flex items-center gap-1 rounded border border-cool/30 bg-cool-soft px-2 py-0.5 text-xs font-medium text-cool">
        <CalendarClock className="h-3 w-3 shrink-0" />
        <span>{urgency.label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded border border-rule-2 bg-paper-3 px-2 py-0.5 text-xs font-medium text-muted">
      <CalendarClock className="h-3 w-3 shrink-0" />
      <span>Sin fecha</span>
    </span>
  );
}

export function AssignmentCard({
  item,
  isAdmin,
  isOnline,
  currentUserId,
  isBusy,
  draft,
  now,
  onStartServiceLog,
  onMarkInProgress,
  onRetrySync,
  onEdit,
  onRequestCancel,
}: AssignmentCardProps) {
  const [copiedAddress, setCopiedAddress] = useState(false);

  useEffect(() => {
    if (!copiedAddress) return;
    const timer = window.setTimeout(() => setCopiedAddress(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedAddress]);

  const isCancelled = item.status === 'CANCELLED';
  const urgency = getScheduleUrgency(item, now);
  const eqModelLabel = [item.equipmentInfo?.brand, item.equipmentInfo?.model]
    .filter(Boolean)
    .join(' ');
  const hasEquipment = Boolean(
    eqModelLabel || item.equipmentInfo?.serial || item.equipmentInfo?.asset_tag
  );
  const canStartLog =
    !isCancelled && (isAdmin || item.technicianId === currentUserId);

  const primaryAddressText =
    item.locationNotes || item.clientAddress || 'Sin dirección registrada';
  const hasAddress = Boolean(item.locationNotes.trim() || item.clientAddress.trim());
  const copyAddressPayload = [item.locationNotes.trim(), item.clientAddress.trim()]
    .filter(Boolean)
    .join(' — ');
  const telHref = item.clientPhone ? sanitizeTelHref(item.clientPhone) : '';

  const handleCopyAddress = async () => {
    if (!copyAddressPayload) return;
    const ok = await copyTextWithFallback(copyAddressPayload);
    if (ok) {
      setCopiedAddress(true);
    }
  };

  const primaryCtaLabel = draft
    ? 'Continuar borrador'
    : item.status === 'IN_PROGRESS'
      ? 'Registrar Bitácora'
      : 'Iniciar Bitácora';

  return (
    <article
      className={`p-4 transition-colors duration-micro sm:p-5 ${
        isCancelled
          ? 'bg-paper-3/50 hover:bg-paper-3/75'
          : 'bg-paper-2 hover:bg-paper'
      }`}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          {/* Badges: tipo, estado, urgencia, sync y borrador local */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <ServiceTypeBadge type={item.serviceType} />
            <AssignmentStatusBadge status={item.status} />
            {urgency && <UrgencyBadge urgency={urgency} />}
            <AssignmentSyncStateBadge syncStatus={item.syncStatus} />
            {draft && item.status !== 'COMPLETED' && !isCancelled && (
              <span className="measured inline-flex items-center gap-1 rounded border border-cool/30 bg-cool-soft px-2 py-0.5 text-xs font-medium text-cool">
                <FileEdit className="h-3 w-3 shrink-0" />
                <span>Borrador · Paso {draft.step}/3</span>
              </span>
            )}
          </div>

          {/* Error real de sincronización + botón Reintentar sync (C-03) */}
          {item.syncStatus === 'ERROR' && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-pill border border-bad/50 bg-bad-soft px-3 py-2 text-xs text-bad"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {item.syncError ||
                    'No se pudo sincronizar el cambio de estado con el servidor.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onRetrySync(item)}
                disabled={!isOnline || isBusy}
                className="btn-secondary text-xs"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin motion-reduce:animate-none' : ''}`}
                />
                <span>Reintentar sync</span>
              </button>
            </div>
          )}

          {/* Qué atender (max-w-none evita el recorte artificial 30ch de base.css, A-06; line-through solo en título cancelado, M-04) */}
          <div>
            <h2
              className={`max-w-none text-base font-medium ${
                isCancelled ? 'text-muted line-through' : 'text-ink'
              }`}
            >
              {item.title}
            </h2>
            {item.summary && (
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-2">
                {item.summary}
              </p>
            )}
          </div>

          {/* Cliente, Ubicación accionable, Fecha, (Técnico solo Admin) y Equipo */}
          <div className="grid grid-cols-1 gap-x-5 gap-y-2.5 rounded-pill border border-rule bg-paper-3 px-3.5 py-3 text-xs sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{item.clientName}</p>
                {(item.clientContactName || item.clientPhone) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {item.clientContactName && <span>{item.clientContactName}</span>}
                    {item.clientPhone &&
                      (telHref ? (
                        <a
                          href={telHref}
                          className="measured inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-rule-2 bg-paper-2 px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-accent hover:text-accent lg:min-h-[30px] lg:px-2.5 lg:py-1 lg:text-[11px]"
                          aria-label={`Llamar a ${item.clientName} al ${item.clientPhone}`}
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0 text-accent lg:h-3 lg:w-3" />
                          <span>{item.clientPhone}</span>
                        </a>
                      ) : (
                        <span className="measured inline-flex items-center gap-1 text-ink-2">
                          <Phone className="h-3 w-3 text-muted" />
                          {item.clientPhone}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{primaryAddressText}</p>
                {item.locationNotes && item.clientAddress && (
                  <p className="mt-0.5 text-[11px] text-muted">{item.clientAddress}</p>
                )}
                {hasAddress && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <a
                      href={buildMapsHref(item.locationNotes, item.clientAddress, item.clientName)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-rule-2 bg-paper-2 px-3 py-1.5 text-xs font-medium text-cool transition-colors duration-micro hover:border-cool hover:bg-cool-soft lg:min-h-[30px] lg:px-2.5 lg:py-1 lg:text-[11px]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 lg:h-3 lg:w-3" />
                      <span>Abrir en Maps</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyAddress()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-rule-2 bg-paper-2 px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors duration-micro hover:border-ink-2 hover:text-ink lg:min-h-[30px] lg:px-2.5 lg:py-1 lg:text-[11px]"
                    >
                      {copiedAddress ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0 text-ok lg:h-3 lg:w-3" />
                          <span className="text-ok">Copiada</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 shrink-0 lg:h-3 lg:w-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div
              className={`flex items-center gap-2 ${
                urgency?.level === 'OVERDUE'
                  ? 'font-medium text-bad'
                  : urgency?.level === 'TODAY'
                    ? 'font-medium text-accent'
                    : 'text-ink-2'
              }`}
            >
              <CalendarClock
                className={`h-3.5 w-3.5 shrink-0 ${
                  urgency?.level === 'OVERDUE'
                    ? 'text-bad'
                    : urgency?.level === 'TODAY'
                      ? 'text-accent'
                      : 'text-cool'
                }`}
              />
              <span className="measured">{formatScheduled(item.scheduledFor)}</span>
            </div>

            {/* Ocultar fila redundante "Técnico: [yo mismo]" para Técnicos en campo (M-01) */}
            {isAdmin && (
              <div className="flex items-center gap-2 text-muted">
                <UserIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>
                  Técnico:{' '}
                  <span className="font-medium text-ink">{item.technicianName}</span>
                </span>
              </div>
            )}

            {hasEquipment && (
              <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-2 text-ink-2 sm:col-span-2">
                <Cpu className="h-3.5 w-3.5 shrink-0 text-muted" />
                <span className="text-muted">Equipo:</span>
                {eqModelLabel && <span className="font-medium text-ink">{eqModelLabel}</span>}
                {item.equipmentInfo?.serial && (
                  <span className="measured rounded border border-rule bg-paper-2 px-1.5 py-0.5 text-[11px] text-ink-2">
                    {item.equipmentInfo.serial}
                  </span>
                )}
                {item.equipmentInfo?.asset_tag && (
                  <span className="measured rounded border border-rule bg-paper-2 px-1.5 py-0.5 text-[11px] text-muted">
                    Activo: {item.equipmentInfo.asset_tag}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Trazabilidad discreta para Administrador (B-02) */}
          {isAdmin && item.createdByName && (
            <p className="text-[11px] text-muted">
              Asignada por <span className="font-medium text-ink-2">{item.createdByName}</span>
            </p>
          )}
        </div>

        {/* Acciones con jerarquía clara en móvil y escritorio (A-03) */}
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:w-48 lg:flex-col lg:items-stretch">
          {canStartLog && item.status !== 'COMPLETED' && (
            <button
              type="button"
              onClick={() => onStartServiceLog(item)}
              disabled={isBusy}
              className="btn-primary min-h-[48px] w-full text-xs sm:w-auto lg:min-h-[40px] lg:w-full"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : draft ? (
                <FileEdit className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>{primaryCtaLabel}</span>
            </button>
          )}

          {!isAdmin && item.status === 'PENDING' && !draft && (
            <button
              type="button"
              onClick={() => onMarkInProgress(item)}
              disabled={isBusy}
              className="btn-secondary w-full text-xs sm:w-auto lg:w-full"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Marcar en progreso</span>
            </button>
          )}

          {item.latestServiceLogId && (
            <Link
              to={`/logs/${item.latestServiceLogId}`}
              className={
                !isAdmin && item.status === 'COMPLETED'
                  ? 'btn-primary min-h-[48px] w-full text-xs sm:w-auto lg:min-h-[40px] lg:w-full'
                  : 'btn-secondary w-full text-xs sm:w-auto lg:w-full'
              }
            >
              <FileText
                className={`h-3.5 w-3.5 ${
                  !isAdmin && item.status === 'COMPLETED' ? '' : 'text-ok'
                }`}
              />
              <span>Ver Bitácora</span>
            </Link>
          )}

          {isAdmin && (
            <div className="flex flex-col gap-1.5 sm:w-full">
              <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  disabled={!isOnline || isBusy}
                  className="btn-secondary flex-1 text-xs lg:w-full"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Editar / Reasignar</span>
                </button>

                {!isCancelled && item.status !== 'COMPLETED' && (
                  <button
                    type="button"
                    onClick={() => onRequestCancel(item)}
                    disabled={!isOnline || isBusy}
                    className="btn-danger flex-1 text-xs lg:w-full"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Cancelar</span>
                  </button>
                )}
              </div>

              {/* Explicación contextual visible en móvil tras hacer scroll cuando no hay red (M-03) */}
              {!isOnline && (
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
                  <CloudOff className="h-3 w-3 shrink-0 text-accent" />
                  <span>Requiere conexión para editar o cancelar</span>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
