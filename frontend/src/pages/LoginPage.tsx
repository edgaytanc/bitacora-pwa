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
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-50 px-4 py-10 transition-colors duration-200 dark:bg-slate-950">
      {/* Decoración sutil de fondo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-indigo-500/10 via-cyan-500/5 to-transparent dark:from-indigo-500/15 dark:via-cyan-500/5"
      />

      {/* Selector de tema en esquina superior */}
      <div className="absolute right-4 top-4 z-10">
        <ThemeSwitcher variant="segmented" />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Branding */}
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white shadow-lg shadow-indigo-600/30">
            <ClipboardCheck className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Bitácora de Servicio
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Operación técnica en sitio · PWA Offline-First
          </p>
        </div>

        {/* Tarjeta del formulario */}
        <form onSubmit={handleSubmit} className="surface-card space-y-4 p-6 sm:p-7" noValidate>
          {isOffline && (
            <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 p-3.5 text-xs font-medium text-amber-900 ring-1 ring-amber-500/30 dark:text-amber-200">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-0.5">
                <p className="font-bold">Sin conexión a internet</p>
                <p className="text-amber-800/90 dark:text-amber-300/90">
                  El primer inicio de sesión requiere red. Si ya tenías sesión iniciada en este
                  dispositivo, podrás acceder automáticamente sin señal.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 px-3.5 py-3 text-xs font-semibold text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="login-username"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400"
            >
              Usuario
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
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
                className="field-input py-3 pl-10"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400"
            >
              Contraseña
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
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
                className="field-input py-3 pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || isOffline}
            className="btn-primary w-full py-3"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verificando credenciales...</span>
              </>
            ) : isOffline ? (
              <>
                <WifiOff className="h-4 w-4" />
                <span>Esperando conexión...</span>
              </>
            ) : (
              <span>Iniciar sesión</span>
            )}
          </button>
        </form>

        {/* Aviso de persistencia offline */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 text-xs text-slate-600 dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-slate-800 dark:text-slate-200">
              Acceso offline protegido:
            </strong>{' '}
            al iniciar sesión, tus credenciales y bitácoras se resguardan localmente para trabajar
            en sótanos o sitios sin señal.
          </p>
        </div>
      </div>
    </div>
  );
}
