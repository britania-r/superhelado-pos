// src/features/inventory/transfers/TransferListPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTransfers } from '../../../hooks/inventory.queries';
import { useWarehouses } from '../../../hooks/queries';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePageCount, usePagedList } from '../../../hooks/usePagedList';
import { LIST_PAGE_SIZE, type ListFilters } from '../../../api/inventory.api';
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
import { Pagination } from '../../../components/ui/Pagination';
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

/* La base filtra, busca y pagina (50 por página): aquí solo llega la página que se ve */
export const TransferListPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TransferStatus | typeof ALL>(ALL);
  const [warehouseFilter, setWarehouseFilter] = useState<string>(ALL);
  const searchTerm = useDebouncedValue(search.trim());

  const filters = useMemo<ListFilters>(
    () => ({
      search: searchTerm,
      status: statusFilter === ALL ? null : statusFilter,
      // Como origen o como destino
      warehouse_id: warehouseFilter === ALL ? null : Number(warehouseFilter),
    }),
    [searchTerm, statusFilter, warehouseFilter]
  );
  const list = usePagedList(filters);
  const { data, isLoading, isPlaceholderData, error, refetch } = useTransfers(filters, list.page);
  const totalPages = usePageCount(data?.total, list);
  const { data: warehouses = [] } = useWarehouses();

  const transfers = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totalAll = data?.total_all ?? 0;
  /* Cuántos esperan acción: armados sin enviar y enviados sin confirmar */
  const pending = data?.pendientes ?? 0;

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

  const hasFilters = searchTerm !== '' || statusFilter !== ALL || warehouseFilter !== ALL;
  const subtitle = isLoading
    ? 'Cargando…'
    : hasFilters
      ? `${total} de ${totalAll} envíos`
      : `${totalAll} ${totalAll === 1 ? 'envío' : 'envíos'}${pending > 0 ? ` · ${pending} por atender` : ''}`;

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

      <div className={styles.toolbar} ref={list.topRef}>
        <Input
          type="search"
          icon="bx-search"
          placeholder="Buscar por código, nota o producto…"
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
        <div className={styles.pagedList} aria-busy={isPlaceholderData || undefined}>
          <DataTable
            caption="Envíos"
            columns={columns}
            rows={transfers}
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
                  description="Prueba con otro estado, almacén, código o producto."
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