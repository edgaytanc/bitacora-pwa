import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  deleteServiceLogDraft,
  getServiceLogDraft,
  saveServiceLogDraft,
  type LocalClient,
  type LocalServiceAssignment,
  type LocalServiceLog,
  type LocalServiceLogDraft,
  type LocalServicePhoto,
} from '../../db/indexedDb';
import { useSync } from '../../context/SyncContext';
import { useAuth } from '../../context/AuthContext';
import { extractApiError, isAbortError } from '../../services/api';
import { markAssignmentInProgressOfflineFirst } from '../../utils/assignmentStatus';
import {
  DEFAULT_CHECKLIST_ITEMS,
  type ChecklistItem,
  type EquipmentInfo,
  type ServiceType,
} from '../../types';
import type { CapturedPhotoItem } from '../../components/CameraCapture';
import type { SignaturePadHandle } from '../../components/SignaturePad';
import type {
  FieldErrors,
  ValidationField,
  WizardChecklistItem,
  WizardStep,
} from './types';

export type AssignmentLoadState = 'idle' | 'loading' | 'not_found' | 'ready';

function createDefaultChecklist(): WizardChecklistItem[] {
  return DEFAULT_CHECKLIST_ITEMS.map((item, idx) => ({
    ...item,
    id: `default-${idx}`,
    isDefault: true,
  }));
}

function hydrateChecklist(items?: ChecklistItem[]): WizardChecklistItem[] {
  if (!Array.isArray(items) || items.length === 0) {
    return createDefaultChecklist();
  }
  const defaultLabels = new Set(DEFAULT_CHECKLIST_ITEMS.map((i) => i.label));
  return items.map((item, idx) => {
    const existingId = (item as Partial<WizardChecklistItem>).id;
    const isDefault = idx < DEFAULT_CHECKLIST_ITEMS.length && defaultLabels.has(item.label);
    return {
      label: item.label,
      checked: Boolean(item.checked),
      ...(item.note ? { note: item.note } : {}),
      id: existingId || (isDefault ? `default-${idx}` : `custom-${idx}-${crypto.randomUUID()}`),
      isDefault,
    };
  });
}

function serializeChecklist(items: WizardChecklistItem[]): ChecklistItem[] {
  return items.map(({ label, checked, note }) => ({
    label,
    checked,
    ...(note ? { note } : {}),
  }));
}

