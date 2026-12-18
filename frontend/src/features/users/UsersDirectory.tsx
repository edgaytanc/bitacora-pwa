import {
  CheckCircle2,
  Clock,
  Edit3,
  KeyRound,
  Mail,
  Power,
  Shield,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { USER_ROLE_LABELS, type OrganizationUser, type UserRole } from '../../types';
import { formatLastLogin } from './useUsersManagement';

function getRoleBadgeClasses(role: UserRole): string {
  if (role === 'ADMIN') return 'border-accent/40 bg-accent-soft text-accent';
  if (role === 'RECEPTION') return 'border-rule-2 bg-paper-3 text-ink';
  return 'border-cool/40 bg-cool-soft text-cool';
}

function RoleIcon({ role }: { role: UserRole }) {
  if (role === 'ADMIN') return <Shield className="h-3 w-3 shrink-0" />;
  if (role === 'RECEPTION') return <UserCheck className="h-3 w-3 shrink-0 text-accent" />;
  return <Wrench className="h-3 w-3 shrink-0" />;
}

interface UsersDirectoryProps {
  users: OrganizationUser[];
  currentUserId?: string;
  isOnline: boolean;
  isRefreshing: boolean;
  togglingId: string | null;
  onEdit: (user: OrganizationUser) => void;
  onResetPassword: (user: OrganizationUser) => void;
  onToggleStatus: (user: OrganizationUser) => void;
}

export function UsersDirectory({
  users,
  currentUserId,
  isOnline,
  isRefreshing,
  togglingId,
  onEdit,
  onResetPassword,
  onToggleStatus,
}: UsersDirectoryProps) {
  return (
    <div
      aria-busy={isRefreshing}
      className={isRefreshing ? 'opacity-75 transition-opacity duration-micro' : ''}
    >
      {/* Vista tabular exclusiva de escritorio (lg+ para evitar overflow horizontal en tabletas) */}
      <div className="surface-card hidden overflow-hidden lg:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule bg-paper-3">
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Operador
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Usuario
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Correo
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Último acceso
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Rol
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Estado
                </th>
                <th scope="col" className="px-4 py-2.5 text-right text-xs font-medium text-muted">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                const isBusy = togglingId === u.id;
                const lastLoginLabel = formatLastLogin(u.last_login);
                return (
                  <tr
                    key={u.id}
                    className={`transition-colors duration-micro hover:bg-paper-3 ${
                      !u.is_active ? 'bg-paper-3/45' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{u.full_name}</span>
                        {isSelf && (
                          <span className="inline-flex shrink-0 items-center rounded-pill border border-rule-2 bg-paper-3 px-1.5 py-0.5 text-xs font-medium text-muted">
                            Tú
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="measured text-xs text-ink-2">@{u.username}</span>
                    </td>
                    <td className="px-4 py-3">
                      {u.email ? (
                        <a
                          href={`mailto:${u.email}`}
                          className="inline-flex max-w-[200px] items-center gap-1.5 text-xs text-ink-2 transition-colors duration-micro hover:text-accent hover:underline"
                        >
                          <Mail className="h-3.5 w-3.5 shrink-0 text-muted" />
                          <span className="truncate">{u.email}</span>
                        </a>
                      ) : (
                        <span className="text-xs text-muted">Sin correo</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`measured whitespace-nowrap text-xs ${
                          u.last_login ? 'text-ink-2' : 'text-muted'
                        }`}
                      >
                        {lastLoginLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${getRoleBadgeClasses(u.role)}`}
                      >
                        <RoleIcon role={u.role} />
                        {USER_ROLE_LABELS[u.role]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-xs font-medium ${
                          u.is_active
                            ? 'bg-ok-soft text-ok'
                            : 'border border-rule bg-paper-3 text-muted'
                        }`}
                      >
                        {u.is_active && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                        {u.is_active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEdit(u)}
                          disabled={!isOnline || isBusy}
                          className="btn-secondary min-h-[36px] whitespace-nowrap px-2.5 py-1 text-xs"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onResetPassword(u)}
                          disabled={!isOnline || isBusy}
                          className="btn-secondary min-h-[36px] whitespace-nowrap px-2.5 py-1 text-xs"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Contraseña</span>
                        </button>

                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => onToggleStatus(u)}
                            disabled={!isOnline || isBusy}
                            className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro disabled:cursor-not-allowed disabled:opacity-50 ${
                              u.is_active
                                ? 'border-bad/40 bg-bad-soft text-bad hover:bg-bad/15'
                                : 'border-ok/40 bg-ok-soft text-ok hover:bg-ok/15'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>
                              {isBusy ? 'Actualizando…' : u.is_active ? 'Desactivar' : 'Activar'}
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
      </div>

      {/* Vista de tarjetas para móvil y tableta (< 1024px) */}
      <div className="panels grid-cols-1 lg:hidden">
        {users.map((u) => {
          const isSelf = u.id === currentUserId;
          const isBusy = togglingId === u.id;
          const lastLoginLabel = formatLastLogin(u.last_login);
          return (
            <article
              key={u.id}
              className={`flex flex-col gap-3 p-4 ${!u.is_active ? 'bg-paper-3/45' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="max-w-none truncate text-sm font-medium text-ink">
                      {u.full_name}
                    </h2>
                    {isSelf && (
                      <span className="inline-flex items-center rounded-pill border border-rule-2 bg-paper-3 px-1.5 py-0.5 text-xs font-medium text-muted">
                        Tú
                      </span>
                    )}
                  </div>
                  <p className="measured mt-0.5 text-xs text-muted">@{u.username}</p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${getRoleBadgeClasses(u.role)}`}
                  >
                    <RoleIcon role={u.role} />
                    {USER_ROLE_LABELS[u.role]}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-xs font-medium ${
                      u.is_active
                        ? 'bg-ok-soft text-ok'
                        : 'border border-rule bg-paper-3 text-muted'
                    }`}
                  >
                    {u.is_active && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                    {u.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </div>
              </div>

              <div className="space-y-1 text-xs text-ink-2">
                {u.email && (
                  <a
                    href={`mailto:${u.email}`}
                    className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-pill px-2 -mx-2 text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-accent hover:underline sm:min-h-[32px]"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <span className="truncate">{u.email}</span>
                  </a>
                )}
                <p className="flex items-center gap-2 text-muted">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Últ. acceso:{' '}
                    <span className={`measured ${u.last_login ? 'text-ink-2' : 'text-muted'}`}>
                      {lastLoginLabel}
                    </span>
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule pt-3">
                <button
                  type="button"
                  onClick={() => onEdit(u)}
                  disabled={!isOnline || isBusy}
                  className="btn-secondary min-h-[44px] whitespace-nowrap px-3 py-1.5 text-xs sm:min-h-[36px]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Editar</span>
                </button>

                <button
                  type="button"
                  onClick={() => onResetPassword(u)}
                  disabled={!isOnline || isBusy}
                  className="btn-secondary min-h-[44px] whitespace-nowrap px-3 py-1.5 text-xs sm:min-h-[36px]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Contraseña</span>
                </button>

                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => onToggleStatus(u)}
                    disabled={!isOnline || isBusy}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[36px] ${
                      u.is_active
                        ? 'border-bad/40 bg-bad-soft text-bad hover:bg-bad/15'
                        : 'border-ok/40 bg-ok-soft text-ok hover:bg-ok/15'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{isBusy ? 'Actualizando…' : u.is_active ? 'Desactivar' : 'Activar'}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
