import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Building2, CloudOff, Loader2, Save, X } from 'lucide-react';
import { createClient, extractApiError, isAbortError, updateClient } from '../services/api';
import { upsertLocalClient, type LocalClient } from '../db/indexedDb';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';

interface ClientFormModalProps {
  open: boolean;
  initialClient?: LocalClient | null;
  onClose: () => void;
  onSaved: (client: LocalClient, isEdit: boolean) => void;
}

interface ClientFormSnapshot {
  name: string;
  contactName: string;
  contactEmail: string;
  phone: string;
  address: string;
  isActive: boolean;
}

type ClientFieldKey = 'name' | 'contactName' | 'phone' | 'contactEmail' | 'address';
type ClientFieldErrors = Partial<Record<ClientFieldKey, string>>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_ALLOWED_REGEX = /^[+\d\s().-]+$/;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const MAX_LENGTHS = {
  name: 200,
  contactName: 150,
  phone: 50,
  contactEmail: 254,
  address: 500,
} as const;

function buildSnapshot(client: LocalClient | null | undefined): ClientFormSnapshot {
  return {
    name: client?.name || '',
    contactName: client?.contactName || '',
    contactEmail: client?.contactEmail || '',
    phone: client?.phone || '',
    address: client?.address || '',
    isActive: client ? client.isActive !== false : true,
  };
}

function validateClientFields(values: {
  name: string;
  contactName: string;
  phone: string;
  contactEmail: string;
  address: string;
}): ClientFieldErrors {
  const errors: ClientFieldErrors = {};

  const trimmedName = values.name.trim();
  const trimmedContactName = values.contactName.trim();
  const trimmedPhone = values.phone.trim();
  const trimmedEmail = values.contactEmail.trim();
  const trimmedAddress = values.address.trim();

  if (!trimmedName) {
    errors.name = 'La razón social o nombre del cliente es obligatorio.';
  } else if (trimmedName.length > MAX_LENGTHS.name) {
    errors.name = `Máximo ${MAX_LENGTHS.name} caracteres.`;
  }

  if (trimmedContactName.length > MAX_LENGTHS.contactName) {
    errors.contactName = `Máximo ${MAX_LENGTHS.contactName} caracteres.`;
  }

  if (trimmedPhone) {
    const digitsCount = trimmedPhone.replace(/\D/g, '').length;
    if (trimmedPhone.length > MAX_LENGTHS.phone) {
      errors.phone = `Máximo ${MAX_LENGTHS.phone} caracteres.`;
    } else if (!PHONE_ALLOWED_REGEX.test(trimmedPhone) || digitsCount < 7) {
      errors.phone = 'Ingresa un teléfono válido (al menos 7 dígitos; solo números, +, -, paréntesis y espacios).';
    }
  }

  if (trimmedEmail) {
    if (trimmedEmail.length > MAX_LENGTHS.contactEmail) {
      errors.contactEmail = `Máximo ${MAX_LENGTHS.contactEmail} caracteres.`;
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.contactEmail = 'Ingresa un correo de contacto con formato válido.';
    }
  }

  if (trimmedAddress.length > MAX_LENGTHS.address) {
    errors.address = `Máximo ${MAX_LENGTHS.address} caracteres.`;
  }

  return errors;
}

