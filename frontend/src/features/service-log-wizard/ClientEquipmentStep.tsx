import { useState, type RefObject } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck2,
  ChevronDown,
  ChevronUp,
  Cpu,
  MapPin,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { LocalClient, LocalServiceAssignment } from '../../db/indexedDb';
import { SERVICE_TYPE_LABELS } from '../../types';

const INITIAL_VISIBLE_CLIENTS = 6;
const INITIAL_VISIBLE_ASSIGNMENTS = 4;

interface ClientEquipmentStepProps {
  isAdmin: boolean;
  isOnline: boolean;
  linkedAssignment: LocalServiceAssignment | null;
  pendingAssignments: LocalServiceAssignment[];
  onSelectPendingAssignment: (assignment: LocalServiceAssignment) => void;
  clients: LocalClient[];
  filteredClients: LocalClient[];
  clientSearch: string;
  onClientSearchChange: (value: string) => void;
  selectedClient: LocalClient | null;
  onSelectClient: (client: LocalClient) => void;
  onClearClient: () => void;
  loadingClients: boolean;
  clientsError: string | null;
  onRefreshClients: () => void;
  onOpenQuickClientModal: () => void;
  clientError?: string;
  clientSectionRef: RefObject<HTMLDivElement>;
  clientSearchInputRef: RefObject<HTMLInputElement>;
  brand: string;
  onBrandChange: (value: string) => void;
  model: string;
  onModelChange: (value: string) => void;
  serial: string;
  onSerialChange: (value: string) => void;
  assetTag: string;
  onAssetTagChange: (value: string) => void;
  location: string;
  onLocationChange: (value: string) => void;
}

function formatScheduledTime(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return null;
  }
}

