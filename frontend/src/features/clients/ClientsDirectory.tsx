import {
  CheckCircle2,
  Database,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Power,
  User,
} from 'lucide-react';
import type { LocalClient } from '../../db/indexedDb';
import { toTelHref } from './useClientsManagement';

interface ClientsDirectoryProps {
  clients: LocalClient[];
  isOnline: boolean;
  isRefreshing: boolean;
  togglingId: string | null;
  lastCacheUpdatedAt: string | null;
  canToggleStatus?: boolean;
  onEdit: (client: LocalClient) => void;
  onToggleStatus: (client: LocalClient) => void;
}

export function ClientsDirectory({
  clients,
  isOnline,
  isRefreshing,
  togglingId,
  lastCacheUpdatedAt,
  canToggleStatus = true,
  onEdit,
  onToggleStatus,
}: ClientsDirectoryProps) {
  return (
    <div
      aria-busy={isRefreshing}
      className={`surface-card overflow-hidden ${
        isRefreshing ? 'opacity-75 transition-opacity duration-micro' : ''
      }`}
    >
      {/* Tabla de escritorio */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-rule bg-paper-3 text-xs font-medium text-muted">
              <th scope="col" className="px-4 py-2.5 font-medium">
                Cliente
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Contacto
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Teléfono
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Dirección
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Estado
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {clients.map((client) => {
              const isAct = client.isActive !== false;
              const isBusy = togglingId === client.id;
              return (
                <tr
                  key={client.id}
                  className={`transition-colors duration-micro hover:bg-paper-3 ${
                    !isAct ? 'bg-paper-3/45' : ''
                  }`}
                >
                  <td className="px-4 py-3 align-middle">
                    <span className="font-medium text-ink">{client.name}</span>
                  </td>

                  <td className="px-4 py-3 align-middle">
                    {client.contactName || client.contactEmail ? (
                      <div className="space-y-0.5">
                        {client.contactName && (
                          <p className="text-xs font-medium text-ink-2">{client.contactName}</p>
                        )}
                        {client.contactEmail && (
                          <a
                            href={`mailto:${client.contactEmail}`}
                            className="inline-block max-w-[220px] truncate text-xs text-muted transition-colors duration-micro hover:text-accent hover:underline"
                          >
                            {client.contactEmail}
                          </a>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-muted">Sin dato</span>
                    )}
                  </td>

                  <td className="px-4 py-3 align-middle">
                    {client.phone ? (
                      <a
                        href={toTelHref(client.phone)}
                        className="measured whitespace-nowrap text-xs text-ink-2 transition-colors duration-micro hover:text-accent hover:underline"
                      >
                        {client.phone}
                      </a>
                    ) : (
                      <span className="text-xs text-muted">Sin dato</span>
                    )}
                  </td>

                  <td className="max-w-xs px-4 py-3 align-middle">
                    {client.address ? (
                      <span className="line-clamp-2 text-xs text-ink-2">{client.address}</span>
                    ) : (
                      <span className="text-xs text-muted">Sin dato</span>
                    )}
                  </td>

                  <td className="px-4 py-3 align-middle">
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${
                        isAct
                          ? 'border-ok bg-ok-soft text-ok'
                          : 'border-rule bg-paper-3 text-muted'
                      }`}
                    >
                      {isAct && <CheckCircle2 className="h-3 w-3" />}
                      {isAct ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>

                  <td className="px-4 py-3 text-right align-middle">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit(client)}
                        disabled={!isOnline || isBusy}
                        className="btn-secondary min-h-[36px] whitespace-nowrap px-2.5 py-1 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>

                      {canToggleStatus && (
                        <button
                          type="button"
                          onClick={() => onToggleStatus(client)}
                          disabled={!isOnline || isBusy}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro disabled:cursor-not-allowed disabled:opacity-50 ${
                            isAct
                              ? 'border-bad/40 bg-bad-soft text-bad hover:bg-bad/15'
                              : 'border-ok/40 bg-ok-soft text-ok hover:bg-ok/15'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          <span>
                            {isBusy ? 'Actualizando…' : isAct ? 'Desactivar' : 'Activar'}
                          </span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Filas apiladas en móvil */}
      <div className="divide-y divide-rule md:hidden">
        {clients.map((client) => {
          const isAct = client.isActive !== false;
          const isBusy = togglingId === client.id;
          return (
            <article key={client.id} className={`space-y-3 p-4 ${!isAct ? 'bg-paper-3/45' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <h2 className="max-w-none text-sm font-medium text-ink">{client.name}</h2>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${
                    isAct
                      ? 'border-ok bg-ok-soft text-ok'
                      : 'border-rule bg-paper-3 text-muted'
                  }`}
                >
                  {isAct && <CheckCircle2 className="h-3 w-3" />}
                  {isAct ? 'Activo' : 'Inactivo'}
                </span>
              </div>

              {(client.contactName ||
                client.contactEmail ||
                client.phone ||
                client.address) && (
                <ul className="m-0 list-none space-y-1 p-0 text-xs text-ink-2">
                  {client.contactName && (
                    <li className="flex items-center gap-2 py-0.5">
                      <User className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate">{client.contactName}</span>
                    </li>
                  )}
                  {client.contactEmail && (
                    <li>
                      <a
                        href={`mailto:${client.contactEmail}`}
                        className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-pill px-2 -mx-2 text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-accent hover:underline"
                      >
                        <Mail className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <span className="truncate">{client.contactEmail}</span>
                      </a>
                    </li>
                  )}
                  {client.phone && (
                    <li>
                      <a
                        href={toTelHref(client.phone)}
                        className="measured inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-pill px-2 -mx-2 text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-accent hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <span className="truncate">{client.phone}</span>
                      </a>
                    </li>
                  )}
                  {client.address && (
                    <li className="flex items-start gap-2 py-0.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="line-clamp-2">{client.address}</span>
                    </li>
                  )}
                </ul>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-rule pt-3">
                <button
                  type="button"
                  onClick={() => onEdit(client)}
                  disabled={!isOnline || isBusy}
                  className="btn-secondary min-h-[44px] whitespace-nowrap px-3 py-1.5 text-xs sm:min-h-[36px]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Editar</span>
                </button>

                {canToggleStatus && (
                  <button
                    type="button"
                    onClick={() => onToggleStatus(client)}
                    disabled={!isOnline || isBusy}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[36px] ${
                      isAct
                        ? 'border-bad/40 bg-bad-soft text-bad hover:bg-bad/15'
                        : 'border-ok/40 bg-ok-soft text-ok hover:bg-ok/15'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{isBusy ? 'Actualizando…' : isAct ? 'Desactivar' : 'Activar'}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Sello discreto de última actualización en caché offline */}
      {lastCacheUpdatedAt && (
        <div className="flex items-center justify-between gap-2 border-t border-rule bg-paper-3/60 px-4 py-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 shrink-0 text-cool" />
            <span>
              Caché offline actualizada:{' '}
              <span className="measured font-medium text-ink-2">{lastCacheUpdatedAt}</span>
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
