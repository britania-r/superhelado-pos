// src/features/warehouse/WarehouseHomePage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUserStore } from '../../store/userStore';
import { useWarehouses } from '../../hooks/queries';
import { useStockDispatches } from '../../hooks/inventory.queries';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { usePageCount, usePagedList } from '../../hooks/usePagedList';
import { LIST_PAGE_SIZE, type ListFilters } from '../../api/inventory.api';
import type { StockDispatch } from '../../types';
import { formatDateTime } from '../../lib/dates';
import { DISPATCH_STATUS_BADGES, DISPATCH_STATUS_LABELS } from '../../lib/labels';
import { PageHeader } from '../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Pagination } from '../../components/ui/Pagination';
import { SegmentedControl, type SegmentedOption } from '../../components/ui/SegmentedControl';
import styles from '../inventory/components/InventoryPage.module.css';
import homeStyles from './WarehouseHomePage.module.css';

type Tab = 'por_armar' | 'observada' | 'despachada' | 'todas';

const EMPTY_TEXT: Record<Tab, { title: string; description: string }> = {
  por_armar: {
    title: 'No hay salidas por armar',
    description: 'Cuando el administrador prepare una salida para tu almacén, aparecerá aquí.',
  },
  observada: {
    title: 'No hay salidas observadas',
    description: 'Aquí quedan las salidas en las que reportaste un problema, hasta que el administrador las resuelva.',
  },
  despachada: {
    title: 'Aún no has despachado salidas',
    description: 'Las salidas que despaches quedan aquí como historial.',
  },
  todas: {
    title: 'Aún no hay salidas',
    description: 'Cuando el administrador prepare una salida para tu almacén, aparecerá aquí.',
  },
};

const hasOpenIncident = (dispatch: StockDispatch) =>
  (dispatch.stock_dispatch_incidents ?? []).some((incident) => incident.status === 'abierta');

/* Inicio del almacenero: las salidas de SU almacén (la base no le deja ver otras),
   de a 50 por página. Las por armar, de la más antigua a la más nueva: así se
   atienden en orden. El resto, lo más reciente primero. */
export const WarehouseHomePage = () => {
  const navigate = useNavigate();
  const { profile } = useUserStore();
  const [tab, setTab] = useState<Tab>('por_armar');
  const [search, setSearch] = useState('');
  const searchTerm = useDebouncedValue(search.trim());

  const filters = useMemo<ListFilters>(
    () => ({
      search: searchTerm,
      status: tab === 'todas' ? null : tab,
      order: tab === 'por_armar' ? 'asc' : 'desc',
    }),
    [searchTerm, tab]
  );
  const list = usePagedList(filters);

  const { data: warehouses = [], isLoading: warehousesLoading } = useWarehouses();
  const { data, isLoading, isFetching, isPlaceholderData, error, refetch } = useStockDispatches(
    filters,
    list.page,
    !!profile?.warehouse_id
  );
  const totalPages = usePageCount(data?.total, list);

  const warehouse = warehouses.find((item) => item.id === profile?.warehouse_id);
  const rows = data?.rows ?? [];
  // Contadores de todo su almacén (no dependen de la pestaña ni de la búsqueda)
  const pending = data?.por_armar ?? 0;
  const observed = data?.observada ?? 0;

  const tabOptions: SegmentedOption<Tab>[] = [
    { value: 'por_armar', label: pending > 0 ? `Por armar (${pending})` : 'Por armar' },
    { value: 'observada', label: observed > 0 ? `Observadas (${observed})` : 'Observadas' },
    { value: 'despachada', label: 'Despachadas' },
    { value: 'todas', label: 'Todas' },
  ];

  const openDispatch = (dispatch: StockDispatch) => navigate(`/warehouse/dispatches/${dispatch.id}`);

  const columns: DataTableColumn<StockDispatch>[] = [
    {
      key: 'code',
      header: 'Código',
      width: '14%',
      mobile: 'title',
      render: (dispatch) => (
        <button type="button" className={styles.code} onClick={() => openDispatch(dispatch)}>
          {dispatch.code}
        </button>
      ),
    },
    {
      key: 'store',
      header: 'Tienda',
      width: '28%',
      strong: true,
      render: (dispatch) => dispatch.store?.name ?? '—',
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
          {hasOpenIncident(dispatch) && dispatch.status === 'despachada' && (
            <span className={styles.cellSub}>Con faltante por revisar</span>
          )}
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
      key: 'date',
      header: 'Fecha',
      muted: true,
      render: (dispatch) => formatDateTime(dispatch.dispatched_at ?? dispatch.created_at),
    },
    {
      key: 'note',
      header: 'Nota',
      muted: true,
      mobile: 'subtitle',
      render: (dispatch) => dispatch.note,
    },
  ];

  const subtitle = warehousesLoading
    ? 'Cargando…'
    : warehouse
      ? `${warehouse.name}${warehouse.cities?.name ? ` · ${warehouse.cities.name}` : ''}`
      : 'Sin almacén asignado';

  if (!warehousesLoading && !profile?.warehouse_id) {
    return (
      <div>
        <PageHeader title="Salidas" subtitle="Sin almacén asignado" />
        <EmptyState
          icon="bx-building-house"
          title="No tienes un almacén asignado"
          description="Pide al administrador que te asigne uno en Gestión → Usuarios."
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Salidas"
        subtitle={subtitle}
        actions={
          <Button
            variant="secondary"
            icon="bx-refresh"
            onClick={() => refetch()}
            loading={isFetching && !isLoading}
            iconOnlyOnMobile
          >
            Actualizar
          </Button>
        }
      />

      {/* En el celular las pestañas se desplazan de lado si no entran */}
      <div className={homeStyles.tabs}>
        <SegmentedControl options={tabOptions} value={tab} onChange={setTab} ariaLabel="Qué salidas ver" />
      </div>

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
            caption="Salidas de mi almacén"
            columns={columns}
            rows={rows}
            rowKey={(dispatch) => dispatch.id}
            loading={isLoading}
            actions={(dispatch) => (
              <IconButton
                icon={dispatch.status === 'por_armar' ? 'bx-package' : 'bx-show'}
                label={`${dispatch.status === 'por_armar' ? 'Armar' : 'Ver'} ${dispatch.code}`}
                tooltip={dispatch.status === 'por_armar' ? 'Armar' : 'Ver detalle'}
                variant="brand"
                size="sm"
                onClick={() => openDispatch(dispatch)}
              />
            )}
            empty={
              searchTerm ? (
                <EmptyState
                  icon="bx-search-alt"
                  title="No se encontraron salidas"
                  description="Prueba con otro código, tienda o producto."
                  action={
                    <Button variant="secondary" icon="bx-x" onClick={() => setSearch('')}>
                      Limpiar búsqueda
                    </Button>
                  }
                />
              ) : (
                <EmptyState icon="bx-package" title={EMPTY_TEXT[tab].title} description={EMPTY_TEXT[tab].description} />
              )
            }
          />

          <Pagination
            page={list.page}
            totalPages={totalPages}
            onPageChange={list.goToPage}
            totalItems={data?.total ?? 0}
            pageSize={LIST_PAGE_SIZE}
          />
        </div>
      )}
    </div>
  );
};