import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ClipboardCheck,
  CloudOff,
  Loader2,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';
import {
  upsertLocalAssignment,
  type LocalClient,
  type LocalServiceAssignment,
} from '../../db/indexedDb';
import {
  createAssignment,
  extractApiError,
  isAbortError,
  updateAssignment,
} from '../../services/api';
import {
  SERVICE_TYPE_LABELS,
  type AssignmentStatus,
  type EquipmentInfo,
  type OrganizationUser,
  type RemoteServiceAssignment,
  type ServiceType,
} from '../../types';
import {
  parseLocalDateTimeInput,
  toDateTimeLocalValue,
} from '../../utils/assignmentSchedule';

interface AssignmentFormModalProps {
  open: boolean;
  editing: LocalServiceAssignment | null;
  isOnline: boolean;
  clients: LocalClient[];
  activeClients: LocalClient[];
  orgUsers: OrganizationUser[];
  activeTechnicians: OrganizationUser[];
  usersError: string | null;
  loadingUsers: boolean;
  onRetryUsers: () => void;
  onClose: () => void;
  onSaved: (saved: RemoteServiceAssignment, wasEditing: boolean) => void;
}

interface FormSnapshot {
  clientId: string;
  techId: string;
  serviceType: ServiceType;
  title: string;
  summary: string;
  locationNotes: string;
  scheduledFor: string;
  eqBrand: string;
  eqModel: string;
  eqSerial: string;
  eqLocation: string;
  status: AssignmentStatus;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const TITLE_MAX_LENGTH = 200;

function createSnapshot(editing: LocalServiceAssignment | null): FormSnapshot {
  if (!editing) {
    return {
      clientId: '',
      techId: '',
      serviceType: 'CORRECTIVE',
      title: '',
      summary: '',
      locationNotes: '',
      scheduledFor: '',
      eqBrand: '',
      eqModel: '',
      eqSerial: '',
      eqLocation: '',
      status: 'PENDING',
    };
  }

  return {
    clientId: editing.clientId,
    techId: editing.technicianId,
    serviceType: editing.serviceType,
    title: editing.title,
    summary: editing.summary || '',
    locationNotes: editing.locationNotes || '',
    scheduledFor: toDateTimeLocalValue(editing.scheduledFor),
    eqBrand: editing.equipmentInfo?.brand || '',
    eqModel: editing.equipmentInfo?.model || '',
    eqSerial: editing.equipmentInfo?.serial || '',
    eqLocation: editing.equipmentInfo?.location || '',
    status: editing.status,
  };
}

export function AssignmentFormModal({
  open,
  editing,
  isOnline,
  clients,
  activeClients,
  orgUsers,
  activeTechnicians,
  usersError,
  loadingUsers,
  onRetryUsers,
  onClose,
  onSaved,
}: AssignmentFormModalProps) {
  const [formClientId, setFormClientId] = useState('');
  const [formTechId, setFormTechId] = useState('');
  const [formServiceType, setFormServiceType] = useState<ServiceType>('CORRECTIVE');
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formLocationNotes, setFormLocationNotes] = useState('');
  const [formScheduledFor, setFormScheduledFor] = useState('');
  const [formEqBrand, setFormEqBrand] = useState('');
  const [formEqModel, setFormEqModel] = useState('');
  const [formEqSerial, setFormEqSerial] = useState('');
  const [formEqLocation, setFormEqLocation] = useState('');
  const [formStatus, setFormStatus] = useState<AssignmentStatus>('PENDING');
  const [confirmSensitiveStatus, setConfirmSensitiveStatus] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const initialSnapshotRef = useRef<FormSnapshot | null>(null);
  const submitControllerRef = useRef<AbortController | null>(null);
  const submittingLockRef = useRef(false);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Hidratar estado y snapshot cada vez que el modal se abre o cambia la orden editada
  useEffect(() => {
    if (!open) {
      submitControllerRef.current?.abort();
      submitControllerRef.current = null;
      submittingLockRef.current = false;
      setSavingForm(false);
      return;
    }

    const snap = createSnapshot(editing);
    initialSnapshotRef.current = snap;
    setFormClientId(snap.clientId);
    setFormTechId(snap.techId);
    setFormServiceType(snap.serviceType);
    setFormTitle(snap.title);
    setFormSummary(snap.summary);
    setFormLocationNotes(snap.locationNotes);
    setFormScheduledFor(snap.scheduledFor);
    setFormEqBrand(snap.eqBrand);
    setFormEqModel(snap.eqModel);
    setFormEqSerial(snap.eqSerial);
    setFormEqLocation(snap.eqLocation);
    setFormStatus(snap.status);
    setConfirmSensitiveStatus(false);
    setDiscardConfirmOpen(false);
    setFormError(null);
  }, [open, editing]);