export function ClientEquipmentStep({
  isAdmin,
  isOnline,
  linkedAssignment,
  pendingAssignments,
  onSelectPendingAssignment,
  clients,
  filteredClients,
  clientSearch,
  onClientSearchChange,
  selectedClient,
  onSelectClient,
  onClearClient,
  loadingClients,
  clientsError,
  onRefreshClients,
  onOpenQuickClientModal,
  clientError,
  clientSectionRef,
  clientSearchInputRef,
  brand,
  onBrandChange,
  model,
  onModelChange,
  serial,
  onSerialChange,
  assetTag,
  onAssetTagChange,
  location,
  onLocationChange,
}: ClientEquipmentStepProps) {
  const [assignmentsOpen, setAssignmentsOpen] = useState(true);
  const [showAllAssignments, setShowAllAssignments] = useState(false);
  const [showAllClients, setShowAllClients] = useState(false);

  const visibleAssignments = showAllAssignments
    ? pendingAssignments
    : pendingAssignments.slice(0, INITIAL_VISIBLE_ASSIGNMENTS);

  const isSearching = clientSearch.trim().length > 0;
  const visibleClients =
    showAllClients || isSearching
      ? filteredClients
      : filteredClients.slice(0, INITIAL_VISIBLE_CLIENTS);
  const hiddenCount = filteredClients.length - visibleClients.length;

  return (
    <section className="surface-card space-y-6 p-4 sm:p-6">
      {/* Selector rápido de asignaciones programadas pendientes (M-01) */}
      {!linkedAssignment && pendingAssignments.length > 0 && (
        <div className="space-y-3 border-b border-rule pb-5">
          <button
            type="button"
            onClick={() => setAssignmentsOpen((prev) => !prev)}
            aria-expanded={assignmentsOpen}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left sm:min-h-[36px]"
          >
            <span className="flex items-center gap-2 text-sm font-medium text-ink">
              <CalendarCheck2 className="h-4 w-4 shrink-0 text-accent" />
              <span>¿Atiendes una asignación programada?</span>
              <span className="measured rounded border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                {pendingAssignments.length}
              </span>
            </span>
            {assignmentsOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-muted" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            )}
          </button>

          {assignmentsOpen && (
            <div className="space-y-2">
              <p className="text-xs text-muted">
                Toca una orden para prellenar cliente, tipo de servicio y datos del equipo al instante.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {visibleAssignments.map((assignment) => {
                  const scheduled = formatScheduledTime(assignment.scheduledFor);
                  return (
                    <button
                      key={assignment.id}
                      type="button"
                      onClick={() => onSelectPendingAssignment(assignment)}
                      className="flex min-h-[48px] flex-col items-start gap-1 rounded-pill border border-rule bg-paper-3 px-3.5 py-2.5 text-left transition-colors duration-micro hover:border-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-ink">
                          {assignment.title}
                        </span>
                        <span className="shrink-0 rounded border border-rule-2 bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                          {SERVICE_TYPE_LABELS[assignment.serviceType]}
                        </span>
                      </div>
                      <span className="truncate text-xs text-ink-2">
                        {assignment.clientName}
                      </span>
                      {(scheduled || assignment.locationNotes) && (
                        <span className="measured truncate text-[11px] text-muted">
                          {[scheduled, assignment.locationNotes].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {pendingAssignments.length > INITIAL_VISIBLE_ASSIGNMENTS && (
                <button
                  type="button"
                  onClick={() => setShowAllAssignments((prev) => !prev)}
                  className="btn-secondary w-full text-xs"
                >
                  {showAllAssignments
                    ? 'Ver menos'
                    : `Ver todas (${pendingAssignments.length})`}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Selección de cliente (M-03, M-04) */}
      <div ref={clientSectionRef} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex max-w-none items-center gap-2 text-base font-medium text-ink">
              <Building2 className="h-4 w-4 text-accent" />
              Cliente / Sede <span className="text-bad">*</span>
            </h2>
            <p className="text-xs text-muted">
              Catálogo guardado en este dispositivo para selección instantánea sin red
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {isAdmin && isOnline && (
              <button
                type="button"
                onClick={onOpenQuickClientModal}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-3 py-2 text-xs font-medium text-ink transition-colors duration-micro hover:border-muted hover:bg-paper-3 sm:min-h-[34px] sm:py-1.5"
              >
                <Plus className="h-3.5 w-3.5 text-ok" />
                Nuevo cliente
              </button>
            )}
            {isOnline && (
              <button
                type="button"
                onClick={onRefreshClients}
                disabled={loadingClients}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-3 py-2 text-xs font-medium text-ink transition-colors duration-micro hover:border-muted hover:bg-paper-3 disabled:opacity-50 sm:min-h-[34px] sm:py-1.5"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-cool ${loadingClients ? 'animate-spin motion-reduce:animate-none' : ''}`}
                />
                Actualizar
              </button>
            )}
          </div>
        </div>

        {clientsError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
          >
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{clientsError}</span>
            </span>
            {isOnline && (
              <button
                type="button"
                disabled={loadingClients}
                onClick={onRefreshClients}
                className="min-h-[44px] rounded-pill border border-bad/40 bg-paper-2 px-3 py-2 text-xs font-medium text-bad hover:bg-paper-3 disabled:opacity-50 sm:min-h-[32px] sm:py-1"
              >
                Reintentar
              </button>
            )}
          </div>
        )}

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
              onClick={onClearClient}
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
                ref={clientSearchInputRef}
                type="search"
                value={clientSearch}
                onChange={(e) => {
                  onClientSearchChange(e.target.value);
                  if (showAllClients) setShowAllClients(false);
                }}
                placeholder="Buscar cliente por nombre, contacto o dirección…"
                aria-label="Buscar cliente por nombre, contacto o dirección"
                aria-invalid={Boolean(clientError)}
                aria-describedby={clientError ? 'client-error' : undefined}
                className={`field-input pl-10 ${
                  clientError ? 'border-bad focus-visible:border-bad' : ''
                }`}
              />
            </div>

            {clientError && (
              <p
                id="client-error"
                role="alert"
                className="text-xs font-medium text-bad"
              >
                {clientError}
              </p>
            )}

            {filteredClients.length === 0 ? (
              <div className="rounded-pill bg-paper-3 p-5 text-center text-xs text-muted">
                {clients.length === 0
                  ? 'No hay clientes guardados en este dispositivo. Conéctate a internet y presiona "Actualizar".'
                  : 'Ningún cliente coincide con tu búsqueda.'}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="divide-y divide-rule overflow-hidden rounded-pill border border-rule bg-paper-2">
                  {visibleClients.map((client) => (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => onSelectClient(client)}
                      className="min-h-[48px] w-full bg-paper-2 px-3.5 py-3 text-left transition-colors duration-micro hover:bg-paper-3 active:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                    >
                      <p className="text-sm font-medium text-ink">
                        {client.name}
                      </p>
                      {(client.contactName || client.address) && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
                          {client.contactName && (
                            <span className="truncate">{client.contactName}</span>
                          )}
                          {client.address && (
                            <span className="truncate">{client.address}</span>
                          )}
                        </div>
                      )}
                    </button>
                  ))}
                </div>

                {!isSearching && filteredClients.length > INITIAL_VISIBLE_CLIENTS && (
                  <button
                    type="button"
                    onClick={() => setShowAllClients((prev) => !prev)}
                    className="btn-secondary w-full text-xs"
                  >
                    {showAllClients
                      ? 'Mostrar menos'
                      : `Ver todos (${filteredClients.length} clientes · +${hiddenCount} más)`}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Datos del equipo (M-02, M-03) */}
      <div className="space-y-3.5 border-t border-rule pt-5">
        <div>
          <h2 className="flex max-w-none items-center gap-2 text-base font-medium text-ink">
            <Cpu className="h-4 w-4 text-cool" />
            Datos del equipo
          </h2>
          <p className="text-xs text-muted">
            Opcional — completa solo lo que aplique al equipo
          </p>
        </div>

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
              onChange={(e) => onBrandChange(e.target.value)}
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
              onChange={(e) => onModelChange(e.target.value)}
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
              onChange={(e) => onSerialChange(e.target.value)}
              placeholder="Ej. SN-849201"
              className="field-input measured"
            />
          </div>

          <div>
            <label
              htmlFor="eq-asset-tag"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Etiqueta o número de activo
            </label>
            <input
              id="eq-asset-tag"
              type="text"
              value={assetTag}
              onChange={(e) => onAssetTagChange(e.target.value)}
              placeholder="Ej. ACT-0429"
              className="field-input measured"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="eq-location"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Ubicación en sitio
            </label>
            <input
              id="eq-location"
              type="text"
              value={location}
              onChange={(e) => onLocationChange(e.target.value)}
              placeholder="Ej. Site Planta Baja, Rack 2"
              className="field-input"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
