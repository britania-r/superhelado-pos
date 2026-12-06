// src/features/inventory/adjustments/AdjustmentFormPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import type { AdjustmentReason } from '../../../types';
import { useWarehouses } from '../../../hooks/queries';
import { useCreateAdjustment, useInventoryProducts, useStock } from '../../../hooks/inventory.queries';
import { getErrorMessage } from '../../../lib/errors';
import { ADJUSTMENT_REASON_DESCRIPTIONS, ADJUSTMENT_REASON_LABELS } from '../../../lib/labels';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Field } from '../../../components/ui/Field';
import { Textarea } from '../../../components/ui/Textarea';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Alert';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { ItemLinesEditor } from '../components/ItemLinesEditor';
import { newLine, validateLines, type ItemLine } from '../components/itemLines';
import styles from '../components/InventoryPage.module.css';

/* Si el error viene de un ingreso, conviene corregirlo desde el ingreso: el ajuste queda ligado a él */
const REASONS: AdjustmentReason[] = ['merma', 'conteo', 'error_registro', 'otro'];

const REASON_ICONS: Record<AdjustmentReason, string> = {
  merma: 'bx-trash-alt',
  conteo: 'bx-list-check',
  error_registro: 'bx-edit',
  otro: 'bx-dots-horizontal-rounded',
};

const REASON_OPTIONS: SelectOption<AdjustmentReason>[] = REASONS.map((reason) => ({
  value: reason,
  label: ADJUSTMENT_REASON_LABELS[reason],
  description: ADJUSTMENT_REASON_DESCRIPTIONS[reason],
  icon: REASON_ICONS[reason],
}));

