import { ChevronLeft, ChevronRight, Loader2, Save } from 'lucide-react';
import type { WizardStep } from './types';

interface WizardFooterBarProps {
  step: WizardStep;
  saving: boolean;
  isOnline: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSave: () => void;
}

export function WizardFooterBar({
  step,
  saving,
  isOnline,
  onPrev,
  onNext,
  onSave,
}: WizardFooterBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-sticky-nav border-t border-rule bg-paper-2 px-3 py-3 safe-bottom lg:left-64">
      <div
        className={`mx-auto flex max-w-3xl items-center gap-3 ${
          step > 1 ? 'justify-between' : 'justify-end'
        }`}
      >
        {step > 1 && (
          <button
            type="button"
            disabled={saving}
            onClick={onPrev}
            className="btn-secondary min-h-[44px]"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Anterior</span>
          </button>
        )}

        {step < 3 ? (
          <button
            type="button"
            disabled={saving}
            onClick={onNext}
            className={`btn-primary min-h-[48px] sm:flex-none sm:px-6 ${
              step === 1 ? 'w-full sm:w-auto' : 'flex-1'
            }`}
          >
            <span>Siguiente</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="btn-primary min-h-[48px] flex-1 sm:flex-none sm:px-6"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                <span>Guardando…</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>{isOnline ? 'Guardar y Sincronizar' : 'Guardar Offline'}</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
