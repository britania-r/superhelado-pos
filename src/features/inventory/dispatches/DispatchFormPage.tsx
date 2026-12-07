// src/features/inventory/dispatches/DispatchFormPage.tsx

import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useStores, useWarehouses } from '../../../hooks/queries';
import {
  useCreateDispatch,
  useInventoryProducts,
  useStock,
  useStockDispatch,
  useUpdateDispatch,
} from '../../../hooks/inventory.queries';
import type { DispatchInput } from '../../../api/inventory.api';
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

/* Nueva salida (/inventory/dispatches/new) o edición de una por armar u
   observada (/inventory/dispatches/:dispatchId/edit). Al guardar queda
   "por armar": no mueve stock, pero reserva lo pedido en el almacén.
   Si estaba observada, guardar la devuelve al almacén y resuelve la observación. */
export const DispatchFormPage = () => {
  const navigate = useNavigate();
  const { dispatchId } = useParams<{ dispatchId: string }>();
  const editingId = dispatchId && /^\d+$/.test(dispatchId) ? Number(dispatchId) : null;
  const isEditing = editingId !== null;

  const [warehouseId, setWarehouseId] = useState('');
  const [storeId, setStoreId] = useState('');
  const [note, setNote] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [lines, setLines] = useState<ItemLine[]>(() => [newLine('remove')]);
  const [loadedFrom, setLoadedFrom] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: warehouses = [], isLoading: warehousesLoading } = useWarehouses();
  const { data: stores = [], isLoading: storesLoading } = useStores();
  const { data: products = [], isLoading: productsLoading } = useInventoryProducts();
  const { data: dispatch, isLoading: dispatchLoading } = useStockDispatch(editingId);
  const selectedWarehouse = warehouseId ? Number(warehouseId) : null;
  const { data: stockRows = [], isLoading: stockLoading } = useStock(selectedWarehouse, selectedWarehouse !== null);
  const createDispatch = useCreateDispatch();
  const updateDispatch = useUpdateDispatch();
  const isSaving = createDispatch.isPending || updateDispatch.isPending;

  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const openObservation = dispatch?.stock_dispatch_incidents.find(
    (incident) => incident.kind === 'observacion' && incident.status === 'abierta'
  );

  // Al editar: llenar el formulario una sola vez, cuando llegan la salida y los productos
  useEffect(() => {
    if (!dispatch || products.length === 0 || loadedFrom === dispatch.id) return;
    setWarehouseId(String(dispatch.warehouse_id));
    setStoreId(dispatch.store_id);
    setNote(dispatch.note ?? '');
    setLines(
      dispatch.stock_dispatch_items.map((item) => {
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
    setLoadedFrom(dispatch.id);
  }, [dispatch, products.length, loadedFrom]);

  /* Disponible en el almacén. Al editar, lo que esta misma salida ya reserva vuelve a estar disponible para ella. */
  const available = useMemo(() => {
    const map = new Map(stockRows.map((row) => [row.product_id, row.available_qty]));
    if (dispatch && dispatch.warehouse_id === selectedWarehouse) {
      dispatch.stock_dispatch_items.forEach((item) => {
        map.set(item.product_id, (map.get(item.product_id) ?? 0) + item.quantity);
      });
    }
    return map;
  }, [stockRows, dispatch, selectedWarehouse]);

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

  const warehouseCity = warehouses.find((warehouse) => String(warehouse.id) === warehouseId)?.city_id ?? null;

  /* Solo tiendas de la ciudad del almacén */
  const storeOptions = useMemo<SelectOption[]>(
    () =>
      stores
        .filter((store) => warehouseCity !== null && store.city_id === warehouseCity)
        .map((store) => ({
          value: store.id,
          label: store.name,
          description: store.address ?? store.cities?.name ?? undefined,
          icon: 'bx-store-alt',
        })),
    [stores, warehouseCity]
  );

  const validation = validateLines(lines, productsById, { stock: selectedWarehouse !== null ? available : undefined });
  const warehouseError = submitted && !warehouseId ? 'Elige el almacén' : undefined;
  const storeError = submitted && !storeId ? 'Elige la tienda' : undefined;
  const lineErrors = submitted ? validation.errors : {};
  const formError = submitted ? validation.formError : null;

  const warehouseName = warehouses.find((warehouse) => String(warehouse.id) === warehouseId)?.name ?? '';
  const storeName = stores.find((store) => store.id === storeId)?.name ?? '';
  const backTo = isEditing ? `/inventory/dispatches/${editingId}` : '/inventory/dispatches';

  const handleWarehouseChange = (value: string) => {
    setWarehouseId(value);
    // La tienda debe ser de la misma ciudad: si cambia la ciudad, se vuelve a elegir
    const newCity = warehouses.find((warehouse) => String(warehouse.id) === value)?.city_id;
    const currentStore = stores.find((store) => store.id === storeId);
    if (currentStore && currentStore.city_id !== newCity) setStoreId('');
  };

  const handleReview = () => {
    setSubmitted(true);
    const isValid =
      !!warehouseId && !!storeId && Object.keys(validation.errors).length === 0 && !validation.formError;
    if (isValid) setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    const input: DispatchInput = {
      warehouse_id: Number(warehouseId),
      store_id: storeId,
      note,
      // En el formulario las líneas "restan" del almacén; la base recibe cantidades positivas
      items: validation.items.map((item) => ({ product_id: item.product_id, quantity: Math.abs(item.quantity) })),
      ...(openObservation ? { resolution_note: resolutionNote } : {}),
    };

    try {
      const result =
        editingId !== null
          ? await updateDispatch.mutateAsync({ id: editingId, input })
          : await createDispatch.mutateAsync(input);
      toast.success(
        isEditing
          ? openObservation
            ? `Salida ${result.code} corregida y devuelta al almacén.`
            : `Salida ${result.code} actualizada.`
          : `Salida ${result.code} creada.`
      );
      navigate(`/inventory/dispatches/${result.id}`, { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setConfirmOpen(false);
    }
  };

  const backButton = (
    <Button variant="ghost" size="sm" icon="bx-arrow-back" onClick={() => navigate(backTo)} className={styles.back}>
      {isEditing ? 'Volver a la salida' : 'Salidas'}
    </Button>
  );

  if (isEditing && dispatchLoading) {
    return (
      <div>
        {backButton}
        <div className={styles.loading}>
          <Spinner size="lg" label="" />
          <p>Cargando salida…</p>
        </div>
      </div>
    );
  }

  if (isEditing && (!dispatch || (dispatch.status !== 'por_armar' && dispatch.status !== 'observada'))) {
    return (
      <div>
        {backButton}
        <EmptyState
          icon="bx-lock-alt"
          title={dispatch ? 'Esta salida ya no se puede editar' : 'Salida no encontrada'}
          description={dispatch ? 'Solo se editan las salidas por armar u observadas.' : undefined}
        />
      </div>
    );
  }

  const itemCount = validation.items.length;

  return (
    <div>
      {backButton}

      <PageHeader
        title={isEditing ? `Editar ${dispatch?.code ?? 'salida'}` : 'Nueva salida'}
        subtitle="Queda por armar: no mueve stock, pero reserva lo pedido hasta que el almacén la despache."
      />

      <div className={styles.stack}>
        {openObservation && (
          <Alert tone="warning" title="El almacén reportó una observación">
            “{openObservation.note}”. Al guardar, la salida vuelve a por armar y la observación queda resuelta.
          </Alert>
        )}

        <section className={styles.card} aria-label="Datos de la salida">
          <div className={styles.formGrid}>
            <Field label="Almacén" htmlFor="dispatch-warehouse" error={warehouseError} required>
              <SearchableSelect
                id="dispatch-warehouse"
                value={warehouseId}
                options={warehouseOptions}
                loading={warehousesLoading}
                disabled={isSaving}
                icon="bx-building-house"
                label="Almacén"
                placeholder="¿De qué almacén sale?"
                searchPlaceholder="Buscar almacén…"
                emptyMessage="No hay almacenes activos"
                onChange={handleWarehouseChange}
              />
            </Field>

            <Field
              label="Tienda"
              htmlFor="dispatch-store"
              error={storeError}
              hint={warehouseId ? 'Solo tiendas de la misma ciudad que el almacén.' : undefined}
              required
            >
              <SearchableSelect
                id="dispatch-store"
                value={storeId}
                options={storeOptions}
                loading={storesLoading}
                disabled={isSaving || !warehouseId}
                icon="bx-store-alt"
                label="Tienda"
                placeholder={warehouseId ? '¿A qué tienda va?' : 'Primero elige el almacén'}
                searchPlaceholder="Buscar tienda…"
                emptyMessage="No hay tiendas en la ciudad de este almacén"
                onChange={setStoreId}
              />
            </Field>

            <Field label="Nota" htmlFor="dispatch-note" hint="Opcional. La verá el almacenero." className={styles.full}>
              <Textarea
                id="dispatch-note"
                rows={2}
                value={note}
                disabled={isSaving}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>

            {openObservation && (
              <Field
                label="Qué se cambió"
                htmlFor="dispatch-resolution"
                hint="Opcional. Queda como respuesta a la observación. Ej.: se bajó a 800 vasos."
                className={styles.full}
              >
                <Textarea
                  id="dispatch-resolution"
                  rows={2}
                  value={resolutionNote}
                  disabled={isSaving}
                  onChange={(event) => setResolutionNote(event.target.value)}
                />
              </Field>
            )}
          </div>
        </section>

        <section className={styles.card} aria-labelledby="dispatch-items-title">
          <header className={styles.cardHeader}>
            <h2 id="dispatch-items-title" className={styles.cardTitle}>Productos pedidos</h2>
            <p className={styles.cardHint}>
              {selectedWarehouse === null
                ? 'Elige el almacén para ver lo disponible.'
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
              stock={selectedWarehouse !== null ? available : undefined}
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
            {isEditing ? (openObservation ? 'Guardar y devolver al almacén' : 'Guardar cambios') : 'Crear salida'}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        title={isEditing ? '¿Guardar los cambios?' : '¿Crear la salida?'}
        message={
          <>
            Se reservarán <strong>{itemCount} {itemCount === 1 ? 'producto' : 'productos'}</strong> en{' '}
            <strong>{warehouseName}</strong> para <strong>{storeName}</strong>. El stock no se mueve hasta que el
            almacén la despache.
          </>
        }
        confirmLabel={isEditing ? 'Guardar' : 'Crear salida'}
        icon="bx-check"
        loading={isSaving}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};