import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ClipboardCheck,
  CloudOff,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  User as UserIcon,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDynamicFavicon } from '../hooks/useDynamicFavicon';
import { extractApiError, isAbortError } from '../services/api';
import { clearAuthNotice, getAuthNotice } from '../services/authStorage';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

interface LoginLocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

interface LoginFieldErrors {
  username?: string;
  password?: string;
}

function resolveRedirectTarget(state: unknown): string {
  const from = (state as LoginLocationState | null)?.from;
  const pathname = from?.pathname;
  if (
    !pathname ||
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    pathname === '/login'
  ) {
    return '/';
  }
  return `${pathname}${from.search || ''}${from.hash || ''}`;
}

function classifyLoginError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      if (err.code === 'ECONNABORTED') {
        return 'El servidor tardó demasiado en responder. Verifica tu señal e intenta de nuevo.';
      }
      return 'No se pudo conectar con el servidor. Verifica tu conexión a internet e intenta de nuevo.';
    }
    const status = err.response.status;
    if (status === 401 || status === 403) {
      return 'Usuario o contraseña incorrectos, o tu cuenta está desactivada. Verifica tus datos e intenta de nuevo.';
    }
    if (status >= 500) {
      return `El servidor no está disponible en este momento (HTTP ${status}). Intenta de nuevo en unos minutos.`;
    }
  }
  return extractApiError(err, 'No se pudo iniciar sesión. Intenta de nuevo.');
}

