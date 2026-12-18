import axios from 'axios';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useBlocker } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  FileText,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  extractApiError,
  fetchOrganization,
  isAbortError,
  updateOrganization,
} from '../services/api';
import type { Organization } from '../types';

const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_LOGO_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
const ALLOWED_LOGO_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FormValues {
  name: string;
  tax_id: string;
  phone: string;
  email: string;
  address: string;
}

interface FieldErrors {
  name?: string;
  tax_id?: string;
  phone?: string;
  email?: string;
  address?: string;
  logo?: string;
}

function extractFieldErrorsFrom400(error: unknown): FieldErrors {
  if (!axios.isAxiosError(error) || error.response?.status !== 400) {
    return {};
  }
  const data = error.response.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {};
  }
  const record = data as Record<string, unknown>;
  const mapped: FieldErrors = {};
  const keys: Array<keyof FieldErrors> = [
    'name',
    'tax_id',
    'phone',
    'email',
    'address',
    'logo',
  ];
  for (const key of keys) {
    const val = record[key];
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'string') {
      mapped[key] = val[0];
    } else if (typeof val === 'string' && val.trim()) {
      mapped[key] = val.trim();
    }
  }
  return mapped;
}

interface FeedbackMessage {
  type: 'ok' | 'err';
  text: string;
}

function orgToForm(org: Organization | null | undefined): FormValues {
  return {
    name: org?.name ?? '',
    tax_id: org?.tax_id ?? '',
    phone: org?.phone ?? '',
    email: org?.email ?? '',
    address: org?.address ?? '',
  };
}

