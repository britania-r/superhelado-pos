// src/features/inventory/stock/StockPage.tsx

import { useMemo, useState } from 'react';
import { useStockPage } from '../../../hooks/inventory.queries';
import { useWarehouses } from '../../../hooks/queries';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePageCount, usePagedList } from '../../../hooks/usePagedList';
import { LIST_PAGE_SIZE, type StockFilters } from '../../../api/inventory.api';
import { useUserStore } from '../../../store/userStore';
import type { StockRow } from '../../../types';
import { formatDateTime } from '../../../lib/dates';
import { formatQuantity } from '../../../lib/quantity';
import { PRODUCT_TYPE_LABELS, productLabel } from '../../../lib/labels';
import { cx } from '../../../lib/cx';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Input';
import { Pagination } from '../../../components/ui/Pagination';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { SegmentedControl, type SegmentedOption } from '../../../components/ui/SegmentedControl';
import styles from '../components/InventoryPage.module.css';

const ALL = 'all';

type ZeroFilter = 'with' | 'all';

/** Presentación de la fila, para mostrar "5 cajas + 3 u · 123 u" o "2 baldes + 3.5 kg · 43.5 kg" */
const unitOf = (row: StockRow) => ({
  name: row.unit_name,
  plural: row.unit_plural,
  factor: Number(row.unit_factor),
  base: row.unit_base,
  is_base: row.unit_is_base,
});

const ZERO_OPTIONS: SegmentedOption<ZeroFilter>[] = [
  { value: 'with', label: 'Con stock' },
  { value: 'all', label: 'Todos' },
];

/* Stock actual, de a 50 por página (la base filtra, busca y pagina).
   Stock = lo que hay físicamente. Comprometido = reservado en envíos en proceso
   y salidas por armar u observadas. Disponible = stock − comprometido.
   En tránsito = enviado hacia este almacén.
   El admin ve todos los almacenes; el almacenero, solo el suyo (/warehouse/stock).
   El reporte de inventario completo (kardex, movimientos) viene después. */