export function ClientFormModal({
  open,
  initialClient = null,
  onClose,
  onSaved,
}: ClientFormModalProps) {
  const { isAdmin } = useAuth();
  const { isOnline } = useSync();
  const isEdit = Boolean(initialClient);

  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ClientFieldErrors>({});
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<ClientFormSnapshot>(() =>
    buildSnapshot(initialClient)
  );

  const submittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const contactNameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const addressInputRef = useRef<HTMLTextAreaElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const savingRef = useRef(saving);

  onCloseRef.current = onClose;
  savingRef.current = saving;

  const isDirty = useMemo(() => {
    return (
      name !== initialSnapshot.name ||
      contactName !== initialSnapshot.contactName ||
      contactEmail !== initialSnapshot.contactEmail ||
      phone !== initialSnapshot.phone ||
      address !== initialSnapshot.address ||
      isActive !== initialSnapshot.isActive
    );
  }, [name, contactName, contactEmail, phone, address, isActive, initialSnapshot]);

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  const discardConfirmOpenRef = useRef(discardConfirmOpen);
  discardConfirmOpenRef.current = discardConfirmOpen;

  const requestClose = useCallback(() => {
    if (savingRef.current || submittingRef.current) return;
    if (isDirtyRef.current && !discardConfirmOpenRef.current) {
      setDiscardConfirmOpen(true);
      return;
    }
    setDiscardConfirmOpen(false);
    onCloseRef.current();
  }, []);

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
      setDiscardConfirmOpen(false);
      return;
    }
    const snap = buildSnapshot(initialClient);
    setInitialSnapshot(snap);
    setName(snap.name);
    setContactName(snap.contactName);
    setContactEmail(snap.contactEmail);
    setPhone(snap.phone);
    setAddress(snap.address);
    setIsActive(snap.isActive);
    setError(null);
    setFieldErrors({});
    setDiscardConfirmOpen(false);
  }, [open, initialClient]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
    };
  }, []);

  // Apertura/cierre: bloqueo de scroll del body y foco inicial una sola vez por apertura
  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    const focusTimer = window.requestAnimationFrame(() => {
      if (!isCoarsePointer) {
        nameInputRef.current?.focus();
      } else {
        modalCardRef.current?.focus();
      }
    });

    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open]);

  // Listener de teclado (Escape + focus trap) desacoplado vía refs
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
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
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const clearFieldError = (field: ClientFieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const focusFirstInvalidField = (errors: ClientFieldErrors) => {
    if (errors.name) {
      nameInputRef.current?.focus();
    } else if (errors.contactName) {
      contactNameInputRef.current?.focus();
    } else if (errors.phone) {
      phoneInputRef.current?.focus();
    } else if (errors.contactEmail) {
      emailInputRef.current?.focus();
    } else if (errors.address) {
      addressInputRef.current?.focus();
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || saving) return;

    setError(null);
    setDiscardConfirmOpen(false);

    if (!isOnline) {
      setError('Sin conexión a internet. Conéctate para crear o editar clientes.');
      return;
    }

    const validationErrors = validateClientFields({
      name,
      contactName,
      phone,
      contactEmail,
      address,
    });

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      focusFirstInvalidField(validationErrors);
      return;
    }

    setFieldErrors({});
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    submittingRef.current = true;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        contact_name: contactName.trim(),
        contact_email: contactEmail.trim(),
        phone: phone.trim(),
        address: address.trim(),
        ...(isAdmin ? { is_active: isActive } : {}),
      };

      const remoteClient =
        isEdit && initialClient
          ? await updateClient(initialClient.id, payload, controller.signal)
          : await createClient(payload, controller.signal);

      if (controller.signal.aborted) return;

      const localClient = await upsertLocalClient(remoteClient);
      if (controller.signal.aborted) return;

      onSaved(localClient, isEdit);
      onClose();
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError(extractApiError(err, 'No se pudo guardar el cliente.'));
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
      onClick={requestClose}
      className="fixed inset-0 z-modal flex items-end justify-center bg-scrim/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
    >
      <div
        ref={modalCardRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-card border border-rule-2 bg-paper-2 text-ink focus:outline-none sm:rounded-card"
      >
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rule px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
              <Building2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="client-modal-title"
                className="max-w-none truncate text-base font-medium text-ink"
              >
                {isEdit ? 'Editar Cliente' : 'Nuevo Cliente'}
              </h2>
              <p className="truncate text-xs text-muted">
                Se sincronizará de inmediato con el catálogo de tu organización
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            aria-label="Cerrar formulario"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Confirmación inline de descarte cuando hay cambios sin guardar */}
        {discardConfirmOpen && (
          <div
            role="alert"
            className="flex shrink-0 flex-col gap-2.5 border-b border-accent/40 bg-accent-soft px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2 font-medium text-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>Tienes cambios sin guardar. ¿Descartar?</span>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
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
          id="client-form-modal-form"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex-1 space-y-4 overflow-y-auto p-5"
        >
          {!isOnline && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-pill border border-accent/40 bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-ink"
            >
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                Sin conexión a internet. Recupera señal para guardar cambios en el catálogo de clientes.
              </span>
            </div>
          )}

          <div>
            <label
              htmlFor="client-name"
              className="mb-1.5 block text-xs font-medium text-muted"
            >
              Razón social / Nombre <span className="text-bad">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="client-name"
              type="text"
              value={name}
              maxLength={MAX_LENGTHS.name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError('name');
                if (error) setError(null);
              }}
              placeholder="Ej. Clínica Médica del Norte S.A."
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? 'client-name-error' : undefined}
              className={`field-input ${fieldErrors.name ? 'border-bad' : ''}`}
            />
            {fieldErrors.name && (
              <p id="client-name-error" role="alert" className="mt-1 text-xs text-bad">
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="client-contact"
                className="mb-1.5 block text-xs font-medium text-muted"
              >
                Nombre de contacto
              </label>
              <input
                ref={contactNameInputRef}
                id="client-contact"
                type="text"
                value={contactName}
                maxLength={MAX_LENGTHS.contactName}
                onChange={(e) => {
                  setContactName(e.target.value);
                  clearFieldError('contactName');
                }}
                placeholder="Ej. Ing. Elena Torres"
                aria-invalid={Boolean(fieldErrors.contactName)}
                aria-describedby={fieldErrors.contactName ? 'client-contact-error' : undefined}
                className={`field-input ${fieldErrors.contactName ? 'border-bad' : ''}`}
              />
              {fieldErrors.contactName && (
                <p id="client-contact-error" role="alert" className="mt-1 text-xs text-bad">
                  {fieldErrors.contactName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="client-phone"
                className="mb-1.5 block text-xs font-medium text-muted"
              >
                Teléfono
              </label>
              <input
                ref={phoneInputRef}
                id="client-phone"
                type="tel"
                value={phone}
                maxLength={MAX_LENGTHS.phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                placeholder="Ej. +52 55 4100 2001"
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? 'client-phone-error' : undefined}
                className={`field-input measured ${fieldErrors.phone ? 'border-bad' : ''}`}
              />
              {fieldErrors.phone && (
                <p id="client-phone-error" role="alert" className="mt-1 text-xs text-bad">
                  {fieldErrors.phone}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="client-email"
              className="mb-1.5 block text-xs font-medium text-muted"
            >
              Correo de contacto (actas y boletas PDF)
            </label>
            <input
              ref={emailInputRef}
              id="client-email"
              type="email"
              value={contactEmail}
              maxLength={MAX_LENGTHS.contactEmail}
              onChange={(e) => {
                setContactEmail(e.target.value);
                clearFieldError('contactEmail');
              }}
              placeholder="Ej. contacto@empresa.com"
              aria-invalid={Boolean(fieldErrors.contactEmail)}
              aria-describedby={fieldErrors.contactEmail ? 'client-email-error' : undefined}
              className={`field-input ${fieldErrors.contactEmail ? 'border-bad' : ''}`}
            />
            {fieldErrors.contactEmail && (
              <p id="client-email-error" role="alert" className="mt-1 text-xs text-bad">
                {fieldErrors.contactEmail}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="client-address"
              className="mb-1.5 block text-xs font-medium text-muted"
            >
              Dirección / Sede
            </label>
            <textarea
              ref={addressInputRef}
              id="client-address"
              rows={2}
              value={address}
              maxLength={MAX_LENGTHS.address}
              onChange={(e) => {
                setAddress(e.target.value);
                clearFieldError('address');
              }}
              placeholder="Calle, número, colonia, ciudad…"
              aria-invalid={Boolean(fieldErrors.address)}
              aria-describedby={fieldErrors.address ? 'client-address-error' : undefined}
              className={`field-input resize-y ${fieldErrors.address ? 'border-bad' : ''}`}
            />
            {fieldErrors.address && (
              <p id="client-address-error" role="alert" className="mt-1 text-xs text-bad">
                {fieldErrors.address}
              </p>
            )}
          </div>

          {isEdit && isAdmin && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-pill border border-rule bg-paper-3 px-3.5 py-2.5 text-xs font-medium text-ink-2">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-rule-2 accent-accent"
              />
              <span>
                Cliente activo (disponible para bitácoras en campo y órdenes de taller)
              </span>
            </label>
          )}
        </form>

        {/* Pie fijo siempre accesible con banner de error anclado encima de acciones (MED-11) */}
        <div className="shrink-0 space-y-3 border-t border-rule px-5 py-4 safe-bottom">
          {error && (
            <div
              role="alert"
              className="rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
            >
              {error}
            </div>
          )}
          <div className="flex items-center justify-end gap-2.5">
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
              form="client-form-modal-form"
              disabled={saving || !isOnline}
              className="btn-primary"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  <span>Guardando…</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{isEdit ? 'Guardar cambios' : 'Crear cliente'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
