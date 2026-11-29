import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Loader2, Save, X } from 'lucide-react';
import { createClient, extractApiError, updateClient } from '../services/api';
import { upsertLocalClient, type LocalClient } from '../db/indexedDb';

interface ClientFormModalProps {
  open: boolean;
  initialClient?: LocalClient | null;
  onClose: () => void;
  onSaved: (client: LocalClient, isEdit: boolean) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ClientFormModal({
  open,
  initialClient = null,
  onClose,
  onSaved,
}: ClientFormModalProps) {
  const isEdit = Boolean(initialClient);

  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialClient?.name || '');
    setContactName(initialClient?.contactName || '');
    setContactEmail(initialClient?.contactEmail || '');
    setPhone(initialClient?.phone || '');
    setAddress(initialClient?.address || '');
    setIsActive(initialClient ? initialClient.isActive !== false : true);
    setError(null);
  }, [open, initialClient]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = contactEmail.trim();

    if (!trimmedName) {
      setError('La razón social o nombre del cliente es obligatorio.');
      return;
    }
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      setError('Ingresa un correo de contacto con formato válido.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        contact_name: contactName.trim(),
        contact_email: trimmedEmail,
        phone: phone.trim(),
        address: address.trim(),
        is_active: isActive,
      };

      const remoteClient =
        isEdit && initialClient
          ? await updateClient(initialClient.id, payload)
          : await createClient(payload);

      const localClient = await upsertLocalClient(remoteClient);
      onSaved(localClient, isEdit);
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'No se pudo guardar el cliente.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="client-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                {isEdit ? 'Editar Cliente' : 'Nuevo Cliente'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Se sincronizará de inmediato con el catálogo offline de tu organización
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar formulario"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="client-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Razón social / Nombre <span className="text-rose-500">*</span>
            </label>
            <input
              id="client-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Clínica Médica del Norte S.A."
              required
              autoFocus
              className="field-input"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="client-contact"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Nombre de contacto
              </label>
              <input
                id="client-contact"
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Ej. Ing. Elena Torres"
                className="field-input"
              />
            </div>

            <div>
              <label
                htmlFor="client-phone"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Teléfono
              </label>
              <input
                id="client-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. +52 55 4100 2001"
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="client-email"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Correo de contacto (para envío de actas PDF)
            </label>
            <input
              id="client-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="Ej. contacto@empresa.com"
              className="field-input"
            />
          </div>

          <div>
            <label
              htmlFor="client-address"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Dirección / Sede
            </label>
            <textarea
              id="client-address"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Calle, número, colonia, ciudad..."
              className="field-input resize-y"
            />
          </div>

          {isEdit && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Cliente activo (visible para que los técnicos registren nuevas bitácoras)</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{isEdit ? 'Guardar cambios' : 'Crear cliente'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