export const StockPage = () => {
  const { profile } = useUserStore();
  const isWarehouseUser = profile?.role === 'almacenero';
  const ownWarehouseId = profile?.warehouse_id ?? null;

  const [warehouseFilter, setWarehouseFilter] = useState<string>(ALL);
  const [search, setSearch] = useState('');
  const [zeroFilter, setZeroFilter] = useState<ZeroFilter>('with');
  const searchTerm = useDebouncedValue(search.trim());

  const warehouseId = isWarehouseUser ? ownWarehouseId : warehouseFilter === ALL ? null : Number(warehouseFilter);
  const filters = useMemo<StockFilters>(
    () => ({
      warehouse_id: warehouseId,
      search: searchTerm,
      // "Con stock": tiene algo físico o algo en camino hacia aquí
      only_with_stock: zeroFilter === 'with',
    }),
    [warehouseId, searchTerm, zeroFilter]
  );
  const list = usePagedList(filters);
  const { data, isLoading, isFetching, isPlaceholderData, error, refetch } = useStockPage(
    filters,
    list.page,
    !isWarehouseUser || ownWarehouseId !== null
  );
  const totalPages = usePageCount(data?.total, list);
  const { data: warehouses = [] } = useWarehouses();
  const ownWarehouse = warehouses.find((warehouse) => warehouse.id === ownWarehouseId);

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;

  const warehouseOptions = useMemo<SelectOption[]>(
    () => [
      { value: ALL, label: 'Todos los almacenes', icon: 'bx-buildings' },
      ...warehouses.map((warehouse) => ({
        value: String(warehouse.id),
        label: warehouse.name,
        description: warehouse.cities?.name,
        icon: 'bx-building-house',
      })),
    ],
    [warehouses]
  );

  const allColumns: DataTableColumn<StockRow>[] = [
    {
      key: 'product',
      header: 'Producto',
      width: '24%',
      mobile: 'title',
      render: (row) => (
        <span className={styles.cellStack}>
          <strong>{productLabel({ name: row.product_name, code: row.product_code })}</strong>
          {row.product_type === 'venta_almacen' && (
            <span>
              <Badge tone="accent" icon="bx-transfer-alt">{PRODUCT_TYPE_LABELS.venta_almacen}</Badge>
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'warehouse',
      header: 'Almacén',
      render: (row) => (
        <span className={styles.cellStack}>
          <span>{row.warehouse_name}</span>
          <span className={styles.cellSub}>{row.city_name}</span>
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      render: (row) => (
        <span className={row.quantity > 0 ? styles.qty : styles.muted}>{formatQuantity(row.quantity, unitOf(row))}</span>
      ),
    },
    {
      key: 'committed',
      header: 'Comprometido',
      render: (row) =>
        row.committed_qty > 0 ? (
          <span className={styles.qty}>{formatQuantity(row.committed_qty, unitOf(row))}</span>
        ) : (
          <span className={styles.muted}>—</span>
        ),
    },
    {
      key: 'available',
      header: 'Disponible',
      render: (row) => (
        <span className={row.available_qty > 0 ? styles.qtyStrong : styles.muted}>
          {formatQuantity(row.available_qty, unitOf(row))}
        </span>
      ),
    },
    {
      key: 'transit',
      header: 'En tránsito',
      render: (row) =>
        row.in_transit_qty > 0 ? (
          <span className={cx(styles.qty, styles.positive)}>{formatQuantity(row.in_transit_qty, unitOf(row))}</span>
        ) : (
          <span className={styles.muted}>—</span>
        ),
    },
    {
      key: 'updated',
      header: 'Último movimiento',
      muted: true,
      render: (row) => (row.updated_at ? formatDateTime(row.updated_at) : 'Sin movimientos'),
    },
  ];

  // El almacenero solo ve su almacén: la columna sobra
  const columns = isWarehouseUser ? allColumns.filter((column) => column.key !== 'warehouse') : allColumns;

  // Con búsqueda o con un almacén elegido (el almacenero siempre ve el suyo)
  const hasFilters = searchTerm !== '' || (!isWarehouseUser && warehouseId !== null);
  const count = `${total} ${total === 1 ? 'producto' : 'productos'}`;
  const subtitle = isLoading
    ? 'Cargando…'
    : isWarehouseUser
      ? `${ownWarehouse ? `${ownWarehouse.name} · ` : ''}${count}`
      : `${count}${warehouseId === null ? ' en todos los almacenes' : ''}`;

  return (
    <div>
      <PageHeader
        title={isWarehouseUser ? 'Stock de mi almacén' : 'Stock actual'}
        subtitle={!error && subtitle}
        actions={
          <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()} loading={isFetching && !isLoading} iconOnlyOnMobile>
            Actualizar
          </Button>
        }
      />

      <div className={styles.toolbar} ref={list.topRef}>
        <Input
          type="search"
          icon="bx-search"
          placeholder="Buscar por nombre o código…"
          aria-label="Buscar producto"
          className={styles.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch('')}
        />
        {!isWarehouseUser && (
          <SearchableSelect
            options={warehouseOptions}
            value={warehouseFilter}
            onChange={setWarehouseFilter}
            label="Almacén"
            searchPlaceholder="Buscar almacén…"
            className={styles.filter}
          />
        )}
        <SegmentedControl
          options={ZERO_OPTIONS}
          value={zeroFilter}
          onChange={setZeroFilter}
          ariaLabel="Mostrar productos sin stock"
        />
      </div>

      {error ? (
        <EmptyState
          tone="danger"
          icon="bx-error-circle"
          title="No se pudo cargar el stock"
          description={error.message}
          action={
            <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <div className={styles.pagedList} aria-busy={isPlaceholderData || undefined}>
          <DataTable
            caption="Stock actual"
            columns={columns}
            rows={rows}
            rowKey={(row) => `${row.warehouse_id}-${row.product_id}`}
            loading={isLoading}
            skeletonRows={6}
            empty={
              <EmptyState
                icon="bx-box"
                title={hasFilters ? 'Nada con esos filtros' : 'Aún no hay stock'}
                description={
                  hasFilters
                    ? 'Prueba con otro almacén o nombre, o muestra también los productos en cero.'
                    : isWarehouseUser
                      ? 'Aún no hay mercadería registrada en tu almacén.'
                      : 'El stock aparece cuando registras ingresos o recibes envíos.'
                }
              />
            }
          />

          <Pagination
            page={list.page}
            totalPages={totalPages}
            onPageChange={list.goToPage}
            totalItems={total}
            pageSize={LIST_PAGE_SIZE}
          />
        </div>
      )}
    </div>
  );
};