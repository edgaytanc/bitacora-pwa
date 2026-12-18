import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarCheck2,
  ChevronDown,
  ClipboardCheck,
  CloudOff,
  Database,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Settings,
  Shield,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { db } from '../db/indexedDb';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { useDynamicFavicon } from '../hooks/useDynamicFavicon';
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

function OrgBrandMark({ logoUrl, orgName }: { logoUrl?: string | null; orgName: string }) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [logoUrl]);

  if (logoUrl && !hasError) {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-pill border border-rule-2 bg-paper-3 p-1">
        <img
          src={logoUrl}
          alt={`Logo de ${orgName}`}
          onError={() => setHasError(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
      <ClipboardCheck className="h-5 w-5" />
    </div>
  );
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
  const profileMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const profileMenuListRef = useRef<HTMLDivElement | null>(null);
  const profileMenuInitialFocusRef = useRef<'first' | 'last'>('first');
  const loggingOutRef = useRef(false);
  const logoutModalCardRef = useRef<HTMLDivElement | null>(null);
  const logoutCancelButtonRef = useRef<HTMLButtonElement | null>(null);

  const isWizardRoute = location.pathname === '/new';

  useEffect(() => {
    setProfileMenuOpen(false);
  }, [location.pathname]);

  // Menú móvil/tableta WAI-ARIA Menu Button: pointerdown fuera + gestión de foco y teclado (MED-02)
  useEffect(() => {
    if (!profileMenuOpen) return;

    const rafId = window.requestAnimationFrame(() => {
      const items = profileMenuListRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
      if (!items || items.length === 0) return;
      const target =
        profileMenuInitialFocusRef.current === 'last' ? items[items.length - 1] : items[0];
      target?.focus();
    });

    const onPointerDown = (e: PointerEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setProfileMenuOpen(false);
        profileMenuTriggerRef.current?.focus();
      } else if (e.key === 'Tab') {
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [profileMenuOpen]);

  const handleProfileTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      profileMenuInitialFocusRef.current = 'first';
      setProfileMenuOpen(true);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      profileMenuInitialFocusRef.current = 'last';
      setProfileMenuOpen(true);
    }
  };

  const handleProfileMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      profileMenuListRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;
    const currentIdx = items.indexOf(document.activeElement as HTMLElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % items.length;
      items[nextIdx]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = currentIdx <= 0 ? items.length - 1 : currentIdx - 1;
      items[prevIdx]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  useDialogA11y({
    open: logoutModalOpen,
    containerRef: logoutModalCardRef,
    initialFocusRef: logoutCancelButtonRef,
    escapeDisabled: loggingOut,
    onEscape: () => setLogoutModalOpen(false),
  });

  const handleRequestLogout = () => {
    setProfileMenuOpen(false);
    setLogoutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (loggingOutRef.current || loggingOut) return;
    loggingOutRef.current = true;
    setLoggingOut(true);
    try {
      const draftsCount = await db.serviceLogDrafts.count().catch(() => 0);
      const shouldClearLocalCache = pendingCount === 0 && draftsCount === 0;
      await logout(shouldClearLocalCache);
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
                  : location.pathname === '/organization'
                    ? 'Configuración de Empresa'
                    : location.pathname === '/reports'
                      ? 'Reportes Ejecutivos'
                      : isAdmin
                        ? 'Tablero de Supervisión'
                        : 'Mi Operación en Campo';

  const organizationName = user?.organization?.name?.trim() || 'TRAZIX';
  const organizationLogo = user?.organization?.logo || null;

  useDynamicFavicon(user?.organization, pageTitle);

  // Solo iluminar indicador del menú secundario en rutas ausentes de la barra inferior móvil (MED-02)
  const hasActiveSecondaryMenuRoute =
    isAdmin &&
    (location.pathname === '/users' ||
      location.pathname === '/reports' ||
      location.pathname === '/organization');

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 whitespace-nowrap rounded-pill px-3 py-2 text-sm font-medium transition-colors duration-micro ${
      isActive
        ? 'border border-rule-2 bg-paper-3 text-ink'
        : 'border border-transparent text-muted hover:bg-paper-3 hover:text-ink'
    }`;

  return (
    <div className="flex min-h-screen bg-paper text-ink transition-colors duration-short">
      {/* Skip Link WCAG 2.4.1 (MED-05) */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-tooltip focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-pill focus:border focus:border-accent focus:bg-paper-2 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink"
      >
        Saltar al contenido principal
      </a>
      {/* Sidebar fijo en escritorio (lg+) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-sticky-nav lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-rule lg:bg-paper-2">
        {/* Identidad de organización */}
        <div className="flex h-16 items-center gap-3 border-b border-rule px-5">
          <Link to={homePath} className="flex min-w-0 items-center gap-3">
            <OrgBrandMark logoUrl={organizationLogo} orgName={organizationName} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">
                {organizationName}
              </p>
              <p className="truncate text-xs text-muted">
                {organizationName.toUpperCase() === 'TRAZIX'
                  ? isReception
                    ? 'Recepción de Taller'
                    : 'Servicio en Sitio'
                  : isReception
                    ? 'TRAZIX · Recepción de Taller'
                    : 'TRAZIX · Servicio en Sitio'}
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

                  <NavLink to="/organization" className={navLinkClass}>
                    <Settings className="h-4 w-4 shrink-0" />
                    <span>Empresa</span>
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
                <OrgBrandMark logoUrl={organizationLogo} orgName={organizationName} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium leading-tight text-ink">
                    {organizationName}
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
                    ref={profileMenuTriggerRef}
                    type="button"
                    onClick={() => {
                      profileMenuInitialFocusRef.current = 'first';
                      setProfileMenuOpen((prev) => !prev);
                    }}
                    onKeyDown={handleProfileTriggerKeyDown}
                    aria-expanded={profileMenuOpen}
                    aria-haspopup="menu"
                    aria-controls="mobile-profile-menu"
                    aria-label={
                      isAdmin
                        ? 'Más opciones de administración y perfil'
                        : 'Menú de perfil y sesión'
                    }
                    className={`relative flex h-11 items-center justify-center gap-1 rounded-pill border text-xs font-medium transition-colors duration-micro ${
                      isAdmin ? 'min-w-[44px] px-2.5' : 'w-11'
                    } ${
                      hasActiveSecondaryMenuRoute
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-rule-2 bg-paper-3 text-ink hover:border-accent hover:text-accent'
                    }`}
                  >
                    <span className="measured">{initials}</span>
                    {isAdmin && (
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 shrink-0 transition-transform duration-micro ${
                          profileMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                    {hasActiveSecondaryMenuRoute && (
                      <span
                        aria-hidden="true"
                        className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent"
                      />
                    )}
                  </button>

                  {profileMenuOpen && (
                    <div
                      ref={profileMenuListRef}
                      id="mobile-profile-menu"
                      role="menu"
                      aria-label={
                        isAdmin ? 'Administración y perfil' : 'Perfil y sesión'
                      }
                      onKeyDown={handleProfileMenuKeyDown}
                      className="absolute right-0 z-dropdown mt-2 w-60 rounded-card border border-rule-2 bg-paper-2 p-2 text-xs text-ink"
                    >
                      <div className="border-b border-rule px-2.5 py-2">
                        <p className="truncate font-medium text-ink">{displayName}</p>
                        <p className="truncate text-muted">{roleLabel}</p>
                      </div>

                      {isAdmin && (
                        <div className="mt-1.5 space-y-0.5 border-b border-rule pb-1.5">
                          <p className="px-2.5 pb-0.5 text-[11px] font-medium text-muted">
                            Administración
                          </p>
                          <NavLink
                            to="/users"
                            role="menuitem"
                            onClick={() => setProfileMenuOpen(false)}
                            className={({ isActive }) =>
                              `flex min-h-[44px] w-full items-center gap-2.5 rounded-pill border px-2.5 py-2 text-left font-medium transition-colors duration-micro ${
                                isActive
                                  ? 'border-rule-2 bg-paper-3 text-accent'
                                  : 'border-transparent text-ink hover:bg-paper-3'
                              }`
                            }
                          >
                            <Users className="h-4 w-4 shrink-0 text-accent" />
                            <span>Usuarios y Roles</span>
                          </NavLink>
                          <NavLink
                            to="/reports"
                            role="menuitem"
                            onClick={() => setProfileMenuOpen(false)}
                            className={({ isActive }) =>
                              `flex min-h-[44px] w-full items-center gap-2.5 rounded-pill border px-2.5 py-2 text-left font-medium transition-colors duration-micro ${
                                isActive
                                  ? 'border-rule-2 bg-paper-3 text-accent'
                                  : 'border-transparent text-ink hover:bg-paper-3'
                              }`
                            }
                          >
                            <BarChart3 className="h-4 w-4 shrink-0 text-cool" />
                            <span>Reportes Ejecutivos</span>
                          </NavLink>
                          <NavLink
                            to="/organization"
                            role="menuitem"
                            onClick={() => setProfileMenuOpen(false)}
                            className={({ isActive }) =>
                              `flex min-h-[44px] w-full items-center gap-2.5 rounded-pill border px-2.5 py-2 text-left font-medium transition-colors duration-micro ${
                                isActive
                                  ? 'border-rule-2 bg-paper-3 text-accent'
                                  : 'border-transparent text-ink hover:bg-paper-3'
                              }`
                            }
                          >
                            <Settings className="h-4 w-4 shrink-0 text-accent" />
                            <span>Empresa</span>
                          </NavLink>
                        </div>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleRequestLogout}
                        className="mt-1 flex min-h-[44px] w-full items-center gap-2.5 rounded-pill px-2.5 py-2 text-left font-medium text-bad transition-colors duration-micro hover:bg-bad-soft"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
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
          id="main-content"
          tabIndex={-1}
          className={`mx-auto w-full max-w-6xl flex-1 px-3 py-5 focus:outline-none sm:px-6 ${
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
            <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1 px-1.5 pt-1.5">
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
                aria-label="Nueva bitácora"
                className="mx-auto flex min-h-[44px] w-full max-w-[64px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-pill border border-accent bg-accent px-1 py-1 text-[11px] font-medium leading-none text-accent-ink transition-opacity duration-micro hover:opacity-90"
              >
                <PlusCircle className="h-4 w-4 shrink-0" />
                <span>Nueva</span>
              </Link>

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
            className="fixed inset-0 z-modal flex items-center justify-center bg-scrim/50 p-4 backdrop-blur-[1px]"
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
                  className="flex h-11 w-11 items-center justify-center rounded-pill text-muted hover:bg-paper-3 hover:text-ink lg:h-9 lg:w-9"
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
                      Si otra cuenta inicia sesión aquí antes de sincronizar, estos datos locales serán eliminados.
                    </span>
                  </div>
                )}

                {isWizardRoute && (
                  <p className="text-muted">
                    Estás en la pantalla de captura de bitácora. Tu borrador local permanecerá guardado en este dispositivo para tu cuenta, pero se purgará si otra cuenta inicia sesión.
                  </p>
                )}

                {isOnline && pendingCount === 0 && !isWizardRoute && (
                  <p className="text-muted">
                    Tu cola local está al día. Al cerrar sesión se limpiará el caché local de este dispositivo para proteger los datos.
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
