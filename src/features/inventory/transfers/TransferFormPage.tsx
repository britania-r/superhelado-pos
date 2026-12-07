// src/features/inventory/transfers/TransferFormPage.tsx

import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useWarehouses } from '../../../hooks/queries';
import {
  useCreateTransfer,
  useInventoryProducts,
  useStock,
  useTransfer,
  useUpdateTransfer,
} from '../../../hooks/inventory.queries';
import { getErrorMessage } from '../../../lib/errors';
import { splitUnits } from '../../../lib/quantity';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Field } from '../../../components/ui/Field';
import { Textarea } from '../../../components/ui/Textarea';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Alert';
import { Spinner } from '../../../components/ui/Spinner';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { ItemLinesEditor } from '../components/ItemLinesEditor';
import { newLine, validateLines, type ItemLine } from '../components/itemLines';
import styles from '../components/InventoryPage.module.css';

/* Nuevo envío (/inventory/transfers/new) o edición de uno en proceso
   (/inventory/transfers/:transferId/edit). Al guardar queda "en proceso":
   no mueve stock, pero compromete lo enviado en el origen. */
export const TransferFormPage = () => {
  const navigate = useNavigate();
  const { transferId } = useParams<{ transferId: string }>();
  const editingId = transferId && /^\d+$/.test(transferId) ? Number(transferId) : null;
  const isEditing = editingId !== null;

  const [originId, setOriginId] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<ItemLine[]>(() => [newLine('remove')]);
  const [loadedFrom, setLoadedFrom] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: warehouses = [], isLoading: warehousesLoading } = useWarehouses();
  const { data: products = [], isLoading: productsLoading } = useInventoryProducts();
  const { data: transfer, isLoading: transferLoading } = useTransfer(editingId);
  const selectedOrigin = originId ? Number(originId) : null;
  const { data: stockRows = [], isLoading: stockLoading } = useStock(selectedOrigin, selectedOrigin !== null);
  const createTransfer = useCreateTransfer();
  const updateTransfer = useUpdateTransfer();
  const isSaving = createTransfer.isPending || updateTransfer.isPending;

  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);

  // Al editar: llenar el formulario una sola vez, cuando llegan el envío y los productos
  useEffect(() => {
    if (!transfer || products.length === 0 || loadedFrom === transfer.id) return;
    setOriginId(String(transfer.origin_warehouse_id));
    setDestinationId(String(transfer.destination_warehouse_id));
    setNote(transfer.note ?? '');
    setLines(
      transfer.stock_transfer_items.map((item) => {
        const factor = item.units?.factor ?? 1;
        const split = splitUnits(item.quantity, factor);
        return {
          ...newLine('remove'),
          productId: item.product_id,
          packs: factor > 1 && split.packs > 0 ? String(split.packs) : '',
          loose: split.loose > 0 || factor === 1 ? String(split.loose) : '',
        };
      })
    );
    setLoadedFrom(transfer.id);
  }, [transfer, products.length, loadedFrom]);

  /* Disponible en el origen. Al editar, lo que este mismo envío ya reserva vuelve a estar disponible para él. */
  const available = useMemo(() => {
    const map = new Map(stockRows.map((row) => [row.product_id, row.available_qty]));
    if (transfer && transfer.origin_warehouse_id === selectedOrigin) {
      transfer.stock_transfer_items.forEach((item) => {
        map.set(item.product_id, (map.get(item.product_id) ?? 0) + item.quantity);
      });
    }
    return map;
  }, [stockRows, transfer, selectedOrigin]);

  const activeWarehouses = useMemo(() => warehouses.filter((warehouse) => warehouse.is_active), [warehouses]);

  const originOptions = useMemo<SelectOption[]>(
    () =>
      activeWarehouses.map((warehouse) => ({
        value: String(warehouse.id),
        label: warehouse.name,
        description: warehouse.cities?.name,
        icon: 'bx-building-house',
      })),
    [activeWarehouses]
  );

  const destinationOptions = useMemo<SelectOption[]>(
    () =>
      activeWarehouses
        .filter((warehouse) => String(warehouse.id) !== originId)
        .map((warehouse) => ({
          value: String(warehouse.id),
          label: warehouse.name,
          description: warehouse.cities?.name,
          icon: 'bx-building-house',
        })),
    [activeWarehouses, originId]
  );

  const validation = validateLines(lines, productsById, { stock: selectedOrigin !== null ? available : undefined });
  const originError = submitted && !originId ? 'Elige el almacén de origen' : undefined;
  const destinationError = submitted && !destinationId ? 'Elige el almacén de destino' : undefined;
  const lineErrors = submitted ? validation.errors : {};
  const formError = submitted ? validation.formError : null;

  const nameOf = (id: string) => warehouses.find((warehouse) => String(warehouse.id) === id)?.name ?? '';
  const backTo = isEditing ? `/inventory/transfers/${editingId}` : '/inventory/transfers';

  const handleOriginChange = (value: string) => {
    setOriginId(value);
    if (value === destinationId) setDestinationId('');
  };

  const handleReview = () => {
    setSubmitted(true);
    const isValid =
      !!originId && !!destinationId && Object.keys(validation.errors).length === 0 && !validation.formError;
    if (isValid) setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    const input = {
      origin_warehouse_id: Number(originId),
      destination_warehouse_id: Number(destinationId),
      note,
      // En el formulario las líneas "restan" del origen; la base recibe cantidades positivas
      items: validation.items.map((item) => ({ product_id: item.product_id, quantity: Math.abs(item.quantity) })),
    };

    try {
      const result =
        editingId !== null
          ? await updateTransfer.mutateAsync({ id: editingId, input })
          : await createTransfer.mutateAsync(input);
      toast.success(isEditing ? `Envío ${result.code} actualizado.` : `Envío ${result.code} creado.`);
      navigate(`/inventory/transfers/${result.id}`, { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setConfirmOpen(false);
    }
  };

  const backButton = (
    <Button variant="ghost" size="sm" icon="bx-arrow-back" onClick={() => navigate(backTo)} className={styles.back}>
      {isEditing ? 'Volver al envío' : 'Envíos'}
    </Button>
  );

  if (isEditing && transferLoading) {
    return (
      <div>
        {backButton}
        <div className={styles.loading}>
          <Spinner size="lg" label="" />
          <p>Cargando envío…</p>
        </div>
      </div>
    );
  }

  if (isEditing && (!transfer || transfer.status !== 'en_proceso')) {
    return (
      <div>
        {backButton}
        <EmptyState
          icon="bx-lock-alt"
          title={transfer ? 'Este envío ya no se puede editar' : 'Envío no encontrado'}
          description={transfer ? 'Solo se editan los envíos que siguen en proceso.' : undefined}
        />
      </div>
    );
  }

  const itemCount = validation.items.length;

  return (
    <div>
      {backButton}

      <PageHeader
        title={isEditing ? `Editar ${transfer?.code ?? 'envío'}` : 'Nuevo envío'}
        subtitle="Queda en proceso: no mueve stock, pero reserva lo que se enviará."
      />

      <div className={styles.stack}>
        <section className={styles.card} aria-label="Datos del envío">
          <div className={styles.formGrid}>
            <Field label="Origen" htmlFor="transfer-origin" error={originError} required>
              <SearchableSelect
                id="transfer-origin"
                value={originId}
                options={originOptions}
                loading={warehousesLoading}
                disabled={isSaving}
                icon="bx-log-out-circle"
                label="Origen"
                placeholder="¿De qué almacén sale?"
                searchPlaceholder="Buscar almacén…"
                emptyMessage="No hay almacenes activos"
                onChange={handleOriginChange}
              />
            </Field>

            <Field label="Destino" htmlFor="transfer-destination" error={destinationError} required>
              <SearchableSelect
                id="transfer-destination"
                value={destinationId}
                options={destinationOptions}
                loading={warehousesLoading}
                disabled={isSaving}
                icon="bx-log-in-circle"
                label="Destino"
                placeholder="¿A qué almacén llega?"
                searchPlaceholder="Buscar almacén…"
                emptyMessage="No hay otro almacén activo"
                onChange={setDestinationId}
              />
            </Field>

            <Field label="Nota" htmlFor="transfer-note" hint="Opcional. Ej.: reposición semanal de Puno." className={styles.full}>
              <Textarea
                id="transfer-note"
                rows={2}
                value={note}
                disabled={isSaving}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
          </div>
        </section>

        <section className={styles.card} aria-labelledby="transfer-items-title">
          <header className={styles.cardHeader}>
            <h2 id="transfer-items-title" className={styles.cardTitle}>Productos a enviar</h2>
            <p className={styles.cardHint}>
              {selectedOrigin === null
                ? 'Elige el origen para ver lo disponible.'
                : stockLoading
                  ? 'Cargando disponible…'
                  : 'Disponible = stock − lo reservado en envíos y salidas pendientes.'}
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
              newLineDirection="remove"
              stock={selectedOrigin !== null ? available : undefined}
              stockLabel="Disponible"
              errors={lineErrors}
              disabled={isSaving}
            />
          )}

          {formError && <Alert tone="danger">{formError}</Alert>}
        </section>

        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => navigate(backTo)} disabled={isSaving}>
            Cancelar
          </Button>
          <Button icon="bx-check" onClick={handleReview} loading={isSaving}>
            {isEditing ? 'Guardar cambios' : 'Crear envío'}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        title={isEditing ? '¿Guardar los cambios?' : '¿Crear el envío?'}
        message={
          <>
            Se reservarán <strong>{itemCount} {itemCount === 1 ? 'producto' : 'productos'}</strong> en{' '}
            <strong>{nameOf(originId)}</strong> para enviarlos a <strong>{nameOf(destinationId)}</strong>. El
            stock no se mueve hasta que marques el envío como enviado.
          </>
        }
        confirmLabel={isEditing ? 'Guardar' : 'Crear envío'}
        icon="bx-check"
        loading={isSaving}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};