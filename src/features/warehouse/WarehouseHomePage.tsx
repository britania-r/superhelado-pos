// src/features/warehouse/WarehouseHomePage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUserStore } from '../../store/userStore';
import { useWarehouses } from '../../hooks/queries';
import { useStockDispatches } from '../../hooks/inventory.queries';
import type { DispatchStatus, StockDispatch } from '../../types';
import { formatDateTime } from '../../lib/dates';
import { DISPATCH_STATUS_BADGES, DISPATCH_STATUS_LABELS } from '../../lib/labels';
import { PageHeader } from '../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Badge } from '../../components/ui/Badge';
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

/* Inicio del almacenero: las salidas de SU almacén (la base no le deja ver otras).
   Las por armar primero, de la más antigua a la más nueva: así se atienden en orden. */
export const WarehouseHomePage = () => {
  const navigate = useNavigate();
  const { profile } = useUserStore();
  const [tab, setTab] = useState<Tab>('por_armar');

  const { data: warehouses = [], isLoading: warehousesLoading } = useWarehouses();
  const { data: dispatches = [], isLoading, isFetching, error, refetch } = useStockDispatches();

  const warehouse = warehouses.find((item) => item.id === profile?.warehouse_id);

  const countOf = (status: DispatchStatus) => dispatches.filter((dispatch) => dispatch.status === status).length;
  const pending = countOf('por_armar');
  const observed = countOf('observada');

  const tabOptions: SegmentedOption<Tab>[] = [
    { value: 'por_armar', label: pending > 0 ? `Por armar (${pending})` : 'Por armar' },
    { value: 'observada', label: observed > 0 ? `Observadas (${observed})` : 'Observadas' },
    { value: 'despachada', label: 'Despachadas' },
    { value: 'todas', label: 'Todas' },
  ];

  const rows = useMemo(() => {
    const list = tab === 'todas' ? dispatches : dispatches.filter((dispatch) => dispatch.status === tab);
    // Por armar: la más antigua primero. El resto: lo más reciente primero (ya viene así).
    return tab === 'por_armar' ? [...list].sort((a, b) => a.id - b.id) : list;
  }, [dispatches, tab]);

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
          empty={<EmptyState icon="bx-package" title={EMPTY_TEXT[tab].title} description={EMPTY_TEXT[tab].description} />}
        />
      )}
    </div>
  );
};