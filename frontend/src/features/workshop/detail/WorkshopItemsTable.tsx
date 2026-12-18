import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Check,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CreateWorkshopOrderItemPayload,
  UpdateWorkshopOrderItemPayload,
  WorkshopOrderItem,
} from '../../../types/workshop';
import { formatQuetzales } from '../utils';

interface WorkshopItemsTableProps {
  items: WorkshopOrderItem[];
  canEdit: boolean;
  isOnline: boolean;
  onAddItem: (payload: CreateWorkshopOrderItemPayload) => Promise<boolean>;
  onUpdateItem: (
    itemId: string,
    payload: UpdateWorkshopOrderItemPayload
  ) => Promise<boolean>;
  onDeleteItem: (itemId: string) => Promise<boolean>;
}

const MAX_WORKSHOP_AMOUNT = 9_999_999_999.99;

function parseStrictNonNegativeNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Formato con separadores de miles y decimal opcional (ej. 1,250 o 1,250.50)
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(trimmed)) {
    const num = Number.parseFloat(trimmed.replace(/,/g, ''));
    return Number.isFinite(num) ? num : null;
  }

  // Formato con coma decimal (ej. 12,50 o 0,5)
  if (/^\d+,\d{1,2}$/.test(trimmed)) {
    const num = Number.parseFloat(trimmed.replace(',', '.'));
    return Number.isFinite(num) ? num : null;
  }

  // Formato numérico estándar (ej. 1250, 1250.50, .5)
  if (/^\d+(\.\d+)?$/.test(trimmed) || /^\.\d+$/.test(trimmed)) {
    const num = Number.parseFloat(trimmed);
    return Number.isFinite(num) ? num : null;
  }

  return null;
}

function multiplyExactCents(qty: number, price: number): number {
  const qtyScaled = Math.round(qty * 100);
  const priceScaled = Math.round(price * 100);
  return Math.floor((qtyScaled * priceScaled + 5000) / 10000);
}

function amountToCents(raw: string): number {
  const num = Number.parseFloat(raw);
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
}

function parsePreviewNumber(raw: string): number {
  return parseStrictNonNegativeNumber(raw) ?? 0;
}