export function LoginPage() {
  const { isAuthenticated, isReception, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useDynamicFavicon(null, 'Iniciar sesión');

  const redirectTo = useMemo(() => resolveRedirectTarget(location.state), [location.state]);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<boolean>(
    () => getAuthNotice() === 'expired'
  );
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine
  );

  const submittingRef = useRef(false);
  const loginAbortRef = useRef<AbortController | null>(null);
  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (sessionExpiredNotice) {
      clearAuthNotice();
    }
  }, [sessionExpiredNotice]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    return () => {
      loginAbortRef.current?.abort();
      loginAbortRef.current = null;
    };
  }, []);

  if (isAuthenticated) {
    const effectiveTarget = isReception && redirectTo === '/' ? '/workshop' : redirectTo;
    return <Navigate to={effectiveTarget} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || submitting) return;

    setError(null);

    if (isOffline) {
      setError('Sin conexión a internet. Conéctate para iniciar sesión.');
      return;
    }

    const nextFieldErrors: LoginFieldErrors = {};
    if (!username.trim()) {
      nextFieldErrors.username = 'Ingresa tu nombre de usuario.';
    }
    if (!password) {
      nextFieldErrors.password = 'Ingresa tu contraseña.';
    }

    if (nextFieldErrors.username || nextFieldErrors.password) {
      setFieldErrors(nextFieldErrors);
      if (nextFieldErrors.username) {
        usernameInputRef.current?.focus();
      } else {
        passwordInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setSessionExpiredNotice(false);
    setShowPassword(false);

    loginAbortRef.current?.abort();
    const controller = new AbortController();
    loginAbortRef.current = controller;

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const loggedUser = await login(username, password, controller.signal);
      if (controller.signal.aborted || !loggedUser) return;
      const isReceptionUser = loggedUser.role === 'RECEPTION' && !loggedUser.is_superuser;
      const effectiveTarget = isReceptionUser && redirectTo === '/' ? '/workshop' : redirectTo;
      navigate(effectiveTarget, { replace: true });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError(classifyLoginError(err));
    } finally {
      if (loginAbortRef.current === controller) {
        loginAbortRef.current = null;
      }
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink transition-colors duration-short">
      {/* Barra superior de consola */}
      <header className="border-b border-rule bg-paper-2">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2 text-xs text-ink-2">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${isOffline ? 'bg-accent' : 'bg-ok'}`}
            />
            <span className="measured whitespace-nowrap text-ink">
              {isOffline ? 'Sin conexión' : 'En línea'}
            </span>
          </div>
          <div className="hidden sm:block">
            <ThemeSwitcher variant="segmented" />
          </div>
          <div className="sm:hidden">
            <ThemeSwitcher variant="compact" />
          </div>
        </div>
      </header>

      {/* Panel principal en retícula hairline */}
      <main className="flex flex-1 items-start justify-center px-4 py-4 sm:items-center sm:px-6 sm:py-10">
        <div className="panels w-full max-w-4xl grid-cols-1 md:grid-cols-12">
          {/* Panel de identidad: compacto en móvil (< md) para priorizar el formulario en el primer pliegue */}
          <section className="flex flex-col justify-between gap-4 p-4 sm:p-6 md:col-span-5 md:gap-8 md:p-8">
            <div className="flex items-center gap-3 md:flex-col md:items-start md:gap-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill border border-accent bg-accent-soft text-accent">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <span className="hidden items-center whitespace-nowrap rounded-pill border border-rule bg-cool-soft px-2.5 py-1 text-xs font-medium text-cool md:inline-flex">
                  PWA Offline-First
                </span>
              </div>

              <div className="min-w-0 space-y-0.5 md:space-y-1.5">
                <h1 className="max-w-none text-lg font-medium tracking-[-0.03em] text-ink md:text-2xl">
                  TRAZIX
                </h1>
                <p className="text-xs text-ink-2 md:text-sm">Operación técnica en sitio y taller</p>
              </div>
            </div>

            {/* Aviso de persistencia offline en escritorio (md+) */}
            <div className="hidden items-start gap-3 border-t border-rule pt-5 text-xs text-ink-2 md:flex">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
              <p className="leading-relaxed">
                <strong className="font-medium text-ink">Acceso offline protegido:</strong> al
                iniciar sesión, tus credenciales y bitácoras se resguardan localmente para trabajar
                en sótanos o sitios sin señal.
              </p>
            </div>
          </section>

          {/* Panel del formulario */}
          <section className="p-5 sm:p-8 md:col-span-7">
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 sm:space-y-5" noValidate>
              {sessionExpiredNotice && (
                <div
                  role="status"
                  className="flex items-center justify-between gap-2 rounded-pill border border-accent/50 bg-accent-soft py-2 pl-3.5 pr-1.5 text-xs text-ink"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <p className="leading-relaxed">
                      Tu sesión expiró por seguridad. Inicia sesión nuevamente para continuar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSessionExpiredNotice(false)}
                    aria-label="Cerrar aviso de sesión expirada"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:text-ink lg:h-9 lg:w-9"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {isOffline && (
                <div className="flex items-start gap-2.5 rounded-pill border border-accent/50 bg-accent-soft p-3.5 text-xs text-ink">
                  <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <div className="space-y-0.5">
                    <p className="font-medium text-ink">Sin conexión a internet</p>
                    <p className="text-ink-2">
                      El primer inicio de sesión requiere red. Si ya tenías sesión iniciada en este
                      dispositivo, podrás acceder automáticamente sin señal.
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-pill border border-bad bg-bad-soft px-3.5 py-3 text-xs font-medium text-bad"
                >
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Usuario
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    ref={usernameInputRef}
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (fieldErrors.username) {
                        setFieldErrors((prev) => ({ ...prev, username: undefined }));
                      }
                      if (error) setError(null);
                    }}
                    placeholder="tecnico1"
                    aria-invalid={Boolean(fieldErrors.username)}
                    aria-describedby={fieldErrors.username ? 'login-username-error' : undefined}
                    className={`field-input py-2.5 pl-10 ${fieldErrors.username ? 'border-bad' : ''}`}
                  />
                </div>
                {fieldErrors.username && (
                  <p id="login-username-error" role="alert" className="mt-1 text-xs text-bad">
                    {fieldErrors.username}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    ref={passwordInputRef}
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: undefined }));
                      }
                      if (error) setError(null);
                    }}
                    placeholder="••••••••"
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    className={`field-input py-2.5 pl-10 pr-12 lg:pr-10 ${fieldErrors.password ? 'border-bad' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    aria-pressed={showPassword}
                    className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:h-9 lg:w-9"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p id="login-password-error" role="alert" className="mt-1 text-xs text-bad">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || isOffline}
                className="btn-primary w-full whitespace-nowrap py-2.5"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                    <span>Verificando…</span>
                  </>
                ) : isOffline ? (
                  <>
                    <WifiOff className="h-4 w-4" />
                    <span>Sin conexión</span>
                  </>
                ) : (
                  <span>Iniciar sesión</span>
                )}
              </button>

              <p className="text-center text-xs leading-relaxed text-muted">
                ¿Olvidaste tu contraseña? Solicita el restablecimiento al administrador de tu
                organización.
              </p>
            </form>

            {/* En móvil (< md), la nota offline va debajo del formulario y se oculta si isOffline ya muestra su aviso */}
            {!isOffline && (
              <div className="mt-5 flex items-start gap-2.5 border-t border-rule pt-4 text-xs text-ink-2 md:hidden">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                <p className="leading-relaxed">
                  <strong className="font-medium text-ink">Acceso offline protegido:</strong> al
                  iniciar sesión, tus credenciales y bitácoras se resguardan localmente para
                  trabajar sin señal.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
