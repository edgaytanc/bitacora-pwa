import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building2,
  Cpu,
  Flame,
  HardDrive,
  Loader2,
  Plug,
  User,
} from 'lucide-react';
import { extractApiError, isAbortError } from '../services/api';
import { fetchWorkshopOrderById } from '../services/workshopApi';
import {
  WORKSHOP_PHOTO_TYPE_LABELS,
  WORKSHOP_STATUS_LABELS,
  type WorkshopOrderDetail,
} from '../types/workshop';
import {
  formatOrderCode,
  formatQuetzales,
  formatWorkshopDate,
  getWorkshopStatusBadgeClasses,
} from '../features/workshop/utils';

export function WorkshopOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<WorkshopOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setError('Identificador de orden inválido.');
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchWorkshopOrderById(id, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setOrder(data);
      })
      .catch((err) => {
        if (isAbortError(err) || controller.signal.aborted) return;
        setError(extractApiError(err, 'No se pudo cargar el detalle de la orden de taller.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [id]);

  if (loading) {
    return (
      <div className="surface-card flex items-center justify-center gap-2.5 p-12 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin text-accent motion-reduce:animate-none" />
        <span>Cargando orden de taller…</span>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="space-y-4">
        <Link to="/workshop" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          <span>Volver al tablero</span>
        </Link>
        <div role="alert" className="surface-card border-bad/50 p-8 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-bad" />
          <h1 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
            No se pudo abrir la orden
          </h1>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            {error || 'Orden no encontrada.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Link
            to="/workshop"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver al tablero de taller</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="measured max-w-none text-2xl font-medium text-ink">
              {formatOrderCode(order.order_number)}
            </h1>
            <span
              className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${getWorkshopStatusBadgeClasses(order.status)}`}
            >
              {WORKSHOP_STATUS_LABELS[order.status]}
            </span>
            {order.is_urgent && (
              <span className="inline-flex items-center gap-1 rounded border border-bad/40 bg-bad-soft px-2 py-0.5 text-xs font-medium text-bad">
                <Flame className="h-3.5 w-3.5" />
                Urgente / Celeridad
              </span>
            )}
          </div>
          <p className="text-xs text-muted">
            Código: <span className="measured text-ink-2">{order.barcode_value}</span> · Ingreso:{' '}
            <span className="measured text-ink-2">{formatWorkshopDate(order.created_at)}</span>
          </p>
        </div>

        <div className="surface-card px-4 py-2.5 text-right">
          <p className="text-xs text-muted">Total cotizado</p>
          <p className="measured text-xl font-medium text-ink">
            {formatQuetzales(order.total_amount)}
          </p>
        </div>
      </div>

      {/* Resumen Cliente y Equipo */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="surface-card space-y-3 p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-medium text-ink">
            <Building2 className="h-4 w-4 text-accent" />
            <span>Cliente y Asignación</span>
          </h2>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between gap-2 border-b border-rule pb-2">
              <dt className="text-muted">Cliente</dt>
              <dd className="text-right font-medium text-ink">{order.client_name}</dd>
            </div>
            {order.client_contact_name && (
              <div className="flex justify-between gap-2 border-b border-rule pb-2">
                <dt className="text-muted">Contacto</dt>
                <dd className="text-right text-ink-2">{order.client_contact_name}</dd>
              </div>
            )}
            {order.client_phone && (
              <div className="flex justify-between gap-2 border-b border-rule pb-2">
                <dt className="text-muted">Teléfono</dt>
                <dd className="measured text-right text-ink-2">{order.client_phone}</dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt className="inline-flex items-center gap-1 text-muted">
                <User className="h-3.5 w-3.5" />
                Técnico asignado
              </dt>
              <dd className="text-right font-medium text-ink">
                {order.assigned_technician_name || 'Sin asignar'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="surface-card space-y-3 p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-medium text-ink">
            <Cpu className="h-4 w-4 text-cool" />
            <span>Equipo y Accesorios</span>
          </h2>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between gap-2 border-b border-rule pb-2">
              <dt className="text-muted">Modelo</dt>
              <dd className="text-right font-medium text-ink">{order.device_model}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-rule pb-2">
              <dt className="text-muted">Serie (S/N)</dt>
              <dd className="measured text-right text-ink-2">{order.serial_number || '—'}</dd>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs ${
                  order.has_charger
                    ? 'border-accent/40 bg-accent-soft text-accent'
                    : 'border-rule bg-paper-3 text-muted'
                }`}
              >
                <Plug className="h-3 w-3" />
                Cargador: {order.has_charger ? 'Sí' : 'No'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs ${
                  order.has_bag
                    ? 'border-accent/40 bg-accent-soft text-accent'
                    : 'border-rule bg-paper-3 text-muted'
                }`}
              >
                <Briefcase className="h-3 w-3" />
                Maletín: {order.has_bag ? 'Sí' : 'No'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs ${
                  order.requires_backup
                    ? 'border-cool/40 bg-cool-soft text-cool'
                    : 'border-rule bg-paper-3 text-muted'
                }`}
              >
                <HardDrive className="h-3 w-3" />
                Backup: {order.requires_backup ? 'Sí' : 'No'}
              </span>
            </div>
          </dl>
        </section>
      </div>

      {/* Recepción y notas */}
      <section className="surface-card space-y-3 p-4 sm:p-5">
        <h2 className="text-sm font-medium text-ink">Detalle de Recepción</h2>
        <div className="space-y-3 text-xs">
          <div>
            <p className="font-medium text-muted">Falla reportada</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{order.reported_fault}</p>
          </div>
          {order.physical_condition && (
            <div className="border-t border-rule pt-2.5">
              <p className="font-medium text-muted">Estado físico</p>
              <p className="mt-1 whitespace-pre-wrap text-ink-2">{order.physical_condition}</p>
            </div>
          )}
          {order.requires_backup && order.backup_notes && (
            <div className="border-t border-rule pt-2.5">
              <p className="font-medium text-cool">Detalle de respaldo</p>
              <p className="mt-1 whitespace-pre-wrap text-ink-2">{order.backup_notes}</p>
            </div>
          )}
          {order.general_notes && (
            <div className="border-t border-rule pt-2.5">
              <p className="font-medium text-muted">Observaciones generales</p>
              <p className="mt-1 whitespace-pre-wrap text-ink-2">{order.general_notes}</p>
            </div>
          )}
        </div>
      </section>

      {/* Fotos e Historial */}
      {order.photos.length > 0 && (
        <section className="surface-card space-y-3 p-4 sm:p-5">
          <h2 className="text-sm font-medium text-ink">
            Fotografías (<span className="measured">{order.photos.length}</span>)
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {order.photos.map((photo) => (
              <figure
                key={photo.id}
                className="overflow-hidden rounded-card border border-rule bg-paper-3"
              >
                <img
                  src={photo.image}
                  alt={photo.caption || `Foto ${photo.photo_type}`}
                  className="aspect-[4/3] w-full object-cover"
                />
                <figcaption className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs text-ink-2">
                  <span className="truncate">{photo.caption || WORKSHOP_PHOTO_TYPE_LABELS[photo.photo_type]}</span>
                  <span className="measured shrink-0 text-[11px] text-muted">
                    {WORKSHOP_PHOTO_TYPE_LABELS[photo.photo_type]}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {order.intake_signature && (
        <section className="surface-card space-y-3 p-4 sm:p-5">
          <h2 className="text-sm font-medium text-ink">Firma de recepción</h2>
          <div className="inline-flex rounded-card border border-rule bg-signature-canvas p-4">
            <img
              src={order.intake_signature}
              alt="Firma de recepción del cliente"
              className="max-h-32 w-auto object-contain"
            />
          </div>
        </section>
      )}
    </div>
  );
}