export const AdjustmentFormPage = () => {
  const navigate = useNavigate();

  const [warehouseId, setWarehouseId] = useState('');
  const [reason, setReason] = useState<AdjustmentReason | ''>('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<ItemLine[]>(() => [newLine()]);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: warehouses = [], isLoading: warehousesLoading } = useWarehouses();
  const { data: products = [], isLoading: productsLoading } = useInventoryProducts();
  const selectedWarehouse = warehouseId ? Number(warehouseId) : null;
  const { data: stockRows = [], isLoading: stockLoading } = useStock(selectedWarehouse, selectedWarehouse !== null);
  const createAdjustment = useCreateAdjustment();

  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const stock = useMemo(() => new Map(stockRows.map((row) => [row.product_id, row.quantity])), [stockRows]);

  const warehouseOptions = useMemo<SelectOption[]>(
    () =>
      warehouses.map((warehouse) => ({
        value: String(warehouse.id),
        label: warehouse.name,
        description: warehouse.is_active ? warehouse.cities?.name : `${warehouse.cities?.name ?? ''} · Inactivo`,
        icon: 'bx-building-house',
      })),
    [warehouses]
  );

  const validation = validateLines(lines, productsById, { stock: selectedWarehouse !== null ? stock : undefined });
  const noteRequired = reason === 'otro';

  const warehouseError = submitted && !warehouseId ? 'Elige el almacén' : undefined;
  const reasonError = submitted && !reason ? 'Elige el motivo' : undefined;
  const noteError = submitted && noteRequired && note.trim() === '' ? 'Explica el motivo del ajuste' : undefined;
  const lineErrors = submitted ? validation.errors : {};
  const formError = submitted ? validation.formError : null;

  const warehouseName = warehouses.find((warehouse) => String(warehouse.id) === warehouseId)?.name ?? '';
  const addCount = validation.items.filter((item) => item.quantity > 0).length;
  const removeCount = validation.items.length - addCount;

  const handleReview = () => {
    setSubmitted(true);
    const isValid =
      !!warehouseId &&
      !!reason &&
      !(noteRequired && note.trim() === '') &&
      Object.keys(validation.errors).length === 0 &&
      !validation.formError;
    if (isValid) setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    if (!reason) return;
    try {
      const result = await createAdjustment.mutateAsync({
        warehouse_id: Number(warehouseId),
        reason_type: reason,
        note,
        items: validation.items,
      });
      toast.success(`Ajuste ${result.code} registrado.`);
      navigate(`/inventory/adjustments/${result.id}`, { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setConfirmOpen(false);
    }
  };

  return (
    <div>
      <Button variant="ghost" size="sm" icon="bx-arrow-back" onClick={() => navigate('/inventory/adjustments')} className={styles.back}>
        Ajustes
      </Button>

      <PageHeader
        title="Nuevo ajuste"
        subtitle="Suma o resta stock con un motivo. Para corregir un ingreso, hazlo desde el detalle del ingreso."
      />

      <div className={styles.stack}>
        <section className={styles.card} aria-label="Datos del ajuste">
          <div className={styles.formGrid}>
            <Field label="Almacén" htmlFor="adjustment-warehouse" error={warehouseError} required>
              <SearchableSelect
                id="adjustment-warehouse"
                value={warehouseId}
                options={warehouseOptions}
                loading={warehousesLoading}
                disabled={createAdjustment.isPending}
                icon="bx-building-house"
                label="Almacén"
                placeholder="Elige el almacén"
                searchPlaceholder="Buscar almacén…"
                emptyMessage="No hay almacenes"
                onChange={setWarehouseId}
              />
            </Field>

            <Field label="Motivo" htmlFor="adjustment-reason" error={reasonError} required>
              <SearchableSelect
                id="adjustment-reason"
                value={reason}
                options={REASON_OPTIONS}
                searchable={false}
                disabled={createAdjustment.isPending}
                label="Motivo"
                placeholder="Elige el motivo"
                onChange={setReason}
              />
            </Field>

            <Field
              label="Nota"
              htmlFor="adjustment-note"
              error={noteError}
              hint={noteRequired ? undefined : 'Opcional. Ej.: conteo del 6 de diciembre.'}
              required={noteRequired}
              className={styles.full}
            >
              <Textarea
                id="adjustment-note"
                rows={2}
                value={note}
                disabled={createAdjustment.isPending}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
          </div>
        </section>

        <section className={styles.card} aria-labelledby="adjustment-items-title">
          <header className={styles.cardHeader}>
            <h2 id="adjustment-items-title" className={styles.cardTitle}>Productos</h2>
            <p className={styles.cardHint}>
              {selectedWarehouse === null
                ? 'Elige el almacén para ver su stock.'
                : stockLoading
                  ? 'Cargando stock…'
                  : 'Indica si suma o resta, y cuánto: presentaciones + sueltas.'}
            </p>
          </header>

          {products.length === 0 && !productsLoading ? (
            <Alert tone="warning" title="No hay productos de inventario">
              Crea productos de tipo “Almacén” o “Venta y almacén” en Gestión → Productos.
            </Alert>
          ) : (
            <ItemLinesEditor
              products={products}
              productsLoading={productsLoading}
              lines={lines}
              onChange={setLines}
              withDirection
              stock={selectedWarehouse !== null ? stock : undefined}
              errors={lineErrors}
              disabled={createAdjustment.isPending}
            />
          )}

          {formError && <Alert tone="danger">{formError}</Alert>}
        </section>

        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => navigate('/inventory/adjustments')} disabled={createAdjustment.isPending}>
            Cancelar
          </Button>
          <Button icon="bx-check" onClick={handleReview} loading={createAdjustment.isPending}>
            Registrar ajuste
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        title="¿Registrar el ajuste?"
        message={
          <>
            En <strong>{warehouseName}</strong>
            {addCount > 0 && <> se sumará stock a {addCount} {addCount === 1 ? 'producto' : 'productos'}</>}
            {addCount > 0 && removeCount > 0 && ' y'}
            {removeCount > 0 && <> se restará stock a {removeCount} {removeCount === 1 ? 'producto' : 'productos'}</>}.
            Un ajuste no se puede borrar; si algo quedó mal, se hace otro ajuste.
          </>
        }
        confirmLabel="Registrar"
        icon="bx-check"
        loading={createAdjustment.isPending}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};