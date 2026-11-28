import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Wrench,
} from 'lucide-react';
import { db, type LocalClient, type LocalServiceLog, type LocalServicePhoto } from '../db/indexedDb';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_CHECKLIST_ITEMS,
  SERVICE_TYPE_LABELS,
  type ChecklistItem,
  type ServiceType,
} from '../types';
import { CameraCapture, type CapturedPhotoItem } from '../components/CameraCapture';
import { SignaturePad } from '../components/SignaturePad';

const SERVICE_TYPES: ServiceType[] = ['CORRECTIVE', 'PREVENTIVE', 'INSTALLATION', 'SURVEY'];

export function NewServiceLogPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isOnline, syncNow, refreshClients } = useSync();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [startedAt] = useState(() => new Date().toISOString());

  // Paso 1: Cliente y equipo
  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<LocalClient | null>(null);
  const [loadingClients, setLoadingClients] = useState(false);

  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serial, setSerial] = useState('');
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

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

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

  const addCustomChecklistItem = () => {
    const label = customChecklistText.trim();
    if (!label) return;
    setChecklist((prev) => [...prev, { label, checked: true }]);
    setCustomChecklistText('');
  };

  const goToStep = (nextStep: 1 | 2 | 3) => {
    setError(null);
    if (nextStep > 1 && !selectedClient) {
      setError('Selecciona un cliente antes de continuar.');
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

      const equipmentInfo: Record<string, string> = {};
      if (brand.trim()) equipmentInfo.brand = brand.trim();
      if (model.trim()) equipmentInfo.model = model.trim();
      if (serial.trim()) equipmentInfo.serial = serial.trim();
      if (location.trim()) equipmentInfo.location = location.trim();

      const technicianName = user
        ? `${user.first_name} ${user.last_name}`.trim() || user.username
        : '';

      const newLog: LocalServiceLog = {
        id: logId,
        clientId: selectedClient.id,
        clientName: selectedClient.name,
        technicianName,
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

      // Guardar inmediatamente en IndexedDB (Offline-First)
      await db.transaction('rw', db.serviceLogs, db.servicePhotos, async () => {
        await db.serviceLogs.put(newLog);
        if (photoRows.length > 0) {
          await db.servicePhotos.bulkPut(photoRows);
        }
      });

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
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1 text-sm font-bold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </button>
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Paso {step} de 3
        </span>
      </div>

      {/* Indicador de pasos clicable */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1 as const, label: '1. Cliente' },
          { num: 2 as const, label: '2. Servicio' },
          { num: 3 as const, label: '3. Evidencia' },
        ].map((item) => {
          const isCurrent = step === item.num;
          const isDone = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => goToStep(item.num)}
              className={`rounded-xl px-2 py-2 text-xs font-bold transition ${
                isCurrent
                  ? 'bg-blue-600 text-white shadow-sm'
                  : isDone
                    ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 ring-1 ring-red-200"
        >
          {error}
        </div>
      )}

      {/* PASO 1: Cliente + Equipo */}
      {step === 1 && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
                <Building2 className="h-4 w-4 text-blue-600" />
                Cliente
              </h2>
              {isOnline && (
                <button
                  type="button"
                  onClick={() => void handleRefreshClients()}
                  disabled={loadingClients}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingClients ? 'animate-spin' : ''}`} />
                  Actualizar lista
                </button>
              )}
            </div>

            {selectedClient && (
              <div className="flex items-center justify-between rounded-xl bg-blue-50 px-3.5 py-2.5 ring-1 ring-blue-200">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-blue-950">{selectedClient.name}</p>
                  {selectedClient.address && (
                    <p className="truncate text-xs text-blue-700">{selectedClient.address}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedClient(null)}
                  className="ml-2 shrink-0 text-xs font-bold text-blue-700 underline"
                >
                  Cambiar
                </button>
              </div>
            )}

            {!selectedClient && (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Buscar cliente local..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>

                {filteredClients.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                    {clients.length === 0
                      ? 'No hay clientes en caché local. Conéctate y presiona "Actualizar lista".'
                      : 'Ningún cliente coincide con tu búsqueda.'}
                  </div>
                ) : (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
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
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left transition hover:border-blue-400 hover:bg-blue-50/50 active:scale-[0.99]"
                      >
                        <p className="text-sm font-bold text-slate-900">{client.name}</p>
                        {(client.contactName || client.address) && (
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {[client.contactName, client.address].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Datos del equipo */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <h2 className="text-base font-bold text-slate-900">Datos del equipo</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Marca</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Ej. Dell, HP, Carrier"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Modelo</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="Ej. OptiPlex 7090"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Número de serie
                </label>
                <input
                  type="text"
                  value={serial}
                  onChange={(e) => setSerial(e.target.value)}
                  placeholder="Ej. SN-849201"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ubicación (opcional)
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ej. Site Planta Baja"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* PASO 2: Tipo de servicio + Checklist + Hallazgos */}
      {step === 2 && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          {/* Tipo de servicio */}
          <div className="space-y-2">
            <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
              <Wrench className="h-4 w-4 text-blue-600" />
              Tipo de servicio
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {SERVICE_TYPES.map((type) => {
                const active = serviceType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setServiceType(type)}
                    className={`rounded-xl px-3 py-3 text-sm font-bold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {SERVICE_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Checklist rápido configurable */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <h2 className="text-base font-bold text-slate-900">Checklist rápido</h2>
            <div className="space-y-2">
              {checklist.map((item, idx) => (
                <button
                  key={`${item.label}-${idx}`}
                  type="button"
                  onClick={() => toggleChecklistItem(idx)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-sm font-medium transition ${
                    item.checked
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                      item.checked
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {item.checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span>{item.label}</span>
                </button>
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
                placeholder="Agregar punto al checklist..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={addCustomChecklistItem}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </button>
            </div>
          </div>

          {/* Hallazgos y trabajo realizado */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div>
              <label
                htmlFor="log-findings"
                className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                Diagnóstico / Hallazgos *
              </label>
              <textarea
                id="log-findings"
                rows={3}
                value={findings}
                onChange={(e) => setFindings(e.target.value)}
                placeholder="Describe el problema encontrado o el estado inicial del equipo..."
                required
                className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="log-work-done"
                className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                Trabajo realizado
              </label>
              <textarea
                id="log-work-done"
                rows={3}
                value={workDone}
                onChange={(e) => setWorkDone(e.target.value)}
                placeholder="Acciones ejecutadas, refacciones aplicadas, recomendaciones..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>
        </section>
      )}

      {/* PASO 3: Fotos + Firma */}
      {step === 3 && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <CameraCapture photos={photos} onChange={setPhotos} maxPhotos={3} />

          <div className="border-t border-slate-100 pt-4">
            <SignaturePad
              signedByName={signedByName}
              onSignedByNameChange={setSignedByName}
              signatureBlob={signatureBlob}
              onSignatureChange={setSignatureBlob}
            />
          </div>
        </section>
      )}

      {/* Barra fija inferior de navegación / guardado */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-3 py-3 backdrop-blur safe-bottom">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as 1 | 2)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => goToStep((step + 1) as 2 | 3)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 active:scale-[0.99] sm:flex-none"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60 sm:flex-none"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>Guardar Bitácora</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
