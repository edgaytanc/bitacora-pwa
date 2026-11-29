import {
  BarChart3,
  Building2,
  ClipboardCheck,
  Database,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Shield,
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
        : location.pathname === '/clients'
          ? 'Gestión de Clientes'
          : location.pathname === '/reports'
            ? 'Reportes Ejecutivos'
            : isAdmin
              ? 'Tablero de Supervisión'
              : 'Mi Operación en Campo';

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
      isActive
        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
    }`;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
      {/* Sidebar fijo en escritorio (lg+) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200/80 lg:bg-white dark:lg:border-slate-800/90 dark:lg:bg-slate-900/95">
        {/* Identidad de organización */}
        <div className="flex h-16 items-center gap-3 border-b border-slate-200/80 px-5 dark:border-slate-800/90">
          <Link to="/" className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white shadow-md shadow-indigo-600/25">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                {user?.organization?.name || 'Bitácora PWA'}
              </p>
              <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Servicio en Sitio
              </p>
            </div>
          </Link>
        </div>

        {/* Navegación principal diferenciada por rol */}
        <nav className="flex-1 space-y-5 px-3 py-5" aria-label="Navegación principal">
          <div className="space-y-1.5">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Operación en Campo
            </p>
            <NavLink to="/" end className={navLinkClass}>
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span>{isAdmin ? 'Tablero Operativo' : 'Mis Bitácoras'}</span>
            </NavLink>

            <NavLink
              to="/new"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/25 dark:bg-indigo-500'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`
              }
            >
              <PlusCircle className="h-4 w-4 shrink-0" />
              <span>Nueva Bitácora</span>
            </NavLink>
          </div>

          {isAdmin && (
            <div className="space-y-1.5 border-t border-slate-100 pt-4 dark:border-slate-800/80">
              <div className="flex items-center justify-between px-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Administración
                </p>
                <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700 dark:text-indigo-300">
                  ADMIN
                </span>
              </div>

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
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                <Database className="h-3.5 w-3.5 text-indigo-500" />
                Cola Offline
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  errorCount > 0
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : pendingCount > 0
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {pendingCount} pendiente{pendingCount === 1 ? '' : 's'}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {isOnline
                ? pendingCount > 0
                  ? 'Sincronización automática activa.'
                  : 'IndexedDB sincronizada con el servidor.'
                : 'Modo sin señal: tus cambios se guardan en local.'}
            </p>
          </div>
        </div>

        {/* Perfil de usuario + cerrar sesión */}
        <div className="border-t border-slate-200/80 p-3 dark:border-slate-800/90">
          <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:ring-indigo-500/30">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                {displayName}
              </p>
              <p className="inline-flex items-center gap-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                {isAdmin ? (
                  <Shield className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" />
                ) : (
                  <Wrench className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" />
                )}
                {roleLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:hover:bg-slate-800 dark:hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Contenedor derecho (Header + Main) */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md transition-colors dark:border-slate-800/90 dark:bg-slate-900/85">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
            {/* Izquierda: Branding en móvil / Título de sección en escritorio */}
            <div className="flex min-w-0 items-center gap-2.5">
              <Link to="/" className="flex min-w-0 items-center gap-2.5 lg:hidden">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white shadow-sm">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold leading-tight text-slate-900 dark:text-white">
                    {user?.organization?.name || 'Bitácora PWA'}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {displayName} · {isAdmin ? 'Admin' : 'Técnico'}
                  </p>
                </div>
              </Link>

              <div className="hidden items-center gap-2.5 lg:flex">
                <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                  {pageTitle}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isAdmin
                      ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                      : 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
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
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md safe-bottom lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
        >
          <div
            className={`mx-auto grid max-w-md items-center px-2 pt-1.5 ${
              isAdmin ? 'grid-cols-5' : 'grid-cols-3'
            }`}
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`
              }
            >
              <LayoutDashboard className="h-5 w-5" />
              <span>Tablero</span>
            </NavLink>

            {isAdmin && (
              <NavLink
                to="/clients"
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`
                }
              >
                <Building2 className="h-5 w-5" />
                <span>Clientes</span>
              </NavLink>
            )}

            <Link
              to="/new"
              className="mx-auto -mt-5 flex h-12 items-center justify-center gap-1 rounded-full bg-indigo-600 px-3.5 text-xs font-bold text-white shadow-lg shadow-indigo-600/35 ring-4 ring-slate-50 transition-transform active:scale-95 dark:bg-indigo-500 dark:ring-slate-950"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Nueva</span>
            </Link>

            {isAdmin && (
              <NavLink
                to="/reports"
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`
                }
              >
                <BarChart3 className="h-5 w-5" />
                <span>Reportes</span>
              </NavLink>
            )}

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
            >
              <LogOut className="h-5 w-5" />
              <span>Salir</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
