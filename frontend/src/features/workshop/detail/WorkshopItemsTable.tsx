import { useMemo, useState, type FormEvent } from 'react';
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

function parseNonNegativeNumber(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  const num = Number.parseFloat(normalized);
  return Number.isFinite(num) ? num : 0;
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

  // Edición inline de ítem existente
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editPrice, setEditPrice] = useState('0');
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const newSubtotalPreview = useMemo(() => {
    const qty = Math.max(0, parseNonNegativeNumber(newQty));
    const price = Math.max(0, parseNonNegativeNumber(newPrice));
    return Math.round(qty * price * 100) / 100;
  }, [newQty, newPrice]);

  const editSubtotalPreview = useMemo(() => {
    const qty = Math.max(0, parseNonNegativeNumber(editQty));
    const price = Math.max(0, parseNonNegativeNumber(editPrice));
    return Math.round(qty * price * 100) / 100;
  }, [editQty, editPrice]);

  // Total calculado inmediatamente (incluyendo vista previa de fila en edición)
  const liveTotal = useMemo(() => {
    return items.reduce((acc, item) => {
      if (item.id === editingId) {
        return acc + editSubtotalPreview;
      }
      const sub = Number.parseFloat(item.subtotal);
      return acc + (Number.isFinite(sub) ? sub : 0);
    }, 0);
  }, [items, editingId, editSubtotalPreview]);

  const handleStartEdit = (item: WorkshopOrderItem) => {
    setFormError(null);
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

    const qtyNum = parseNonNegativeNumber(editQty);
    const priceNum = parseNonNegativeNumber(editPrice);
    if (!editDesc.trim()) {
      setFormError('La descripción del trabajo o repuesto es obligatoria.');
      return;
    }
    if (qtyNum <= 0) {
      setFormError('Las unidades deben ser mayores a 0.');
      return;
    }
    if (priceNum < 0) {
      setFormError('El precio unitario no puede ser negativo.');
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
      }
    } finally {
      setSavingEditId(null);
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

    const qtyNum = parseNonNegativeNumber(newQty);
    const priceNum = parseNonNegativeNumber(newPrice === '' ? '0' : newPrice);

    if (!newDesc.trim()) {
      setFormError('Ingresa la descripción del trabajo o pieza de repuesto.');
      return;
    }
    if (qtyNum <= 0) {
      setFormError('Las unidades deben ser mayores a 0.');
      return;
    }
    if (priceNum < 0) {
      setFormError('El precio unitario no puede ser negativo.');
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

  const handleDelete = async (itemId: string) => {
    if (deletingId) return;
    setFormError(null);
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

      {/* Tabla de ítems */}
      <div className="overflow-x-auto rounded-card border border-rule bg-paper-2">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-rule bg-paper-3 text-[11px] font-medium uppercase tracking-wide text-muted">
              <th className="w-10 px-3 py-2.5 text-center">#</th>
              <th className="px-3 py-2.5">Trabajos / Piezas de repuesto</th>
              <th className="w-24 px-3 py-2.5 text-right">Unidades</th>
              <th className="w-28 px-3 py-2.5 text-right">Precio, Q</th>
              <th className="w-28 px-3 py-2.5 text-right">Total, Q</th>
              {canEdit && <th className="w-24 px-3 py-2.5 text-right">Acciones</th>}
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
                          maxLength={255}
                          aria-label="Descripción del ítem"
                          className="field-input min-h-[36px] py-1.5 text-xs"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value)}
                          aria-label="Unidades"
                          className="field-input measured min-h-[36px] py-1.5 text-right text-xs"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          aria-label="Precio unitario en Quetzales"
                          className="field-input measured min-h-[36px] py-1.5 text-right text-xs"
                        />
                      </td>
                      <td className="measured px-3 py-2 text-right font-medium text-accent">
                        {formatQuetzales(editSubtotalPreview)}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(item.id)}
                            disabled={isSavingRow || !isOnline}
                            aria-label="Guardar cambios del ítem"
                            title="Guardar"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-ok/40 bg-ok-soft text-ok hover:bg-ok hover:text-accent-ink disabled:opacity-50"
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
                            title="Cancelar"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-rule bg-paper-2 text-muted hover:bg-paper-3 hover:text-ink"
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
                    className="transition-colors duration-micro hover:bg-paper-3/60"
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
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            disabled={!isOnline || isDeletingRow}
                            aria-label={`Editar ${item.description}`}
                            title="Editar ítem"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-rule bg-paper-2 text-ink-2 hover:border-rule-2 hover:bg-paper-3 hover:text-ink disabled:opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            disabled={!isOnline || isDeletingRow}
                            aria-label={`Eliminar ${item.description}`}
                            title="Eliminar ítem"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-bad/30 bg-paper-2 text-bad hover:bg-bad hover:text-bad-ink disabled:opacity-50"
                          >
                            {isDeletingRow ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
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

            <div className="sm:col-span-2">
              <label
                htmlFor="new-item-qty"
                className="mb-1 block text-[11px] font-medium text-muted"
              >
                Unidades
              </label>
              <input
                id="new-item-qty"
                type="number"
                step="0.01"
                min="0.01"
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                className="field-input measured text-right"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-item-price"
                className="mb-1 block text-[11px] font-medium text-muted"
              >
                Precio (Q)
              </label>
              <input
                id="new-item-price"
                type="number"
                step="0.01"
                min="0"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="0.00"
                className="field-input measured text-right"
              />
            </div>

            <div className="flex flex-col justify-end sm:col-span-2">
              <span className="mb-1 block text-[11px] font-medium text-muted">
                Subtotal
              </span>
              <div className="measured flex min-h-[44px] items-center justify-end rounded-card border border-rule bg-paper-2 px-2.5 text-xs font-medium text-ink sm:min-h-[38px]">
                {formatQuetzales(newSubtotalPreview)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted">
              Nuevo total estimado:{' '}
              <strong className="measured text-ink">
                {formatQuetzales(liveTotal + newSubtotalPreview)}
              </strong>
            </span>
            <button
              type="submit"
              disabled={adding || !isOnline}
              className="btn-primary min-h-[40px] px-3.5 text-xs sm:min-h-[36px]"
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