  useEffect(() => {
    return () => {
      submitControllerRef.current?.abort();
      submitControllerRef.current = null;
    };
  }, []);

  // Preservar cliente/técnico original marcado como "(Inactivo)" al editar órdenes existentes (C-05)
  const clientSelectOptions = useMemo(() => {
    const base = activeClients.map((c) => ({ id: c.id, label: c.name }));
    if (editing && editing.clientId && !base.some((o) => o.id === editing.clientId)) {
      const inactiveMatch = clients.find((c) => c.id === editing.clientId);
      const name = inactiveMatch?.name || editing.clientName || 'Cliente';
      return [{ id: editing.clientId, label: `${name} (Inactivo)` }, ...base];
    }
    return base;
  }, [activeClients, clients, editing]);

  const techSelectOptions = useMemo(() => {
    const roleLabel = (role: OrganizationUser['role']) =>
      role === 'ADMIN' ? 'Admin' : role === 'RECEPTION' ? 'Recepción' : 'Técnico';
    const base = activeTechnicians
      .filter((u) => u.role !== 'RECEPTION')
      .map((u) => ({
        id: u.id,
        label: `${u.full_name} (${roleLabel(u.role)})`,
      }));
    if (editing && editing.technicianId && !base.some((o) => o.id === editing.technicianId)) {
      const inactiveMatch = orgUsers.find((u) => u.id === editing.technicianId);
      const name = inactiveMatch?.full_name || editing.technicianName || 'Técnico';
      return [{ id: editing.technicianId, label: `${name} (Inactivo)` }, ...base];
    }
    return base;
  }, [activeTechnicians, orgUsers, editing]);

  // Validación de fecha programada y advertencia no bloqueante si ya pasó al crear (C-05)
  const scheduledDateState = useMemo(() => {
    if (!formScheduledFor.trim()) {
      return { valid: true, date: null as Date | null, isPastOnCreate: false };
    }
    const parsed = parseLocalDateTimeInput(formScheduledFor);
    if (!parsed) {
      return { valid: false, date: null as Date | null, isPastOnCreate: false };
    }
    const isPastOnCreate = !editing && parsed.getTime() < Date.now() - 60_000;
    return { valid: true, date: parsed, isPastOnCreate };
  }, [formScheduledFor, editing]);

  // Detectar transiciones manuales sensibles de estado en edición (C-02)
  const sensitiveStatusWarning = useMemo(() => {
    if (!editing || formStatus === editing.status) return null;

    if (formStatus === 'CANCELLED') {
      if (editing.status === 'IN_PROGRESS') {
        return 'Vas a cancelar una asignación que el técnico ya marcó En progreso. El técnico dejará de poder registrar avances y los cambios offline pendientes podrían fallar al sincronizar.';
      }
      return 'Vas a cambiar esta asignación a Cancelada. El técnico ya no podrá iniciar una bitácora desde esta orden.';
    }

    if (formStatus === 'COMPLETED' && !editing.latestServiceLogId) {
      return 'Esta asignación no tiene ninguna bitácora de servicio vinculada todavía. Confirma si deseas marcarla manualmente como Completada sin bitácora.';
    }

    if (editing.status === 'COMPLETED' && formStatus !== 'COMPLETED') {
      return 'Vas a reabrir una asignación que ya estaba Completada. El técnico volverá a verla activa en su agenda.';
    }

    return null;
  }, [editing, formStatus]);

  useEffect(() => {
    setConfirmSensitiveStatus(false);
  }, [formStatus, editing?.id]);

  const isFormDirty = useMemo(() => {
    const snap = initialSnapshotRef.current;
    if (!open || !snap) return false;
    return (
      formClientId !== snap.clientId ||
      formTechId !== snap.techId ||
      formServiceType !== snap.serviceType ||
      formTitle !== snap.title ||
      formSummary !== snap.summary ||
      formLocationNotes !== snap.locationNotes ||
      formScheduledFor !== snap.scheduledFor ||
      formEqBrand !== snap.eqBrand ||
      formEqModel !== snap.eqModel ||
      formEqSerial !== snap.eqSerial ||
      formEqLocation !== snap.eqLocation ||
      formStatus !== snap.status
    );
  }, [
    open,
    formClientId,
    formTechId,
    formServiceType,
    formTitle,
    formSummary,
    formLocationNotes,
    formScheduledFor,
    formEqBrand,
    formEqModel,
    formEqSerial,
    formEqLocation,
    formStatus,
  ]);

