// src/features/inventory/entries/EntryFormPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useWarehouses } from '../../../hooks/queries';
import { useCreateEntry, useInventoryProducts, useStock } from '../../../hooks/inventory.queries';
import { getErrorMessage } from '../../../lib/errors';
import { todayInLima } from '../../../lib/dates';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Field } from '../../../components/ui/Field';
import { Textarea } from '../../../components/ui/Textarea';
import { DatePicker } from '../../../components/ui/DatePicker';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Alert';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { ItemLinesEditor } from '../components/ItemLinesEditor';
import { newLine, validateLines, type ItemLine } from '../components/itemLines';
import styles from '../components/InventoryPage.module.css';

export const EntryFormPage = () => {
  const navigate = useNavigate();
  const today = todayInLima();

  const [warehouseId, setWarehouseId] = useState('');
  const [entryDate, setEntryDate] = useState(today);
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<ItemLine[]>(() => [newLine()]);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: warehouses = [], isLoading: warehousesLoading } = useWarehouses();
  const { data: products = [], isLoading: productsLoading } = useInventoryProducts();
  const selectedWarehouse = warehouseId ? Number(warehouseId) : null;
  const { data: stockRows = [] } = useStock(selectedWarehouse, selectedWarehouse !== null);
  const createEntry = useCreateEntry();

  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const stock = useMemo(() => new Map(stockRows.map((row) => [row.product_id, row.quantity])), [stockRows]);

  const warehouseOptions = useMemo<SelectOption[]>(
    () =>
      warehouses
        .filter((warehouse) => warehouse.is_active)
        .map((warehouse) => ({
          value: String(warehouse.id),
          label: warehouse.name,
          description: warehouse.cities?.name,
          icon: 'bx-building-house',
        })),
    [warehouses]
  );

  const validation = validateLines(lines, productsById);
  const warehouseError = submitted && !warehouseId ? 'Elige el almacén' : undefined;
  const lineErrors = submitted ? validation.errors : {};
  const formError = submitted ? validation.formError : null;
  const warehouseName = warehouses.find((warehouse) => String(warehouse.id) === warehouseId)?.name ?? '';

  const handleReview = () => {
    setSubmitted(true);
    const isValid = !!warehouseId && Object.keys(validation.errors).length === 0 && !validation.formError;
    if (isValid) setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    try {
      const result = await createEntry.mutateAsync({
        warehouse_id: Number(warehouseId),
        entry_date: entryDate,
        note,
        items: validation.items,
      });
      toast.success(`Ingreso ${result.code} registrado.`);
      navigate(`/inventory/entries/${result.id}`, { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setConfirmOpen(false);
    }
  };

  const itemCount = validation.items.length;

  return (
    <div>
      <Button variant="ghost" size="sm" icon="bx-arrow-back" onClick={() => navigate('/inventory/entries')} className={styles.back}>
        Ingresos
      </Button>

      <PageHeader title="Nuevo ingreso" subtitle="Registra lo que llegó a un almacén. El stock se suma al guardar." />

      <div className={styles.stack}>
        <section className={styles.card} aria-label="Datos del ingreso">
          <div className={styles.formGrid}>
            <Field label="Almacén" htmlFor="entry-warehouse" error={warehouseError} required>
              <SearchableSelect
                id="entry-warehouse"
                value={warehouseId}
                options={warehouseOptions}
                loading={warehousesLoading}
                disabled={createEntry.isPending}
                icon="bx-building-house"
                label="Almacén"
                placeholder="Elige el almacén"
                searchPlaceholder="Buscar almacén…"
                emptyMessage="No hay almacenes activos"
                onChange={setWarehouseId}
              />
            </Field>

            <Field label="Fecha del ingreso" htmlFor="entry-date" hint="No puede ser futura." required>
              <DatePicker
                id="entry-date"
                value={entryDate}
                max={today}
                disabled={createEntry.isPending}
                label="Fecha del ingreso"
                onChange={(value) => setEntryDate(value || today)}
              />
            </Field>

            <Field label="Nota" htmlFor="entry-note" hint="Opcional. Ej.: compra de diciembre, guía 001-234." className={styles.full}>
              <Textarea
                id="entry-note"
                rows={2}
                value={note}
                disabled={createEntry.isPending}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
          </div>
        </section>

        <section className={styles.card} aria-labelledby="entry-items-title">
          <header className={styles.cardHeader}>
            <h2 id="entry-items-title" className={styles.cardTitle}>Productos</h2>
            <p className={styles.cardHint}>Cantidad = presentaciones enteras + unidades sueltas (ej. 5 cientos + 40 sueltas).</p>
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
              stock={selectedWarehouse !== null ? stock : undefined}
              errors={lineErrors}
              disabled={createEntry.isPending}
            />
          )}

          {formError && <Alert tone="danger">{formError}</Alert>}
        </section>

        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => navigate('/inventory/entries')} disabled={createEntry.isPending}>
            Cancelar
          </Button>
          <Button icon="bx-check" onClick={handleReview} loading={createEntry.isPending}>
            Registrar ingreso
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        title="¿Registrar el ingreso?"
        message={
          <>
            Se sumarán <strong>{itemCount} {itemCount === 1 ? 'producto' : 'productos'}</strong> al stock de{' '}
            <strong>{warehouseName}</strong>. Un ingreso no se puede borrar: si algo quedó mal, se corrige
            desde su detalle con un ajuste.
          </>
        }
        confirmLabel="Registrar"
        icon="bx-check"
        loading={createEntry.isPending}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};