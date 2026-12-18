import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Cpu,
  Eye,
  EyeOff,
  Flame,
  HardDrive,
  KeyRound,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plug,
  Save,
  User,
  X,
} from 'lucide-react';
import type {
  UpdateWorkshopOrderPayload,
  WorkshopOrderDetail,
} from '../../../types/workshop';
import type { WorkshopTechnicianOption } from '../useWorkshopBoard';
import { sanitizePhoneHref } from '../utils';

interface WorkshopEquipmentCardProps {
  order: WorkshopOrderDetail;
  canEdit: boolean;
  isOnline: boolean;
  canReassignTechnician: boolean;
  isSaving: boolean;
  assignableTechnicians: WorkshopTechnicianOption[];
  onDirtyChange?: (dirty: boolean) => void;
  onSaveOrder: (payload: UpdateWorkshopOrderPayload) => Promise<boolean>;
}

export function WorkshopEquipmentCard({
  order,
  canEdit,
  isOnline,
  canReassignTechnician,
  isSaving,
  assignableTechnicians,
  onDirtyChange,
  onSaveOrder,
}: WorkshopEquipmentCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);

  // Estado del formulario inline
  const [assignedTechnician, setAssignedTechnician] = useState(
    order.assigned_technician || ''
  );
  const [isUrgent, setIsUrgent] = useState(order.is_urgent);
  const [deviceModel, setDeviceModel] = useState(order.device_model);
  const [serialNumber, setSerialNumber] = useState(order.serial_number);
  const [devicePassword, setDevicePassword] = useState(order.device_password);
  const [hasCharger, setHasCharger] = useState(order.has_charger);
  const [hasBag, setHasBag] = useState(order.has_bag);
  const [requiresBackup, setRequiresBackup] = useState(order.requires_backup);
  const [backupNotes, setBackupNotes] = useState(order.backup_notes);
  const [reportedFault, setReportedFault] = useState(order.reported_fault);
  const [physicalCondition, setPhysicalCondition] = useState(order.physical_condition);
  const [generalNotes, setGeneralNotes] = useState(order.general_notes);

  const isDirty = useMemo(() => {
    if (!isEditing) return false;
    return (
      assignedTechnician !== (order.assigned_technician || '') ||
      isUrgent !== order.is_urgent ||
      deviceModel.trim() !== (order.device_model || '').trim() ||
      serialNumber.trim() !== (order.serial_number || '').trim() ||
      devicePassword.trim() !== (order.device_password || '').trim() ||
      hasCharger !== order.has_charger ||
      hasBag !== order.has_bag ||
      requiresBackup !== order.requires_backup ||
      backupNotes.trim() !== (order.backup_notes || '').trim() ||
      reportedFault.trim() !== (order.reported_fault || '').trim() ||
      physicalCondition.trim() !== (order.physical_condition || '').trim() ||
      generalNotes.trim() !== (order.general_notes || '').trim()
    );
  }, [
    isEditing,
    assignedTechnician,
    isUrgent,
    deviceModel,
    serialNumber,
    devicePassword,
    hasCharger,
    hasBag,
    requiresBackup,
    backupNotes,
    reportedFault,
    physicalCondition,
    generalNotes,
    order,
  ]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!discardConfirmOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      keepEditingBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [discardConfirmOpen]);

  useEffect(() => {
    setIsEditing(false);
    setDiscardConfirmOpen(false);
    setShowPassword(false);
    setFormError(null);
  }, [order.id]);

  // Si la orden pasa a DELIVERED mientras se editaba, cerrar edición
  useEffect(() => {
    if (!canEdit && isEditing) {
      setIsEditing(false);
      setDiscardConfirmOpen(false);
      setFormError(null);
    }
  }, [canEdit, isEditing]);

  const openEdit = () => {
    setAssignedTechnician(order.assigned_technician || '');
    setIsUrgent(order.is_urgent);
    setDeviceModel(order.device_model);
    setSerialNumber(order.serial_number || '');
    setDevicePassword(order.device_password || '');
    setHasCharger(order.has_charger);
    setHasBag(order.has_bag);
    setRequiresBackup(order.requires_backup);
    setBackupNotes(order.backup_notes || '');
    setReportedFault(order.reported_fault || '');
    setPhysicalCondition(order.physical_condition || '');
    setGeneralNotes(order.general_notes || '');
    setFormError(null);
    setDiscardConfirmOpen(false);
    setIsEditing(true);
  };

  const requestCancelEdit = () => {
    if (isSaving) return;
    if (isDirty) {
      setDiscardConfirmOpen(true);
      return;
    }
    setIsEditing(false);
    setDiscardConfirmOpen(false);
    setFormError(null);
  };

  const effectiveTechnicianOptions = useMemo<WorkshopTechnicianOption[]>(() => {
    const list = [...assignableTechnicians];
    if (
      order.assigned_technician &&
      !list.some((tech) => tech.id === order.assigned_technician)
    ) {
      const baseLabel = order.assigned_technician_name || 'Técnico asignado';
      list.unshift({
        id: order.assigned_technician,
        name: canReassignTechnician ? `${baseLabel} (Inactivo)` : baseLabel,
      });
    }
    return list;
  }, [
    assignableTechnicians,
    canReassignTechnician,
    order.assigned_technician,
    order.assigned_technician_name,
  ]);

  const canChangeTechnician =
    canReassignTechnician || (!order.assigned_technician && assignableTechnicians.length > 0);

  const phoneHref = sanitizePhoneHref(order.client_phone);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError(null);

    if (!isOnline) {
      setFormError('Sin conexión a internet. Conéctate para guardar los cambios.');
      return;
    }
    if (!deviceModel.trim()) {
      setFormError('El modelo del dispositivo es obligatorio.');
      return;
    }
    if (!reportedFault.trim()) {
      setFormError('La falla reportada por el cliente es obligatoria.');
      return;
    }

    const payload: UpdateWorkshopOrderPayload = {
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
      general_notes: generalNotes.trim(),
    };

    const currentAssigned = order.assigned_technician || '';
    if (canChangeTechnician && assignedTechnician !== currentAssigned) {
      payload.assigned_technician = assignedTechnician || null;
    }

    const ok = await onSaveOrder(payload);
    if (ok) {
      setIsEditing(false);
    }
  };

  return (
    <section className="space-y-5">
      {/* Cabecera de la ficha */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3.5">
        <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
          <Cpu className="h-4 w-4 text-accent" />
          <span>Ficha del Equipo y Recepción</span>
        </h2>

        {canEdit && !isEditing && (
          <button
            type="button"
            onClick={openEdit}
            disabled={!isOnline || isSaving}
            className="btn-secondary min-h-[40px] px-3 py-1.5 text-xs sm:min-h-[34px]"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Editar ficha</span>
          </button>
        )}

        {isEditing && (
          <button
            type="button"
            onClick={requestCancelEdit}
            disabled={isSaving}
            aria-label="Cancelar edición de ficha"
            className="flex h-11 w-11 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Confirmación inline de descarte (isDirty, C-05) */}
      {isEditing && discardConfirmOpen && (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-card border border-accent/45 bg-accent-soft px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2 font-medium text-ink">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>Tienes cambios sin guardar en la ficha. ¿Descartarlos?</span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              ref={keepEditingBtnRef}
              type="button"
              onClick={() => setDiscardConfirmOpen(false)}
              className="btn-secondary min-h-[40px] px-3 py-1 text-xs sm:min-h-[32px]"
            >
              Seguir editando
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscardConfirmOpen(false);
                setIsEditing(false);
                setFormError(null);
              }}
              className="btn-danger min-h-[40px] px-3 py-1 text-xs sm:min-h-[32px]"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* Bloque Cliente (siempre visible como contexto con contacto accionable) */}
      <div className="rounded-card border border-rule bg-paper-3 p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
          <Building2 className="h-3.5 w-3.5 text-accent" />
          <span>Cliente</span>
        </div>
        <div className="grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
          <div>
            <p className="font-medium text-ink">{order.client_name}</p>
            {order.client_contact_name && order.client_contact_name !== order.client_name && (
              <p className="text-muted">Contacto: {order.client_contact_name}</p>
            )}
          </div>
          <div className="space-y-1 text-ink-2">
            <p className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 shrink-0 text-muted" />
              {phoneHref ? (
                <a
                  href={phoneHref}
                  className="measured font-medium text-ink underline-offset-2 hover:text-accent hover:underline"
                >
                  {order.client_phone}
                </a>
              ) : (
                <span className="measured text-muted">Sin teléfono</span>
              )}
            </p>
            {order.client_email && (
              <p className="flex items-center gap-1.5 break-all">
                <Mail className="h-3.5 w-3.5 shrink-0 text-muted" />
                <a
                  href={`mailto:${order.client_email}`}
                  className="hover:text-accent hover:underline"
                >
                  {order.client_email}
                </a>
              </p>
            )}
          </div>
        </div>
      </div>

      {isEditing ? (
        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="edit-device-model"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Dispositivo / Modelo *
              </label>
              <input
                id="edit-device-model"
                type="text"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                maxLength={200}
                required
                className="field-input"
              />
            </div>

            <div>
              <label
                htmlFor="edit-serial-number"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Número de serie (S/N)
              </label>
              <input
                id="edit-serial-number"
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                maxLength={120}
                placeholder="Ej. SN-DELL-99881"
                className="field-input measured"
              />
            </div>

            <div>
              <label
                htmlFor="edit-device-password"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Contraseña / PIN del equipo
              </label>
              <input
                id="edit-device-password"
                type="text"
                value={devicePassword}
                onChange={(e) => setDevicePassword(e.target.value)}
                maxLength={120}
                placeholder="Opcional"
                className="field-input measured"
              />
            </div>

            {(canChangeTechnician || Boolean(order.assigned_technician)) && (
              <div className="sm:col-span-2">
                <label
                  htmlFor="edit-assigned-tech"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Técnico asignado
                </label>
                <select
                  id="edit-assigned-tech"
                  value={assignedTechnician}
                  disabled={!canChangeTechnician}
                  onChange={(e) => setAssignedTechnician(e.target.value)}
                  className="field-input disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <option value="">Sin asignar</option>
                  {effectiveTechnicianOptions.map((tech) => (
                    <option key={tech.id} value={tech.id}>
                      {tech.name}
                    </option>
                  ))}
                </select>
                {!canChangeTechnician && (
                  <p className="mt-1 text-[11px] text-muted">
                    Solo administración o recepción puede reasignar una orden ya asignada.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Checklist de accesorios y celeridad (unificado con NewWorkshopOrderModal, m-02) */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted">Prioridad y accesorios de ingreso</p>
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
                  htmlFor="edit-backup-notes"
                  className="mb-1 block text-xs font-medium text-cool"
                >
                  Notas de respaldo (carpetas o archivos críticos)
                </label>
                <textarea
                  id="edit-backup-notes"
                  rows={2}
                  value={backupNotes}
                  onChange={(e) => setBackupNotes(e.target.value)}
                  placeholder="Ej. Respaldar Documentos, Escritorio y base contable"
                  className="field-input resize-y"
                />
              </div>
            )}
          </div>

          {/* Falla, estado físico y observaciones */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="edit-reported-fault"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Falla que reporta el cliente *
              </label>
              <textarea
                id="edit-reported-fault"
                rows={3}
                value={reportedFault}
                onChange={(e) => setReportedFault(e.target.value)}
                required
                className="field-input resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="edit-physical-condition"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Estado físico del equipo
              </label>
              <textarea
                id="edit-physical-condition"
                rows={2}
                value={physicalCondition}
                onChange={(e) => setPhysicalCondition(e.target.value)}
                placeholder="Golpes, rayones, tornillos faltantes, pantalla..."
                className="field-input resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="edit-general-notes"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Observaciones generales
              </label>
              <textarea
                id="edit-general-notes"
                rows={3}
                value={generalNotes}
                onChange={(e) => setGeneralNotes(e.target.value)}
                placeholder="Indicaciones de recepción, horarios de contacto o notas para el cliente..."
                className="field-input resize-y"
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-rule pt-3.5">
            <button
              type="button"
              onClick={requestCancelEdit}
              disabled={isSaving}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={isSaving || !isOnline} className="btn-primary">
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Guardar cambios</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {/* Datos del equipo */}
          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-card border border-rule bg-paper-2 p-3">
              <dt className="text-muted">Dispositivo / Modelo</dt>
              <dd className="mt-0.5 text-sm font-medium text-ink">{order.device_model}</dd>
            </div>

            <div className="rounded-card border border-rule bg-paper-2 p-3">
              <dt className="text-muted">Número de serie (S/N)</dt>
              <dd className="measured mt-0.5 text-sm font-medium text-ink">
                {order.serial_number || '—'}
              </dd>
            </div>

            <div className="rounded-card border border-rule bg-paper-2 p-3">
              <dt className="flex items-center gap-1 text-muted">
                <KeyRound className="h-3.5 w-3.5" />
                <span>Contraseña / PIN</span>
              </dt>
              <dd className="mt-1 flex items-center justify-between gap-2">
                {order.device_password ? (
                  <>
                    <span className="measured font-medium text-ink">
                      {showPassword ? order.device_password : '••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-pill border border-rule bg-paper-3 px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors duration-micro hover:border-rule-2 hover:text-ink sm:min-h-[28px] sm:px-2 sm:py-0.5 sm:text-[11px]"
                    >
                      {showPassword ? (
                        <>
                          <EyeOff className="h-3 w-3" />
                          <span>Ocultar</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" />
                          <span>Ver</span>
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <span className="text-muted">No registrada</span>
                )}
              </dd>
            </div>

            <div className="rounded-card border border-rule bg-paper-2 p-3">
              <dt className="flex items-center gap-1 text-muted">
                <User className="h-3.5 w-3.5" />
                <span>Técnico asignado</span>
              </dt>
              <dd className="mt-0.5 text-sm font-medium text-ink">
                {order.assigned_technician_name || 'Sin asignar'}
              </dd>
            </div>
          </dl>

          {/* Checklist de accesorios */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
                order.has_charger
                  ? 'border-accent/40 bg-accent-soft text-accent'
                  : 'border-rule bg-paper-3 text-muted'
              }`}
            >
              <Plug className="h-3.5 w-3.5" />
              Cargador: {order.has_charger ? 'Sí' : 'No'}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
                order.has_bag
                  ? 'border-accent/40 bg-accent-soft text-accent'
                  : 'border-rule bg-paper-3 text-muted'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              Maletín: {order.has_bag ? 'Sí' : 'No'}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
                order.requires_backup
                  ? 'border-cool/40 bg-cool-soft text-cool'
                  : 'border-rule bg-paper-3 text-muted'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              Backup: {order.requires_backup ? 'Sí' : 'No'}
            </span>

            {order.is_urgent && (
              <span className="inline-flex items-center gap-1.5 rounded border border-bad/40 bg-bad-soft px-2.5 py-1 text-xs font-medium text-bad">
                <Flame className="h-3.5 w-3.5" />
                Celeridad: Sí
              </span>
            )}
          </div>

          {order.requires_backup && order.backup_notes && (
            <div className="rounded-card border border-cool/30 bg-cool-soft/50 px-3.5 py-2.5 text-xs">
              <p className="font-medium text-cool">Notas de respaldo</p>
              <p className="mt-1 whitespace-pre-wrap text-ink-2">{order.backup_notes}</p>
            </div>
          )}

          {/* Reporte de falla y notas */}
          <div className="space-y-3 border-t border-rule pt-4 text-xs">
            <div>
              <p className="font-medium text-muted">Falla que reporta el cliente</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {order.reported_fault}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-rule pt-3 sm:grid-cols-2">
              <div>
                <p className="font-medium text-muted">Estado físico del equipo</p>
                <p className="mt-1 whitespace-pre-wrap text-ink-2">
                  {order.physical_condition || 'Sin observaciones físicas al ingreso.'}
                </p>
              </div>
              <div>
                <p className="font-medium text-muted">Observaciones generales</p>
                <p className="mt-1 whitespace-pre-wrap text-ink-2">
                  {order.general_notes || 'Sin observaciones registradas.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
