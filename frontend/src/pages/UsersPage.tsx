import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Edit3,
  KeyRound,
  Loader2,
  Mail,
  Plus,
  Power,
  RefreshCw,
  Save,
  Search,
  Shield,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import {
  createOrganizationUser,
  extractApiError,
  fetchOrganizationUsers,
  resetOrganizationUserPassword,
  updateOrganizationUser,
} from '../services/api';
import { USER_ROLE_LABELS, type OrganizationUser, type UserRole } from '../types';

type RoleFilter = 'ALL' | UserRole;
type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const { isOnline } = useSync();

  const [users, setUsers] = useState<OrganizationUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modal de creación / edición de usuario
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<OrganizationUser | null>(null);
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('TECHNICIAN');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Modal de restablecimiento de contraseña
  const [resetTarget, setResetTarget] = useState<OrganizationUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingReset, setSavingReset] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchOrganizationUsers();
      setUsers(data);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo cargar la lista de usuarios.'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers, isOnline]);

  const counts = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.is_active).length;
    const technicians = users.filter((u) => u.role === 'TECHNICIAN').length;
    const admins = users.filter((u) => u.role === 'ADMIN').length;
    return { total, active, inactive: total - active, technicians, admins };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !u.is_active) return false;
      if (statusFilter === 'INACTIVE' && u.is_active) return false;
      if (!q) return true;
      const haystack = [u.full_name, u.username, u.email, u.first_name, u.last_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [users, search, roleFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingUser(null);
    setUsername('');
    setFirstName('');
    setLastName('');
    setEmail('');
    setRole('TECHNICIAN');
    setPassword('');
    setIsActive(true);
    setFormError(null);
    setFormModalOpen(true);
  };

  const openEditModal = (target: OrganizationUser) => {
    setEditingUser(target);
    setUsername(target.username);
    setFirstName(target.first_name || '');
    setLastName(target.last_name || '');
    setEmail(target.email || '');
    setRole(target.role);
    setPassword('');
    setIsActive(target.is_active);
    setFormError(null);
    setFormModalOpen(true);
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!editingUser) {
      if (!username.trim()) {
        setFormError('El nombre de usuario es obligatorio.');
        return;
      }
      if (password.length < 8) {
        setFormError('La contraseña inicial debe tener al menos 8 caracteres.');
        return;
      }
    }

    setSavingForm(true);
    try {
      if (editingUser) {
        const updated = await updateOrganizationUser(editingUser.id, {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          role,
          is_active: isActive,
        });
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        setFeedback({
          type: 'ok',
          text: `Usuario "${updated.full_name}" actualizado correctamente.`,
        });
      } else {
        const created = await createOrganizationUser({
          username: username.trim(),
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          password,
          role,
          is_active: true,
        });
        setUsers((prev) => [...prev, created]);
        setFeedback({
          type: 'ok',
          text: `Usuario "${created.full_name}" (${USER_ROLE_LABELS[created.role]}) creado correctamente.`,
        });
      }
      setFormModalOpen(false);
    } catch (err) {
      setFormError(extractApiError(err, 'No se pudo guardar el usuario.'));
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleActive = async (target: OrganizationUser) => {
    if (!isOnline) return;
    if (target.id === currentUser?.id) return;

    setTogglingId(target.id);
    setFeedback(null);
    const nextActive = !target.is_active;
    try {
      const updated = await updateOrganizationUser(target.id, { is_active: nextActive });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setFeedback({
        type: 'ok',
        text: nextActive
          ? `Cuenta "${updated.username}" reactivada correctamente.`
          : `Cuenta "${updated.username}" desactivada. Ya no podrá iniciar sesión.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo cambiar el estado de la cuenta.'),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const openResetModal = (target: OrganizationUser) => {
    setResetTarget(target);
    setNewPassword('');
    setConfirmPassword('');
    setResetError(null);
  };

  const handleSubmitReset = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);

    if (newPassword.length < 8) {
      setResetError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Las contraseñas no coinciden.');
      return;
    }

    setSavingReset(true);
    try {
      await resetOrganizationUserPassword(resetTarget.id, newPassword);
      setFeedback({
        type: 'ok',
        text: `Contraseña de "${resetTarget.username}" restablecida correctamente.`,
      });
      setResetTarget(null);
    } catch (err) {
      setResetError(extractApiError(err, 'No se pudo restablecer la contraseña.'));
    } finally {
      setSavingReset(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">
              Usuarios y Roles
            </h1>
            <span className="inline-flex items-center rounded-pill border border-accent bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
              Admin
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Administra técnicos y administradores dentro de tu organización.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={!isOnline || loading}
            className="btn-secondary whitespace-nowrap"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            disabled={!isOnline}
            className="btn-primary whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Usuario</span>
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs font-medium text-accent">
          <CloudOff className="h-4 w-4 shrink-0" />
          <span>
            La administración de usuarios y contraseñas requiere conexión a internet.
          </span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-card border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-ok bg-ok-soft text-ok'
              : 'border-bad bg-bad-soft text-bad'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="rounded-pill p-1 transition-colors duration-micro hover:bg-paper-3"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Franja resumen */}
      <section className="panels grid-cols-2 sm:grid-cols-4">
        <div className="p-4">
          <p className="text-xs font-medium text-muted">Total usuarios</p>
          <p className="measured mt-1.5 text-2xl font-medium text-ink">
            {loading ? '—' : counts.total}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted">Técnicos</p>
          <p className="measured mt-1.5 text-2xl font-medium text-cool">
            {loading ? '—' : counts.technicians}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted">Administradores</p>
          <p className="measured mt-1.5 text-2xl font-medium text-accent">
            {loading ? '—' : counts.admins}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted">Activos</p>
          <p className="measured mt-1.5 text-2xl font-medium text-ok">
            {loading ? '—' : counts.active}
          </p>
        </div>
      </section>

      {/* Buscador y filtros */}
      <div className="surface-card space-y-3 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, usuario o correo…"
            className="field-input pl-10 pr-9"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-pill p-1 text-muted transition-colors duration-micro hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Todos los roles' },
                { id: 'TECHNICIAN', label: 'Técnicos' },
                { id: 'ADMIN', label: 'Administradores' },
              ] as const
            ).map((tab) => {
              const active = roleFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro ${
                    active
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'ACTIVE', label: 'Activos' },
                { id: 'INACTIVE', label: 'Inactivos' },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`whitespace-nowrap rounded-pill border px-2.5 py-1.5 text-xs font-medium transition-colors duration-micro ${
                    active
                      ? 'border-rule-2 bg-paper-3 text-ink'
                      : 'border-transparent text-muted hover:bg-paper-3 hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tabla de operadores y roles */}
      {loading ? (
        <div className="surface-card overflow-hidden">
          <div className="divide-y divide-rule">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex animate-pulse items-center justify-between gap-4 px-4 py-3.5">
                <div className="space-y-2">
                  <div className="h-4 w-44 rounded-pill bg-paper-3" />
                  <div className="h-3 w-28 rounded-pill bg-paper-3" />
                </div>
                <div className="h-7 w-32 rounded-pill bg-paper-3" />
              </div>
            ))}
          </div>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="surface-card border-dashed px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-rule bg-paper-3 text-muted">
            <Users className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-base font-medium text-ink">
            Sin usuarios para los filtros actuales
          </h2>
          <p className="mt-1 text-xs text-muted">
            Ajusta la búsqueda o crea un nuevo usuario en tu organización.
          </p>
        </div>
      ) : (
        <>
          {/* Vista tabular (escritorio / tableta) */}
          <div className="surface-card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule bg-paper-3">
                    <th className="px-4 py-2.5 text-xs font-medium text-muted">Operador</th>
                    <th className="px-4 py-2.5 text-xs font-medium text-muted">Usuario</th>
                    <th className="px-4 py-2.5 text-xs font-medium text-muted">Correo</th>
                    <th className="px-4 py-2.5 text-xs font-medium text-muted">Rol</th>
                    <th className="px-4 py-2.5 text-xs font-medium text-muted">Estado</th>
                    <th className="px-4 py-2.5 text-right text-xs font-medium text-muted">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    const isBusy = togglingId === u.id;
                    const isUserAdmin = u.role === 'ADMIN';
                    return (
                      <tr
                        key={u.id}
                        className={`transition-colors duration-micro hover:bg-paper-3 ${
                          !u.is_active ? 'opacity-70' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-ink">
                              {u.full_name}
                            </span>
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
                            <span className="inline-flex max-w-[220px] items-center gap-1.5 text-xs text-ink-2">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-muted" />
                              <span className="truncate">{u.email}</span>
                            </span>
                          ) : (
                            <span className="text-xs text-muted">Sin correo</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${
                              isUserAdmin
                                ? 'border-accent bg-accent-soft text-accent'
                                : 'border-cool bg-cool-soft text-cool'
                            }`}
                          >
                            {isUserAdmin ? (
                              <Shield className="h-3 w-3 shrink-0" />
                            ) : (
                              <Wrench className="h-3 w-3 shrink-0" />
                            )}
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
                              onClick={() => openEditModal(u)}
                              disabled={!isOnline || isBusy}
                              className="btn-secondary !min-h-[32px] whitespace-nowrap px-2.5 py-1 text-xs"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Editar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openResetModal(u)}
                              disabled={!isOnline || isBusy}
                              className="btn-secondary !min-h-[32px] whitespace-nowrap px-2.5 py-1 text-xs"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>Contraseña</span>
                            </button>

                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(u)}
                                disabled={!isOnline || isBusy}
                                className={`inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro disabled:opacity-50 ${
                                  u.is_active
                                    ? 'border-accent bg-accent-soft text-accent hover:opacity-90'
                                    : 'border-ok bg-ok-soft text-ok hover:opacity-90'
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

          {/* Vista compacta móvil */}
          <div className="panels grid-cols-1 md:hidden">
            {filteredUsers.map((u) => {
              const isSelf = u.id === currentUser?.id;
              const isBusy = togglingId === u.id;
              const isUserAdmin = u.role === 'ADMIN';
              return (
                <article
                  key={u.id}
                  className={`flex flex-col gap-3 p-4 ${!u.is_active ? 'opacity-70' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-sm font-medium text-ink">{u.full_name}</h2>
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
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${
                          isUserAdmin
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-cool bg-cool-soft text-cool'
                        }`}
                      >
                        {isUserAdmin ? (
                          <Shield className="h-3 w-3 shrink-0" />
                        ) : (
                          <Wrench className="h-3 w-3 shrink-0" />
                        )}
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

                  {u.email && (
                    <p className="flex items-center gap-2 text-xs text-ink-2">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate">{u.email}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule pt-3">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      disabled={!isOnline || isBusy}
                      className="btn-secondary !min-h-[34px] whitespace-nowrap px-3 py-1.5 text-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openResetModal(u)}
                      disabled={!isOnline || isBusy}
                      className="btn-secondary !min-h-[34px] whitespace-nowrap px-3 py-1.5 text-xs"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Contraseña</span>
                    </button>

                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(u)}
                        disabled={!isOnline || isBusy}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro disabled:opacity-50 ${
                          u.is_active
                            ? 'border-accent bg-accent-soft text-accent hover:opacity-90'
                            : 'border-ok bg-ok-soft text-ok hover:opacity-90'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>
                          {isBusy ? 'Actualizando…' : u.is_active ? 'Desactivar' : 'Activar'}
                        </span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Crear / Editar Usuario */}
      {formModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-modal-title"
          onClick={() => {
            if (!savingForm) setFormModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-paper/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-card border border-rule-2 bg-paper-2"
          >
            <div className="flex items-center justify-between border-b border-rule px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
                  <Users className="h-4 w-4" />
                </span>
                <div>
                  <h2 id="user-modal-title" className="text-base font-medium text-ink">
                    {editingUser ? 'Editar Usuario' : 'Nuevo Usuario'}
                  </h2>
                  <p className="text-xs text-muted">
                    Pertenece exclusivamente a tu organización
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                disabled={savingForm}
                aria-label="Cerrar"
                className="rounded-pill p-1.5 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitForm(e)} className="space-y-4 p-5">
              {formError && (
                <div
                  role="alert"
                  className="rounded-pill border border-bad bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
                >
                  {formError}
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
                    id="user-first-name"
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Ej. Carlos"
                    className="field-input"
                  />
                </div>
                <div>
                  <label
                    htmlFor="user-last-name"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Apellido
                  </label>
                  <input
                    id="user-last-name"
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Ej. Ramírez"
                    className="field-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="user-username"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Username <span className="text-bad">*</span>
                  </label>
                  <input
                    id="user-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={Boolean(editingUser)}
                    placeholder="Ej. tecnico_norte"
                    required
                    className="field-input measured"
                  />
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
                    disabled={editingUser?.id === currentUser?.id}
                    className="field-input"
                  >
                    <option value="TECHNICIAN">Técnico (TECHNICIAN)</option>
                    <option value="ADMIN">Administrador (ADMIN)</option>
                  </select>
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
                  id="user-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@empresa.com"
                  className="field-input"
                />
              </div>

              {!editingUser && (
                <div>
                  <label
                    htmlFor="user-password"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Contraseña inicial <span className="text-bad">*</span>
                  </label>
                  <input
                    id="user-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    minLength={8}
                    required
                    className="field-input"
                  />
                </div>
              )}

              {editingUser && editingUser.id !== currentUser?.id && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-pill border border-rule bg-paper-3 px-3.5 py-2.5 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded border-rule-2 accent-accent"
                  />
                  <span>Cuenta activa (puede iniciar sesión y recibir asignaciones)</span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-rule pt-4">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  disabled={savingForm}
                  className="btn-secondary whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="btn-primary whitespace-nowrap"
                >
                  {savingForm ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Guardando…</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>{editingUser ? 'Guardar cambios' : 'Crear usuario'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Restablecer Contraseña */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
          onClick={() => {
            if (!savingReset) setResetTarget(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-paper/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-card border border-rule-2 bg-paper-2"
          >
            <div className="flex items-center justify-between border-b border-rule px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <h2 id="reset-modal-title" className="text-base font-medium text-ink">
                    Restablecer contraseña
                  </h2>
                  <p className="text-xs text-muted">
                    Usuario:{' '}
                    <span className="measured text-ink-2">@{resetTarget.username}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                disabled={savingReset}
                aria-label="Cerrar"
                className="rounded-pill p-1.5 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitReset(e)} className="space-y-4 p-5">
              {resetError && (
                <div
                  role="alert"
                  className="rounded-pill border border-bad bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
                >
                  {resetError}
                </div>
              )}

              <div>
                <label
                  htmlFor="reset-new-password"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Nueva contraseña <span className="text-bad">*</span>
                </label>
                <input
                  id="reset-new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  minLength={8}
                  required
                  className="field-input"
                />
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Confirmar contraseña <span className="text-bad">*</span>
                </label>
                <input
                  id="reset-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  minLength={8}
                  required
                  className="field-input"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-rule pt-4">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  disabled={savingReset}
                  className="btn-secondary whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingReset}
                  className="btn-primary whitespace-nowrap"
                >
                  {savingReset ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Actualizando…</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      <span>Actualizar contraseña</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