export function useServiceLogWizard() {
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const [searchParams] = useSearchParams();
  const { user, isAdmin } = useAuth();
  const { isOnline, syncNow, refreshClients, refreshAssignments, syncSingleAssignment } =
    useSync();

  const stateAssignment =
    (routeLocation.state as { assignment?: LocalServiceAssignment } | null)?.assignment ?? null;
  const assignmentParam = searchParams.get('assignment') || stateAssignment?.id || null;
  const draftKey = assignmentParam ? `assignment:${assignmentParam}` : 'new';

  // Retornar null explícito cuando no existe en caché para distinguirlo de undefined (cargando)
  const cachedAssignmentQuery = useLiveQuery(
    async (): Promise<LocalServiceAssignment | null> => {
      if (!assignmentParam) return null;
      const found = await db.serviceAssignments.get(assignmentParam);
      return found ?? null;
    },
    [assignmentParam]
  );

  const [manualAssignment, setManualAssignment] = useState<LocalServiceAssignment | null>(null);
  const linkedAssignment =
    stateAssignment ?? (cachedAssignmentQuery ?? null) ?? manualAssignment ?? null;
  const prefilledAssignmentIdRef = useRef<string | null>(null);

  const assignmentLoadState: AssignmentLoadState = useMemo(() => {
    if (!assignmentParam) return 'idle';
    if (stateAssignment) return 'ready';
    if (cachedAssignmentQuery === undefined) return 'loading';
    if (cachedAssignmentQuery === null) return 'not_found';
    return 'ready';
  }, [assignmentParam, stateAssignment, cachedAssignmentQuery]);

  const [retryingAssignment, setRetryingAssignment] = useState(false);
  const [assignmentSyncError, setAssignmentSyncError] = useState<string | null>(null);
  const assignmentAbortRef = useRef<AbortController | null>(null);

  // Asignaciones locales pendientes / en progreso para selección rápida en Paso 1 (M-01)
  const pendingAssignments = useLiveQuery(async () => {
    const all = await db.serviceAssignments
      .where('status')
      .anyOf(['PENDING', 'IN_PROGRESS'])
      .toArray();
    const filtered = isAdmin
      ? all
      : all.filter((item) => !user?.id || item.technicianId === user.id);
    return filtered.sort((a, b) => {
      const aMs = Date.parse(a.scheduledFor || a.updatedAt);
      const bMs = Date.parse(b.scheduledFor || b.updatedAt);
      const safeA = Number.isFinite(aMs) ? aMs : Number.POSITIVE_INFINITY;
      const safeB = Number.isFinite(bMs) ? bMs : Number.POSITIVE_INFINITY;
      return safeA - safeB;
    });
  }, [isAdmin, user?.id], []);

  const [step, setStep] = useState<WizardStep>(1);
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());

  // Paso 1: Cliente y equipo
  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<LocalClient | null>(null);
  const [loadingClients, setLoadingClients] = useState(false);
  const [clientsError, setClientsError] = useState<string | null>(null);
  const [quickClientModalOpen, setQuickClientModalOpen] = useState(false);

  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serial, setSerial] = useState('');
  const [assetTag, setAssetTag] = useState('');
  const [location, setLocation] = useState('');

  // Paso 2: Servicio, checklist y diagnóstico
  const [serviceType, setServiceType] = useState<ServiceType>('CORRECTIVE');
  const [checklist, setChecklist] = useState<WizardChecklistItem[]>(() =>
    createDefaultChecklist()
  );
  const [customChecklistText, setCustomChecklistText] = useState('');
  const [findings, setFindings] = useState('');
  const [workDone, setWorkDone] = useState('');

  // Paso 3: Fotos y firma
  const [photos, setPhotos] = useState<CapturedPhotoItem[]>([]);
  const [signedByName, setSignedByName] = useState('');
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);

  // Estado de borrador, validaciones y guardado
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null);
  const [hasUserEdited, setHasUserEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // Refs de control, foco y cancelación
  const savingRef = useRef(false);
  const savedSuccessfullyRef = useRef(false);
  const clientsAbortRef = useRef<AbortController | null>(null);
  const signaturePadRef = useRef<SignaturePadHandle | null>(null);
  const clientSectionRef = useRef<HTMLDivElement | null>(null);
  const clientSearchInputRef = useRef<HTMLInputElement | null>(null);
  const findingsRef = useRef<HTMLTextAreaElement | null>(null);
  const signedByNameRef = useRef<HTMLInputElement | null>(null);
  const pendingFocusFieldRef = useRef<ValidationField | null>(null);
  const latestDraftPayloadRef = useRef<LocalServiceLogDraft | null>(null);

  const markDirty = useCallback(() => {
    setHasUserEdited(true);
  }, []);

  const clearFieldError = useCallback((field: ValidationField) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setError(null);
  }, []);

  const focusAndScrollField = useCallback((field: ValidationField) => {
    const focusTarget = () => {
      if (field === 'client') {
        clientSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        clientSearchInputRef.current?.focus({ preventScroll: true });
      } else if (field === 'findings') {
        findingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        findingsRef.current?.focus({ preventScroll: true });
      } else if (field === 'signedByName') {
        signedByNameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        signedByNameRef.current?.focus({ preventScroll: true });
      }
    };
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(focusTarget);
    });
  }, []);

  // Aplicar datos de una asignación (tanto por ruta/param como por selección rápida en Paso 1)
  const applyAssignmentPrefill = useCallback(
    (assignment: LocalServiceAssignment, availableClients: LocalClient[]) => {
      const matchedClient =
        availableClients.find((c) => c.id === assignment.clientId) ??
        ({
          id: assignment.clientId,
          organization: assignment.organization,
          name: assignment.clientName,
          contactName: assignment.clientContactName,
          contactEmail: '',
          phone: assignment.clientPhone,
          address: assignment.clientAddress,
          isActive: true,
          updatedAt: assignment.updatedAt,
        } satisfies LocalClient);

      setSelectedClient(matchedClient);
      setServiceType(assignment.serviceType);
      setBrand(assignment.equipmentInfo?.brand || '');
      setModel(assignment.equipmentInfo?.model || '');
      setSerial(assignment.equipmentInfo?.serial || '');
      setAssetTag(assignment.equipmentInfo?.asset_tag || '');
      const loc = assignment.equipmentInfo?.location || assignment.locationNotes || '';
      setLocation(loc);
      if (assignment.clientContactName) {
        setSignedByName((prev) => prev || assignment.clientContactName);
      }
      clearFieldError('client');
    },
    [clearFieldError]
  );

  const selectPendingAssignment = useCallback(
    (assignment: LocalServiceAssignment) => {
      prefilledAssignmentIdRef.current = assignment.id;
      setManualAssignment(assignment);
      markDirty();
      applyAssignmentPrefill(assignment, clients);

      const nextKey = `assignment:${assignment.id}`;
      const matchedClient =
        clients.find((c) => c.id === assignment.clientId) ??
        ({
          id: assignment.clientId,
          organization: assignment.organization,
          name: assignment.clientName,
          contactName: assignment.clientContactName,
          contactEmail: '',
          phone: assignment.clientPhone,
          address: assignment.clientAddress,
          isActive: true,
          updatedAt: assignment.updatedAt,
        } satisfies LocalClient);
      const loc = assignment.equipmentInfo?.location || assignment.locationNotes || '';

      void (async () => {
        const updatedAssignment = await markAssignmentInProgressOfflineFirst(assignment, {
          isOnline,
          syncSingleAssignment,
        }).catch(() => assignment);

        const baseDraft =
          latestDraftPayloadRef.current ?? (await getServiceLogDraft(draftKey).catch(() => undefined));
        const migratedDraft: LocalServiceLogDraft = {
          key: nextKey,
          step: baseDraft?.step ?? step,
          startedAt: baseDraft?.startedAt ?? startedAt,
          assignmentId: updatedAssignment.id,
          selectedClient: matchedClient,
          brand: updatedAssignment.equipmentInfo?.brand || '',
          model: updatedAssignment.equipmentInfo?.model || '',
          serial: updatedAssignment.equipmentInfo?.serial || '',
          assetTag: updatedAssignment.equipmentInfo?.asset_tag || '',
          location: loc,
          serviceType: updatedAssignment.serviceType,
          checklist: baseDraft?.checklist ?? serializeChecklist(checklist),
          findings: baseDraft?.findings ?? findings,
          workDone: baseDraft?.workDone ?? workDone,
          photos: baseDraft?.photos ?? photos,
          signedByName: baseDraft?.signedByName || updatedAssignment.clientContactName || '',
          signatureBlob: baseDraft?.signatureBlob ?? signatureBlob,
          updatedAt: new Date().toISOString(),
        };

        await db
          .transaction('rw', db.serviceLogDrafts, async () => {
            if (draftKey !== nextKey) {
              await db.serviceLogDrafts.delete(draftKey);
            }
            await db.serviceLogDrafts.put(migratedDraft);
          })
          .catch(() => {});

        navigate(`/new?assignment=${encodeURIComponent(updatedAssignment.id)}`, {
          replace: true,
          state: { assignment: updatedAssignment },
        });
      })();
    },
    [
      applyAssignmentPrefill,
      checklist,
      clients,
      draftKey,
      findings,
      isOnline,
      markDirty,
      navigate,
      photos,
      signatureBlob,
      startedAt,
      step,
      syncSingleAssignment,
      workDone,
    ]
  );

  const unlinkManualAssignment = useCallback(() => {
    const previousKey = draftKey;
    setManualAssignment(null);
    prefilledAssignmentIdRef.current = null;
    markDirty();
    if (previousKey !== 'new') {
      void (async () => {
        const currentDraft =
          latestDraftPayloadRef.current ??
          (await getServiceLogDraft(previousKey).catch(() => undefined));
        await db
          .transaction('rw', db.serviceLogDrafts, async () => {
            await db.serviceLogDrafts.delete(previousKey);
            if (currentDraft) {
              await db.serviceLogDrafts.put({
                ...currentDraft,
                key: 'new',
                assignmentId: null,
                updatedAt: new Date().toISOString(),
              });
            }
          })
          .catch(() => {});
        navigate('/new', { replace: true });
      })();
    }
  }, [draftKey, markDirty, navigate]);

  // Sincronizar asignaciones y reintentar deep-link ?assignment=<id> (A-04)
  const handleRetryAssignmentSync = useCallback(async () => {
    if (!isOnline) {
      setAssignmentSyncError(
        'Sin conexión a internet. Conéctate para descargar esta asignación.'
      );
      return;
    }

    assignmentAbortRef.current?.abort();
    const controller = new AbortController();
    assignmentAbortRef.current = controller;

    setRetryingAssignment(true);
    setAssignmentSyncError(null);
    try {
      await refreshAssignments(controller.signal);
      if (controller.signal.aborted) return;
      if (assignmentParam) {
        const found = await db.serviceAssignments.get(assignmentParam);
        if (!found) {
          setAssignmentSyncError(
            'La asignación no existe en el servidor o no corresponde a tu cuenta.'
          );
        }
      }
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setAssignmentSyncError(
        extractApiError(err, 'No se pudo sincronizar la asignación.')
      );
    } finally {
      if (assignmentAbortRef.current === controller) {
        assignmentAbortRef.current = null;
        setRetryingAssignment(false);
      }
    }
  }, [assignmentParam, isOnline, refreshAssignments]);

  const handleContinueWithoutAssignment = useCallback(() => {
    setAssignmentSyncError(null);
    navigate('/new', { replace: true });
  }, [navigate]);

  // Cancelar refrescos pendientes al desmontar
  useEffect(() => {
    return () => {
      clientsAbortRef.current?.abort();
      clientsAbortRef.current = null;
      assignmentAbortRef.current?.abort();
      assignmentAbortRef.current = null;
    };
  }, []);

  // Recuperar borrador persistido localmente al abrir /new
  useEffect(() => {
    let cancelled = false;
    setDraftLoaded(false);
    setDraftRestoredAt(null);

    void (async () => {
      let draft = await getServiceLogDraft(draftKey);
      // Fallback para borradores heredados guardados bajo 'new' con assignmentId coincidente (CRIT-05)
      if (!draft && assignmentParam) {
        const legacyNew = await getServiceLogDraft('new');
        if (legacyNew && legacyNew.assignmentId === assignmentParam) {
          draft = { ...legacyNew, key: draftKey };
          await db
            .transaction('rw', db.serviceLogDrafts, async () => {
              await db.serviceLogDrafts.put(draft!);
              await db.serviceLogDrafts.delete('new');
            })
            .catch(() => {});
        }
      }
      return draft;
    })()
      .then(async (draft) => {
        if (cancelled) return;
        if (draft) {
          setStep(draft.step);
          setStartedAt(draft.startedAt || new Date().toISOString());
          setSelectedClient(draft.selectedClient ?? null);
          setBrand(draft.brand || '');
          setModel(draft.model || '');
          setSerial(draft.serial || '');
          setAssetTag(draft.assetTag || '');
          setLocation(draft.location || '');
          setServiceType(draft.serviceType || 'CORRECTIVE');
          setChecklist(hydrateChecklist(draft.checklist));
          setFindings(draft.findings || '');
          setWorkDone(draft.workDone || '');
          setPhotos(Array.isArray(draft.photos) ? draft.photos : []);
          setSignedByName(draft.signedByName || '');
          setSignatureBlob(draft.signatureBlob ?? null);
          setDraftRestoredAt(draft.updatedAt);
          setHasUserEdited(true);
          prefilledAssignmentIdRef.current =
            draft.assignmentId ?? assignmentParam ?? '__restored_draft__';

          if (!assignmentParam && draft.assignmentId) {
            const restoredAssign = await db.serviceAssignments.get(draft.assignmentId);
            if (!cancelled && restoredAssign) {
              setManualAssignment(restoredAssign);
            }
          }
        }
      })
      .catch(() => {
        // Continuar sin borrador si el almacenamiento local no pudo leerse
      })
      .finally(() => {
        if (!cancelled) {
          setDraftLoaded(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [draftKey, assignmentParam]);

  // Prellenar cliente, tipo de servicio y equipo al iniciar desde una asignación (funciona offline)
  useEffect(() => {
    if (!draftLoaded) return;
    if (!linkedAssignment) return;
    if (prefilledAssignmentIdRef.current === linkedAssignment.id) return;
    prefilledAssignmentIdRef.current = linkedAssignment.id;

    applyAssignmentPrefill(linkedAssignment, clients);
  }, [draftLoaded, linkedAssignment, clients, applyAssignmentPrefill]);

  // Ejecutar scroll y foco diferido si una validación obligó a cambiar de paso
  useEffect(() => {
    const field = pendingFocusFieldRef.current;
    if (!field) return;
    pendingFocusFieldRef.current = null;
    focusAndScrollField(field);
  }, [step, focusAndScrollField]);

  const hasChecklistChanges = useMemo(() => {
    if (checklist.length !== DEFAULT_CHECKLIST_ITEMS.length) return true;
    return checklist.some(
      (item, idx) =>
        item.checked || item.label !== DEFAULT_CHECKLIST_ITEMS[idx]?.label
    );
  }, [checklist]);

  const hasAnyCapturedData = useMemo(
    () =>
      Boolean(
        selectedClient ||
          manualAssignment ||
          brand.trim() ||
          model.trim() ||
          serial.trim() ||
          assetTag.trim() ||
          location.trim() ||
          findings.trim() ||
          workDone.trim() ||
          photos.length > 0 ||
          signatureBlob ||
          signedByName.trim() ||
          hasChecklistChanges ||
          serviceType !== 'CORRECTIVE'
      ),
    [
      selectedClient,
      manualAssignment,
      brand,
      model,
      serial,
      assetTag,
      location,
      findings,
      workDone,
      photos.length,
      signatureBlob,
      signedByName,
      hasChecklistChanges,
      serviceType,
    ]
  );

  const isDirty = (hasUserEdited || Boolean(draftRestoredAt)) && hasAnyCapturedData;

  const buildDraftPayload = useCallback(
    (overrides?: {
      photos?: CapturedPhotoItem[];
      signatureBlob?: Blob | null;
    }): LocalServiceLogDraft => ({
      key: draftKey,
      step,
      startedAt,
      assignmentId: linkedAssignment?.id ?? assignmentParam ?? null,
      selectedClient,
      brand,
      model,
      serial,
      assetTag,
      location,
      serviceType,
      checklist: serializeChecklist(checklist),
      findings,
      workDone,
      photos: overrides?.photos ?? photos,
      signedByName,
      signatureBlob:
        overrides && 'signatureBlob' in overrides
          ? overrides.signatureBlob
          : signatureBlob,
      updatedAt: new Date().toISOString(),
    }),
    [
      draftKey,
      step,
      startedAt,
      linkedAssignment?.id,
      assignmentParam,
      selectedClient,
      brand,
      model,
      serial,
      assetTag,
      location,
      serviceType,
      checklist,
      findings,
      workDone,
      photos,
      signedByName,
      signatureBlob,
    ]
  );

  useEffect(() => {
    latestDraftPayloadRef.current = buildDraftPayload();
  }, [buildDraftPayload]);

  // Autoguardado de borrador local con debounce de 400 ms
  useEffect(() => {
    if (!draftLoaded || !isDirty || saving || savedSuccessfullyRef.current) return;

    const timer = window.setTimeout(() => {
      if (savedSuccessfullyRef.current) return;
      const payload = buildDraftPayload();
      void saveServiceLogDraft(payload).catch(() => {
        // Ignorar fallo silencioso de cuota en autoguardado
      });
    }, 400);

    return () => {
      window.clearTimeout(timer);
    };
  }, [draftLoaded, isDirty, saving, buildDraftPayload]);

  // Guardado inmediato al adjuntar/quitar fotos o capturar firma
  const handlePhotosChange = useCallback(
    (nextPhotos: CapturedPhotoItem[]) => {
      setPhotos(nextPhotos);
      markDirty();
      if (draftLoaded && !savedSuccessfullyRef.current) {
        const payload = buildDraftPayload({ photos: nextPhotos });
        void saveServiceLogDraft(payload).catch(() => {});
      }
    },
    [buildDraftPayload, draftLoaded, markDirty]
  );

  const handleSignatureChange = useCallback(
    (nextBlob: Blob | null) => {
      setSignatureBlob(nextBlob);
      markDirty();
      if (!nextBlob) {
        clearFieldError('signedByName');
      }
      if (savingRef.current) return;
      if (draftLoaded && !savedSuccessfullyRef.current) {
        const payload = buildDraftPayload({ signatureBlob: nextBlob });
        void saveServiceLogDraft(payload).catch(() => {});
      }
    },
    [buildDraftPayload, clearFieldError, draftLoaded, markDirty]
  );

  const handleDiscardDraft = useCallback(async () => {
    try {
      await deleteServiceLogDraft(draftKey);
    } catch {
      // Continuar reiniciando estado local
    }
    setStep(1);
    setStartedAt(new Date().toISOString());
    setClientSearch('');
    setSelectedClient(null);
    setManualAssignment(null);
    setBrand('');
    setModel('');
    setSerial('');
    setAssetTag('');
    setLocation('');
    setServiceType('CORRECTIVE');
    setChecklist(createDefaultChecklist());
    setCustomChecklistText('');
    setFindings('');
    setWorkDone('');
    setPhotos([]);
    setSignedByName('');
    setSignatureBlob(null);
    signaturePadRef.current?.clear();
    setDraftRestoredAt(null);
    setHasUserEdited(false);
    setError(null);
    setFieldErrors({});
    prefilledAssignmentIdRef.current = null;
  }, [draftKey]);

  // Protección beforeunload (recarga o cierre de pestaña)
  useEffect(() => {
    if (!isDirty || saving || savedSuccessfullyRef.current) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (latestDraftPayloadRef.current && !savedSuccessfullyRef.current) {
        void saveServiceLogDraft(latestDraftPayloadRef.current).catch(() => {});
      }
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty, saving]);

  // Protección de navegación interna (React Router useBlocker)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty &&
      !saving &&
      !savedSuccessfullyRef.current &&
      currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        blocker.reset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [blocker]);

  const proceedBlockedNavigation = useCallback(() => {
    if (latestDraftPayloadRef.current) {
      void saveServiceLogDraft(latestDraftPayloadRef.current).catch(() => {});
    }
    if (blocker.state === 'blocked') {
      blocker.proceed();
    }
  }, [blocker]);

  const resetBlockedNavigation = useCallback(() => {
    if (blocker.state === 'blocked') {
      blocker.reset();
    }
  }, [blocker]);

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

  const handleRefreshClients = useCallback(async () => {
    if (!isOnline) return;

    clientsAbortRef.current?.abort();
    const controller = new AbortController();
    clientsAbortRef.current = controller;

    setLoadingClients(true);
    setClientsError(null);
    try {
      await refreshClients({ force: true, signal: controller.signal });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setClientsError(
        extractApiError(err, 'No se pudo actualizar el catálogo de clientes.')
      );
    } finally {
      if (clientsAbortRef.current === controller) {
        clientsAbortRef.current = null;
        setLoadingClients(false);
      }
    }
  }, [isOnline, refreshClients]);

  const handleSelectClient = useCallback(
    (client: LocalClient) => {
      markDirty();
      setSelectedClient(client);
      if (!signedByName && client.contactName) {
        setSignedByName(client.contactName);
      }
      clearFieldError('client');
    },
    [clearFieldError, markDirty, signedByName]
  );

  const handleClearClient = useCallback(() => {
    markDirty();
    setSelectedClient(null);
  }, [markDirty]);

  const toggleChecklistItem = useCallback(
    (id: string) => {
      markDirty();
      setChecklist((prev) =>
        prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
      );
    },
    [markDirty]
  );

  const toggleAllChecklist = useCallback(() => {
    markDirty();
    setChecklist((prev) => {
      const allChecked = prev.length > 0 && prev.every((item) => item.checked);
      return prev.map((item) => ({ ...item, checked: !allChecked }));
    });
  }, [markDirty]);

  const addCustomChecklistItem = useCallback(() => {
    const label = customChecklistText.trim();
    if (!label) return;
    markDirty();
    setChecklist((prev) => [
      ...prev,
      { id: `custom-${crypto.randomUUID()}`, label, checked: true, isDefault: false },
    ]);
    setCustomChecklistText('');
  }, [customChecklistText, markDirty]);

  const removeChecklistItem = useCallback(
    (id: string) => {
      markDirty();
      setChecklist((prev) => prev.filter((item) => item.id !== id));
    },
    [markDirty]
  );

  const goToStep = useCallback(
    (nextStep: WizardStep) => {
      if (saving || savingRef.current) return;
      setError(null);

      if (nextStep > 1 && !selectedClient) {
        const msg = 'Selecciona un cliente o sede antes de continuar.';
        setFieldErrors((prev) => ({ ...prev, client: msg }));
        if (step !== 1) {
          pendingFocusFieldRef.current = 'client';
          setStep(1);
        } else {
          focusAndScrollField('client');
        }
        return;
      }

      if (nextStep === 3 && !findings.trim()) {
        const msg = 'Describe brevemente los hallazgos o diagnóstico.';
        setFieldErrors((prev) => ({ ...prev, findings: msg }));
        if (step !== 2) {
          pendingFocusFieldRef.current = 'findings';
          setStep(2);
        } else {
          focusAndScrollField('findings');
        }
        return;
      }

      setStep(nextStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [findings, focusAndScrollField, saving, selectedClient, step]
  );

  const handleSave = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setError(null);

    try {
      const resolvedSignatureBlob = signaturePadRef.current
        ? await signaturePadRef.current.flushSignature()
        : signatureBlob;

      if (!selectedClient) {
        const msg = 'Debes seleccionar un cliente o sede antes de guardar.';
        setFieldErrors({ client: msg });
        if (step !== 1) {
          pendingFocusFieldRef.current = 'client';
          setStep(1);
        } else {
          focusAndScrollField('client');
        }
        return;
      }

      if (!findings.trim()) {
        const msg = 'El campo de diagnóstico / hallazgos es obligatorio.';
        setFieldErrors({ findings: msg });
        if (step !== 2) {
          pendingFocusFieldRef.current = 'findings';
          setStep(2);
        } else {
          focusAndScrollField('findings');
        }
        return;
      }

      if (resolvedSignatureBlob && !signedByName.trim()) {
        const msg = 'Ingresa el nombre de quien firma para validar la firma capturada.';
        setFieldErrors({ signedByName: msg });
        if (step !== 3) {
          pendingFocusFieldRef.current = 'signedByName';
          setStep(3);
        } else {
          focusAndScrollField('signedByName');
        }
        return;
      }

      setFieldErrors({});
      setSaving(true);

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
        checklist: serializeChecklist(checklist),
        findings: findings.trim(),
        workDone: workDone.trim(),
        status: resolvedSignatureBlob ? 'SIGNED' : 'DRAFT',
        startedAt,
        finishedAt: now,
        signedByName: signedByName.trim(),
        signatureBlob: resolvedSignatureBlob ?? undefined,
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

      await db.transaction(
        'rw',
        db.serviceLogs,
        db.servicePhotos,
        db.serviceAssignments,
        db.serviceLogDrafts,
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
          await db.serviceLogDrafts.delete(draftKey);
          if (linkedAssignment) {
            const legacyNewDraft = await db.serviceLogDrafts.get('new');
            if (legacyNewDraft && legacyNewDraft.assignmentId === linkedAssignment.id) {
              await db.serviceLogDrafts.delete('new');
            }
          }
        }
      );

      savedSuccessfullyRef.current = true;
      const savedOffline = !navigator.onLine;

      if (!savedOffline) {
        void syncNow();
      }

      navigate(`/logs/${logId}`, {
        replace: true,
        state: {
          justSaved: true,
          savedOffline,
        },
      });
    } catch {
      savedSuccessfullyRef.current = false;
      setError(
        'No se pudo guardar la bitácora localmente. Verifica el espacio de almacenamiento.'
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [
    assetTag,
    brand,
    checklist,
    draftKey,
    findings,
    focusAndScrollField,
    linkedAssignment,
    location,
    model,
    navigate,
    photos,
    selectedClient,
    serial,
    serviceType,
    signatureBlob,
    signedByName,
    startedAt,
    step,
    syncNow,
    user,
    workDone,
  ]);

  const handleBackNavigation = useCallback(() => {
    navigate(linkedAssignment ? '/assignments' : '/');
  }, [linkedAssignment, navigate]);

  return {
    // Contexto y navegación
    isAdmin,
    isOnline,
    step,
    saving,
    error,
    fieldErrors,
    linkedAssignment,
    assignmentLoadState,
    retryingAssignment,
    assignmentSyncError,
    isManualAssignment: Boolean(manualAssignment && !assignmentParam),
    pendingAssignments,
    draftRestoredAt,
    blocker,
    // Paso 1: Cliente y equipo
    clients,
    filteredClients,
    clientSearch,
    setClientSearch,
    selectedClient,
    loadingClients,
    clientsError,
    quickClientModalOpen,
    setQuickClientModalOpen,
    brand,
    setBrand: (val: string) => {
      markDirty();
      setBrand(val);
    },
    model,
    setModel: (val: string) => {
      markDirty();
      setModel(val);
    },
    serial,
    setSerial: (val: string) => {
      markDirty();
      setSerial(val);
    },
    assetTag,
    setAssetTag: (val: string) => {
      markDirty();
      setAssetTag(val);
    },
    location,
    setLocation: (val: string) => {
      markDirty();
      setLocation(val);
    },
    // Paso 2: Servicio, checklist y diagnóstico
    serviceType,
    setServiceType: (val: ServiceType) => {
      markDirty();
      setServiceType(val);
    },
    checklist,
    checkedCount,
    checklistProgress,
    customChecklistText,
    setCustomChecklistText,
    findings,
    setFindings: (val: string) => {
      markDirty();
      setFindings(val);
      clearFieldError('findings');
    },
    workDone,
    setWorkDone: (val: string) => {
      markDirty();
      setWorkDone(val);
    },
    // Paso 3: Evidencia y firma
    photos,
    signedByName,
    setSignedByName: (val: string) => {
      markDirty();
      setSignedByName(val);
      clearFieldError('signedByName');
    },
    signatureBlob,
    // Refs
    signaturePadRef,
    clientSectionRef,
    clientSearchInputRef,
    findingsRef,
    signedByNameRef,
    // Acciones
    goToStep,
    handleSave,
    handleBackNavigation,
    handleDiscardDraft,
    handleRefreshClients,
    handleRetryAssignmentSync,
    handleContinueWithoutAssignment,
    handleSelectClient,
    handleClearClient,
    selectPendingAssignment,
    unlinkManualAssignment,
    toggleChecklistItem,
    toggleAllChecklist,
    addCustomChecklistItem,
    removeChecklistItem,
    handlePhotosChange,
    handleSignatureChange,
    proceedBlockedNavigation,
    resetBlockedNavigation,
  };
}
