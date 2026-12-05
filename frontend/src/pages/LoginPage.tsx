import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  ClipboardCheck,
  CloudOff,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine
  );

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

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Ingresa tu usuario y contraseña para continuar.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      await login(username, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Credenciales inválidas o error de conexión.'));
    } finally {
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
              className={`h-2 w-2 shrink-0 rounded-full ${isOffline ? 'bg-cool' : 'bg-ok'}`}
            />
            <span className="measured whitespace-nowrap text-ink">
              {isOffline ? 'Sin conexión' : 'En línea'}
            </span>
          </div>
          <ThemeSwitcher variant="segmented" />
        </div>
      </header>

      {/* Panel principal en retícula hairline */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="panels w-full max-w-4xl grid-cols-1 md:grid-cols-12">
          {/* Panel de identidad y telemetría offline */}
          <section className="flex flex-col justify-between gap-8 p-6 sm:p-8 md:col-span-5">
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill border border-accent bg-accent-soft text-accent">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center whitespace-nowrap rounded-pill border border-rule bg-cool-soft px-2.5 py-1 text-xs font-medium text-cool">
                  PWA Offline-First
                </span>
              </div>

              <div className="space-y-1.5">
                <h1 className="text-2xl font-medium tracking-[-0.03em] text-ink">
                  Bitácora de Servicio
                </h1>
                <p className="text-sm text-ink-2">Operación técnica en sitio</p>
              </div>
            </div>

            {/* Aviso de persistencia offline */}
            <div className="flex items-start gap-3 border-t border-rule pt-5 text-xs text-ink-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
              <p className="leading-relaxed">
                <strong className="font-medium text-ink">Acceso offline protegido:</strong> al
                iniciar sesión, tus credenciales y bitácoras se resguardan localmente para trabajar
                en sótanos o sitios sin señal.
              </p>
            </div>
          </section>

          {/* Panel del formulario */}
          <section className="p-6 sm:p-8 md:col-span-7">
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {isOffline && (
                <div className="flex items-start gap-2.5 rounded-pill border border-cool bg-cool-soft p-3.5 text-xs text-ink">
                  <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-cool" />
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
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="tecnico1"
                    required
                    className="field-input py-2.5 pl-10"
                  />
                </div>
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
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="••••••••"
                    required
                    className="field-input py-2.5 pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-pill p-1.5 text-muted transition-colors duration-micro hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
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
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
