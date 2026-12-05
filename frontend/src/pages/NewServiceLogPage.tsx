import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CloudOff,
  Cpu,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  db,
  type LocalClient,
  type LocalServiceAssignment,
  type LocalServiceLog,
  type LocalServicePhoto,
} from '../db/indexedDb';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_CHECKLIST_ITEMS,
  SERVICE_TYPE_LABELS,
  type ChecklistItem,
  type EquipmentInfo,
  type ServiceType,
} from '../types';
import { CameraCapture, type CapturedPhotoItem } from '../components/CameraCapture';
import { SignaturePad } from '../components/SignaturePad';
import { ClientFormModal } from '../components/ClientFormModal';

const SERVICE_TYPE_META: {
  type: ServiceType;
  desc: string;
  icon: typeof Wrench;
}[] = [
  { type: 'CORRECTIVE', desc: 'Falla o reparación', icon: Wrench },
  { type: 'PREVENTIVE', desc: 'Mantenimiento rutinario', icon: ShieldCheck },
  { type: 'INSTALLATION', desc: 'Despliegue / alta', icon: Settings },
  { type: 'SURVEY', desc: 'Inspección / diagnóstico', icon: ClipboardList },
];

export function NewServiceLogPage() {
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const [searchParams] = useSearchParams();
  const { user, isAdmin } = useAuth();
  const { isOnline, syncNow, refreshClients } = useSync();

  const stateAssignment =
    (routeLocation.state as { assignment?: LocalServiceAssignment } | null)?.assignment ?? null;
  const assignmentParam = searchParams.get('assignment') || stateAssignment?.id || null;

  const cachedAssignment = useLiveQuery(
    () => (assignmentParam ? db.serviceAssignments.get(assignmentParam) : undefined),
    [assignmentParam]
  );
  const linkedAssignment = stateAssignment ?? cachedAssignment ?? null;
  const prefilledAssignmentIdRef = useRef<string | null>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [startedAt] = useState(() => new Date().toISOString());

  // Paso 1: Cliente y equipo
  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<LocalClient | null>(null);
  const [loadingClients, setLoadingClients] = useState(false);
  const [quickClientModalOpen, setQuickClientModalOpen] = useState(false);

  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serial, setSerial] = useState('');
  const [assetTag, setAssetTag] = useState('');
  const [location, setLocation] = useState('');

  // Paso 2: Servicio, checklist y diagnóstico
  const [serviceType, setServiceType] = useState<ServiceType>('CORRECTIVE');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(() =>
    DEFAULT_CHECKLIST_ITEMS.map((item) => ({ ...item }))
  );
  const [customChecklistText, setCustomChecklistText] = useState('');
  const [findings, setFindings] = useState('');
  const [workDone, setWorkDone] = useState('');

  // Paso 3: Fotos y firma
  const [photos, setPhotos] = useState<CapturedPhotoItem[]>([]);
  const [signedByName, setSignedByName] = useState('');
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prellenar cliente, tipo de servicio y equipo al iniciar desde una asignación (funciona offline)
  useEffect(() => {
    if (!linkedAssignment) return;
    if (prefilledAssignmentIdRef.current === linkedAssignment.id) return;
    prefilledAssignmentIdRef.current = linkedAssignment.id;

    const matchedClient =
      clients.find((c) => c.id === linkedAssignment.clientId) ??
      ({
        id: linkedAssignment.clientId,
        organization: linkedAssignment.organization,
        name: linkedAssignment.clientName,
        contactName: linkedAssignment.clientContactName,
        contactEmail: '',
        phone: linkedAssignment.clientPhone,
        address: linkedAssignment.clientAddress,
        isActive: true,
        updatedAt: linkedAssignment.updatedAt,
      } satisfies LocalClient);

    setSelectedClient(matchedClient);
    setServiceType(linkedAssignment.serviceType);
    if (linkedAssignment.equipmentInfo?.brand) setBrand(linkedAssignment.equipmentInfo.brand);
    if (linkedAssignment.equipmentInfo?.model) setModel(linkedAssignment.equipmentInfo.model);
    if (linkedAssignment.equipmentInfo?.serial) setSerial(linkedAssignment.equipmentInfo.serial);
    if (linkedAssignment.equipmentInfo?.asset_tag) {
      setAssetTag(linkedAssignment.equipmentInfo.asset_tag);
    }
    const loc = linkedAssignment.equipmentInfo?.location || linkedAssignment.locationNotes || '';
    if (loc) setLocation(loc);
    if (linkedAssignment.clientContactName) {
      setSignedByName((prev) => prev || linkedAssignment.clientContactName);
    }
  }, [linkedAssignment, clients]);

  const activeClients = useMemo(
    () => clients.filter((c) => c.isActive !== false),
    [clients]
  );

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return activeClients;
    return activeClients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.contactEmail.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [activeClients, clientSearch]);

  const checkedCount = useMemo(
    () => checklist.filter((item) => item.checked).length,
    [checklist]
  );
  const checklistProgress =
    checklist.length > 0 ? Math.round((checkedCount / checklist.length) * 100) : 0;

  const handleRefreshClients = async () => {
    if (!isOnline) return;
    setLoadingClients(true);
    try {
      await refreshClients();
    } finally {
      setLoadingClients(false);
    }
  };

  const toggleChecklistItem = (index: number) => {
    setChecklist((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, checked: !item.checked } : item))
    );
  };

  const toggleAllChecklist = () => {
    const allChecked = checklist.length > 0 && checkedCount === checklist.length;
    setChecklist((prev) => prev.map((item) => ({ ...item, checked: !allChecked })));
  };

  const addCustomChecklistItem = () => {
    const label = customChecklistText.trim();
    if (!label) return;
    setChecklist((prev) => [...prev, { label, checked: true }]);
    setCustomChecklistText('');
  };

  const removeChecklistItem = (index: number) => {
    setChecklist((prev) => prev.filter((_, idx) => idx !== index));
  };

  const goToStep = (nextStep: 1 | 2 | 3) => {
    setError(null);
    if (nextStep > 1 && !selectedClient) {
      setError('Selecciona un cliente o sede antes de continuar.');
      return;
    }
    if (nextStep === 3 && !findings.trim()) {
      setError('Describe brevemente los hallazgos o diagnóstico.');
      return;
    }
    setStep(nextStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async () => {
    setError(null);

    if (!selectedClient) {
      setStep(1);
      setError('Debes seleccionar un cliente.');
      return;
    }
    if (!findings.trim()) {
      setStep(2);
      setError('El campo de diagnóstico / hallazgos es obligatorio.');
      return;
    }
    if (signatureBlob && !signedByName.trim()) {
      setStep(3);
      setError('Ingresa el nombre de quien firma para validar la firma capturada.');
      return;
    }

    setSaving(true);
    try {
      const logId = crypto.randomUUID();
      const now = new Date().toISOString();

      const equipmentInfo: EquipmentInfo = {};
      if (brand.trim()) equipmentInfo.brand = brand.trim();
      if (model.trim()) equipmentInfo.model = model.trim();
      if (serial.trim()) equipmentInfo.serial = serial.trim();
      if (assetTag.trim()) equipmentInfo.asset_tag = assetTag.trim();
      if (location.trim()) equipmentInfo.location = location.trim();

      const technicianName = user
        ? `${user.first_name} ${user.last_name}`.trim() || user.username
        : '';

      const newLog: LocalServiceLog = {
        id: logId,
        clientId: selectedClient.id,
        clientName: selectedClient.name,
        technicianId: user?.id,
        technicianName,
        assignmentId: linkedAssignment?.id ?? null,
        assignmentTitle: linkedAssignment?.title ?? null,
        serviceType,
        equipmentInfo,
        checklist,
        findings: findings.trim(),
        workDone: workDone.trim(),
        status: signatureBlob ? 'SIGNED' : 'SYNCED',
        startedAt,
        finishedAt: now,
        signedByName: signedByName.trim(),
        signatureBlob: signatureBlob ?? undefined,
        signatureUploaded: false,
        syncStatus: 'PENDING',
        syncError: null,
        updatedAt: now,
      };

      const photoRows: LocalServicePhoto[] = photos.map((p) => ({
        id: p.id,
        serviceLogId: logId,
        blob: p.blob,
        tag: p.tag,
        caption: p.caption.trim(),
        uploaded: false,
        createdAt: now,
      }));

      // Guardar inmediatamente en IndexedDB (Offline-First) y actualizar asignación local si aplica
      await db.transaction(
        'rw',
        db.serviceLogs,
        db.servicePhotos,
        db.serviceAssignments,
        async () => {
          await db.serviceLogs.put(newLog);
          if (photoRows.length > 0) {
            await db.servicePhotos.bulkPut(photoRows);
          }
          if (linkedAssignment) {
            await db.serviceAssignments.update(linkedAssignment.id, {
              status: 'COMPLETED',
              pendingStatus: 'COMPLETED',
              latestServiceLogId: logId,
              syncStatus: 'PENDING',
              updatedAt: now,
            });
          }
        }
      );

      // Disparar sincronización en segundo plano si hay conectividad
      if (navigator.onLine) {
        void syncNow();
      }

      navigate(`/logs/${logId}`, { replace: true });
    } catch {
      setError('No se pudo guardar la bitácora localmente. Verifica el espacio de almacenamiento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-20">
      {/* Cabecera superior */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(linkedAssignment ? '/assignments' : '/')}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border border-transparent px-2.5 py-1.5 text-sm font-medium text-ink-2 transition-colors duration-micro hover:border-rule hover:bg-paper-2 hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{linkedAssignment ? 'Volver a asignaciones' : 'Volver al tablero'}</span>
        </button>

        <span className="inline-flex items-center gap-1 rounded-pill border border-rule bg-paper-2 px-2.5 py-1 text-xs font-medium text-ink-2">
          <span>Paso</span>
          <span className="measured text-ink">{step}</span>
          <span>de</span>
          <span className="measured text-ink">3</span>
        </span>
      </div>

      {linkedAssignment && (
        <div className="rounded-card border border-rule border-l-2 border-l-accent bg-paper-2 px-4 py-3 text-xs">
          <p className="font-medium text-ink">
            Atendiendo asignación: {linkedAssignment.title}
          </p>
          {linkedAssignment.summary && (
            <p className="mt-0.5 text-ink-2">
              {linkedAssignment.summary}
            </p>
          )}
          {(linkedAssignment.locationNotes || linkedAssignment.clientAddress) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
              {linkedAssignment.locationNotes && <span>{linkedAssignment.locationNotes}</span>}
              {linkedAssignment.clientAddress && <span>{linkedAssignment.clientAddress}</span>}
            </div>
          )}
        </div>
      )}

      {/* Stepper visual clicable */}
      <div className="space-y-2">
        <div className="panels grid-cols-3">
          {[
            { num: 1 as const, label: 'Cliente y Equipo', short: 'Cliente' },
            { num: 2 as const, label: 'Servicio y Checklist', short: 'Servicio' },
            { num: 3 as const, label: 'Evidencia y Firma', short: 'Evidencia' },
          ].map((item) => {
            const isCurrent = step === item.num;
            const isDone = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => goToStep(item.num)}
                aria-current={isCurrent ? 'step' : undefined}
                className={`flex items-center justify-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-xs font-medium transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus ${
                  isCurrent
                    ? 'bg-accent text-accent-ink'
                    : isDone
                      ? 'bg-ok-soft text-ok'
                      : 'bg-paper-2 text-muted hover:bg-paper-3 hover:text-ink'
                }`}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <span className="measured text-[11px]">{item.num}</span>
                )}
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">{item.short}</span>
              </button>
            );
          })}
        </div>
        <div className="h-1 w-full overflow-hidden rounded-pill bg-paper-3">
          <div
            className="h-full bg-accent"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-card border border-bad bg-bad-soft px-4 py-3 text-xs font-medium text-bad"
        >
          {error}
        </div>
      )}

      {/* PASO 1: Cliente/Sede + Datos del equipo */}
      {step === 1 && (
        <section className="surface-card space-y-6 p-4 sm:p-6">
          {/* Selección de cliente */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-base font-medium text-ink">
                  <Building2 className="h-4 w-4 text-accent" />
                  Cliente / Sede
                </h2>
                <p className="text-xs text-muted">
                  Catálogo sincronizado en IndexedDB para selección instantánea sin red
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isAdmin && isOnline && (
                  <button
                    type="button"
                    onClick={() => setQuickClientModalOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-2.5 py-1.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-muted hover:bg-paper-3"
                  >
                    <Plus className="h-3.5 w-3.5 text-ok" />
                    Nuevo cliente
                  </button>
                )}
                {isOnline && (
                  <button
                    type="button"
                    onClick={() => void handleRefreshClients()}
                    disabled={loadingClients}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-2.5 py-1.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-muted hover:bg-paper-3 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-cool ${loadingClients ? 'animate-spin' : ''}`}
                    />
                    Actualizar
                  </button>
                )}
              </div>
            </div>

            {selectedClient ? (
              <div className="flex items-center justify-between gap-3 rounded-pill bg-accent-soft p-4 ring-1 ring-accent/40">
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-sm font-medium text-ink">
                    {selectedClient.name}
                  </p>
                  {selectedClient.contactName && (
                    <p className="truncate text-xs text-ink-2">
                      Contacto: {selectedClient.contactName}
                    </p>
                  )}
                  {selectedClient.address && (
                    <p className="flex items-center gap-1 truncate text-xs text-muted">
                      <MapPin className="h-3 w-3 shrink-0 text-accent" />
                      {selectedClient.address}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedClient(null)}
                  className="btn-secondary shrink-0 px-3 text-xs"
                >
                  Cambiar
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    type="search"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Buscar cliente por nombre, contacto o dirección…"
                    className="field-input pl-10"
                  />
                </div>

                {filteredClients.length === 0 ? (
                  <div className="rounded-pill bg-paper-3 p-5 text-center text-xs text-muted">
                    {clients.length === 0
                      ? 'No hay clientes en caché local. Conéctate a internet y presiona "Actualizar".'
                      : 'Ningún cliente coincide con tu búsqueda.'}
                  </div>
                ) : (
                  <div className="max-h-60 divide-y divide-rule overflow-y-auto rounded-pill bg-paper-3">
                    {filteredClients.map((client) => (
                      <button
                        key={client.id}
                        type="button"
                        onClick={() => {
                          setSelectedClient(client);
                          if (!signedByName && client.contactName) {
                            setSignedByName(client.contactName);
                          }
                          setError(null);
                        }}
                        className="w-full px-3.5 py-3 text-left transition-colors duration-micro hover:bg-paper-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                      >
                        <p className="text-sm font-medium text-ink">
                          {client.name}
                        </p>
                        {(client.contactName || client.address) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
                            {client.contactName && <span className="truncate">{client.contactName}</span>}
                            {client.address && <span className="truncate">{client.address}</span>}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Datos del equipo */}
          <div className="space-y-3.5 border-t border-rule pt-5">
            <h2 className="flex items-center gap-2 text-base font-medium text-ink">
              <Cpu className="h-4 w-4 text-cool" />
              Datos del equipo
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="eq-brand"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Marca
                </label>
                <input
                  id="eq-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Ej. Dell, HP, Carrier"
                  className="field-input"
                />
              </div>

              <div>
                <label
                  htmlFor="eq-model"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Modelo
                </label>
                <input
                  id="eq-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="Ej. OptiPlex 7090"
                  className="field-input"
                />
              </div>

              <div>
                <label
                  htmlFor="eq-serial"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Número de serie
                </label>
                <input
                  id="eq-serial"
                  type="text"
                  value={serial}
                  onChange={(e) => setSerial(e.target.value)}
                  placeholder="Ej. SN-849201"
                  className="field-input measured"
                />
              </div>

              <div>
                <label
                  htmlFor="eq-asset-tag"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Etiqueta / Activo (asset_tag)
                </label>
                <input
                  id="eq-asset-tag"
                  type="text"
                  value={assetTag}
                  onChange={(e) => setAssetTag(e.target.value)}
                  placeholder="Ej. ACT-0429"
                  className="field-input measured"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="eq-location"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Ubicación en sitio (opcional)
                </label>
                <input
                  id="eq-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ej. Site Planta Baja, Rack 2"
                  className="field-input"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* PASO 2: Tipo de servicio + Checklist interactivo + Hallazgos */}
      {step === 2 && (
        <section className="surface-card space-y-6 p-4 sm:p-6">
          {/* Tipo de servicio */}
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-medium text-ink">
              <Wrench className="h-4 w-4 text-accent" />
              Tipo de servicio
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {SERVICE_TYPE_META.map(({ type, desc, icon: Icon }) => {
                const active = serviceType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setServiceType(type)}
                    aria-pressed={active}
                    className={`flex flex-col items-start rounded-pill p-3.5 text-left ring-1 transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      active
                        ? 'bg-accent text-accent-ink ring-accent'
                        : 'bg-paper-3 text-ink ring-rule hover:bg-paper-2 hover:ring-rule-2'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? 'text-accent-ink' : 'text-accent'}`}
                    />
                    <span className="mt-2 text-xs font-medium">{SERVICE_TYPE_LABELS[type]}</span>
                    <span
                      className={`mt-0.5 text-[11px] ${
                        active ? 'text-accent-ink' : 'text-muted'
                      }`}
                    >
                      {desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Checklist interactivo con progreso visual */}
          <div className="space-y-3 border-t border-rule pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-medium text-ink">
                  Checklist de inspección
                </h2>
                <p className="text-xs text-muted">
                  <span className="measured text-ink">{checkedCount}</span> de{' '}
                  <span className="measured text-ink">{checklist.length}</span> puntos verificados (
                  <span className="measured text-ink">{checklistProgress}%</span>)
                </p>
              </div>
              <button
                type="button"
                onClick={toggleAllChecklist}
                className="whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-2.5 py-1.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-muted hover:bg-paper-3"
              >
                {checkedCount === checklist.length && checklist.length > 0
                  ? 'Desmarcar todo'
                  : 'Marcar todo'}
              </button>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-pill bg-paper-3">
              <div
                className="h-full bg-ok"
                style={{ width: `${checklistProgress}%` }}
              />
            </div>

            <div className="space-y-2">
              {checklist.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className={`flex items-center gap-2 rounded-pill border transition-colors duration-micro ${
                    item.checked
                      ? 'border-ok bg-ok-soft'
                      : 'border-rule bg-paper-2 hover:bg-paper-3'
                  }`}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={item.checked}
                    onClick={() => toggleChecklistItem(idx)}
                    className="flex flex-1 items-center gap-3 px-3.5 py-3 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors duration-micro ${
                        item.checked
                          ? 'border-ok bg-ok text-accent-ink'
                          : 'border-rule-2 bg-paper-3'
                      }`}
                    >
                      {item.checked && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className={item.checked ? 'text-ink' : 'text-ink-2'}>
                      {item.label}
                    </span>
                  </button>

                  {idx >= DEFAULT_CHECKLIST_ITEMS.length && (
                    <button
                      type="button"
                      onClick={() => removeChecklistItem(idx)}
                      aria-label="Eliminar punto del checklist"
                      className="mr-2 rounded-pill p-1.5 text-muted transition-colors duration-micro hover:bg-bad-soft hover:text-bad"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={customChecklistText}
                onChange={(e) => setCustomChecklistText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomChecklistItem();
                  }
                }}
                placeholder="Agregar punto personalizado al checklist…"
                className="field-input flex-1 py-2 text-xs"
              />
              <button
                type="button"
                onClick={addCustomChecklistItem}
                className="btn-secondary shrink-0 px-3 py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </button>
            </div>
          </div>

          {/* Hallazgos y trabajo realizado */}
          <div className="space-y-4 border-t border-rule pt-5">
            <div>
              <label
                htmlFor="log-findings"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Diagnóstico / Hallazgos <span className="text-bad">*</span>
              </label>
              <textarea
                id="log-findings"
                rows={3}
                value={findings}
                onChange={(e) => {
                  setFindings(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Describe el problema encontrado o el estado inicial del equipo…"
                required
                className="field-input resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="log-work-done"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Trabajo realizado
              </label>
              <textarea
                id="log-work-done"
                rows={3}
                value={workDone}
                onChange={(e) => setWorkDone(e.target.value)}
                placeholder="Acciones ejecutadas, refacciones aplicadas, recomendaciones…"
                className="field-input resize-y"
              />
            </div>
          </div>
        </section>
      )}

      {/* PASO 3: Fotos + Firma + Resumen previo al guardado */}
      {step === 3 && (
        <section className="surface-card space-y-6 p-4 sm:p-6">
          <CameraCapture photos={photos} onChange={setPhotos} maxPhotos={3} />

          <div className="border-t border-rule pt-5">
            <SignaturePad
              signedByName={signedByName}
              onSignedByNameChange={setSignedByName}
              signatureBlob={signatureBlob}
              onSignatureChange={setSignatureBlob}
            />
          </div>

          {/* Resumen rápido antes de guardar */}
          <div className="rounded-pill bg-paper-3 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">
                <span>
                  <span className="text-muted">Cliente:</span>{' '}
                  <span className="font-medium text-ink">{selectedClient?.name}</span>
                </span>
                <span>
                  <span className="text-muted">Servicio:</span>{' '}
                  <span className="font-medium text-ink">{SERVICE_TYPE_LABELS[serviceType]}</span>
                </span>
                <span>
                  <span className="text-muted">Checklist:</span>{' '}
                  <span className="measured font-medium text-ink">
                    {checkedCount}/{checklist.length}
                  </span>
                </span>
                <span>
                  <span className="text-muted">Fotos:</span>{' '}
                  <span className="measured font-medium text-ink">{photos.length}</span>
                </span>
              </div>

              {!isOnline && (
                <span className="inline-flex items-center gap-1 font-medium text-accent">
                  <CloudOff className="h-3.5 w-3.5" />
                  Se guardará en cola offline
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Barra fija inferior de navegación / guardado */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper-2 px-3 py-3 safe-bottom lg:left-64">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as 1 | 2)}
              className="btn-secondary"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Anterior</span>
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => goToStep((step + 1) as 2 | 3)}
              className="btn-primary flex-1 sm:flex-none sm:px-6"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="btn-primary flex-1 sm:flex-none sm:px-6"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Guardando…</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{isOnline ? 'Guardar y Sincronizar' : 'Guardar Offline'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
      <ClientFormModal
        open={quickClientModalOpen}
        onClose={() => setQuickClientModalOpen(false)}
        onSaved={(newClient) => {
          setSelectedClient(newClient);
          if (!signedByName && newClient.contactName) {
            setSignedByName(newClient.contactName);
          }
          setError(null);
        }}
      />
    </div>
  );
}
