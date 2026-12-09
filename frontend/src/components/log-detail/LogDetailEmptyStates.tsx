import { AlertTriangle, ArrowLeft, CloudOff, FileText, RefreshCw } from 'lucide-react';

export type LogDetailEmptyKind = 'offline_uncached' | 'not_found' | 'network_error';

interface LogDetailEmptyStatesProps {
  kind: LogDetailEmptyKind;
  errorMessage?: string | null;
  onRetry: () => void;
  onBack: () => void;
}

export function LogDetailEmptyStates({
  kind,
  errorMessage,
  onRetry,
  onBack,
}: LogDetailEmptyStatesProps) {
  if (kind === 'offline_uncached') {
    return (
      <div
        role="status"
        className="surface-card mx-auto max-w-lg space-y-4 p-6 text-center sm:p-8"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-pill border border-accent/30 bg-accent-soft text-accent">
          <CloudOff className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="max-w-none text-base font-medium text-ink">
            Bitácora no disponible sin conexión
          </h1>
          <p className="text-xs leading-relaxed text-muted">
            Este registro aún no está almacenado en caché en este dispositivo. Se cargará
            automáticamente en cuanto recuperes conexión a internet.
          </p>
        </div>
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={onBack}
            className="btn-primary min-h-[44px] whitespace-nowrap sm:min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver</span>
          </button>
        </div>
      </div>
    );
  }

  if (kind === 'network_error') {
    return (
      <div
        role="alert"
        className="surface-card mx-auto max-w-lg space-y-4 p-6 text-center sm:p-8"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-pill border border-bad/30 bg-bad-soft text-bad">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="max-w-none text-base font-medium text-ink">
            No se pudo cargar la bitácora
          </h1>
          <p className="text-xs leading-relaxed text-muted">
            {errorMessage || 'Ocurrió un error de red al consultar el servidor.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onRetry}
            className="btn-primary min-h-[44px] whitespace-nowrap sm:min-h-[40px]"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Reintentar</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="btn-secondary min-h-[44px] whitespace-nowrap sm:min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="surface-card mx-auto max-w-lg space-y-4 p-6 text-center sm:p-8"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-pill border border-rule bg-paper-3 text-muted">
        <FileText className="h-6 w-6" />
      </div>
      <div className="space-y-1.5">
        <h1 className="max-w-none text-base font-medium text-ink">
          Bitácora no encontrada
        </h1>
        <p className="text-xs leading-relaxed text-muted">
          {errorMessage || 'El registro no existe o no tienes permisos para consultarlo.'}
        </p>
      </div>
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={onBack}
          className="btn-primary min-h-[44px] whitespace-nowrap sm:min-h-[40px]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver</span>
        </button>
      </div>
    </div>
  );
}