  const forceCloseModal = useCallback(() => {
    submitControllerRef.current?.abort();
    submitControllerRef.current = null;
    setDiscardConfirmOpen(false);
    setConfirmSensitiveStatus(false);
    setFormError(null);
    onClose();
  }, [onClose]);

  const requestCloseModal = useCallback(() => {
    if (savingForm) return;
    if (!isFormDirty) {
      forceCloseModal();
      return;
    }
    setDiscardConfirmOpen(true);
  }, [savingForm, isFormDirty, forceCloseModal]);

  const requestCloseModalRef = useRef(requestCloseModal);
  const savingFormRef = useRef(savingForm);
  const discardConfirmOpenRef = useRef(discardConfirmOpen);
  requestCloseModalRef.current = requestCloseModal;
  savingFormRef.current = savingForm;
  discardConfirmOpenRef.current = discardConfirmOpen;

  // Bloqueo de scroll y restauración de foco (C-01)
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

  // Tecla Escape + focus trap (C-01)
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingFormRef.current) {
        e.preventDefault();
        if (discardConfirmOpenRef.current) {
          setDiscardConfirmOpen(false);
          return;
        }
        requestCloseModalRef.current();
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

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingLockRef.current || savingForm) return;
    setFormError(null);

    if (!isOnline) {
      setFormError('Sin conexión a internet. Reconéctate para guardar esta asignación.');
      return;
    }

    if (!formClientId) {
      setFormError('Selecciona un cliente.');
      return;
    }
    if (!formTechId) {
      setFormError('Selecciona un técnico.');
      return;
    }

    const trimmedTitle = formTitle.trim();
    if (!trimmedTitle) {
      setFormError('Describe brevemente qué servicio debe atender el técnico.');
      return;
    }
    if (trimmedTitle.length > TITLE_MAX_LENGTH) {
      setFormError(`El título del servicio no puede exceder ${TITLE_MAX_LENGTH} caracteres.`);
      return;
    }

    let scheduledIso: string | null = null;
    if (formScheduledFor.trim()) {
      const parsedDate = parseLocalDateTimeInput(formScheduledFor);
      if (!parsedDate) {
        setFormError(
          'La fecha y hora programada no es válida. Selecciona una fecha y hora completas.'
        );
        return;
      }
      scheduledIso = parsedDate.toISOString();
    }

    if (sensitiveStatusWarning && !confirmSensitiveStatus) {
      setFormError(
        'Confirma la casilla de cambio manual de estado antes de guardar esta modificación.'
      );
      return;
    }

    const equipmentInfo: EquipmentInfo = {};
    if (formEqBrand.trim()) equipmentInfo.brand = formEqBrand.trim();
    if (formEqModel.trim()) equipmentInfo.model = formEqModel.trim();
    if (formEqSerial.trim()) equipmentInfo.serial = formEqSerial.trim();
    if (formEqLocation.trim()) equipmentInfo.location = formEqLocation.trim();
    // Preservar asset_tag existente al editar (C-05)
    if (editing?.equipmentInfo?.asset_tag) {
      equipmentInfo.asset_tag = editing.equipmentInfo.asset_tag;
    }

    submitControllerRef.current?.abort();
    const controller = new AbortController();
    submitControllerRef.current = controller;

    submittingLockRef.current = true;
    setSavingForm(true);
    try {
      const payload = {
        client: formClientId,
        technician: formTechId,
        service_type: formServiceType,
        title: trimmedTitle,
        summary: formSummary.trim(),
        location_notes: formLocationNotes.trim(),
        scheduled_for: scheduledIso,
        equipment_info: equipmentInfo,
        ...(editing ? { status: formStatus } : {}),
      };

      const saved = editing
        ? await updateAssignment(editing.id, payload, controller.signal)
        : await createAssignment(payload, controller.signal);

      if (controller.signal.aborted) return;

      await upsertLocalAssignment(saved);
      setDiscardConfirmOpen(false);
      setConfirmSensitiveStatus(false);
      onSaved(saved, Boolean(editing));
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setFormError(extractApiError(err, 'No se pudo guardar la asignación.'));
    } finally {
      if (submitControllerRef.current === controller) {
        submittingLockRef.current = false;
        setSavingForm(false);
        submitControllerRef.current = null;
      }
    }
  };

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-modal-title"
      onClick={() => {
        requestCloseModal();
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-scrim/50 p-3 backdrop-blur-[1px] sm:p-4"
    >
      {/* Contenedor flex vertical con cabecera fija, cuerpo scrollable y footer fijo (A-06) */}
      <div
        ref={modalCardRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-card border border-rule-2 bg-paper-2 text-ink"
      >
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-rule px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-accent bg-accent-soft text-accent">
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id="assign-modal-title" className="max-w-none text-base font-medium text-ink">
                {editing ? 'Editar / Reasignar Servicio' : 'Asignar Servicio a Técnico'}
              </h2>
              <p className="text-xs text-muted">
                El técnico verá qué atender y dónde incluso sin conexión
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestCloseModal}
            disabled={savingForm}
            aria-label="Cerrar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Confirmación inline de descarte cuando hay cambios sin guardar (isDirty, C-01) */}
        {discardConfirmOpen && (
          <div
            role="alert"
            className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-accent/40 bg-accent-soft px-5 py-3 text-xs text-ink"
          >
            <span className="font-medium">
              Tienes cambios sin guardar. ¿Descartar y cerrar el formulario?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                className="btn-secondary text-xs"
              >
                Seguir editando
              </button>
              <button
                type="button"
                onClick={forceCloseModal}
                className="btn-danger text-xs"
              >
                Descartar cambios
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => void handleSubmitForm(e)}
          className="flex min-h-0 flex-1 flex-col"
        >
          {/* Cuerpo desplazable de campos */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
            {!isOnline && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-pill border border-accent bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-ink"
              >
                <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>
                  Sin conexión a internet. Reconéctate para guardar esta asignación.
                </span>
              </div>
            )}

            {usersError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-pill border border-bad/50 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
              >
                <span>No se cargó la lista de técnicos: {usersError}</span>
                <button
                  type="button"
                  onClick={onRetryUsers}
                  disabled={!isOnline || loadingUsers}
                  className="btn-secondary text-xs"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingUsers ? 'animate-spin motion-reduce:animate-none' : ''}`}
                  />
                  <span>Reintentar carga de técnicos</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="assign-client"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Cliente <span className="text-bad">*</span>
                </label>
                <select
                  id="assign-client"
                  value={formClientId}
                  onChange={(e) => setFormClientId(e.target.value)}
                  required
                  className="field-input"
                >
                  <option value="">Seleccionar cliente…</option>
                  {clientSelectOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="assign-tech"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Técnico asignado <span className="text-bad">*</span>
                </label>
                <select
                  id="assign-tech"
                  value={formTechId}
                  onChange={(e) => setFormTechId(e.target.value)}
                  required
                  disabled={loadingUsers && techSelectOptions.length === 0}
                  className="field-input"
                >
                  <option value="">
                    {loadingUsers && techSelectOptions.length === 0
                      ? 'Cargando técnicos…'
                      : 'Seleccionar técnico…'}
                  </option>
                  {techSelectOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="assign-type"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Tipo de servicio
                </label>
                <select
                  id="assign-type"
                  value={formServiceType}
                  onChange={(e) => setFormServiceType(e.target.value as ServiceType)}
                  className="field-input"
                >
                  {(['CORRECTIVE', 'PREVENTIVE', 'INSTALLATION', 'SURVEY'] as ServiceType[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {SERVICE_TYPE_LABELS[st]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="assign-scheduled"
                    className="block text-xs font-medium text-ink-2"
                  >
                    Fecha y hora programada
                  </label>
                  {formScheduledFor && (
                    <button
                      type="button"
                      onClick={() => setFormScheduledFor('')}
                      className="inline-flex min-h-[44px] items-center rounded-pill border border-rule-2 bg-paper-3 px-3 py-1.5 text-xs font-medium text-muted transition-colors duration-micro hover:border-ink-2 hover:text-ink lg:min-h-[30px] lg:px-2.5 lg:py-0.5 lg:text-[11px]"
                    >
                      Sin fecha
                    </button>
                  )}
                </div>
                <input
                  id="assign-scheduled"
                  type="datetime-local"
                  value={formScheduledFor}
                  onChange={(e) => setFormScheduledFor(e.target.value)}
                  className="field-input measured"
                />
                {!scheduledDateState.valid && (
                  <p role="alert" className="mt-1 text-xs font-medium text-bad">
                    Fecha u hora inválida. Usa el selector o el formato completo.
                  </p>
                )}
                {scheduledDateState.valid && scheduledDateState.isPastOnCreate && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-medium text-accent">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      La fecha seleccionada ya pasó; verifica que sea correcta antes de crear.
                    </span>
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="assign-title"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Qué atender (Título del servicio) <span className="text-bad">*</span>
              </label>
              <input
                id="assign-title"
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Ej. Mantenimiento preventivo de servidor y UPS"
                maxLength={TITLE_MAX_LENGTH}
                required
                className="field-input"
              />
            </div>

            <div>
              <label
                htmlFor="assign-summary"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Descripción / Instrucciones para el técnico
              </label>
              <textarea
                id="assign-summary"
                rows={2}
                value={formSummary}
                onChange={(e) => setFormSummary(e.target.value)}
                placeholder="Detalles del reporte, checklist sugerido, contacto en sitio…"
                className="field-input resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="assign-location"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Dónde atender (Sede, edificio, piso o referencia)
              </label>
              <input
                id="assign-location"
                type="text"
                value={formLocationNotes}
                onChange={(e) => setFormLocationNotes(e.target.value)}
                placeholder="Ej. Edificio B, Piso 3, Site de comunicaciones (complementa dirección del cliente)"
                className="field-input"
              />
            </div>

            {/* Equipo opcional con <label> explícitos y 16px anti-zoom en móvil (A-04, B-01) */}
            <div className="space-y-3 rounded-pill border border-rule bg-paper-3 p-3.5">
              <p className="text-xs font-medium text-ink-2">
                Información del equipo (opcional, prellena la bitácora)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="assign-eq-brand"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Marca
                  </label>
                  <input
                    id="assign-eq-brand"
                    type="text"
                    value={formEqBrand}
                    onChange={(e) => setFormEqBrand(e.target.value)}
                    placeholder="Ej. Dell"
                    className="field-input sm:text-xs"
                  />
                </div>
                <div>
                  <label
                    htmlFor="assign-eq-model"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Modelo
                  </label>
                  <input
                    id="assign-eq-model"
                    type="text"
                    value={formEqModel}
                    onChange={(e) => setFormEqModel(e.target.value)}
                    placeholder="Ej. PowerEdge R740"
                    className="field-input sm:text-xs"
                  />
                </div>
                <div>
                  <label
                    htmlFor="assign-eq-serial"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Número de serie
                  </label>
                  <input
                    id="assign-eq-serial"
                    type="text"
                    value={formEqSerial}
                    onChange={(e) => setFormEqSerial(e.target.value)}
                    placeholder="Ej. SN-49201-MX"
                    className="field-input measured sm:text-xs"
                  />
                </div>
                <div>
                  <label
                    htmlFor="assign-eq-location"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Ubicación del equipo
                  </label>
                  <input
                    id="assign-eq-location"
                    type="text"
                    value={formEqLocation}
                    onChange={(e) => setFormEqLocation(e.target.value)}
                    placeholder="Ej. Rack 2, Site principal"
                    className="field-input sm:text-xs"
                  />
                </div>
              </div>
            </div>

            {editing && (
              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor="assign-status"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Estado de la asignación
                  </label>
                  <select
                    id="assign-status"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as AssignmentStatus)}
                    className="field-input"
                  >
                    <option value="PENDING">Pendiente</option>
                    <option value="IN_PROGRESS">En progreso</option>
                    <option value="COMPLETED">Completada</option>
                    <option value="CANCELLED">Cancelada</option>
                  </select>
                </div>

                {sensitiveStatusWarning && (
                  <div
                    role="alert"
                    className="space-y-2 rounded-pill border border-bad/50 bg-bad-soft px-3.5 py-2.5 text-xs text-bad"
                  >
                    <div className="flex items-start gap-2 font-medium">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{sensitiveStatusWarning}</span>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={confirmSensitiveStatus}
                        onChange={(e) => setConfirmSensitiveStatus(e.target.checked)}
                        className="h-4 w-4 rounded border-rule-2 accent-accent"
                      />
                      <span>Confirmo que deseo aplicar este cambio manual de estado</span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer fijo siempre visible con formError anclado sobre los botones (A-06) */}
          <div className="shrink-0 space-y-2.5 border-t border-rule bg-paper-2 px-5 py-3.5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-pill border border-bad bg-bad-soft px-3.5 py-2 text-xs font-medium text-bad"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={requestCloseModal}
                disabled={savingForm}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  savingForm ||
                  !isOnline ||
                  !scheduledDateState.valid ||
                  Boolean(sensitiveStatusWarning && !confirmSensitiveStatus)
                }
                className="btn-primary"
              >
                {savingForm ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                    <span>Guardando…</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>{editing ? 'Guardar cambios' : 'Crear asignación'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
