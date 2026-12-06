// src/features/inventory/stock/StockPage.tsx

import { useMemo, useState } from 'react';
import { useStock } from '../../../hooks/inventory.queries';
import { useWarehouses } from '../../../hooks/queries';
import type { StockRow } from '../../../types';
import { formatDateTime } from '../../../lib/dates';
import { formatQuantity } from '../../../lib/quantity';
import { PRODUCT_TYPE_LABELS } from '../../../lib/labels';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { SegmentedControl, type SegmentedOption } from '../../../components/ui/SegmentedControl';
import styles from '../components/InventoryPage.module.css';

const ALL = 'all';

type ZeroFilter = 'with' | 'all';

const ZERO_OPTIONS: SegmentedOption<ZeroFilter>[] = [
  { value: 'with', label: 'Con stock' },
  { value: 'all', label: 'Todos' },
];

/* Consulta simple del stock actual mientras se prueban los flujos.
   El reporte de inventario completo (comprometido, en tránsito, kardex) viene después. */
export const StockPage = () => {
  const [warehouseFilter, setWarehouseFilter] = useState<string>(ALL);
  const [search, setSearch] = useState('');
  const [zeroFilter, setZeroFilter] = useState<ZeroFilter>('with');

  const warehouseId = warehouseFilter === ALL ? null : Number(warehouseFilter);
  const { data: rows = [], isLoading, isFetching, error, refetch } = useStock(warehouseId);
  const { data: warehouses = [] } = useWarehouses();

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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (zeroFilter === 'with' && row.quantity <= 0) return false;
      return !term || row.product_name.toLowerCase().includes(term);
    });
  }, [rows, search, zeroFilter]);

  const columns: DataTableColumn<StockRow>[] = [
    {
      key: 'product',
      header: 'Producto',
      width: '30%',
      mobile: 'title',
      render: (row) => (
        <span className={styles.cellStack}>
          <strong>{row.product_name}</strong>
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
        <span className={row.quantity > 0 ? styles.qtyStrong : styles.muted}>
          {formatQuantity(row.quantity, { name: row.unit_name, plural: row.unit_plural, factor: row.unit_factor })}
        </span>
      ),
    },
    {
      key: 'updated',
      header: 'Último movimiento',
      muted: true,
      render: (row) => formatDateTime(row.updated_at),
    },
  ];

  const subtitle = isLoading
    ? 'Cargando…'
    : `${filtered.length} ${filtered.length === 1 ? 'producto' : 'productos'}${warehouseId === null ? ' en todos los almacenes' : ''}`;

  return (
    <div>
      <PageHeader
        title="Stock actual"
        subtitle={!error && subtitle}
        actions={
          <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()} loading={isFetching && !isLoading} iconOnlyOnMobile>
            Actualizar
          </Button>
        }
      />

      <div className={styles.toolbar}>
        <Input
          type="search"
          icon="bx-search"
          placeholder="Buscar producto…"
          aria-label="Buscar producto"
          className={styles.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch('')}
        />
        <SearchableSelect
          options={warehouseOptions}
          value={warehouseFilter}
          onChange={setWarehouseFilter}
          label="Almacén"
          searchPlaceholder="Buscar almacén…"
          className={styles.filter}
        />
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
        <DataTable
          caption="Stock actual"
          columns={columns}
          rows={filtered}
          rowKey={(row) => `${row.warehouse_id}-${row.product_id}`}
          loading={isLoading}
          skeletonRows={6}
          empty={
            <EmptyState
              icon="bx-box"
              title={rows.length === 0 ? 'Aún no hay stock' : 'Nada con esos filtros'}
              description={
                rows.length === 0
                  ? 'El stock aparece cuando registras ingresos.'
                  : 'Prueba con otro almacén o muestra también los productos en cero.'
              }
            />
          }
        />
      )}
    </div>
  );
};