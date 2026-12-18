import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CloudOff,
  Eye,
  EyeOff,
  Loader2,
  Save,
  Users,
  X,
} from 'lucide-react';
import {
  createOrganizationUser,
  extractApiError,
  isAbortError,
  updateOrganizationUser,
} from '../../services/api';
import type { OrganizationUser, UserRole } from '../../types';
import {
  USER_FIELD_LIMITS,
  validateUserForm,
  type UserFieldErrors,
  type UserFieldKey,
} from './validation';

interface UserFormModalProps {
  open: boolean;
  editingUser: OrganizationUser | null;
  currentUserId?: string;
  isOnline: boolean;
  onClose: () => void;
  onSaved: (user: OrganizationUser, isEdit: boolean) => void;
}

interface UserFormSnapshot {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  password: string;
  isActive: boolean;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function buildSnapshot(editingUser: OrganizationUser | null): UserFormSnapshot {
  if (!editingUser) {
    return {
      username: '',
      firstName: '',
      lastName: '',
      email: '',
      role: 'TECHNICIAN',
      password: '',
      isActive: true,
    };
  }

  return {
    username: editingUser.username,
    firstName: editingUser.first_name || '',
    lastName: editingUser.last_name || '',
    email: editingUser.email || '',
    role: editingUser.role,
    password: '',
    isActive: editingUser.is_active,
  };
}

export function UserFormModal({
  open,
  editingUser,
  currentUserId,
  isOnline,
  onClose,
  onSaved,
}: UserFormModalProps) {
  const isEdit = Boolean(editingUser);
  const isSelf = Boolean(editingUser && currentUserId && editingUser.id === currentUserId);

  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('TECHNICIAN');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<UserFieldErrors>({});
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<UserFormSnapshot>(() =>
    buildSnapshot(editingUser)
  );

  const submittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const firstNameInputRef = useRef<HTMLInputElement | null>(null);
  const lastNameInputRef = useRef<HTMLInputElement | null>(null);
  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const onCloseRef = useRef(onClose);
  const savingRef = useRef(saving);
  onCloseRef.current = onClose;
  savingRef.current = saving;

  const isDirty = useMemo(() => {
    return (
      username !== initialSnapshot.username ||
      firstName !== initialSnapshot.firstName ||
      lastName !== initialSnapshot.lastName ||
      email !== initialSnapshot.email ||
      role !== initialSnapshot.role ||
      password !== initialSnapshot.password ||
      isActive !== initialSnapshot.isActive
    );
  }, [username, firstName, lastName, email, role, password, isActive, initialSnapshot]);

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
      setShowPassword(false);
      return;
    }

