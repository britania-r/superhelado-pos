// src/features/inventory/dispatches/DispatchListPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStockDispatches } from '../../../hooks/inventory.queries';
import { useWarehouses } from '../../../hooks/queries';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePageCount, usePagedList } from '../../../hooks/usePagedList';
import { LIST_PAGE_SIZE, type ListFilters } from '../../../api/inventory.api';
import type { DispatchStatus, StockDispatch } from '../../../types';
import { formatDateTime } from '../../../lib/dates';
import { DISPATCH_STATUS_BADGES, DISPATCH_STATUS_LABELS } from '../../../lib/labels';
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
/** Filtro extra: salidas con una incidencia abierta */
const WITH_INCIDENT = 'con_incidencia';

type StatusFilter = DispatchStatus | typeof ALL | typeof WITH_INCIDENT;

const STATUS_ORDER: DispatchStatus[] = ['por_armar', 'observada', 'despachada', 'anulada'];

const STATUS_OPTIONS: SelectOption<StatusFilter>[] = [
  { value: ALL, label: 'Todos los estados', icon: 'bx-filter-alt' },
  { value: WITH_INCIDENT, label: 'Con incidencia abierta', icon: 'bx-error' },
  ...STATUS_ORDER.map((status) => ({
    value: status,
    label: DISPATCH_STATUS_LABELS[status],
    icon: DISPATCH_STATUS_BADGES[status].icon,
  })),
];

const hasOpenIncident = (dispatch: StockDispatch) =>
  (dispatch.stock_dispatch_incidents ?? []).some((incident) => incident.status === 'abierta');

/** Fecha del último cambio de estado */
const lastChange = (dispatch: StockDispatch) => dispatch.dispatched_at ?? dispatch.cancelled_at ?? dispatch.updated_at;

/* La base filtra, busca y pagina (50 por página): aquí solo llega la página que se ve */
export const DispatchListPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(ALL);
  const [warehouseFilter, setWarehouseFilter] = useState<string>(ALL);
  const searchTerm = useDebouncedValue(search.trim());

  const filters = useMemo<ListFilters>(
    () => ({
      search: searchTerm,
      // 'con_incidencia' también lo entiende la base
      status: statusFilter === ALL ? null : statusFilter,
      warehouse_id: warehouseFilter === ALL ? null : Number(warehouseFilter),
    }),
    [searchTerm, statusFilter, warehouseFilter]
  );
  const list = usePagedList(filters);
  const { data, isLoading, isPlaceholderData, error, refetch } = useStockDispatches(filters, list.page);
  const totalPages = usePageCount(data?.total, list);
  const { data: warehouses = [] } = useWarehouses();

  const dispatches = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totalAll = data?.total_all ?? 0;
  const pending = data?.por_armar ?? 0;
  const withIncident = data?.con_incidencia ?? 0;

  const openDispatch = (dispatch: StockDispatch) => navigate(`/inventory/dispatches/${dispatch.id}`);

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

  const columns: DataTableColumn<StockDispatch>[] = [
    {
      key: 'code',
      header: 'Código',
      width: '13%',
      mobile: 'title',
      render: (dispatch) => (
        <button type="button" className={styles.code} onClick={() => openDispatch(dispatch)}>
          {dispatch.code}
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (dispatch) => (
        <span className={styles.cellStack}>
          <span>
            <Badge tone={DISPATCH_STATUS_BADGES[dispatch.status].tone} icon={DISPATCH_STATUS_BADGES[dispatch.status].icon}>
              {DISPATCH_STATUS_LABELS[dispatch.status]}
            </Badge>
          </span>
          {hasOpenIncident(dispatch) && dispatch.status !== 'observada' && (
            <span>
              <Badge tone="danger" icon="bx-error">Incidencia abierta</Badge>
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'route',
      header: 'Almacén → tienda',
      width: '30%',
      render: (dispatch) => (
        <span className={styles.cellStack}>
          <span>
            {dispatch.warehouse?.name ?? '—'} → {dispatch.store?.name ?? '—'}
          </span>
          <span className={styles.cellSub}>{dispatch.warehouse?.cities?.name}</span>
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Productos',
      align: 'center',
      render: (dispatch) => dispatch.stock_dispatch_items?.[0]?.count ?? 0,
    },
    {
      key: 'updated',
      header: 'Último cambio',
      muted: true,
      render: (dispatch) => formatDateTime(lastChange(dispatch)),
    },
    {
      key: 'note',
      header: 'Nota',
      muted: true,
      mobile: 'subtitle',
      render: (dispatch) => dispatch.note,
    },
  ];

  const hasFilters = searchTerm !== '' || statusFilter !== ALL || warehouseFilter !== ALL;
  const summary = [
    `${totalAll} ${totalAll === 1 ? 'salida' : 'salidas'}`,
    pending > 0 ? `${pending} por armar` : null,
    withIncident > 0 ? `${withIncident} con incidencia` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const subtitle = isLoading
    ? 'Cargando…'
    : hasFilters
      ? `${total} de ${totalAll} salidas`
      : summary;

  const clearFilters = () => {
    setSearch('');
    setStatusFilter(ALL);
    setWarehouseFilter(ALL);
  };

  return (
    <div>
      <PageHeader
        title="Salidas a tiendas"
        subtitle={!error && subtitle}
        actions={
          <Button icon="bx-plus" onClick={() => navigate('/inventory/dispatches/new')} iconOnlyOnMobile>
            Nueva salida
          </Button>
        }
      />

      <div className={styles.toolbar} ref={list.topRef}>
        <Input
          type="search"
          icon="bx-search"
          placeholder="Buscar por código, tienda, nota o producto…"
          aria-label="Buscar salida"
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
          title="No se pudieron cargar las salidas"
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
            caption="Salidas a tiendas"
            columns={columns}
            rows={dispatches}
            rowKey={(dispatch) => dispatch.id}
            loading={isLoading}
            actions={(dispatch) => (
              <IconButton
                icon="bx-show"
                label={`Ver ${dispatch.code}`}
                tooltip="Ver detalle"
                variant="brand"
                size="sm"
                onClick={() => openDispatch(dispatch)}
              />
            )}
            empty={
              hasFilters ? (
                <EmptyState
                  icon="bx-search-alt"
                  title="No se encontraron salidas"
                  description="Prueba con otro estado, almacén, código o producto."
                  action={
                    <Button variant="secondary" icon="bx-x" onClick={clearFilters}>
                      Limpiar filtros
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon="bx-export"
                  title="Aún no hay salidas"
                  description="Prepara lo que una tienda necesita; el almacenero lo arma y lo despacha."
                  action={
                    <Button icon="bx-plus" onClick={() => navigate('/inventory/dispatches/new')}>
                      Nueva salida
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