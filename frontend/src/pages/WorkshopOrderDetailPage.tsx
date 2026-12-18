import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useBlocker, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  Flame,
  Info,
  Loader2,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import type { CapturedPhotoItem } from '../components/CameraCapture';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  extractApiError,
  extractBlobApiError,
  fetchOrganizationTechnicians,
  isAbortError,
} from '../services/api';
import {
  createWorkshopOrderItem,
  deleteWorkshopOrderItem,
  deleteWorkshopOrderPhoto,
  downloadWorkshopOrderPdf,
  fetchWorkshopOrderById,
  updateWorkshopOrder,
  updateWorkshopOrderItem,
  updateWorkshopOrderStatus,
  uploadWorkshopOrderPhoto,
} from '../services/workshopApi';
import {
  WORKSHOP_STATUS_LABELS,
  type CreateWorkshopOrderItemPayload,
  type UpdateWorkshopOrderItemPayload,
  type UpdateWorkshopOrderPayload,
  type WorkshopOrderDetail,
  type WorkshopPhotoType,
  type WorkshopStatus,
} from '../types/workshop';
import type { WorkshopTechnicianOption } from '../features/workshop/useWorkshopBoard';
import {
  canModifyWorkshopOrder,
  formatOrderCode,
  formatWorkshopDate,
  getWorkshopStatusBadgeClasses,
} from '../features/workshop/utils';
import { WorkshopEquipmentCard } from '../features/workshop/detail/WorkshopEquipmentCard';
import { WorkshopPhotoGallerySection } from '../features/workshop/detail/WorkshopPhotoGallerySection';
import { WorkshopDiagnosisSection } from '../features/workshop/detail/WorkshopDiagnosisSection';
import { WorkshopItemsTable } from '../features/workshop/detail/WorkshopItemsTable';
import { WorkshopSignaturesSection } from '../features/workshop/detail/WorkshopSignaturesSection';
import { WorkshopOrderSidebar } from '../features/workshop/detail/WorkshopOrderSidebar';

interface FeedbackBanner {
  type: 'ok' | 'err' | 'info';
  text: string;
}

function WorkshopOrderDetailSkeleton() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse space-y-5 motion-reduce:animate-none">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-4 w-36 rounded bg-paper-3" />
          <div className="h-7 w-56 rounded bg-paper-3" />
          <div className="h-3.5 w-64 rounded bg-paper-3" />
        </div>
        <div className="h-14 w-36 rounded-card bg-paper-3" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="surface-card space-y-4 p-6 lg:col-span-8">
          <div className="h-5 w-48 rounded bg-paper-3" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="h-20 rounded-card bg-paper-3" />
            <div className="h-20 rounded-card bg-paper-3" />
          </div>
          <div className="h-36 rounded-card bg-paper-3" />
          <div className="h-40 rounded-card bg-paper-3" />
        </div>
        <div className="space-y-4 lg:col-span-4">
          <div className="surface-card h-48 p-5" />
          <div className="surface-card h-44 p-5" />
          <div className="surface-card h-52 p-5" />
        </div>
      </div>
    </div>
  );
}

