import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CloudOff,
  Cpu,
  FileText,
  Flame,
  HardDrive,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  Save,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { CameraCapture, type CapturedPhotoItem } from '../../components/CameraCapture';
import { ClientFormModal } from '../../components/ClientFormModal';
import { SignaturePad, type SignaturePadHandle } from '../../components/SignaturePad';
import type { LocalClient } from '../../db/indexedDb';
import { extractApiError, isAbortError } from '../../services/api';
import {
  createWorkshopOrder,
  uploadWorkshopOrderPhoto,
} from '../../services/workshopApi';
import type { WorkshopOrderDetail } from '../../types/workshop';
import type { WorkshopTechnicianOption } from './useWorkshopBoard';
import { blobToDataUrl } from './utils';

interface NewWorkshopOrderModalProps {
  open: boolean;
  isAdmin: boolean;
  isReception?: boolean;
  isOnline: boolean;
  clients: LocalClient[];
  assignableTechnicians: WorkshopTechnicianOption[];
  defaultTechnicianId?: string;
  onClose: () => void;
  onClientCreated: (client: LocalClient) => void;
  onCreated: (order: WorkshopOrderDetail, photoUploadFailures: number) => void;
}

type OrderFieldKey = 'client' | 'deviceModel' | 'reportedFault';
type OrderFieldErrors = Partial<Record<OrderFieldKey, string>>;

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function NewWorkshopOrderModal({
  open,
  isAdmin,
  isReception = false,
  isOnline,
  clients,
  assignableTechnicians,
  defaultTechnicianId = '',
  onClose,
  onClientCreated,
  onCreated,
}: NewWorkshopOrderModalProps) {
  const canCreateClient = isAdmin || isReception;
  const [clientId, setClientId] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [assignedTechnician, setAssignedTechnician] = useState('');

  // Equipo y accesorios
  const [deviceModel, setDeviceModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [devicePassword, setDevicePassword] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [hasCharger, setHasCharger] = useState(false);
  const [hasBag, setHasBag] = useState(false);
  const [requiresBackup, setRequiresBackup] = useState(false);
  const [backupNotes, setBackupNotes] = useState('');

  // Descripción de recepción
  const [reportedFault, setReportedFault] = useState('');
  const [physicalCondition, setPhysicalCondition] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');

  // Evidencia fotográfica y firma de recepción (reutilizando CameraCapture y SignaturePad)
  const [intakePhotos, setIntakePhotos] = useState<CapturedPhotoItem[]>([]);
  const [signedByName, setSignedByName] = useState('');
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);

  // Estado UI / guardado / modal anidado de cliente
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingStage, setSavingStage] = useState<'order' | 'photos'>('order');
  const [photoProgress, setPhotoProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<OrderFieldErrors>({});
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);
  const clientSelectRef = useRef<HTMLSelectElement | null>(null);
  const deviceModelRef = useRef<HTMLInputElement | null>(null);
  const reportedFaultRef = useRef<HTMLTextAreaElement | null>(null);
  const signaturePadRef = useRef<SignaturePadHandle | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const onCloseRef = useRef(onClose);
  const savingRef = useRef(saving);
  const clientModalOpenRef = useRef(clientModalOpen);
  const discardConfirmOpenRef = useRef(discardConfirmOpen);

  onCloseRef.current = onClose;
  savingRef.current = saving;
  clientModalOpenRef.current = clientModalOpen;
  discardConfirmOpenRef.current = discardConfirmOpen;

  const isDirty = useMemo(() => {
    return Boolean(
      clientId ||
        deviceModel.trim() ||
        serialNumber.trim() ||
        devicePassword.trim() ||
        isUrgent ||
        hasCharger ||
        hasBag ||
        requiresBackup ||
        backupNotes.trim() ||
        reportedFault.trim() ||
        physicalCondition.trim() ||
        generalNotes.trim() ||
        intakePhotos.length > 0 ||
        signedByName.trim() ||
        signatureBlob !== null
    );
  }, [
    clientId,
    deviceModel,
    serialNumber,
    devicePassword,
    isUrgent,
    hasCharger,
    hasBag,
    requiresBackup,
    backupNotes,
    reportedFault,
    physicalCondition,
    generalNotes,
    intakePhotos.length,
    signedByName,
    signatureBlob,
  ]);

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) ?? null,
    [clients, clientId]
  );

  const resetForm = useCallback(() => {
    setClientId('');
    setClientSearch('');
    setAssignedTechnician(defaultTechnicianId);
    setDeviceModel('');
    setSerialNumber('');
    setDevicePassword('');
    setIsUrgent(false);
    setHasCharger(false);
    setHasBag(false);
    setRequiresBackup(false);
    setBackupNotes('');
    setReportedFault('');
    setPhysicalCondition('');
    setGeneralNotes('');
    setIntakePhotos([]);
    setSignedByName('');
    setSignatureBlob(null);
    setClientModalOpen(false);
    setSaving(false);
    setSavingStage('order');
    setPhotoProgress(null);
    setError(null);
    setFieldErrors({});
    setDiscardConfirmOpen(false);
  }, [defaultTechnicianId]);

  useEffect(() => {
    if (!discardConfirmOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      keepEditingBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [discardConfirmOpen]);

  // Inicializar/limpiar al abrir o cerrar
  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
      setDiscardConfirmOpen(false);
      setClientModalOpen(false);
      return;
    }
    resetForm();
  }, [open, resetForm]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
    };
  }, []);

  const requestClose = useCallback(() => {
    if (savingRef.current || submittingRef.current || clientModalOpenRef.current) return;
    if (isDirtyRef.current && !discardConfirmOpenRef.current) {
      setDiscardConfirmOpen(true);
      return;
    }
    setDiscardConfirmOpen(false);
    onCloseRef.current();
  }, []);

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  // Scroll lock + foco inicial seguro
  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      modalCardRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open]);

  // Teclado (Escape + focus trap), cediendo el control cuando ClientFormModal está abierto encima
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (clientModalOpenRef.current) return;

      if (e.key === 'Escape') {
        if (savingRef.current || submittingRef.current) return;
        e.preventDefault();
        if (discardConfirmOpenRef.current) {
          setDiscardConfirmOpen(false);
          return;
        }
        requestCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && modalCardRef.current) {
        const focusables = Array.from(
          modalCardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !modalCardRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !modalCardRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const clearFieldError = (field: OrderFieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleClientSavedFromNestedModal = (savedClient: LocalClient) => {
    onClientCreated(savedClient);
    setClientId(savedClient.id);
    setClientSearch('');
    clearFieldError('client');
    const suggestedSigner = savedClient.contactName.trim() || savedClient.name.trim();
    if (!signedByName.trim() && suggestedSigner) {
      setSignedByName(suggestedSigner);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || saving) return;

    setError(null);
    setDiscardConfirmOpen(false);

    if (!isOnline) {
      setError('Sin conexión a internet. Conéctate para registrar una nueva orden de taller.');
      return;
    }

    const errors: OrderFieldErrors = {};
    if (!clientId) {
      errors.client = 'Selecciona un cliente para registrar la recepción.';
    }
    if (!deviceModel.trim()) {
      errors.deviceModel = 'El modelo del equipo es obligatorio.';
    }
    if (!reportedFault.trim()) {
      errors.reportedFault = 'Describe la falla reportada por el cliente.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstInvalidEl = errors.client
        ? clientSelectRef.current
        : errors.deviceModel
          ? deviceModelRef.current
          : reportedFaultRef.current;
      firstInvalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      firstInvalidEl?.focus();
      return;
    }

    setFieldErrors({});
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    submittingRef.current = true;
    setSaving(true);
    setSavingStage('order');
    setPhotoProgress(null);

    try {
      const flushedSignature =
        (await signaturePadRef.current?.flushSignature()) ?? signatureBlob;

      let intakeSignatureDataUrl: string | null = null;
      if (flushedSignature) {
        intakeSignatureDataUrl = await blobToDataUrl(flushedSignature);
      }

      if (controller.signal.aborted) return;

      // Preservar el nombre de quien firma en recepción si difiere del contacto principal (C-03)
      const trimmedNotes = generalNotes.trim();
      const trimmedSigner = signedByName.trim();
      const defaultClientSigner =
        selectedClient?.contactName.trim() || selectedClient?.name.trim() || '';
      const resolvedNotes =
        intakeSignatureDataUrl &&
        trimmedSigner &&
        trimmedSigner.toLowerCase() !== defaultClientSigner.toLowerCase()
          ? [trimmedNotes, `Firma de recepción: ${trimmedSigner}`].filter(Boolean).join('\n')
          : trimmedNotes;

      const createdOrder = await createWorkshopOrder(
        {
          client: clientId,
          assigned_technician: assignedTechnician || null,
          is_urgent: isUrgent,
          device_model: deviceModel.trim(),
          serial_number: serialNumber.trim(),
          device_password: devicePassword.trim(),
          has_charger: hasCharger,
          has_bag: hasBag,
          requires_backup: requiresBackup,
          backup_notes: requiresBackup ? backupNotes.trim() : '',
          reported_fault: reportedFault.trim(),
          physical_condition: physicalCondition.trim(),
          general_notes: resolvedNotes,
          intake_signature: intakeSignatureDataUrl,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      let failedPhotos = 0;
      if (intakePhotos.length > 0) {
        setSavingStage('photos');
        for (let idx = 0; idx < intakePhotos.length; idx += 1) {
          const photo = intakePhotos[idx];
          if (controller.signal.aborted) break;
          setPhotoProgress({ current: idx + 1, total: intakePhotos.length });
          try {
            await uploadWorkshopOrderPhoto(
              createdOrder.id,
              {
                blob: photo.blob,
                photo_type: 'INTAKE',
                caption: photo.caption,
              },
              controller.signal
            );
          } catch (photoErr) {
            if (isAbortError(photoErr) || controller.signal.aborted) break;
            failedPhotos += 1;
          }
        }
      }

      if (controller.signal.aborted) return;

      onCreated(createdOrder, failedPhotos);
      onClose();
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError(extractApiError(err, 'No se pudo registrar la orden de taller.'));
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      submittingRef.current = false;
      setSaving(false);
      setPhotoProgress(null);
    }
  };

  return (
    <>
      {createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="workshop-new-order-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              requestClose();
            }
          }}
          className="fixed inset-0 z-modal flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
        >
          <div
            ref={modalCardRef}
            tabIndex={-1}
            className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-card border border-rule-2 bg-paper-2 text-ink focus:outline-none sm:rounded-card"
          >
            {/* Cabecera fija */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rule px-5 py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
                  <Wrench className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="workshop-new-order-title"
                    className="max-w-none truncate text-base font-medium text-ink"
                  >
                    Nueva Orden de Taller (Recepción)
                  </h2>
                  <p className="truncate text-xs text-muted">
                    Registra el ingreso del equipo, accesorios, fotografías y firma del cliente
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={requestClose}
                disabled={saving}
                aria-label="Cerrar formulario de recepción"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Confirmación inline de descarte */}
            {discardConfirmOpen && (
              <div
                role="alert"
                className="flex shrink-0 flex-col gap-2.5 border-b border-accent/40 bg-accent-soft px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2 font-medium text-ink">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <span>Tienes datos de recepción sin guardar. ¿Descartar esta orden?</span>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    ref={keepEditingBtnRef}
                    type="button"
                    onClick={() => setDiscardConfirmOpen(false)}
                    className="btn-secondary min-h-[44px] px-3 py-1 text-xs sm:min-h-[36px]"
                  >
                    Seguir editando
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDiscardConfirmOpen(false);
                      onClose();
                    }}
                    className="btn-danger min-h-[44px] px-3 py-1 text-xs sm:min-h-[36px]"
                  >
                    Descartar
                  </button>
                </div>
              </div>
            )}

            {/* Cuerpo desplazable */}
            <form
              id="new-workshop-order-form"
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="flex-1 space-y-6 overflow-y-auto p-5"
            >
              {/* Sección 1: Cliente y Técnico */}
              <section className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-medium text-ink">
                    <Building2 className="h-4 w-4 text-accent" />
                    <span>Cliente y Asignación</span>
                  </h3>
                  {canCreateClient && isOnline && (
                    <button
                      type="button"
                      onClick={() => setClientModalOpen(true)}
                      disabled={saving}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-muted hover:bg-paper-3 sm:min-h-[34px]"
                    >
                      <Plus className="h-3.5 w-3.5 text-ok" />
                      <span>Nuevo cliente</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label
                      htmlFor="workshop-client-select"
                      className="block text-xs font-medium text-muted"
                    >
                      Cliente <span className="text-bad">*</span>
                    </label>
                    {clients.length > 8 && (
                      <input
                        type="search"
                        value={clientSearch}
                        onChange={(e) => setClientSearch(e.target.value)}
                        placeholder="Filtrar clientes por nombre o teléfono…"
                        aria-label="Filtrar catálogo de clientes"
                        className="field-input sm:py-1.5 sm:text-xs"
                      />
                    )}
                    <select
                      ref={clientSelectRef}
                      id="workshop-client-select"
                      value={clientId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setClientId(nextId);
                        clearFieldError('client');
                        const found = clients.find((c) => c.id === nextId);
                        const suggestedSigner =
                          found?.contactName.trim() || found?.name.trim() || '';
                        if (suggestedSigner && !signedByName.trim()) {
                          setSignedByName(suggestedSigner);
                        }
                      }}
                      aria-invalid={Boolean(fieldErrors.client)}
                      aria-describedby={fieldErrors.client ? 'workshop-client-error' : undefined}
                      className={`field-input ${fieldErrors.client ? 'border-bad' : ''}`}
                    >
                      <option value="">Selecciona un cliente…</option>
                      {selectedClient &&
                        !filteredClients.some((c) => c.id === selectedClient.id) && (
                          <option value={selectedClient.id}>{selectedClient.name}</option>
                        )}
                      {filteredClients.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.name}
                          {client.phone ? ` · ${client.phone}` : ''}
                        </option>
                      ))}
                    </select>
                    {clients.length === 0 && (
                      <p className="text-xs text-muted">
                        {canCreateClient
                          ? 'Aún no hay clientes activos. Pulsa «Nuevo cliente» para crearlo sin cerrar este formulario.'
                          : 'Aún no hay clientes activos disponibles. Solicita a un administrador o recepción registrar el cliente.'}
                      </p>
                    )}
                    {fieldErrors.client && (
                      <p id="workshop-client-error" role="alert" className="text-xs text-bad">
                        {fieldErrors.client}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="workshop-tech-select"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Técnico asignado (opcional)</span>
                    </label>
                    <select
                      id="workshop-tech-select"
                      value={assignedTechnician}
                      onChange={(e) => setAssignedTechnician(e.target.value)}
                      className="field-input"
                    >
                      <option value="">Sin asignar</option>
                      {assignableTechnicians.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* Sección 2: Datos del equipo y accesorios */}
              <section className="space-y-3.5 border-t border-rule pt-5">
                <h3 className="flex items-center gap-2 text-sm font-medium text-ink">
                  <Cpu className="h-4 w-4 text-cool" />
                  <span>Datos del Equipo y Accesorios</span>
                </h3>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <label
                      htmlFor="workshop-device-model"
                      className="mb-1.5 block text-xs font-medium text-muted"
                    >
                      Modelo del equipo <span className="text-bad">*</span>
                    </label>
                    <input
                      ref={deviceModelRef}
                      id="workshop-device-model"
                      type="text"
                      value={deviceModel}
                      maxLength={200}
                      onChange={(e) => {
                        setDeviceModel(e.target.value);
                        clearFieldError('deviceModel');
                      }}
                      placeholder="Ej. Dell Latitude 5430"
                      aria-invalid={Boolean(fieldErrors.deviceModel)}
                      aria-describedby={
                        fieldErrors.deviceModel ? 'workshop-device-model-error' : undefined
                      }
                      className={`field-input ${fieldErrors.deviceModel ? 'border-bad' : ''}`}
                    />
                    {fieldErrors.deviceModel && (
                      <p id="workshop-device-model-error" role="alert" className="mt-1 text-xs text-bad">
                        {fieldErrors.deviceModel}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="workshop-serial-number"
                      className="mb-1.5 block text-xs font-medium text-muted"
                    >
                      Número de serie (S/N)
                    </label>
                    <input
                      id="workshop-serial-number"
                      type="text"
                      value={serialNumber}
                      maxLength={120}
                      onChange={(e) => setSerialNumber(e.target.value)}
                      placeholder="Ej. SN-DELL-99881"
                      className="field-input measured"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="workshop-device-password"
                      className="mb-1.5 flex items-center gap-1 text-xs font-medium text-muted"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Contraseña / PIN</span>
                    </label>
                    <input
                      id="workshop-device-password"
                      type="text"
                      value={devicePassword}
                      maxLength={120}
                      onChange={(e) => setDevicePassword(e.target.value)}
                      placeholder="PIN o clave de ingreso"
                      className="field-input measured"
                    />
                  </div>
                </div>

                {/* Toggles de Celeridad, Cargador, Maletín y Backup */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isUrgent}
                    onClick={() => setIsUrgent((prev) => !prev)}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-pill border px-3 py-2 text-xs font-medium transition-colors duration-micro ${
                      isUrgent
                        ? 'border-bad bg-bad-soft text-bad'
                        : 'border-rule-2 bg-paper-3 text-ink-2 hover:text-ink'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Flame className="h-3.5 w-3.5 shrink-0" />
                      <span>Celeridad</span>
                    </span>
                    <span className="measured text-[11px]">{isUrgent ? 'Sí' : 'No'}</span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasCharger}
                    onClick={() => setHasCharger((prev) => !prev)}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-pill border px-3 py-2 text-xs font-medium transition-colors duration-micro ${
                      hasCharger
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-rule-2 bg-paper-3 text-ink-2 hover:text-ink'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Plug className="h-3.5 w-3.5 shrink-0" />
                      <span>Cargador</span>
                    </span>
                    <span className="measured text-[11px]">{hasCharger ? 'Sí' : 'No'}</span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasBag}
                    onClick={() => setHasBag((prev) => !prev)}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-pill border px-3 py-2 text-xs font-medium transition-colors duration-micro ${
                      hasBag
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-rule-2 bg-paper-3 text-ink-2 hover:text-ink'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5 shrink-0" />
                      <span>Maletín</span>
                    </span>
                    <span className="measured text-[11px]">{hasBag ? 'Sí' : 'No'}</span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={requiresBackup}
                    onClick={() => setRequiresBackup((prev) => !prev)}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-pill border px-3 py-2 text-xs font-medium transition-colors duration-micro ${
                      requiresBackup
                        ? 'border-cool bg-cool-soft text-cool'
                        : 'border-rule-2 bg-paper-3 text-ink-2 hover:text-ink'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <HardDrive className="h-3.5 w-3.5 shrink-0" />
                      <span>Backup</span>
                    </span>
                    <span className="measured text-[11px]">{requiresBackup ? 'Sí' : 'No'}</span>
                  </button>
                </div>

                {requiresBackup && (
                  <div>
                    <label
                      htmlFor="workshop-backup-notes"
                      className="mb-1.5 block text-xs font-medium text-cool"
                    >
                      Detalle del respaldo solicitado (carpetas, usuarios, archivos)
                    </label>
                    <textarea
                      id="workshop-backup-notes"
                      rows={2}
                      value={backupNotes}
                      onChange={(e) => setBackupNotes(e.target.value)}
                      placeholder="Ej. Respaldar Documentos, Escritorio y base de datos contable…"
                      className="field-input resize-y border-cool/50"
                    />
                  </div>
                )}
              </section>

              {/* Sección 3: Diagnóstico de ingreso */}
              <section className="space-y-3.5 border-t border-rule pt-5">
                <h3 className="flex items-center gap-2 text-sm font-medium text-ink">
                  <FileText className="h-4 w-4 text-accent" />
                  <span>Detalle de Recepción</span>
                </h3>

                <div>
                  <label
                    htmlFor="workshop-reported-fault"
                    className="mb-1.5 block text-xs font-medium text-muted"
                  >
                    Falla reportada <span className="text-bad">*</span>
                  </label>
                  <textarea
                    ref={reportedFaultRef}
                    id="workshop-reported-fault"
                    rows={3}
                    value={reportedFault}
                    onChange={(e) => {
                      setReportedFault(e.target.value);
                      clearFieldError('reportedFault');
                    }}
                    placeholder="Describe el problema reportado por el cliente al ingresar el equipo…"
                    aria-invalid={Boolean(fieldErrors.reportedFault)}
                    aria-describedby={
                      fieldErrors.reportedFault ? 'workshop-reported-fault-error' : undefined
                    }
                    className={`field-input resize-y ${fieldErrors.reportedFault ? 'border-bad' : ''}`}
                  />
                  {fieldErrors.reportedFault && (
                    <p id="workshop-reported-fault-error" role="alert" className="mt-1 text-xs text-bad">
                      {fieldErrors.reportedFault}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="workshop-physical-condition"
                      className="mb-1.5 block text-xs font-medium text-muted"
                    >
                      Estado físico del equipo
                    </label>
                    <textarea
                      id="workshop-physical-condition"
                      rows={2}
                      value={physicalCondition}
                      onChange={(e) => setPhysicalCondition(e.target.value)}
                      placeholder="Rayones, golpes en esquinas, tornillos faltantes, pantalla…"
                      className="field-input resize-y"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="workshop-general-notes"
                      className="mb-1.5 block text-xs font-medium text-muted"
                    >
                      Observaciones generales
                    </label>
                    <textarea
                      id="workshop-general-notes"
                      rows={2}
                      value={generalNotes}
                      onChange={(e) => setGeneralNotes(e.target.value)}
                      placeholder="Solicita cotización previa, horario de contacto, etc."
                      className="field-input resize-y"
                    />
                  </div>
                </div>
              </section>

              {/* Sección 4: Fotografías de ingreso (reutilizando CameraCapture.tsx) */}
              <section className="border-t border-rule pt-5">
                <CameraCapture
                  photos={intakePhotos}
                  onChange={setIntakePhotos}
                  maxPhotos={4}
                  showTagSelector={false}
                  emptyHint="Toma o adjunta hasta 4 fotografías del estado inicial del equipo al recibirlo."
                />
                <p className="mt-2 text-xs text-muted">
                  Las fotografías adjuntas aquí se guardan como evidencia de ingreso y la primera será la portada en el tablero. El diagnóstico técnico, la cotización de trabajos/repuestos y las fotografías de diagnóstico o entrega se gestionan dentro del detalle de la orden.
                </p>
              </section>

              {/* Sección 5: Firma de recepción (reutilizando SignaturePad.tsx) */}
              <section className="border-t border-rule pt-5">
                <SignaturePad
                  ref={signaturePadRef}
                  signedByName={signedByName}
                  onSignedByNameChange={setSignedByName}
                  signatureBlob={signatureBlob}
                  onSignatureChange={setSignatureBlob}
                  helperText="Opcional: firma de conformidad al entregar el equipo. Si firma una persona distinta al contacto del cliente, su nombre se guardará en las observaciones."
                />
              </section>
            </form>

            {/* Zona fija de alertas (siempre visible sin hacer scroll, C-02) */}
            {(!isOnline || error) && (
              <div className="shrink-0 space-y-2 border-t border-rule bg-paper-2 px-5 py-3">
                {!isOnline && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-pill border border-accent bg-accent-soft px-3.5 py-2 text-xs font-medium text-ink"
                  >
                    <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>
                      Sin conexión a internet. Recupera señal para crear una orden de taller.
                    </span>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-pill border border-bad/45 bg-bad-soft px-3.5 py-2 text-xs font-medium text-bad"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
              </div>
            )}

            {/* Pie fijo siempre accesible */}
            <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-rule px-5 py-4 safe-bottom">
              <button
                type="button"
                onClick={requestClose}
                disabled={saving}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="new-workshop-order-form"
                disabled={saving || !isOnline}
                className="btn-primary"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                    <span>
                      {savingStage === 'photos' && photoProgress
                        ? `Subiendo foto ${photoProgress.current} de ${photoProgress.total}…`
                        : savingStage === 'photos'
                          ? 'Subiendo fotografías…'
                          : 'Creando orden…'}
                    </span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Registrar orden</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal anidado de creación de cliente (reutilizando ClientFormModal sin perder progreso) */}
      <ClientFormModal
        open={clientModalOpen}
        initialClient={null}
        onClose={() => setClientModalOpen(false)}
        onSaved={(savedClient) => handleClientSavedFromNestedModal(savedClient)}
      />
    </>
  );
}