function validateLogoFile(file: File): string | null {
  if (file.size > MAX_LOGO_SIZE_BYTES) {
    return 'El logotipo supera el límite de 2 MB. Reduce el peso del archivo o elige otra imagen.';
  }
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_LOGO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasValidMime = !file.type || ALLOWED_LOGO_MIMES.has(file.type.toLowerCase());
  if (!hasValidExt || !hasValidMime) {
    return 'Formato no compatible. Sube una imagen PNG, JPG o WEBP.';
  }
  return null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function OrganizationSettingsPage() {
  const { user, updateOrganization: syncAuthOrganization } = useAuth();
  const { isOnline } = useSync();

  const [org, setOrg] = useState<Organization | null>(() => user?.organization ?? null);
  const [form, setForm] = useState<FormValues>(() => orgToForm(user?.organization));
  const [selectedLogoFile, setSelectedLogoFile] = useState<File | null>(null);
  const [selectedLogoPreviewUrl, setSelectedLogoPreviewUrl] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [logoPreviewError, setLogoPreviewError] = useState(false);

  const [loading, setLoading] = useState(!user?.organization);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reconnectNotice, setReconnectNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const saveAbortRef = useRef<AbortController | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const blockerDialogRef = useRef<HTMLDivElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);
  const hasChangesRef = useRef(false);
  const prevOnlineRef = useRef(isOnline);

  // Limpiar Object URL cuando cambia o se desmonta
  useEffect(() => {
    if (!selectedLogoFile) {
      setSelectedLogoPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedLogoFile);
    setSelectedLogoPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedLogoFile]);

  const loadOrganization = useCallback(
    async (isManual = false) => {
      if (!isOnline) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      // No sobrescribir cambios locales sin guardar al reconectar automáticamente (HIGH-21)
      if (!isManual && hasChangesRef.current) {
        setReconnectNotice(
          'Conexión recuperada; pulsa Actualizar si deseas descartar tus cambios y recargar desde el servidor.'
        );
        setLoading(false);
        setRefreshing(false);
        return;
      }

      fetchAbortRef.current?.abort();
      const controller = new AbortController();
      fetchAbortRef.current = controller;

      if (isManual) {
        setRefreshing(true);
      } else if (!org) {
        setLoading(true);
      }
      setLoadError(null);

      try {
        const fresh = await fetchOrganization(controller.signal);
        if (controller.signal.aborted) return;
        if (!isManual && hasChangesRef.current) {
          setReconnectNotice(
            'Conexión recuperada; pulsa Actualizar si deseas descartar tus cambios y recargar desde el servidor.'
          );
          return;
        }
        setOrg(fresh);
        setForm(orgToForm(fresh));
        setSelectedLogoFile(null);
        setRemoveLogo(false);
        setFieldErrors({});
        setReconnectNotice(null);
        syncAuthOrganization(fresh);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setLoadError(
          extractApiError(err, 'No se pudieron cargar los datos actuales de la empresa.')
        );
      } finally {
        if (fetchAbortRef.current === controller) {
          fetchAbortRef.current = null;
        }
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOnline, syncAuthOrganization]
  );

  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (!wasOnline && isOnline && hasChangesRef.current) {
      setReconnectNotice(
        'Conexión recuperada; pulsa Actualizar si deseas descartar tus cambios y recargar desde el servidor.'
      );
      return;
    }
    void loadOrganization(false);
    return () => {
      fetchAbortRef.current?.abort();
      saveAbortRef.current?.abort();
    };
  }, [isOnline, loadOrganization]);

  const effectivePreviewLogo = useMemo(() => {
    if (selectedLogoPreviewUrl) return selectedLogoPreviewUrl;
    if (removeLogo) return null;
    return org?.logo || null;
  }, [selectedLogoPreviewUrl, removeLogo, org?.logo]);

  useEffect(() => {
    setLogoPreviewError(false);
  }, [effectivePreviewLogo]);

  const visiblePreviewLogo = effectivePreviewLogo && !logoPreviewError ? effectivePreviewLogo : null;

  const hasTextChanges = useMemo(() => {
    const baseline = orgToForm(org);
    return (
      form.name.trim() !== baseline.name.trim() ||
      form.tax_id.trim() !== baseline.tax_id.trim() ||
      form.phone.trim() !== baseline.phone.trim() ||
      form.email.trim() !== baseline.email.trim() ||
      form.address.trim() !== baseline.address.trim()
    );
  }, [form, org]);

  const hasLogoChanges = Boolean(selectedLogoFile) || (removeLogo && Boolean(org?.logo));
  const hasChanges = hasTextChanges || hasLogoChanges;
  hasChangesRef.current = hasChanges;

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasChanges && !saving && currentLocation.pathname !== nextLocation.pathname
  );

  useDialogA11y({
    open: blocker.state === 'blocked',
    containerRef: blockerDialogRef,
    initialFocusRef: keepEditingBtnRef,
    onEscape: () => blocker.reset?.(),
  });

  useEffect(() => {
    if (!hasChanges || saving) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasChanges, saving]);

  const previewCompanyName = form.name.trim() || org?.name || 'TRAZIX';
  const isDefaultBrandName = previewCompanyName.toUpperCase() === 'TRAZIX';
  const simulatedTabTitle = isDefaultBrandName
    ? 'TRAZIX'
    : `${previewCompanyName} — TRAZIX`;
  const simulatedSidebarSubtitle = isDefaultBrandName
    ? 'Servicio en Sitio'
    : 'TRAZIX · Servicio en Sitio';

  const handleFieldChange = (field: keyof FormValues, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (feedback) setFeedback(null);
  };

  const applyLogoFile = (file: File | null | undefined) => {
    if (!file) return;
    const errorMsg = validateLogoFile(file);
    if (errorMsg) {
      setFieldErrors((prev) => ({ ...prev, logo: errorMsg }));
      return;
    }
    setFieldErrors((prev) => ({ ...prev, logo: undefined }));
    setFeedback(null);
    setRemoveLogo(false);
    setSelectedLogoFile(file);
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    applyLogoFile(file);
    // Permitir volver a elegir el mismo archivo si el usuario lo quita y reintenta
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (!isOnline || saving) return;
    const file = e.dataTransfer.files?.[0];
    applyLogoFile(file);
  };

  const handleRemoveLogo = () => {
    setFieldErrors((prev) => ({ ...prev, logo: undefined }));
    setFeedback(null);
    if (selectedLogoFile) {
      setSelectedLogoFile(null);
      return;
    }
    if (org?.logo) {
      setRemoveLogo(true);
    }
  };

  const handleRestoreLogo = () => {
    setFieldErrors((prev) => ({ ...prev, logo: undefined }));
    setSelectedLogoFile(null);
    setRemoveLogo(false);
  };

  const handleDiscard = () => {
    setForm(orgToForm(org));
    setSelectedLogoFile(null);
    setRemoveLogo(false);
    setFieldErrors({});
    setFeedback(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || !isOnline) return;

    const nextErrors: FieldErrors = {};
    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim();

    if (!trimmedName) {
      nextErrors.name = 'El nombre de la empresa es obligatorio.';
    }
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = 'Ingresa un correo electrónico válido (ej. contacto@empresa.com).';
    }

    if (nextErrors.name || nextErrors.email) {
      setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
      if (nextErrors.name) {
        nameInputRef.current?.focus();
      } else if (nextErrors.email) {
        emailInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setFeedback(null);

    saveAbortRef.current?.abort();
    const controller = new AbortController();
    saveAbortRef.current = controller;
    setSaving(true);

    try {
      const updated = await updateOrganization(
        {
          name: trimmedName,
          tax_id: form.tax_id.trim(),
          phone: form.phone.trim(),
          email: trimmedEmail,
          address: form.address.trim(),
          ...(selectedLogoFile ? { logo: selectedLogoFile } : {}),
          ...(removeLogo && !selectedLogoFile ? { remove_logo: true } : {}),
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      setOrg(updated);
      setForm(orgToForm(updated));
      setSelectedLogoFile(null);
      setRemoveLogo(false);
      setReconnectNotice(null);
      syncAuthOrganization(updated);
      setFeedback({
        type: 'ok',
        text: 'Datos de empresa guardados. El encabezado, favicon y reportes PDF reflejan los cambios de inmediato.',
      });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      const serverFieldErrors = extractFieldErrorsFrom400(err);
      if (Object.keys(serverFieldErrors).length > 0) {
        setFieldErrors(serverFieldErrors);
        if (serverFieldErrors.name) {
          nameInputRef.current?.focus();
        } else if (serverFieldErrors.email) {
          emailInputRef.current?.focus();
        }
      }
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudieron guardar los cambios de la empresa.'),
      });
    } finally {
      if (saveAbortRef.current === controller) {
        saveAbortRef.current = null;
      }
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecera de sección */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="max-w-none text-2xl font-medium tracking-[-0.03em] text-ink">
              Configuración de Empresa
            </h1>
            <span className="inline-flex items-center rounded-pill border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent lg:hidden">
              Admin
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Personaliza la identidad de tu organización en el encabezado, pestaña del navegador y
            reportes PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOrganization(true)}
            disabled={!isOnline || refreshing || saving}
            className="btn-secondary whitespace-nowrap"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Aviso de modo sin conexión */}
      {!isOnline && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-card border border-accent/50 bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          <CloudOff className="h-4 w-4 shrink-0 text-accent" />
          <span>
            Estás sin conexión. Puedes consultar los datos en caché, pero guardar cambios o subir un
            nuevo logotipo requiere conexión a internet.
          </span>
        </div>
      )}

      {/* Aviso tras reconectar con cambios sin guardar (HIGH-21) */}
      {isOnline && reconnectNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-card border border-cool/45 bg-cool-soft px-4 py-3 text-xs font-medium text-cool"
        >
          <span>{reconnectNotice}</span>
          <button
            type="button"
            onClick={() => setReconnectNotice(null)}
            aria-label="Cerrar aviso de reconexión"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill transition-colors duration-micro hover:bg-paper-2/60 lg:h-9 lg:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Error de carga */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-card border border-bad/40 bg-bad-soft px-4 py-3 text-xs font-medium text-bad"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadOrganization(true)}
            disabled={!isOnline || refreshing}
            className="btn-secondary min-h-[44px] whitespace-nowrap px-3 py-1 text-xs sm:min-h-[36px]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      {/* Mensaje de confirmación o error al guardar */}
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-card border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-ok bg-ok-soft text-ok'
              : 'border-bad bg-bad-soft text-bad'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill transition-colors duration-micro hover:bg-paper-3 sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Estado de carga inicial (esqueleto) */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" aria-busy="true">
          <div className="surface-card space-y-5 p-5 sm:p-6 lg:col-span-7">
            <div className="h-5 w-44 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            <div className="space-y-4">
              <div className="h-10 w-full animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
              <div className="h-10 w-2/3 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="h-10 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
                <div className="h-10 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
              </div>
              <div className="h-24 w-full animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
            </div>
          </div>
          <div className="surface-card space-y-5 p-5 sm:p-6 lg:col-span-5">
            <div className="h-5 w-40 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            <div className="h-28 w-full animate-pulse rounded-card bg-paper-3 motion-reduce:animate-none" />
            <div className="h-32 w-full animate-pulse rounded-card bg-paper-3 motion-reduce:animate-none" />
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
          noValidate
        >
          {/* Columna izquierda: Datos fiscales y de contacto */}
          <section className="surface-card p-5 sm:p-6 lg:col-span-7">
            <div className="border-b border-rule pb-4">
              <h2 className="max-w-none text-base font-medium text-ink">Datos de la empresa</h2>
              <p className="mt-0.5 text-xs text-muted">
                Esta información aparece en la cabecera de todos los documentos emitidos por tu
                organización.
              </p>
            </div>

            <div className="mt-5 space-y-4">
              {/* Nombre */}
              <div>
                <label
                  htmlFor="org-name"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Nombre de la empresa <span className="text-bad">*</span>
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    ref={nameInputRef}
                    id="org-name"
                    type="text"
                    required
                    maxLength={200}
                    disabled={!isOnline || saving}
                    value={form.name}
                    onChange={(e) => handleFieldChange('name', e.target.value)}
                    placeholder="Ej. Servicios Técnicos del Pacífico S.A."
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={fieldErrors.name ? 'org-name-error' : undefined}
                    className={`field-input pl-10 ${fieldErrors.name ? 'border-bad' : ''}`}
                  />
                </div>
                {fieldErrors.name && (
                  <p id="org-name-error" role="alert" className="mt-1 text-xs text-bad">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              {/* NIT / RFC */}
              <div>
                <label
                  htmlFor="org-tax-id"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  NIT / RFC{' '}
                  <span className="font-normal text-muted">(identificación fiscal, opcional)</span>
                </label>
                <input
                  id="org-tax-id"
                  type="text"
                  maxLength={50}
                  disabled={!isOnline || saving}
                  value={form.tax_id}
                  onChange={(e) => handleFieldChange('tax_id', e.target.value)}
                  placeholder="Ej. 12345678-9 o STI240101ABC"
                  aria-invalid={Boolean(fieldErrors.tax_id)}
                  aria-describedby={fieldErrors.tax_id ? 'org-tax-id-error' : undefined}
                  className={`field-input measured ${fieldErrors.tax_id ? 'border-bad' : ''}`}
                />
                {fieldErrors.tax_id && (
                  <p id="org-tax-id-error" role="alert" className="mt-1 text-xs text-bad">
                    {fieldErrors.tax_id}
                  </p>
                )}
              </div>

              {/* Teléfono y Correo */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="org-phone"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Teléfono
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      id="org-phone"
                      type="tel"
                      maxLength={50}
                      disabled={!isOnline || saving}
                      value={form.phone}
                      onChange={(e) => handleFieldChange('phone', e.target.value)}
                      placeholder="+502 2200-0000"
                      aria-invalid={Boolean(fieldErrors.phone)}
                      aria-describedby={fieldErrors.phone ? 'org-phone-error' : undefined}
                      className={`field-input pl-10 ${fieldErrors.phone ? 'border-bad' : ''}`}
                    />
                  </div>
                  {fieldErrors.phone && (
                    <p id="org-phone-error" role="alert" className="mt-1 text-xs text-bad">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="org-email"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      ref={emailInputRef}
                      id="org-email"
                      type="email"
                      maxLength={254}
                      disabled={!isOnline || saving}
                      value={form.email}
                      onChange={(e) => handleFieldChange('email', e.target.value)}
                      placeholder="soporte@tuempresa.com"
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? 'org-email-error' : undefined}
                      className={`field-input pl-10 ${fieldErrors.email ? 'border-bad' : ''}`}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p id="org-email-error" role="alert" className="mt-1 text-xs text-bad">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
              </div>

              {/* Dirección */}
              <div>
                <label
                  htmlFor="org-address"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Dirección
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted" />
                  <textarea
                    id="org-address"
                    rows={3}
                    disabled={!isOnline || saving}
                    value={form.address}
                    onChange={(e) => handleFieldChange('address', e.target.value)}
                    placeholder="Calle, número, edificio, zona, ciudad..."
                    aria-invalid={Boolean(fieldErrors.address)}
                    aria-describedby={fieldErrors.address ? 'org-address-error' : undefined}
                    className={`field-input min-h-[88px] resize-y py-2.5 pl-10 ${fieldErrors.address ? 'border-bad' : ''}`}
                  />
                </div>
                {fieldErrors.address && (
                  <p id="org-address-error" role="alert" className="mt-1 text-xs text-bad">
                    {fieldErrors.address}
                  </p>
                )}
              </div>
            </div>

            {/* Barra de acciones del formulario */}
            <div className="mt-6 flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted">
                {hasChanges ? (
                  <span className="font-medium text-accent">
                    Tienes cambios pendientes por guardar.
                  </span>
                ) : (
                  <span>Todos los datos están sincronizados.</span>
                )}
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleDiscard}
                  disabled={!hasChanges || saving}
                  className="btn-secondary whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Descartar</span>
                </button>
                <button
                  type="submit"
                  disabled={!isOnline || !hasChanges || saving}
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
                      <span>Guardar cambios</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Columna derecha: Logotipo y vista previa en tiempo real */}
          <section className="surface-card space-y-5 p-5 sm:p-6 lg:col-span-5">
            <div className="border-b border-rule pb-4">
              <h2 className="max-w-none text-base font-medium text-ink">Logotipo y vista previa</h2>
              <p className="mt-0.5 text-xs text-muted">
                Se aplica en la barra superior, favicon del navegador y encabezados PDF.
              </p>
            </div>

            {/* Vista previa en tiempo real: Barra superior + pestaña de navegador */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-ink-2">Vista previa en barra superior</p>

              {/* Simulación compacta de pestaña del navegador */}
              <div className="overflow-hidden rounded-card border border-rule bg-paper-3">
                <div className="flex items-center gap-2 border-b border-rule bg-paper px-3 py-1.5">
                  <div className="flex items-center gap-1" aria-hidden="true">
                    <span className="h-2 w-2 rounded-full bg-rule-2" />
                    <span className="h-2 w-2 rounded-full bg-rule-2" />
                    <span className="h-2 w-2 rounded-full bg-rule-2" />
                  </div>
                  <div className="flex min-w-0 max-w-[220px] items-center gap-1.5 rounded-t border border-b-0 border-rule bg-paper-2 px-2.5 py-1 text-[11px] text-ink-2">
                    {visiblePreviewLogo ? (
                      <img
                        src={visiblePreviewLogo}
                        alt=""
                        onError={() => setLogoPreviewError(true)}
                        className="h-3.5 w-3.5 shrink-0 rounded-[2px] object-contain"
                      />
                    ) : (
                      <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-accent" />
                    )}
                    <span className="truncate">{simulatedTabTitle}</span>
                  </div>
                </div>

                {/* Simulación de cabecera del sidebar */}
                <div className="flex items-center gap-3 bg-paper-2 px-4 py-3">
                  {visiblePreviewLogo ? (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-pill border border-rule-2 bg-paper-3 p-1">
                      <img
                        src={visiblePreviewLogo}
                        alt={`Vista previa del logo de ${previewCompanyName}`}
                        onError={() => setLogoPreviewError(true)}
                        className="h-full w-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
                      <ClipboardCheck className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{previewCompanyName}</p>
                    <p className="truncate text-xs text-muted">{simulatedSidebarSubtitle}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Zona de carga / gestión de logotipo */}
            <div className="space-y-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (isOnline && !saving) setIsDraggingOver(true);
                }}
                onDragLeave={(e) => {
                  const related = e.relatedTarget as Node | null;
                  if (related && e.currentTarget.contains(related)) return;
                  setIsDraggingOver(false);
                }}
                onDrop={handleDrop}
                className={`rounded-card border border-dashed p-4 transition-colors duration-micro ${
                  isDraggingOver
                    ? 'border-accent bg-accent-soft'
                    : fieldErrors.logo
                      ? 'border-bad bg-bad-soft/40'
                      : 'border-rule-2 bg-paper-3/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="org-logo-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  disabled={!isOnline || saving}
                  onChange={handleFileInputChange}
                  className="sr-only"
                />

                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-card border border-rule bg-paper-2 p-1.5">
                    {visiblePreviewLogo ? (
                      <img
                        src={visiblePreviewLogo}
                        alt="Logotipo actual de la empresa"
                        onError={() => setLogoPreviewError(true)}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <ImagePlus className="h-6 w-6 text-muted" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    {selectedLogoFile ? (
                      <>
                        <p className="truncate text-xs font-medium text-ink">
                          {selectedLogoFile.name}
                        </p>
                        <p className="measured text-xs text-ok">
                          Nuevo archivo listo ({formatFileSize(selectedLogoFile.size)})
                        </p>
                      </>
                    ) : removeLogo ? (
                      <>
                        <p className="text-xs font-medium text-bad">
                          El logotipo se eliminará al guardar
                        </p>
                        <p className="text-xs text-muted">
                          Se restaurará el ícono predeterminado de TRAZIX.
                        </p>
                      </>
                    ) : org?.logo ? (
                      <>
                        <p className="text-xs font-medium text-ink">Logotipo activo</p>
                        <p className="text-xs text-muted">
                          Arrastra otra imagen aquí o elige un archivo para reemplazarlo.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-medium text-ink">Sin logotipo cargado</p>
                        <p className="text-xs text-muted">
                          Arrastra una imagen aquí o selecciona un archivo desde tu dispositivo.
                        </p>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!isOnline || saving}
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-secondary whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {effectivePreviewLogo ? 'Cambiar logotipo' : 'Seleccionar logotipo'}
                    </span>
                  </button>

                  {effectivePreviewLogo && (
                    <button
                      type="button"
                      disabled={!isOnline || saving}
                      onClick={handleRemoveLogo}
                      className="btn-danger whitespace-nowrap"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Quitar</span>
                    </button>
                  )}

                  {removeLogo && org?.logo && !selectedLogoFile && (
                    <button
                      type="button"
                      disabled={!isOnline || saving}
                      onClick={handleRestoreLogo}
                      className="btn-secondary whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Restaurar actual</span>
                    </button>
                  )}
                </div>

                <p className="mt-2.5 text-[11px] text-muted">
                  Formatos admitidos: PNG, JPG o WEBP. Tamaño máximo: 2 MB.
                </p>
              </div>

              {fieldErrors.logo && (
                <p role="alert" className="text-xs font-medium text-bad">
                  {fieldErrors.logo}
                </p>
              )}
            </div>

            {/* Propagación en documentos PDF */}
            <div className="border-t border-rule pt-4">
              <div className="flex items-start gap-2.5 text-xs text-ink-2">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-cool" />
                <div className="space-y-1">
                  <p className="font-medium text-ink">Propagación automática en PDFs</p>
                  <p className="leading-relaxed text-muted">
                    Los cambios de nombre, logotipo, dirección, teléfono y correo se reflejan al
                    instante en la{' '}
                    <span className="text-ink-2">Boleta de Taller</span>, el{' '}
                    <span className="text-ink-2">Acta de Bitácora</span> y el{' '}
                    <span className="text-ink-2">Reporte Ejecutivo</span>.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </form>
      )}

      {/* Modal de confirmación por cambios sin guardar (HIGH-21) */}
      {blocker.state === 'blocked' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="org-unsaved-changes-title"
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
                    id="org-unsaved-changes-title"
                    className="max-w-none text-base font-medium text-ink"
                  >
                    Tienes cambios sin guardar
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Modificaste los datos o logotipo de tu empresa sin guardar. Si sales ahora, se
                    descartarán los cambios pendientes.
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
