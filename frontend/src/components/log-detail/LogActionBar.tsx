import { useEffect } from 'react';
import {
  Download,
  Edit3,
  Info,
  Loader2,
  Lock,
  Mail,
  PenTool,
  X,
} from 'lucide-react';

export interface ActionFeedback {
  type: 'ok' | 'info' | 'err';
  text: string;
}

const OK_AUTO_DISMISS_MS = 5000;

interface LogActionBarProps {
  isSynced: boolean;
  isOnline: boolean;
  canModifyLog: boolean;
  hasSignature: boolean;
  isEditing: boolean;
  showSignPanel: boolean;
  downloadingPdf: boolean;
  sendingEmail: boolean;
  updatingLog: boolean;
  actionMessage: ActionFeedback | null;
  onDismissActionMessage: () => void;
  onDownloadPdf: () => void;
  onOpenNotifyModal: () => void;
  onOpenEdit: () => void;
  onOpenSign: () => void;
  onOpenCloseModal: () => void;
}

export function LogActionBar({
  isSynced,
  isOnline,
  canModifyLog,
  hasSignature,
  isEditing,
  showSignPanel,
  downloadingPdf,
  sendingEmail,
  updatingLog,
  actionMessage,
  onDismissActionMessage,
  onDownloadPdf,
  onOpenNotifyModal,
  onOpenEdit,
  onOpenSign,
  onOpenCloseModal,
}: LogActionBarProps) {
  // Auto-cierre únicamente para confirmaciones exitosas ('ok'); errores e info permanecen visibles
  useEffect(() => {
    if (!actionMessage || actionMessage.type !== 'ok') return;
    const timerId = window.setTimeout(() => {
      onDismissActionMessage();
    }, OK_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timerId);
  }, [actionMessage, onDismissActionMessage]);

  const documentActionsBlocked = !isSynced || !isOnline;
  const documentBlockReason =
    !isSynced && !isOnline
      ? 'Sin conexión y con cambios pendientes: sincroniza esta bitácora al recuperar señal para descargar el Acta PDF o enviar el reporte.'
      : !isSynced
        ? 'Sincroniza esta bitácora con el servidor para habilitar la descarga del Acta PDF y el envío del reporte.'
        : 'Sin conexión a internet: necesitas red activa para generar el Acta PDF o enviar el reporte por correo.';

  return (
    <div className="space-y-3">
      {actionMessage && (
        <div
          role={actionMessage.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-card border px-4 py-2.5 text-xs font-medium ${
            actionMessage.type === 'ok'
              ? 'border-ok/30 bg-ok-soft text-ok'
              : actionMessage.type === 'info'
                ? 'border-cool/30 bg-cool-soft text-cool'
                : 'border-bad/30 bg-bad-soft text-bad'
          }`}
        >
          <span className="py-1 leading-relaxed">{actionMessage.text}</span>
          <button
            type="button"
            onClick={onDismissActionMessage}
            aria-label="Cerrar mensaje"
            className="-mr-1.5 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-pill text-current opacity-80 transition-opacity duration-micro hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px] sm:min-w-[36px]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Barra agrupada en dos bloques claros: Documento vs Gestión del servicio */}
      <div className="surface-card space-y-3 p-3.5 sm:p-4">
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
          {/* Bloque 1: Documento (PDF y Envío por correo) */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">Documento</p>
            <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex sm:flex-wrap">
              <button
                type="button"
                onClick={onDownloadPdf}
                disabled={documentActionsBlocked || downloadingPdf}
                title={
                  !isSynced
                    ? 'Sincroniza la bitácora primero para generar el Acta PDF'
                    : !isOnline
                      ? 'Requiere conexión a internet'
                      : 'Descargar Acta PDF oficial'
                }
                className="btn-primary min-h-[44px] whitespace-nowrap sm:min-h-[40px] sm:px-5"
              >
                {downloadingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{downloadingPdf ? 'Generando PDF…' : 'Descargar Acta PDF'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenNotifyModal}
                disabled={documentActionsBlocked || sendingEmail}
                title={
                  !isSynced
                    ? 'Sincroniza la bitácora primero para enviar el reporte'
                    : !isOnline
                      ? 'Requiere conexión a internet'
                      : 'Enviar Acta PDF por correo electrónico'
                }
                className="btn-secondary min-h-[44px] whitespace-nowrap sm:min-h-[40px]"
              >
                {sendingEmail ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                <span>Enviar reporte</span>
              </button>
            </div>
          </div>

          {/* Bloque 2: Gestión del servicio (Firmar destacado si falta firma, Editar, Cerrar) */}
          {canModifyLog && (
            <div className="space-y-1.5 border-t border-rule pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
              <p className="text-xs font-medium text-muted">Gestión del servicio</p>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                {!hasSignature && (
                  <button
                    type="button"
                    onClick={onOpenSign}
                    disabled={updatingLog}
                    className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-ok bg-ok px-4 py-2 text-sm font-medium text-ok-ink transition-opacity duration-micro hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-1 sm:min-h-[40px]"
                  >
                    <PenTool className="h-4 w-4" />
                    <span>Firmar</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenEdit}
                  disabled={updatingLog}
                  className="btn-secondary min-h-[44px] whitespace-nowrap sm:min-h-[40px]"
                >
                  <Edit3 className="h-4 w-4" />
                  <span>Editar</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenCloseModal}
                  disabled={updatingLog || isEditing || showSignPanel}
                  title={
                    isEditing || showSignPanel
                      ? 'Guarda o cancela la edición/firma en curso antes de cerrar la bitácora'
                      : 'Cerrar bitácora definitivamente'
                  }
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-ok/40 bg-ok-soft px-3 py-2 text-sm font-medium text-ok transition-colors duration-micro hover:border-ok focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[40px] sm:px-4"
                >
                  {updatingLog ? (
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  <span>Cerrar bitácora</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {documentActionsBlocked && (
          <p className="flex items-start gap-1.5 border-t border-rule pt-2.5 text-xs text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <span>{documentBlockReason}</span>
          </p>
        )}
      </div>
    </div>
  );
}
