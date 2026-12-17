import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarCheck2,
  ClipboardCheck,
  CloudOff,
  Database,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Shield,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { SyncStatusBadge } from './SyncStatusBadge';
import { ThemeSwitcher } from './ThemeSwitcher';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getInitials(firstName?: string, lastName?: string, username?: string): string {
  const full = `${firstName || ''} ${lastName || ''}`.trim();
  if (full) {
    const parts = full.split(/\s+/);
    return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
  }
  return (username || 'U').slice(0, 2).toUpperCase();
}

export function Layout() {
  const { user, isAdmin, isReception, logout } = useAuth();
  const { isOnline, pendingCount, errorCount, openSyncDrawer } = useSync();
  const navigate = useNavigate();
  const location = useLocation();

  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const loggingOutRef = useRef(false);
  const logoutModalCardRef = useRef<HTMLDivElement | null>(null);
  const logoutCancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const logoutPreviousFocusRef = useRef<HTMLElement | null>(null);

  const isWizardRoute = location.pathname === '/new';

  useEffect(() => {
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [profileMenuOpen]);

  // Scroll-lock, foco seguro inicial en "Cancelar" y restauración de foco en modal de logout
  useEffect(() => {
    if (!logoutModalOpen) return;

    logoutPreviousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      logoutCancelButtonRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
      logoutPreviousFocusRef.current?.focus();
    };
  }, [logoutModalOpen]);

  // Teclado en modal de logout: Escape + focus trap
  useEffect(() => {
    if (!logoutModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loggingOutRef.current) {
        e.preventDefault();
        setLogoutModalOpen(false);
        return;
      }

      if (e.key === 'Tab' && logoutModalCardRef.current) {
        const focusables = Array.from(
          logoutModalCardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !logoutModalCardRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !logoutModalCardRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [logoutModalOpen]);

  const handleRequestLogout = () => {
    setProfileMenuOpen(false);
    setLogoutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (loggingOutRef.current || loggingOut) return;
    loggingOutRef.current = true;
    setLoggingOut(true);
    try {
      await logout(false);
      setLogoutModalOpen(false);
      navigate('/login', { replace: true });
    } finally {
      loggingOutRef.current = false;
      setLoggingOut(false);
    }
  };

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name}`.trim()
    : user?.username || (isReception ? 'Recepción' : 'Técnico');
  const initials = getInitials(user?.first_name, user?.last_name, user?.username);
  const homePath = isReception ? '/workshop' : '/';
  const roleLabel = isAdmin
    ? 'Administrador'
    : isReception
      ? 'Recepción'
      : 'Técnico en Campo';
  const shortRoleLabel = isAdmin ? 'Admin' : isReception ? 'Recepción' : 'Técnico';

  const pageTitle =
    location.pathname === '/new'
      ? 'Nueva Bitácora'
      : location.pathname.startsWith('/logs/')
        ? 'Detalle de Bitácora'
        : location.pathname === '/assignments'
          ? isAdmin
            ? 'Asignación de Servicios'
            : 'Mis Asignaciones'
          : location.pathname === '/workshop'
            ? 'Taller Interno'
            : location.pathname.startsWith('/workshop/')
              ? 'Orden de Taller'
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
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-sticky-nav lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-rule lg:bg-paper-2">
        {/* Identidad de organización */}
        <div className="flex h-16 items-center gap-3 border-b border-rule px-5">
          <Link to={homePath} className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">
                {user?.organization?.name || 'Bitácora PWA'}
              </p>
              <p className="truncate text-xs text-muted">
                {isReception ? 'Recepción de Taller' : 'Servicio en Sitio'}
              </p>
            </div>
          </Link>
        </div>

        {/* Navegación principal diferenciada por rol */}
        <nav className="flex-1 space-y-6 px-3 py-5" aria-label="Navegación principal">
          {isReception ? (
            <div className="space-y-1">
              <p className="px-3 pb-1 text-xs font-medium text-muted">
                Mostrador y Taller
              </p>
              <NavLink to="/workshop" className={navLinkClass}>
                <Wrench className="h-4 w-4 shrink-0" />
                <span>Taller</span>
              </NavLink>

              <NavLink to="/clients" className={navLinkClass}>
                <Building2 className="h-4 w-4 shrink-0" />
                <span>Clientes</span>
              </NavLink>
            </div>
          ) : (
            <>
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

                <NavLink to="/workshop" className={navLinkClass}>
                  <Wrench className="h-4 w-4 shrink-0" />
                  <span>Taller</span>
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
            </>
          )}
        </nav>

        {/* Resumen interactivo de cola local (solo operación en campo) */}
        {!isReception && (
          <div className="px-3 pb-3">
            <button
              type="button"
              onClick={openSyncDrawer}
              aria-label="Abrir panel de cola de sincronización"
              className="w-full rounded-card border border-rule bg-paper-3 p-3 text-left transition-colors duration-micro hover:border-rule-2 hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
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
                  {errorCount > 0
                    ? `${errorCount} con error`
                    : `${pendingCount} pendiente${pendingCount === 1 ? '' : 's'}`}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {errorCount > 0
                  ? `${errorCount} elemento${errorCount === 1 ? '' : 's'} con error de sincronización. Haz clic para revisar y reintentar.`
                  : isOnline
                    ? pendingCount > 0
                      ? 'Sincronización automática activa. Haz clic para ver la cola.'
                      : 'Datos locales sincronizados con el servidor.'
                    : 'Modo sin señal: tus cambios se guardan en este dispositivo.'}
              </p>
            </button>
          </div>
        )}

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
                ) : isReception ? (
                  <UserCheck className="h-3 w-3 shrink-0 text-accent" />
                ) : (
                  <Wrench className="h-3 w-3 shrink-0 text-cool" />
                )}
                {roleLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRequestLogout}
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
        <header className="sticky top-0 z-sticky border-b border-rule bg-paper-2 transition-colors duration-short">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
            {/* Izquierda: Branding en móvil / Título de sección en escritorio */}
            <div className="flex min-w-0 items-center gap-2.5">
              <Link to={homePath} className="flex min-w-0 items-center gap-2.5 lg:hidden">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium leading-tight text-ink">
                    {user?.organization?.name || 'Bitácora PWA'}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {displayName} ({shortRoleLabel})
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
                      : isReception
                        ? 'border-rule-2 bg-paper-3 text-ink'
                        : 'border-cool/30 bg-cool-soft text-cool'
                  }`}
                >
                  {roleLabel}
                </span>
              </div>
            </div>

            {/* Derecha: Estado de red/sync + Selector de tema + Menú de perfil (oculto en /new para despejar 360px) */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <SyncStatusBadge />
              <div className="hidden sm:block">
                <ThemeSwitcher variant="segmented" />
              </div>
              <div className="sm:hidden">
                <ThemeSwitcher variant="compact" />
              </div>

              {!isWizardRoute && (
                <div ref={profileMenuRef} className="relative lg:hidden">
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((prev) => !prev)}
                    aria-expanded={profileMenuOpen}
                    aria-haspopup="menu"
                    aria-label="Menú de perfil y sesión"
                    className={`measured relative flex h-11 w-11 items-center justify-center rounded-pill border text-xs font-medium transition-colors duration-micro sm:h-9 sm:w-9 ${
                      location.pathname === '/reports' ||
                      location.pathname.startsWith('/workshop')
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-rule-2 bg-paper-3 text-ink hover:border-accent hover:text-accent'
                    }`}
                  >
                    {initials}
                    {(location.pathname === '/reports' ||
                      location.pathname.startsWith('/workshop')) && (
                      <span
                        aria-hidden="true"
                        className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent"
                      />
                    )}
                  </button>

                  {profileMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 z-dropdown mt-2 w-56 rounded-card border border-rule-2 bg-paper-2 p-2 text-xs text-ink"
                    >
                      <div className="border-b border-rule px-2.5 py-2">
                        <p className="truncate font-medium text-ink">{displayName}</p>
                        <p className="truncate text-muted">{roleLabel}</p>
                      </div>
                      <NavLink
                        to="/workshop"
                        role="menuitem"
                        onClick={() => setProfileMenuOpen(false)}
                        className={({ isActive }) =>
                          `mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-pill border px-2.5 py-2 text-left font-medium transition-colors duration-micro ${
                            isActive
                              ? 'border-rule-2 bg-paper-3 text-accent'
                              : 'border-transparent text-ink hover:bg-paper-3'
                          }`
                        }
                      >
                        <Wrench className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <span>Taller</span>
                      </NavLink>
                      {isReception && (
                        <NavLink
                          to="/clients"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className={({ isActive }) =>
                            `mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-pill border px-2.5 py-2 text-left font-medium transition-colors duration-micro ${
                              isActive
                                ? 'border-rule-2 bg-paper-3 text-accent'
                                : 'border-transparent text-ink hover:bg-paper-3'
                            }`
                          }
                        >
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-cool" />
                          <span>Clientes</span>
                        </NavLink>
                      )}
                      {isAdmin && (
                        <NavLink
                          to="/reports"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className={({ isActive }) =>
                            `mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-pill border px-2.5 py-2 text-left font-medium transition-colors duration-micro ${
                              isActive
                                ? 'border-rule-2 bg-paper-3 text-accent'
                                : 'border-transparent text-ink hover:bg-paper-3'
                            }`
                          }
                        >
                          <BarChart3 className="h-3.5 w-3.5 shrink-0 text-cool" />
                          <span>Reportes Ejecutivos</span>
                        </NavLink>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleRequestLogout}
                        className="mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-pill px-2.5 py-2 text-left font-medium text-bad transition-colors duration-micro hover:bg-bad-soft"
                      >
                        <LogOut className="h-3.5 w-3.5 shrink-0" />
                        <span>Cerrar sesión</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main
          className={`mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-6 ${
            isWizardRoute ? 'pb-24' : 'pb-24 lg:pb-10'
          }`}
        >
          <Outlet />
        </main>
      </div>

      {/* Navegación inferior ergonómica para móvil (< lg), oculta en el stepper de /new */}
      {!isWizardRoute && (
        <nav
          aria-label="Navegación móvil"
          className="fixed inset-x-0 bottom-0 z-sticky-nav border-t border-rule bg-paper-2 safe-bottom lg:hidden"
        >
          {isReception ? (
            <div className="mx-auto grid max-w-md grid-cols-3 items-center px-2 pt-1.5">
              <NavLink
                to="/workshop"
                className={({ isActive }) =>
                  `flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                    isActive ? 'text-accent' : 'text-muted hover:text-ink'
                  }`
                }
              >
                <Wrench className="h-5 w-5" />
                <span>Taller</span>
              </NavLink>

              <NavLink
                to="/clients"
                className={({ isActive }) =>
                  `flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                    isActive ? 'text-accent' : 'text-muted hover:text-ink'
                  }`
                }
              >
                <Building2 className="h-5 w-5" />
                <span>Clientes</span>
              </NavLink>

              <button
                type="button"
                onClick={handleRequestLogout}
                className="flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium text-muted transition-colors duration-micro hover:text-bad"
              >
                <LogOut className="h-5 w-5" />
                <span>Salir</span>
              </button>
            </div>
          ) : (
            <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2 pt-1.5">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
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
                  `flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                    isActive ? 'text-accent' : 'text-muted hover:text-ink'
                  }`
                }
              >
                <CalendarCheck2 className="h-5 w-5" />
                <span>Agenda</span>
              </NavLink>

              <Link
                to="/new"
                className="mx-auto flex h-11 items-center justify-center gap-1 whitespace-nowrap rounded-pill border border-accent bg-accent px-3 text-xs font-medium text-accent-ink transition-opacity duration-micro hover:opacity-90"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Nueva</span>
              </Link>

              {isAdmin ? (
                <NavLink
                  to="/users"
                  className={({ isActive }) =>
                    `flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                      isActive ? 'text-accent' : 'text-muted hover:text-ink'
                    }`
                  }
                >
                  <Users className="h-5 w-5" />
                  <span>Usuarios</span>
                </NavLink>
              ) : (
                <NavLink
                  to="/workshop"
                  className={({ isActive }) =>
                    `flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
                      isActive ? 'text-accent' : 'text-muted hover:text-ink'
                    }`
                  }
                >
                  <Wrench className="h-5 w-5" />
                  <span>Taller</span>
                </NavLink>
              )}

              {isAdmin ? (
                <NavLink
                  to="/clients"
                  className={({ isActive }) =>
                    `flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium transition-colors duration-micro ${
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
                  onClick={handleRequestLogout}
                  className="flex min-h-[44px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-pill py-1.5 text-xs font-medium text-muted transition-colors duration-micro hover:text-bad"
                >
                  <LogOut className="h-5 w-5" />
                  <span>Salir</span>
                </button>
              )}
            </div>
          )}
        </nav>
      )}

      {/* Modal de confirmación de cierre de sesión montado en portal */}
      {logoutModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            onClick={() => {
              if (!loggingOutRef.current) setLogoutModalOpen(false);
            }}
            className="fixed inset-0 z-modal flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
          >
            <div
              ref={logoutModalCardRef}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-card border border-rule-2 bg-paper-2 p-5 text-ink focus:outline-none"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-bad/40 bg-bad-soft text-bad">
                    <LogOut className="h-4 w-4" />
                  </span>
                  <div>
                    <h2
                      id="logout-confirm-title"
                      className="max-w-none text-base font-medium text-ink"
                    >
                      ¿Cerrar sesión?
                    </h2>
                    <p className="text-xs text-muted">
                      Sesión activa de {displayName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => setLogoutModalOpen(false)}
                  aria-label="Cancelar cierre de sesión"
                  className="flex h-11 w-11 items-center justify-center rounded-pill text-muted hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2.5 text-xs">
                {!isOnline && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-pill border border-bad bg-bad-soft px-3.5 py-2.5 font-medium text-bad"
                  >
                    <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Estás sin conexión: si cierras sesión no podrás volver a entrar hasta tener internet.
                    </span>
                  </div>
                )}

                {pendingCount > 0 && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-pill border border-bad/60 bg-bad-soft px-3.5 py-2.5 font-medium text-bad"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Tienes {pendingCount} registro{pendingCount === 1 ? '' : 's'} pendiente
                      {pendingCount === 1 ? '' : 's'} de sincronizar
                      {errorCount > 0 ? ` (${errorCount} con error)` : ''} en este dispositivo.
                    </span>
                  </div>
                )}

                {isWizardRoute && (
                  <p className="text-muted">
                    Estás en la pantalla de captura de bitácora. Tu borrador local permanecerá guardado en este dispositivo, pero verifica tus cambios antes de salir.
                  </p>
                )}

                {isOnline && pendingCount === 0 && !isWizardRoute && (
                  <p className="text-muted">
                    Tu cola local está al día. Podrás volver a iniciar sesión cuando lo necesites.
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-rule pt-4">
                <button
                  ref={logoutCancelButtonRef}
                  type="button"
                  disabled={loggingOut}
                  onClick={() => setLogoutModalOpen(false)}
                  className="btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => void handleConfirmLogout()}
                  className="btn-danger"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{loggingOut ? 'Cerrando…' : 'Cerrar sesión'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