    const snap = buildSnapshot(editingUser);
    setInitialSnapshot(snap);
    setUsername(snap.username);
    setFirstName(snap.firstName);
    setLastName(snap.lastName);
    setEmail(snap.email);
    setRole(snap.role);
    setPassword(snap.password);
    setIsActive(snap.isActive);
    setShowPassword(false);
    setError(null);
    setFieldErrors({});
    setDiscardConfirmOpen(false);
  }, [open, editingUser]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
    };
  }, []);

  // Scroll lock + foco inicial + restauración de foco al cerrar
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
        firstNameInputRef.current?.focus();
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

  // Teclado: Escape + focus trap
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
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const clearFieldError = (field: UserFieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const focusFirstInvalidField = (errors: UserFieldErrors) => {
    if (errors.firstName) {
      firstNameInputRef.current?.focus();
    } else if (errors.lastName) {
      lastNameInputRef.current?.focus();
    } else if (errors.username) {
      usernameInputRef.current?.focus();
    } else if (errors.email) {
      emailInputRef.current?.focus();
    } else if (errors.password) {
      passwordInputRef.current?.focus();
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || saving) return;

    setError(null);
    setDiscardConfirmOpen(false);

    if (!isOnline) {
      setError('Sin conexión a internet. Conéctate para guardar cambios de usuarios.');
      return;
    }

    const validationErrors = validateUserForm(
      { firstName, lastName, username, email, password },
      isEdit
    );

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      focusFirstInvalidField(validationErrors);
      return;
    }

    setFieldErrors({});
    setShowPassword(false);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    submittingRef.current = true;
    setSaving(true);

    try {
      if (editingUser) {
        const updated = await updateOrganizationUser(
          editingUser.id,
          {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            email: email.trim(),
            role,
            is_active: isActive,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        onSaved(updated, true);
      } else {
        const created = await createOrganizationUser(
          {
            username: username.trim(),
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            email: email.trim(),
            password,
            role,
            is_active: true,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        onSaved(created, false);
      }

      onClose();
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError(extractApiError(err, 'No se pudo guardar el usuario.'));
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
      aria-labelledby="user-modal-title"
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
              <Users className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="user-modal-title"
                className="max-w-none truncate text-base font-medium text-ink"
              >
                {isEdit ? 'Editar Usuario' : 'Nuevo Usuario'}
              </h2>
              <p className="truncate text-xs text-muted">
                Pertenece exclusivamente a tu organización
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            aria-label="Cerrar formulario de usuario"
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
          id="user-form-modal-form"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex-1 space-y-4 overflow-y-auto p-5"
        >
          {!isOnline && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-pill border border-accent/50 bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-ink"
            >
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                Sin conexión a internet. Recupera señal para crear o modificar usuarios.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="user-first-name"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Nombre
              </label>
              <input
                ref={firstNameInputRef}
                id="user-first-name"
                type="text"
                value={firstName}
                maxLength={USER_FIELD_LIMITS.firstNameMax}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  clearFieldError('firstName');
                }}
                placeholder="Ej. Carlos"
                aria-invalid={Boolean(fieldErrors.firstName)}
                aria-describedby={fieldErrors.firstName ? 'user-first-name-error' : undefined}
                className={`field-input ${fieldErrors.firstName ? 'border-bad' : ''}`}
              />
              {fieldErrors.firstName && (
                <p id="user-first-name-error" role="alert" className="mt-1 text-xs text-bad">
                  {fieldErrors.firstName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="user-last-name"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Apellido
              </label>
              <input
                ref={lastNameInputRef}
                id="user-last-name"
                type="text"
                value={lastName}
                maxLength={USER_FIELD_LIMITS.lastNameMax}
                onChange={(e) => {
                  setLastName(e.target.value);
                  clearFieldError('lastName');
                }}
                placeholder="Ej. Ramírez"
                aria-invalid={Boolean(fieldErrors.lastName)}
                aria-describedby={fieldErrors.lastName ? 'user-last-name-error' : undefined}
                className={`field-input ${fieldErrors.lastName ? 'border-bad' : ''}`}
              />
              {fieldErrors.lastName && (
                <p id="user-last-name-error" role="alert" className="mt-1 text-xs text-bad">
                  {fieldErrors.lastName}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="user-username"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Nombre de usuario <span className="text-bad">*</span>
              </label>
              <input
                ref={usernameInputRef}
                id="user-username"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={username}
                maxLength={USER_FIELD_LIMITS.usernameMax}
                onChange={(e) => {
                  setUsername(e.target.value);
                  clearFieldError('username');
                  if (error) setError(null);
                }}
                disabled={isEdit}
                placeholder="Ej. tecnico_norte"
                aria-invalid={Boolean(fieldErrors.username)}
                aria-describedby={
                  fieldErrors.username
                    ? 'user-username-error'
                    : !isEdit
                      ? 'user-username-hint'
                      : undefined
                }
                className={`field-input measured ${fieldErrors.username ? 'border-bad' : ''}`}
              />
              {fieldErrors.username ? (
                <p id="user-username-error" role="alert" className="mt-1 text-xs text-bad">
                  {fieldErrors.username}
                </p>
              ) : (
                !isEdit && (
                  <p id="user-username-hint" className="mt-1 text-xs text-muted">
                    Sin espacios; mínimo 3 caracteres (letras, números y . _ @ + -).
                  </p>
                )
              )}
            </div>

            <div>
              <label
                htmlFor="user-role"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Rol <span className="text-bad">*</span>
              </label>
              <select
                id="user-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                disabled={isSelf}
                className="field-input"
              >
                <option value="TECHNICIAN">Técnico</option>
                <option value="RECEPTION">Recepción</option>
                <option value="ADMIN">Administrador</option>
              </select>
              {isSelf && (
                <p className="mt-1 text-xs text-muted">
                  No puedes cambiar tu propio rol de administrador.
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="user-email"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Correo electrónico
            </label>
            <input
              ref={emailInputRef}
              id="user-email"
              type="email"
              value={email}
              maxLength={USER_FIELD_LIMITS.emailMax}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError('email');
              }}
              placeholder="usuario@empresa.com"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'user-email-error' : undefined}
              className={`field-input ${fieldErrors.email ? 'border-bad' : ''}`}
            />
            {fieldErrors.email && (
              <p id="user-email-error" role="alert" className="mt-1 text-xs text-bad">
                {fieldErrors.email}
              </p>
            )}
          </div>

          {!isEdit && (
            <div>
              <label
                htmlFor="user-password"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Contraseña inicial <span className="text-bad">*</span>
              </label>
              <div className="relative">
                <input
                  ref={passwordInputRef}
                  id="user-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  maxLength={USER_FIELD_LIMITS.passwordMax}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError('password');
                    if (error) setError(null);
                  }}
                  placeholder="Mínimo 8 caracteres"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? 'user-password-error' : 'user-password-hint'
                  }
                  className={`field-input pr-12 ${fieldErrors.password ? 'border-bad' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={showPassword}
                  className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:text-ink sm:h-9 sm:w-9"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password ? (
                <p id="user-password-error" role="alert" className="mt-1 text-xs text-bad">
                  {fieldErrors.password}
                </p>
              ) : (
                <p id="user-password-hint" className="mt-1 text-xs text-muted">
                  Entre 8 y 128 caracteres.
                </p>
              )}
            </div>
          )}

          {isEdit && !isSelf && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-pill border border-rule bg-paper-3 px-3.5 py-2.5 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-rule-2 accent-accent"
              />
              <span>
                {role === 'RECEPTION'
                  ? 'Cuenta activa (puede iniciar sesión y gestionar recepción de taller y clientes)'
                  : role === 'ADMIN'
                    ? 'Cuenta activa (puede iniciar sesión, administrar la organización y operar en campo y taller)'
                    : 'Cuenta activa (puede iniciar sesión, recibir asignaciones y operar en taller)'}
              </span>
            </label>
          )}
        </form>

        {/* Pie fijo siempre accesible */}
        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-rule px-5 py-4 safe-bottom">
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            className="btn-secondary whitespace-nowrap"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="user-form-modal-form"
            disabled={saving || !isOnline}
            className="btn-primary whitespace-nowrap"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                <span>Guardando…</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>{isEdit ? 'Guardar cambios' : 'Crear usuario'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