function formatQtyDisplay(raw: string): string {
  const num = Number.parseFloat(raw);
  if (!Number.isFinite(num)) return raw;
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export function WorkshopItemsTable({
  items,
  canEdit,
  isOnline,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}: WorkshopItemsTableProps) {
  // Nuevo ítem
  const [newDesc, setNewDesc] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newPrice, setNewPrice] = useState('');
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edición inline y confirmación de borrado (C-04)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editPrice, setEditPrice] = useState('0');
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [justSavedId, setJustSavedId] = useState<string | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteId]);

  const flashSavedRow = (itemId: string) => {
    setJustSavedId(itemId);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setJustSavedId((prev) => (prev === itemId ? null : prev));
      savedTimerRef.current = null;
    }, 1600);
  };

  const newSubtotalPreview = useMemo(() => {
    const qty = Math.max(0, parsePreviewNumber(newQty));
    const price = Math.max(0, parsePreviewNumber(newPrice));
    return multiplyExactCents(qty, price) / 100;
  }, [newQty, newPrice]);

  const editSubtotalPreview = useMemo(() => {
    const qty = Math.max(0, parsePreviewNumber(editQty));
    const price = Math.max(0, parsePreviewNumber(editPrice));
    return multiplyExactCents(qty, price) / 100;
  }, [editQty, editPrice]);

  // Total calculado inmediatamente en centavos enteros para evitar error binario IEEE-754 (LOW-04)
  const liveTotal = useMemo(() => {
    const totalCents = items.reduce((acc, item) => {
      if (item.id === editingId) {
        return acc + Math.round(editSubtotalPreview * 100);
      }
      return acc + amountToCents(item.subtotal);
    }, 0);
    return totalCents / 100;
  }, [items, editingId, editSubtotalPreview]);

  const handleStartEdit = (item: WorkshopOrderItem) => {
    setFormError(null);
    setConfirmDeleteId(null);
    setEditingId(item.id);
    setEditDesc(item.description);
    setEditQty(formatQtyDisplay(item.quantity));
    setEditPrice(Number.parseFloat(item.unit_price).toFixed(2));
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setFormError(null);
  };

  const handleSaveEdit = async (itemId: string) => {
    if (savingEditId) return;
    setFormError(null);

    if (!editDesc.trim()) {
      setFormError('La descripción del trabajo o repuesto es obligatoria.');
      return;
    }
    if (!editPrice.trim()) {
      setFormError('Ingresa el precio unitario (usa 0 si no tiene costo).');
      return;
    }

    const qtyNum = parseStrictNonNegativeNumber(editQty);
    const priceNum = parseStrictNonNegativeNumber(editPrice);
    if (qtyNum === null || qtyNum <= 0) {
      setFormError('Ingresa una cantidad válida mayor a 0.');
      return;
    }
    if (priceNum === null || priceNum < 0) {
      setFormError('Ingresa un precio unitario válido (ej. 150.00 o 1,250.00).');
      return;
    }

    const subtotal = multiplyExactCents(qtyNum, priceNum) / 100;
    if (subtotal > MAX_WORKSHOP_AMOUNT) {
      setFormError('El subtotal excede el monto máximo permitido (Q 9,999,999,999.99).');
      return;
    }
    const otherTotalCents = items.reduce((acc, item) => {
      if (item.id === itemId) return acc;
      return acc + amountToCents(item.subtotal);
    }, 0);
    if ((otherTotalCents + Math.round(subtotal * 100)) / 100 > MAX_WORKSHOP_AMOUNT) {
      setFormError('El total acumulado de la orden excede el monto máximo permitido.');
      return;
    }

    setSavingEditId(itemId);
    try {
      const ok = await onUpdateItem(itemId, {
        description: editDesc.trim(),
        quantity: qtyNum.toFixed(2),
        unit_price: priceNum.toFixed(2),
      });
      if (ok) {
        setEditingId(null);
        flashSavedRow(itemId);
      }
    } finally {
      setSavingEditId(null);
    }
  };

  const handleEditKeyDown = (e: KeyboardEvent<HTMLInputElement>, itemId: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleSaveEdit(itemId);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleCancelEdit();
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (adding) return;
    setFormError(null);

    if (!isOnline) {
      setFormError('Sin conexión a internet. Conéctate para agregar ítems.');
      return;
    }

    if (!newDesc.trim()) {
      setFormError('Ingresa la descripción del trabajo o pieza de repuesto.');
      return;
    }

    const qtyNum = parseStrictNonNegativeNumber(newQty);
    const priceNum =
      newPrice.trim() === '' ? 0 : parseStrictNonNegativeNumber(newPrice);

    if (qtyNum === null || qtyNum <= 0) {
      setFormError('Ingresa una cantidad válida mayor a 0.');
      return;
    }
    if (priceNum === null || priceNum < 0) {
      setFormError('Ingresa un precio unitario válido (ej. 150.00 o 1,250.00).');
      return;
    }

    const subtotal = multiplyExactCents(qtyNum, priceNum) / 100;
    if (subtotal > MAX_WORKSHOP_AMOUNT) {
      setFormError('El subtotal excede el monto máximo permitido (Q 9,999,999,999.99).');
      return;
    }
    if ((Math.round(liveTotal * 100) + Math.round(subtotal * 100)) / 100 > MAX_WORKSHOP_AMOUNT) {
      setFormError('El total acumulado de la orden excede el monto máximo permitido.');
      return;
    }

    setAdding(true);
    try {
      const ok = await onAddItem({
        description: newDesc.trim(),
        quantity: qtyNum.toFixed(2),
        unit_price: priceNum.toFixed(2),
      });
      if (ok) {
        setNewDesc('');
        setNewQty('1');
        setNewPrice('');
      }
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmDelete = async (itemId: string) => {
    if (deletingId) return;
    setFormError(null);
    setConfirmDeleteId(null);
    setDeletingId(itemId);
    try {
      const ok = await onDeleteItem(itemId);
      if (ok && editingId === itemId) {
        setEditingId(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-4 border-t border-rule pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex max-w-none items-center gap-1.5 text-sm font-medium text-ink">
          <Receipt className="h-4 w-4 text-accent" />
          <span>Trabajos / Piezas de Repuesto</span>
          <span className="measured text-xs text-muted">({items.length})</span>
        </h2>

        <div className="measured text-sm font-medium text-ink">
          Total: <span className="text-accent">{formatQuetzales(liveTotal)}</span>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2 text-xs font-medium text-bad"
        >
          {formError}
        </div>
      )}

      {/* Vista móvil/tablet compacta en tarjetas (sin scroll horizontal, M-05) */}
      <div className="space-y-2.5 md:hidden">
        {items.length === 0 ? (
          <div className="rounded-card border border-dashed border-rule bg-paper-3 px-4 py-6 text-center text-xs text-muted">
            Aún no hay trabajos ni piezas de repuesto agregadas.
          </div>
        ) : (
          items.map((item, idx) => {
            const isEditingRow = editingId === item.id;
            const isSavingRow = savingEditId === item.id;
            const isDeletingRow = deletingId === item.id;
            const awaitingDelete = confirmDeleteId === item.id;

            if (isEditingRow) {
              return (
                <div
                  key={item.id}
                  className="space-y-2.5 rounded-card border border-accent/50 bg-accent-soft/20 p-3.5"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-muted">
                    <span className="measured">Editando #{idx + 1}</span>
                    <span className="measured text-accent">
                      {formatQuetzales(editSubtotalPreview)}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    onKeyDown={(e) => handleEditKeyDown(e, item.id)}
                    maxLength={255}
                    aria-label="Descripción del ítem"
                    className="field-input"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor={`edit-item-qty-${item.id}`}
                        className="mb-1 block text-[11px] font-medium text-muted"
                      >
                        Unidades
                      </label>
                      <input
                        id={`edit-item-qty-${item.id}`}
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0.01"
                        value={editQty}
                        onChange={(e) => setEditQty(e.target.value)}
                        onKeyDown={(e) => handleEditKeyDown(e, item.id)}
                        aria-label="Unidades"
                        className="field-input measured text-right"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-item-price-${item.id}`}
                        className="mb-1 block text-[11px] font-medium text-muted"
                      >
                        Precio (Q)
                      </label>
                      <input
                        id={`edit-item-price-${item.id}`}
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        onKeyDown={(e) => handleEditKeyDown(e, item.id)}
                        aria-label="Precio unitario en Quetzales"
                        className="field-input measured text-right"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      disabled={isSavingRow}
                      className="btn-secondary text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveEdit(item.id)}
                      disabled={isSavingRow || !isOnline}
                      className="btn-primary text-xs"
                    >
                      {isSavingRow ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>Guardar</span>
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                className={`space-y-2 rounded-card border p-3.5 transition-colors duration-short ${
                  justSavedId === item.id
                    ? 'border-ok bg-ok-soft/30'
                    : 'border-rule bg-paper-2'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      <span className="measured mr-1.5 text-xs text-muted">#{idx + 1}</span>
                      {item.description}
                    </p>
                    <p className="measured mt-0.5 text-xs text-muted">
                      {formatQtyDisplay(item.quantity)} × {formatQuetzales(item.unit_price)}
                    </p>
                  </div>
                  <span className="measured shrink-0 text-sm font-semibold text-ink">
                    {formatQuetzales(item.subtotal)}
                  </span>
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule pt-2">
                    {awaitingDelete ? (
                      <div role="alert" className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-medium text-bad">¿Eliminar ítem?</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="btn-secondary min-h-[40px] px-3 py-1 text-xs"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={!isOnline || isDeletingRow}
                            onClick={() => void handleConfirmDelete(item.id)}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-pill border border-bad bg-bad px-3 py-1 text-xs font-medium text-bad-ink disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          disabled={!isOnline || isDeletingRow}
                          className="btn-secondary min-h-[40px] px-3 py-1 text-xs"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          disabled={!isOnline || isDeletingRow}
                          className="btn-danger min-h-[40px] px-3 py-1 text-xs"
                        >
                          {isDeletingRow ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span>Eliminar</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {items.length > 0 && (
          <div className="flex items-center justify-between rounded-card border border-rule-2 bg-paper-3 px-4 py-2.5 text-xs">
            <span className="font-medium uppercase tracking-wide text-ink-2">Total</span>
            <span className="measured text-sm font-semibold text-ink">
              {formatQuetzales(liveTotal)}
            </span>
          </div>
        )}
      </div>

      {/* Tabla tabular de ítems para tablet horizontal y escritorio (md+) */}
      <div className="hidden overflow-x-auto rounded-card border border-rule bg-paper-2 md:block">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-rule bg-paper-3 text-[11px] font-medium uppercase tracking-wide text-muted">
              <th className="w-10 px-3 py-2.5 text-center">#</th>
              <th className="px-3 py-2.5">Trabajos / Piezas de repuesto</th>
              <th className="w-24 px-3 py-2.5 text-right">Unidades</th>
              <th className="w-28 px-3 py-2.5 text-right">Precio, Q</th>
              <th className="w-28 px-3 py-2.5 text-right">Total, Q</th>
              {canEdit && <th className="w-36 px-3 py-2.5 text-right">Acciones</th>}
            </tr>
          </thead>

          <tbody className="divide-y divide-rule">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={canEdit ? 6 : 5}
                  className="px-4 py-6 text-center text-xs text-muted"
                >
                  Aún no hay trabajos ni piezas de repuesto agregadas.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
                const isEditingRow = editingId === item.id;
                const isSavingRow = savingEditId === item.id;
                const isDeletingRow = deletingId === item.id;
                const awaitingDelete = confirmDeleteId === item.id;

                if (isEditingRow) {
                  return (
                    <tr key={item.id} className="bg-accent-soft/20">
                      <td className="measured px-3 py-2 text-center text-muted">
                        {idx + 1}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          onKeyDown={(e) => handleEditKeyDown(e, item.id)}
                          maxLength={255}
                          aria-label="Descripción del ítem"
                          className="field-input sm:min-h-[34px] sm:py-1.5 sm:text-xs"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0.01"
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value)}
                          onKeyDown={(e) => handleEditKeyDown(e, item.id)}
                          aria-label="Unidades"
                          className="field-input measured text-right sm:min-h-[34px] sm:py-1.5 sm:text-xs"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          onKeyDown={(e) => handleEditKeyDown(e, item.id)}
                          aria-label="Precio unitario en Quetzales"
                          className="field-input measured text-right sm:min-h-[34px] sm:py-1.5 sm:text-xs"
                        />
                      </td>
                      <td className="measured px-3 py-2 text-right font-medium text-accent">
                        {formatQuetzales(editSubtotalPreview)}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(item.id)}
                            disabled={isSavingRow || !isOnline}
                            aria-label="Guardar cambios del ítem"
                            title="Guardar (Enter)"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-ok/40 bg-ok-soft text-ok transition-colors duration-micro hover:bg-ok hover:text-ok-ink disabled:opacity-50"
                          >
                            {isSavingRow ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            disabled={isSavingRow}
                            aria-label="Cancelar edición del ítem"
                            title="Cancelar (Esc)"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-rule bg-paper-2 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors duration-short ${
                      justSavedId === item.id ? 'bg-ok-soft/30' : 'hover:bg-paper-3/60'
                    }`}
                  >
                    <td className="measured px-3 py-2.5 text-center text-muted">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-ink">
                      {item.description}
                    </td>
                    <td className="measured px-3 py-2.5 text-right text-ink-2">
                      {formatQtyDisplay(item.quantity)}
                    </td>
                    <td className="measured px-3 py-2.5 text-right text-ink-2">
                      {formatQuetzales(item.unit_price)}
                    </td>
                    <td className="measured px-3 py-2.5 text-right font-medium text-ink">
                      {formatQuetzales(item.subtotal)}
                    </td>
                    {canEdit && (
                      <td className="px-2 py-2 text-right">
                        {awaitingDelete ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="inline-flex h-8 items-center rounded-pill border border-rule bg-paper-2 px-2 text-[11px] font-medium text-ink-2 hover:bg-paper-3 hover:text-ink"
                            >
                              No
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleConfirmDelete(item.id)}
                              disabled={!isOnline || isDeletingRow}
                              aria-label={`Confirmar eliminación de ${item.description}`}
                              className="inline-flex h-8 items-center gap-1 rounded-pill border border-bad bg-bad px-2.5 text-[11px] font-medium text-bad-ink transition-colors duration-micro hover:opacity-90 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Eliminar</span>
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              disabled={!isOnline || isDeletingRow}
                              aria-label={`Editar ${item.description}`}
                              title="Editar ítem"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-rule bg-paper-2 text-ink-2 transition-colors duration-micro hover:border-rule-2 hover:bg-paper-3 hover:text-ink disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              disabled={!isOnline || isDeletingRow}
                              aria-label={`Eliminar ${item.description}`}
                              title="Eliminar ítem"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-bad/30 bg-paper-2 text-bad transition-colors duration-micro hover:bg-bad hover:text-bad-ink disabled:opacity-50"
                            >
                              {isDeletingRow ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>

          <tfoot>
            <tr className="border-t-2 border-rule-2 bg-paper-3">
              <td
                colSpan={4}
                className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-ink-2"
              >
                Total
              </td>
              <td className="measured px-3 py-2.5 text-right text-sm font-semibold text-ink">
                {formatQuetzales(liveTotal)}
              </td>
              {canEdit && <td />}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Formulario rápido para agregar ítem */}
      {canEdit && (
        <form
          noValidate
          onSubmit={(e) => void handleAddSubmit(e)}
          className="space-y-3 rounded-card border border-rule bg-paper-3 p-3.5"
        >
          <p className="text-xs font-medium text-ink">
            Agregar trabajo o pieza de repuesto
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label
                htmlFor="new-item-desc"
                className="mb-1 block text-[11px] font-medium text-muted"
              >
                Descripción *
              </label>
              <input
                id="new-item-desc"
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Ej. Diagnóstico electrónico / SSD NVMe 512GB"
                maxLength={255}
                className="field-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:col-span-4">
              <div>
                <label
                  htmlFor="new-item-qty"
                  className="mb-1 block text-[11px] font-medium text-muted"
                >
                  Unidades
                </label>
                <input
                  id="new-item-qty"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  className="field-input measured text-right"
                />
              </div>

              <div>
                <label
                  htmlFor="new-item-price"
                  className="mb-1 block text-[11px] font-medium text-muted"
                >
                  Precio (Q)
                </label>
                <input
                  id="new-item-price"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="0.00"
                  className="field-input measured text-right"
                />
              </div>
            </div>

            <div className="flex flex-col justify-end sm:col-span-2">
              <span className="mb-1 block text-[11px] font-medium text-muted">
                Subtotal
              </span>
              <div className="measured flex min-h-[44px] items-center justify-end rounded-pill border border-rule bg-paper-2 px-2.5 text-xs font-medium text-ink sm:min-h-[40px]">
                {formatQuetzales(newSubtotalPreview)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-muted">
              Nuevo total estimado:{' '}
              <strong className="measured text-ink">
                {formatQuetzales(liveTotal + newSubtotalPreview)}
              </strong>
            </span>
            <button
              type="submit"
              disabled={adding || !isOnline}
              className="btn-primary min-h-[44px] px-3.5 text-xs sm:min-h-[36px]"
            >
              {adding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Agregar ítem</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
