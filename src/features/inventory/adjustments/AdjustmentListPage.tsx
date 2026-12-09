// src/features/inventory/adjustments/AdjustmentListPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdjustments } from '../../../hooks/inventory.queries';
import { useWarehouses } from '../../../hooks/queries';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePageCount, usePagedList } from '../../../hooks/usePagedList';
import { LIST_PAGE_SIZE, type ListFilters } from '../../../api/inventory.api';
import type { StockAdjustment } from '../../../types';
import { formatDateTime } from '../../../lib/dates';
import { ADJUSTMENT_REASON_LABELS } from '../../../lib/labels';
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

/* La base filtra, busca y pagina (50 por página): aquí solo llega la página que se ve */
export const AdjustmentListPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState<string>(ALL);
  const searchTerm = useDebouncedValue(search.trim());

  const filters = useMemo<ListFilters>(
    () => ({ search: searchTerm, warehouse_id: warehouseFilter === ALL ? null : Number(warehouseFilter) }),
    [searchTerm, warehouseFilter]
  );
  const list = usePagedList(filters);
  const { data, isLoading, isPlaceholderData, error, refetch } = useAdjustments(filters, list.page);
  const totalPages = usePageCount(data?.total, list);
  const { data: warehouses = [] } = useWarehouses();

  const adjustments = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totalAll = data?.total_all ?? 0;

  const openAdjustment = (adjustment: StockAdjustment) => navigate(`/inventory/adjustments/${adjustment.id}`);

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

  const columns: DataTableColumn<StockAdjustment>[] = [
    {
      key: 'code',
      header: 'Código',
      width: '15%',
      mobile: 'title',
      render: (adjustment) => (
        <button type="button" className={styles.code} onClick={() => openAdjustment(adjustment)}>
          {adjustment.code}
        </button>
      ),
    },
    {
      key: 'date',
      header: 'Fecha',
      render: (adjustment) => formatDateTime(adjustment.created_at),
    },
    {
      key: 'warehouse',
      header: 'Almacén',
      render: (adjustment) => (
        <span className={styles.cellStack}>
          <span>{adjustment.warehouses?.name ?? '—'}</span>
          <span className={styles.cellSub}>{adjustment.warehouses?.cities?.name}</span>
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Motivo',
      render: (adjustment) => (
        <span className={styles.cellStack}>
          <Badge tone={adjustment.entry_id ? 'warning' : 'neutral'} icon={adjustment.entry_id ? 'bx-edit' : 'bx-slider-alt'}>
            {ADJUSTMENT_REASON_LABELS[adjustment.reason_type]}
          </Badge>
          {adjustment.stock_entries?.code && (
            <span className={styles.cellSub}>Corrige {adjustment.stock_entries.code}</span>
          )}
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Productos',
      align: 'center',
      render: (adjustment) => adjustment.stock_adjustment_items?.[0]?.count ?? 0,
    },
    {
      key: 'by',
      header: 'Registrado por',
      muted: true,
      render: (adjustment) => adjustment.profiles?.full_name || '—',
    },
    {
      key: 'note',
      header: 'Nota',
      muted: true,
      mobile: 'subtitle',
      render: (adjustment) => adjustment.note,
    },
  ];

  const hasFilters = searchTerm !== '' || warehouseFilter !== ALL;
  const subtitle = isLoading
    ? 'Cargando…'
    : hasFilters
      ? `${total} de ${totalAll} ajustes`
      : `${totalAll} ${totalAll === 1 ? 'ajuste registrado' : 'ajustes registrados'}`;

  return (
    <div>
      <PageHeader
        title="Ajustes"
        subtitle={!error && subtitle}
        actions={
          <Button icon="bx-plus" onClick={() => navigate('/inventory/adjustments/new')} iconOnlyOnMobile>
            Nuevo ajuste
          </Button>
        }
      />

      <div className={styles.toolbar} ref={list.topRef}>
        <Input
          type="search"
          icon="bx-search"
          placeholder="Buscar por código, nota, ingreso o producto…"
          aria-label="Buscar ajuste"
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
      </div>

      {error ? (
        <EmptyState
          tone="danger"
          icon="bx-error-circle"
          title="No se pudieron cargar los ajustes"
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
            caption="Ajustes"
            columns={columns}
            rows={adjustments}
            rowKey={(adjustment) => adjustment.id}
            loading={isLoading}
            actions={(adjustment) => (
              <IconButton
                icon="bx-show"
                label={`Ver ${adjustment.code}`}
                tooltip="Ver detalle"
                variant="brand"
                size="sm"
                onClick={() => openAdjustment(adjustment)}
              />
            )}
            empty={
              hasFilters ? (
                <EmptyState
                  icon="bx-search-alt"
                  title="No se encontraron ajustes"
                  description="Prueba con otro código, producto o almacén."
                  action={
                    <Button
                      variant="secondary"
                      icon="bx-x"
                      onClick={() => {
                        setSearch('');
                        setWarehouseFilter(ALL);
                      }}
                    >
                      Limpiar filtros
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon="bx-slider-alt"
                  title="Aún no hay ajustes"
                  description="Los ajustes corrigen el stock: mermas, conteos o errores de registro."
                  action={
                    <Button icon="bx-plus" onClick={() => navigate('/inventory/adjustments/new')}>
                      Nuevo ajuste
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