export function WorkshopOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAdmin, isReception } = useAuth();
  const { isOnline } = useSync();

  const [order, setOrder] = useState<WorkshopOrderDetail | null>(null);
  const [loading, setLoading] = useState(() => isOnline);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  const [assignableTechnicians, setAssignableTechnicians] = useState<
    WorkshopTechnicianOption[]
  >([]);

  // Estados de mutación
  const [savingOrder, setSavingOrder] = useState(false);
  const [savingDiagnosis, setSavingDiagnosis] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);
  const [pdfLoadingMode, setPdfLoadingMode] = useState<'print' | 'download' | null>(null);
  const [showDeliveryPanel, setShowDeliveryPanel] = useState(false);
  const [equipmentDirty, setEquipmentDirty] = useState(false);
  const [diagnosisDirty, setDiagnosisDirty] = useState(false);

  const signaturesSectionRef = useRef<HTMLDivElement | null>(null);
  const pdfAbortRef = useRef<AbortController | null>(null);
  const pdfUrlsToRevokeRef = useRef<string[]>([]);
  const blockerDialogRef = useRef<HTMLDivElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);
  const orderRef = useRef<WorkshopOrderDetail | null>(order);
  orderRef.current = order;
  const hasUnsavedChanges = equipmentDirty || diagnosisDirty;
  const hasUnsavedChangesRef = useRef<boolean>(hasUnsavedChanges);
  hasUnsavedChangesRef.current = hasUnsavedChanges;
  const prevOnlineRef = useRef<boolean>(isOnline);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsavedChanges &&
      !savingOrder &&
      !savingDiagnosis &&
      currentLocation.pathname !== nextLocation.pathname
  );

  useDialogA11y({
    open: blocker.state === 'blocked',
    containerRef: blockerDialogRef,
    initialFocusRef: keepEditingBtnRef,
    onEscape: () => blocker.reset?.(),
  });

  useEffect(() => {
    if (!hasUnsavedChanges || savingOrder || savingDiagnosis) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, savingOrder, savingDiagnosis]);

  const loadOrder = useCallback(
    async (
      signal?: AbortSignal,
      options?: { silent?: boolean; manual?: boolean }
    ): Promise<boolean> => {
      const silent = Boolean(options?.silent);
      const manual = Boolean(options?.manual);

      if (!id) {
        setLoading(false);
        setError('Identificador de orden inválido.');
        return false;
      }

      if (!isOnline) {
        if (!silent) {
          setLoading(false);
          setError(null);
        }
        setRefreshing(false);
        return false;
      }

      if (!silent) {
        setLoading(true);
        setError(null);
      } else if (manual) {
        setRefreshing(true);
      }

      try {
        const data = await fetchWorkshopOrderById(id, signal);
        if (signal?.aborted) return false;
        setOrder(data);
        setError(null);
        if (manual) {
          setFeedback({ type: 'ok', text: 'Orden actualizada correctamente.' });
        }
        return true;
      } catch (err) {
        if (isAbortError(err) || signal?.aborted) return false;
        const msg = extractApiError(
          err,
          'No se pudo cargar el detalle de la orden de taller.'
        );
        if (!silent) {
          setError(msg);
        } else {
          setFeedback({ type: 'err', text: msg });
        }
        return false;
      } finally {
        if (!signal?.aborted) {
          if (!silent) setLoading(false);
          if (manual) setRefreshing(false);
        }
      }
    },
    [id, isOnline]
  );

  // Cargar orden al montar o cambiar :id
  useEffect(() => {
    const controller = new AbortController();
    setShowDeliveryPanel(false);
    setEquipmentDirty(false);
    setDiagnosisDirty(false);
    setFeedback(null);
    void loadOrder(controller.signal, { silent: false });
    return () => controller.abort();
  }, [id, loadOrder]);

  // Auto-recarga limpia al recuperar conexión offline -> online (HIGH-09)
  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (!wasOnline && isOnline) {
      if (!orderRef.current) {
        const controller = new AbortController();
        void loadOrder(controller.signal, { silent: false });
        return () => controller.abort();
      }
      if (!hasUnsavedChangesRef.current) {
        const controller = new AbortController();
        void loadOrder(controller.signal, { silent: true });
        return () => controller.abort();
      }
    }
  }, [isOnline, loadOrder]);

  // Abrir automáticamente panel de entrega y firma cuando llega desde el tablero (?deliver=1)
  useEffect(() => {
    if (!order || searchParams.get('deliver') !== '1') return;
    if (
      canModifyWorkshopOrder(order, user?.id, isAdmin, isReception) &&
      order.status !== 'DELIVERED' &&
      order.status !== 'CANCELLED'
    ) {
      setShowDeliveryPanel(true);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('deliver');
    setSearchParams(nextParams, { replace: true });
  }, [order, searchParams, setSearchParams, user?.id, isAdmin, isReception]);

  // Cargar técnicos disponibles para reasignación (solo cuando hay conexión)
  useEffect(() => {
    if (!isOnline || !user) return;
    const controller = new AbortController();

    if (isAdmin || isReception) {
      fetchOrganizationTechnicians(controller.signal)
        .then((users) => {
          if (controller.signal.aborted) return;
          setAssignableTechnicians(
            users
              .filter((u) => u.is_active)
              .map((u) => ({
                id: u.id,
                name: u.full_name || u.username,
              }))
          );
        })
        .catch(() => {
          // Opcional: si falla, mantiene el técnico actual visible
        });
    } else {
      const selfName =
        `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;
      setAssignableTechnicians([{ id: user.id, name: selfName }]);
    }

    return () => controller.abort();
  }, [isAdmin, isReception, isOnline, user]);

  // Limpieza de descargas PDF y ObjectURLs al desmontar
  useEffect(() => {
    return () => {
      pdfAbortRef.current?.abort();
      for (const url of pdfUrlsToRevokeRef.current) {
        URL.revokeObjectURL(url);
      }
      pdfUrlsToRevokeRef.current = [];
    };
  }, []);

  const handleSaveOrderDetails = async (
    payload: UpdateWorkshopOrderPayload
  ): Promise<boolean> => {
    if (!order || savingOrder) return false;
    setSavingOrder(true);
    setFeedback(null);
    try {
      const updated = await updateWorkshopOrder(order.id, payload);
      setOrder(updated);
      setFeedback({
        type: 'ok',
        text: 'Ficha de recepción y datos del equipo actualizados correctamente.',
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudieron guardar los cambios de la orden.'),
      });
      return false;
    } finally {
      setSavingOrder(false);
    }
  };

  const handleSaveDiagnosis = async (payload: {
    technical_diagnosis: string;
    resolution_notes: string;
  }): Promise<boolean> => {
    if (!order || savingDiagnosis) return false;
    setSavingDiagnosis(true);
    setFeedback(null);
    try {
      const updated = await updateWorkshopOrder(order.id, payload);
      setOrder(updated);
      setFeedback({
        type: 'ok',
        text: 'Diagnóstico y resolución técnica guardados correctamente.',
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(
          err,
          'No se pudo guardar el diagnóstico y la resolución técnica.'
        ),
      });
      return false;
    } finally {
      setSavingDiagnosis(false);
    }
  };

  const handleStatusChange = async (nextStatus: WorkshopStatus, notes: string) => {
    if (!order || changingStatus) return;
    setChangingStatus(true);
    setFeedback(null);
    try {
      const updated = await updateWorkshopOrderStatus(order.id, {
        status: nextStatus,
        notes,
      });
      setOrder(updated);
      setFeedback({
        type: 'ok',
        text: `Estado actualizado a «${WORKSHOP_STATUS_LABELS[nextStatus]}».`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo cambiar el estado de la orden.'),
      });
    } finally {
      setChangingStatus(false);
    }
  };

  const handleConfirmDelivery = async (payload: {
    delivered_to_name: string;
    delivery_signature: string | null;
    notes: string;
  }): Promise<boolean> => {
    if (!order || changingStatus) return false;
    setChangingStatus(true);
    setFeedback(null);
    try {
      const updated = await updateWorkshopOrderStatus(order.id, {
        status: 'DELIVERED',
        delivered_to_name: payload.delivered_to_name,
        ...(payload.delivery_signature
          ? { delivery_signature: payload.delivery_signature }
          : {}),
        notes: payload.notes,
      });
      setOrder(updated);
      setShowDeliveryPanel(false);
      setFeedback({
        type: 'ok',
        text: payload.delivery_signature
          ? `Entrega registrada a nombre de ${payload.delivered_to_name}. La boleta PDF ya incluye la firma.`
          : `Entrega registrada sin firma digital a nombre de ${payload.delivered_to_name}.`,
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo registrar la entrega y firma.'),
      });
      return false;
    } finally {
      setChangingStatus(false);
    }
  };

  const handleAddItem = async (
    payload: CreateWorkshopOrderItemPayload
  ): Promise<boolean> => {
    if (!order) return false;
    setFeedback(null);
    try {
      await createWorkshopOrderItem(order.id, payload);
      const refreshed = await loadOrder(undefined, { silent: true });
      if (refreshed) {
        setFeedback({ type: 'ok', text: 'Ítem agregado a la orden.' });
      } else {
        setFeedback({
          type: 'info',
          text: 'Cambio guardado, pero no pudimos refrescar la orden. Pulsa Actualizar.',
        });
      }
      return true;
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo agregar el ítem.'),
      });
      return false;
    }
  };

  const handleUpdateItem = async (
    itemId: string,
    payload: UpdateWorkshopOrderItemPayload
  ): Promise<boolean> => {
    if (!order) return false;
    setFeedback(null);
    try {
      await updateWorkshopOrderItem(order.id, itemId, payload);
      const refreshed = await loadOrder(undefined, { silent: true });
      if (refreshed) {
        setFeedback({ type: 'ok', text: 'Ítem actualizado y total recalculado.' });
      } else {
        setFeedback({
          type: 'info',
          text: 'Cambio guardado, pero no pudimos refrescar la orden. Pulsa Actualizar.',
        });
      }
      return true;
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo actualizar el ítem.'),
      });
      return false;
    }
  };

  const handleDeleteItem = async (itemId: string): Promise<boolean> => {
    if (!order) return false;
    setFeedback(null);
    try {
      await deleteWorkshopOrderItem(order.id, itemId);
      const refreshed = await loadOrder(undefined, { silent: true });
      if (refreshed) {
        setFeedback({ type: 'ok', text: 'Ítem eliminado y total recalculado.' });
      } else {
        setFeedback({
          type: 'info',
          text: 'Cambio guardado, pero no pudimos refrescar la orden. Pulsa Actualizar.',
        });
      }
      return true;
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo eliminar el ítem.'),
      });
      return false;
    }
  };

  const handleUploadPhotos = async (
    category: WorkshopPhotoType,
    items: CapturedPhotoItem[]
  ): Promise<{ uploadedIds: string[]; failedCount: number }> => {
    if (!order || items.length === 0 || uploadingPhotos) {
      return { uploadedIds: [], failedCount: items.length };
    }
    setUploadingPhotos(true);
    setFeedback(null);

    const uploadedIds: string[] = [];
    let failedCount = 0;
    let lastErrorMessage: string | null = null;

    try {
      for (const item of items) {
        try {
          await uploadWorkshopOrderPhoto(order.id, {
            blob: item.blob,
            photo_type: category,
            caption: item.caption,
          });
          uploadedIds.push(item.id);
        } catch (err) {
          failedCount += 1;
          lastErrorMessage = extractApiError(err, 'Error al subir fotografía.');
        }
      }

      const uploadedCount = uploadedIds.length;
      let refreshed = true;
      if (uploadedCount > 0) {
        refreshed = await loadOrder(undefined, { silent: true });
      }

      if (failedCount === 0) {
        if (refreshed) {
          setFeedback({
            type: 'ok',
            text:
              uploadedCount === 1
                ? 'Fotografía subida correctamente.'
                : `${uploadedCount} fotografías subidas correctamente.`,
          });
        } else {
          setFeedback({
            type: 'info',
            text: 'Fotografías subidas, pero no pudimos refrescar la orden. Pulsa Actualizar.',
          });
        }
        return { uploadedIds, failedCount: 0 };
      }

      if (uploadedCount > 0) {
        setFeedback({
          type: 'info',
          text: `Se subieron ${uploadedCount} foto(s), pero ${failedCount} no pudieron cargarse${lastErrorMessage ? `: ${lastErrorMessage}` : '.'} Conservamos las fallidas para reintentar.${refreshed ? '' : ' Pulsa Actualizar para ver las ya subidas.'}`,
        });
        return { uploadedIds, failedCount };
      }

      setFeedback({
        type: 'err',
        text: lastErrorMessage || 'No se pudieron subir las fotografías seleccionadas.',
      });
      return { uploadedIds, failedCount };
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!order || deletingPhotoId) return;
    setDeletingPhotoId(photoId);
    setFeedback(null);
    try {
      await deleteWorkshopOrderPhoto(order.id, photoId);
      const refreshed = await loadOrder(undefined, { silent: true });
      if (refreshed) {
        setFeedback({ type: 'ok', text: 'Fotografía eliminada.' });
      } else {
        setFeedback({
          type: 'info',
          text: 'Cambio guardado, pero no pudimos refrescar la orden. Pulsa Actualizar.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo eliminar la fotografía.'),
      });
    } finally {
      setDeletingPhotoId(null);
    }
  };

  const handlePdfAction = async (mode: 'print' | 'download') => {
    if (!order || pdfLoadingMode !== null) return;
    setPdfLoadingMode(mode);
    setFeedback(null);

    pdfAbortRef.current?.abort();
    const controller = new AbortController();
    pdfAbortRef.current = controller;

    // Pre-abrir pestaña síncronamente antes del await para evitar bloqueo de popups en Safari iOS/macOS (HIGH-09)
    let printWindow: Window | null = null;
    if (mode === 'print') {
      printWindow = window.open('', '_blank');
      if (printWindow) {
        try {
          printWindow.opener = null;
          printWindow.document.title = `Generando boleta #${order.order_number}…`;
        } catch {
          // Ignorar si el navegador restringe acceso al documento inicial
        }
      }
    }

    try {
      const pdfBlob = await downloadWorkshopOrderPdf(order.id, {
        download: mode === 'download',
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        if (printWindow && !printWindow.closed) printWindow.close();
        return;
      }

      const url = URL.createObjectURL(pdfBlob);
      pdfUrlsToRevokeRef.current.push(url);
      // Mantener ObjectURL activo 10 minutos (y revocar al desmontar) para soportar impresión diferida (HIGH-09)
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
        pdfUrlsToRevokeRef.current = pdfUrlsToRevokeRef.current.filter((u) => u !== url);
      }, 600_000);

      const filename = `orden_taller_${order.order_number}.pdf`;

      if (mode === 'print') {
        if (printWindow && !printWindow.closed) {
          printWindow.location.href = url;
          setFeedback({
            type: 'ok',
            text: `Boleta ${formatOrderCode(order.order_number)} abierta lista para imprimir.`,
          });
        } else {
          // Fallback a descarga directa si el navegador bloqueó o cerró la ventana emergente
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setFeedback({
            type: 'info',
            text: 'Boleta PDF descargada (el navegador bloqueó abrirla en nueva pestaña).',
          });
        }
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setFeedback({
          type: 'ok',
          text: `Boleta PDF (${filename}) descargada correctamente.`,
        });
      }
    } catch (err) {
      if (printWindow && !printWindow.closed) {
        printWindow.close();
      }
      if (controller.signal.aborted || isAbortError(err)) return;
      const msg = await extractBlobApiError(
        err,
        'No se pudo generar la boleta PDF de la orden.'
      );
      if (controller.signal.aborted) return;
      setFeedback({ type: 'err', text: msg });
    } finally {
      if (pdfAbortRef.current === controller) pdfAbortRef.current = null;
      setPdfLoadingMode(null);
    }
  };

  if (loading) {
    return <WorkshopOrderDetailSkeleton />;
  }

  if (!order && !isOnline) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to="/workshop" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          <span>Volver al tablero</span>
        </Link>
        <div
          role="status"
          className="surface-card space-y-3 border-dashed border-accent/50 p-8 text-center"
        >
          <CloudOff className="mx-auto h-6 w-6 text-accent" />
          <h1 className="mx-auto max-w-none text-base font-medium text-ink">
            Sin conexión a internet
          </h1>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-muted">
            El detalle de esta orden de taller requiere conexión con el servidor. Se cargará
            automáticamente en cuanto recuperes señal.
          </p>
          <div className="pt-1">
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => void loadOrder(undefined, { silent: false })}
              className="btn-primary text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reintentar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to="/workshop" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          <span>Volver al tablero</span>
        </Link>
        <div role="alert" className="surface-card space-y-3 border-bad/50 p-8 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-bad" />
          <h1 className="mx-auto max-w-none text-base font-medium text-ink">
            No se pudo abrir la orden de taller
          </h1>
          <p className="mx-auto max-w-md text-xs text-muted">
            {error || 'Orden no encontrada.'}
          </p>
          <div className="pt-1">
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => void loadOrder(undefined, { silent: false })}
              className="btn-primary text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reintentar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const canModify = canModifyWorkshopOrder(order, user?.id, isAdmin, isReception);
  const canEditOrderContent =
    canModify && order.status !== 'DELIVERED' && order.status !== 'CANCELLED';

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Cabecera superior */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Link
            to="/workshop"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors duration-micro hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver al tablero de taller</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="measured max-w-none text-2xl font-medium text-ink">
              Orden {formatOrderCode(order.order_number)}
            </h1>
            <span
              className={`inline-flex items-center rounded border px-2.5 py-0.5 text-xs font-medium ${getWorkshopStatusBadgeClasses(order.status)}`}
            >
              {WORKSHOP_STATUS_LABELS[order.status]}
            </span>
            {order.is_urgent && (
              <span className="inline-flex items-center gap-1 rounded border border-bad/40 bg-bad-soft px-2 py-0.5 text-xs font-medium text-bad">
                <Flame className="h-3.5 w-3.5" />
                Celeridad / Urgente
              </span>
            )}
          </div>

          <p className="text-xs text-muted">
            {order.client_name} · <span className="text-ink-2">{order.device_model}</span> ·
            Ingreso:{' '}
            <span className="measured text-ink-2">
              {formatWorkshopDate(order.created_at)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePdfAction('print')}
            disabled={!isOnline || pdfLoadingMode !== null}
            className="btn-primary min-h-[44px] text-xs sm:min-h-[36px] lg:hidden"
          >
            {pdfLoadingMode === 'print' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
            ) : (
              <Printer className="h-3.5 w-3.5" />
            )}
            <span>{pdfLoadingMode === 'print' ? 'Generando…' : 'Boleta PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadOrder(undefined, { silent: true, manual: true })}
            disabled={!isOnline || refreshing}
            className="btn-secondary min-h-[44px] text-xs sm:min-h-[36px]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>{refreshing ? 'Actualizando…' : 'Actualizar'}</span>
          </button>
        </div>
      </header>

      {/* Banner offline (contraste unificado con tablero y asignaciones, m-04) */}
      {!isOnline && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          <CloudOff className="h-4 w-4 shrink-0 text-accent" />
          <span>
            Sin conexión a internet. Las ediciones, subida de fotos y descarga de PDF
            requieren conexión con el servidor.
          </span>
        </div>
      )}

      {/* Feedback de acciones */}
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-card border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-ok/40 bg-ok-soft text-ok'
              : feedback.type === 'info'
                ? 'border-cool/40 bg-cool-soft text-cool'
                : 'border-bad/40 bg-bad-soft text-bad'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : feedback.type === 'info' ? (
              <Info className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-current transition-colors duration-micro hover:bg-paper-3 sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        </div>
      )}

      {/* Layout de 2 columnas (igual que LogDetailPage.tsx) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <article className="surface-card space-y-6 p-5 sm:p-6 lg:col-span-8">
          {/* 1. Ficha del equipo y checklist de ingreso */}
          <WorkshopEquipmentCard
            order={order}
            canEdit={canEditOrderContent}
            isOnline={isOnline}
            canReassignTechnician={isAdmin || isReception}
            isSaving={savingOrder}
            assignableTechnicians={assignableTechnicians}
            onDirtyChange={setEquipmentDirty}
            onSaveOrder={handleSaveOrderDetails}
          />

          {/* 2. Galería de fotos por categoría (Ingreso, Diagnóstico, Entrega) */}
          <WorkshopPhotoGallerySection
            photos={order.photos}
            canEdit={canEditOrderContent}
            isOnline={isOnline}
            uploadingPhotos={uploadingPhotos}
            deletingPhotoId={deletingPhotoId}
            onUploadPhotos={handleUploadPhotos}
            onDeletePhoto={handleDeletePhoto}
          />

          {/* 3. Diagnóstico y Resolución del Técnico */}
          <WorkshopDiagnosisSection
            order={order}
            canEdit={canEditOrderContent}
            isOnline={isOnline}
            isSaving={savingDiagnosis}
            onDirtyChange={setDiagnosisDirty}
            onSaveDiagnosis={handleSaveDiagnosis}
          />

          {/* 4. Tabla interactiva de Trabajos / Piezas de repuesto */}
          <WorkshopItemsTable
            items={order.items}
            canEdit={canEditOrderContent}
            isOnline={isOnline}
            onAddItem={handleAddItem}
            onUpdateItem={handleUpdateItem}
            onDeleteItem={handleDeleteItem}
          />

          {/* 4. Sección de Firmas (Ingreso + Entrega con SignaturePad) */}
          <WorkshopSignaturesSection
            order={order}
            canModify={canModify}
            isOnline={isOnline}
            showDeliveryPanel={showDeliveryPanel}
            isSubmittingDelivery={changingStatus}
            sectionRef={signaturesSectionRef}
            onOpenDeliveryPanel={() => setShowDeliveryPanel(true)}
            onCancelDeliveryPanel={() => setShowDeliveryPanel(false)}
            onConfirmDelivery={handleConfirmDelivery}
          />
        </article>

        {/* Sidebar lateral (Estado + PDF + Resumen financiero + Historial) */}
        <WorkshopOrderSidebar
          order={order}
          canModify={canModify}
          isAdmin={isAdmin}
          isOnline={isOnline}
          changingStatus={changingStatus}
          showDeliveryPanel={showDeliveryPanel}
          pdfLoadingMode={pdfLoadingMode}
          onRequestStatusChange={handleStatusChange}
          onOpenDeliveryFlow={() => setShowDeliveryPanel(true)}
          onPrintPdf={() => void handlePdfAction('print')}
          onDownloadPdf={() => void handlePdfAction('download')}
        />
      </div>

      {/* Modal de confirmación por cambios sin guardar en ficha o diagnóstico (MED-08) */}
      {blocker.state === 'blocked' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="workshop-unsaved-changes-title"
            onClick={() => blocker.reset?.()}
            className="fixed inset-0 z-modal flex items-center justify-center bg-scrim/50 p-4 backdrop-blur-[1px]"
          >
            <div
              ref={blockerDialogRef}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-card border border-rule-2 bg-paper-2 p-5 text-ink focus:outline-none"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-accent/40 bg-accent-soft text-accent">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    id="workshop-unsaved-changes-title"
                    className="max-w-none text-base font-medium text-ink"
                  >
                    Tienes cambios sin guardar
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Hay ediciones pendientes en la ficha del equipo o en el diagnóstico técnico. Si
                    sales ahora, esos cambios se perderán.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-rule pt-4">
                <button
                  ref={keepEditingBtnRef}
                  type="button"
                  onClick={() => blocker.reset?.()}
                  className="btn-primary"
                >
                  Seguir editando
                </button>
                <button
                  type="button"
                  onClick={() => blocker.proceed?.()}
                  className="btn-secondary"
                >
                  Salir sin guardar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
