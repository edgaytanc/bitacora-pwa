import {
  BarChart3,
  Building2,
  CalendarCheck2,
  ClipboardCheck,
  Database,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Shield,
  Users,
  Wrench,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { SyncStatusBadge } from './SyncStatusBadge';
import { ThemeSwitcher } from './ThemeSwitcher';

function getInitials(firstName?: string, lastName?: string, username?: string): string {
  const full = `${firstName || ''} ${lastName || ''}`.trim();
  if (full) {
    const parts = full.split(/\s+/);
    return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
  }
  return (username || 'U').slice(0, 2).toUpperCase();
}

export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const { isOnline, pendingCount, errorCount } = useSync();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout(false);
    navigate('/login', { replace: true });
  };

  const isWizardRoute = location.pathname === '/new';

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name}`.trim()
    : user?.username || 'Técnico';
  const initials = getInitials(user?.first_name, user?.last_name, user?.username);
  const roleLabel = isAdmin ? 'Administrador' : 'Técnico en Campo';

  const pageTitle =
    location.pathname === '/new'
      ? 'Nueva Bitácora'
      : location.pathname.startsWith('/logs/')
        ? 'Detalle de Bitácora'
        : location.pathname === '/assignments'
          ? isAdmin
            ? 'Asignación de Servicios'
            : 'Mis Asignaciones'
          : location.pathname === '/clients'
            ? 'Gestión de Clientes'
            : location.pathname === '/users'
              ? 'Usuarios y Roles'
              : location.pathname === '/reports'
                ? 'Reportes Ejecutivos'
                : isAdmin
                  ? 'Tablero de Supervisión'
                  : 'Mi Operación en Campo';

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 whitespace-nowrap rounded-pill px-3 py-2 text-sm font-medium transition-colors duration-micro ${
      isActive
        ? 'border border-rule-2 bg-paper-3 text-ink'
        : 'border border-transparent text-muted hover:bg-paper-3 hover:text-ink'
    }`;

  return (
    <div className="flex min-h-screen bg-paper text-ink transition-colors duration-short">
      {/* Sidebar fijo en escritorio (lg+) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-rule lg:bg-paper-2">
        {/* Identidad de organización */}
        <div className="flex h-16 items-center gap-3 border-b border-rule px-5">
          <Link to="/" className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">
                {user?.organization?.name || 'Bitácora PWA'}
              </p>
              <p className="truncate text-xs text-muted">
                Servicio en Sitio
              </p>
            </div>
          </Link>
        </div>

        {/* Navegación principal diferenciada por rol */}
        <nav className="flex-1 space-y-6 px-3 py-5" aria-label="Navegación principal">
          <div className="space-y-1">
            <p className="px-3 pb-1 text-xs font-medium text-muted">
              Operación en Campo
            </p>
            <NavLink to="/" end className={navLinkClass}>
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span>{isAdmin ? 'Tablero Operativo' : 'Mis Bitácoras'}</span>
            </NavLink>

            <NavLink to="/assignments" className={navLinkClass}>
              <CalendarCheck2 className="h-4 w-4 shrink-0" />
              <span>{isAdmin ? 'Asignaciones' : 'Mis Asignaciones'}</span>
            </NavLink>

            <NavLink
              to="/new"
              className={({ isActive }) =>
                `mt-2 flex items-center gap-3 whitespace-nowrap rounded-pill border px-3 py-2 text-sm font-medium transition-colors duration-micro ${
                  isActive
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-accent/40 bg-accent-soft text-accent hover:border-accent hover:bg-accent hover:text-accent-ink'
                }`
              }
            >
              <PlusCircle className="h-4 w-4 shrink-0" />
              <span>Nueva Bitácora</span>
            </NavLink>
          </div>

          {isAdmin && (
            <div className="space-y-1 border-t border-rule pt-4">
              <div className="flex items-center justify-between px-3 pb-1">
                <p className="text-xs font-medium text-muted">
                  Administración
                </p>
                <span className="rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                  Admin
                </span>
              </div>

              <NavLink to="/users" className={navLinkClass}>
                <Users className="h-4 w-4 shrink-0" />
                <span>Usuarios</span>
              </NavLink>

              <NavLink to="/clients" className={navLinkClass}>
                <Building2 className="h-4 w-4 shrink-0" />
                <span>Clientes</span>
              </NavLink>

              <NavLink to="/reports" className={navLinkClass}>
                <BarChart3 className="h-4 w-4 shrink-0" />
                <span>Reportes Ejecutivos</span>
              </NavLink>
            </div>
          )}
        </nav>

        {/* Resumen de cola local */}
        <div className="px-3 pb-3">
          <div className="rounded-card border border-rule bg-paper-3 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink-2">
                <Database className="h-3.5 w-3.5 text-cool" />
                Cola Offline
              </span>
              <span
                className={`measured rounded border px-1.5 py-0.5 text-[11px] font-medium ${
                  errorCount > 0
                    ? 'border-bad/30 bg-bad-soft text-bad'
                    : pendingCount > 0
                      ? 'border-accent/30 bg-accent-soft text-accent'
                      : 'border-ok/30 bg-ok-soft text-ok'
                }`}
              >
                {pendingCount} pendiente{pendingCount === 1 ? '' : 's'}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {isOnline
                ? pendingCount > 0
                  ? 'Sincronización automática activa.'
                  : 'IndexedDB sincronizada con el servidor.'
                : 'Modo sin señal: tus cambios se guardan en local.'}
            </p>
          </div>
        </div>

        {/* Perfil de usuario + cerrar sesión */}
        <div className="border-t border-rule p-3">
          <div className="flex items-center gap-3 rounded-pill px-2 py-1.5">
            <div className="measured flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-accent/30 bg-accent-soft text-xs font-medium text-accent">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink">
                {displayName}
              </p>
              <p className="inline-flex items-center gap-1 truncate text-xs text-muted">
                {isAdmin ? (
                  <Shield className="h-3 w-3 shrink-0 text-accent" />
                ) : (
                  <Wrench className="h-3 w-3 shrink-0 text-cool" />
                )}
                {roleLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="rounded-pill p-2 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-bad"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Contenedor derecho (Header + Main) */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-rule bg-paper-2 transition-colors duration-short">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
            {/* Izquierda: Branding en móvil / Título de sección en escritorio */}
            <div className="flex min-w-0 items-center gap-2.5">
              <Link to="/" className="flex min-w-0 items-center gap-2.5 lg:hidden">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium leading-tight text-ink">
                    {user?.organization?.name || 'Bitácora PWA'}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {displayName} ({isAdmin ? 'Admin' : 'Técnico'})
                  </p>
                </div>
              </Link>

              <div className="hidden items-center gap-2.5 lg:flex">
                <p className="text-sm font-medium text-ink">
                  {pageTitle}
                </p>
                <span
                  className={`rounded border px-2 py-0.5 text-xs font-medium ${
                    isAdmin
                      ? 'border-accent/30 bg-accent-soft text-accent'
                      : 'border-cool/30 bg-cool-soft text-cool'
                  }`}
                >
                  {roleLabel}
                </span>
              </div>
            </div>

            {/* Derecha: Estado de red/sync + Selector de tema */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <SyncStatusBadge />
              <div className="hidden sm:block">
                <ThemeSwitcher variant="segmented" />
              </div>
              <div className="sm:hidden">
                <ThemeSwitcher variant="compact" />
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
                className="rounded-pill p-2 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-bad lg:hidden"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main
          className={`mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-6 ${
            isWizardRoute ? 'pb-28' : 'pb-24 lg:pb-10'
          }`}
        >
          <Outlet />
        </main>
      </div>

      {/* Navegación inferior ergonómica para móvil (< lg), oculta en el stepper de /new */}
      {!isWizardRoute && (
        <nav
          aria-label="Navegación móvil"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper-2 safe-bottom lg:hidden"
        >
          <div
            className={`mx-auto grid max-w-md items-center px-2 pt-1.5 ${
              isAdmin ? 'grid-cols-5' : 'grid-cols-4'
            }`}
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                  isActive ? 'text-accent' : 'text-muted hover:text-ink'
                }`
              }
            >
              <LayoutDashboard className="h-5 w-5" />
              <span>Tablero</span>
            </NavLink>

            <NavLink
              to="/assignments"
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                  isActive ? 'text-accent' : 'text-muted hover:text-ink'
                }`
              }
            >
              <CalendarCheck2 className="h-5 w-5" />
              <span>Agenda</span>
            </NavLink>

            <Link
              to="/new"
              className="mx-auto flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-pill border border-accent bg-accent px-3 text-xs font-medium text-accent-ink transition-opacity duration-micro hover:opacity-90"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Nueva</span>
            </Link>

            {isAdmin && (
              <NavLink
                to="/users"
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                    isActive ? 'text-accent' : 'text-muted hover:text-ink'
                  }`
                }
              >
                <Users className="h-5 w-5" />
                <span>Usuarios</span>
              </NavLink>
            )}

            {isAdmin ? (
              <NavLink
                to="/clients"
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                    isActive ? 'text-accent' : 'text-muted hover:text-ink'
                  }`
                }
              >
                <Building2 className="h-5 w-5" />
                <span>Clientes</span>
              </NavLink>
            ) : (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex flex-col items-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium text-muted transition-colors duration-micro hover:text-bad"
              >
                <LogOut className="h-5 w-5" />
                <span>Salir</span>
              </button>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
