// src/features/inventory/transfers/TransferListPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTransfers } from '../../../hooks/inventory.queries';
import { useWarehouses } from '../../../hooks/queries';
import type { StockTransfer, TransferStatus } from '../../../types';
import { formatDateTime } from '../../../lib/dates';
import { TRANSFER_STATUS_BADGES, TRANSFER_STATUS_LABELS } from '../../../lib/labels';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { Badge } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import styles from '../components/InventoryPage.module.css';

const ALL = 'all';

const STATUS_ORDER: TransferStatus[] = ['en_proceso', 'enviado', 'confirmado', 'anulado'];

const STATUS_OPTIONS: SelectOption<TransferStatus | typeof ALL>[] = [
  { value: ALL, label: 'Todos los estados', icon: 'bx-filter-alt' },
  ...STATUS_ORDER.map((status) => ({
    value: status,
    label: TRANSFER_STATUS_LABELS[status],
    icon: TRANSFER_STATUS_BADGES[status].icon,
  })),
];

/** Fecha del último cambio de estado */
const lastChange = (transfer: StockTransfer) =>
  transfer.confirmed_at ?? transfer.cancelled_at ?? transfer.sent_at ?? transfer.created_at;

export const TransferListPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TransferStatus | typeof ALL>(ALL);
  const [warehouseFilter, setWarehouseFilter] = useState<string>(ALL);

  const { data: transfers = [], isLoading, error, refetch } = useTransfers();
  const { data: warehouses = [] } = useWarehouses();

  const openTransfer = (transfer: StockTransfer) => navigate(`/inventory/transfers/${transfer.id}`);

  const warehouseOptions = useMemo<SelectOption[]>(
    () => [
      { value: ALL, label: 'Todos los almacenes', icon: 'bx-buildings' },
      ...warehouses.map((warehouse) => ({
        value: String(warehouse.id),
        label: warehouse.name,
        description: `${warehouse.cities?.name ?? ''} · como origen o destino`,
        icon: 'bx-building-house',
      })),
    ],
    [warehouses]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return transfers.filter((transfer) => {
      if (statusFilter !== ALL && transfer.status !== statusFilter) return false;
      if (
        warehouseFilter !== ALL &&
        String(transfer.origin_warehouse_id) !== warehouseFilter &&
        String(transfer.destination_warehouse_id) !== warehouseFilter
      ) {
        return false;
      }
      if (!term) return true;
      return transfer.code.toLowerCase().includes(term) || (transfer.note ?? '').toLowerCase().includes(term);
    });
  }, [transfers, search, statusFilter, warehouseFilter]);

  /* Cuántos esperan acción: armados sin enviar y enviados sin confirmar */
  const pending = transfers.filter((transfer) => transfer.status === 'en_proceso' || transfer.status === 'enviado').length;

  const columns: DataTableColumn<StockTransfer>[] = [
    {
      key: 'code',
      header: 'Código',
      width: '14%',
      mobile: 'title',
      render: (transfer) => (
        <button type="button" className={styles.code} onClick={() => openTransfer(transfer)}>
          {transfer.code}
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (transfer) => (
        <Badge tone={TRANSFER_STATUS_BADGES[transfer.status].tone} icon={TRANSFER_STATUS_BADGES[transfer.status].icon}>
          {TRANSFER_STATUS_LABELS[transfer.status]}
        </Badge>
      ),
    },
    {
      key: 'route',
      header: 'Origen → destino',
      width: '30%',
      render: (transfer) => (
        <span className={styles.cellStack}>
          <span>
            {transfer.origin?.name ?? '—'} → {transfer.destination?.name ?? '—'}
          </span>
          <span className={styles.cellSub}>
            {transfer.origin?.cities?.name} → {transfer.destination?.cities?.name}
          </span>
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Productos',
      align: 'center',
      render: (transfer) => transfer.stock_transfer_items?.[0]?.count ?? 0,
    },
    {
      key: 'updated',
      header: 'Último cambio',
      muted: true,
      render: (transfer) => formatDateTime(lastChange(transfer)),
    },
    {
      key: 'note',
      header: 'Nota',
      muted: true,
      mobile: 'subtitle',
      render: (transfer) => transfer.note,
    },
  ];

  const hasFilters = search !== '' || statusFilter !== ALL || warehouseFilter !== ALL;
  const subtitle = isLoading
    ? 'Cargando…'
    : hasFilters
      ? `${filtered.length} de ${transfers.length} envíos`
      : `${transfers.length} ${transfers.length === 1 ? 'envío' : 'envíos'}${pending > 0 ? ` · ${pending} por atender` : ''}`;

  const clearFilters = () => {
    setSearch('');
    setStatusFilter(ALL);
    setWarehouseFilter(ALL);
  };

  return (
    <div>
      <PageHeader
        title="Envíos"
        subtitle={!error && subtitle}
        actions={
          <Button icon="bx-plus" onClick={() => navigate('/inventory/transfers/new')} iconOnlyOnMobile>
            Nuevo envío
          </Button>
        }
      />

      <div className={styles.toolbar}>
        <Input
          type="search"
          icon="bx-search"
          placeholder="Buscar por código o nota…"
          aria-label="Buscar envío"
          className={styles.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch('')}
        />
        <SearchableSelect
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
          searchable={false}
          label="Estado"
          className={styles.filter}
        />
        <SearchableSelect
          options={warehouseOptions}
          value={warehouseFilter}
          onChange={setWarehouseFilter}
          label="Almacén"
          searchPlaceholder="Buscar almacén…"
          className={styles.filter}
        />
      </div>

      {error ? (
        <EmptyState
          tone="danger"
          icon="bx-error-circle"
          title="No se pudieron cargar los envíos"
          description={error.message}
          action={
            <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <DataTable
          caption="Envíos"
          columns={columns}
          rows={filtered}
          rowKey={(transfer) => transfer.id}
          loading={isLoading}
          actions={(transfer) => (
            <IconButton
              icon="bx-show"
              label={`Ver ${transfer.code}`}
              tooltip="Ver detalle"
              variant="brand"
              size="sm"
              onClick={() => openTransfer(transfer)}
            />
          )}
          empty={
            hasFilters ? (
              <EmptyState
                icon="bx-search-alt"
                title="No se encontraron envíos"
                description="Prueba con otro estado, almacén o código."
                action={
                  <Button variant="secondary" icon="bx-x" onClick={clearFilters}>
                    Limpiar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon="bx-transfer"
                title="Aún no hay envíos"
                description="Mueve mercadería de un almacén a otro, incluso entre ciudades."
                action={
                  <Button icon="bx-plus" onClick={() => navigate('/inventory/transfers/new')}>
                    Nuevo envío
                  </Button>
                }
              />
            )
          }
        />
      )}
    </div>
  );
};