// src/features/inventory/adjustments/AdjustmentListPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdjustments } from '../../../hooks/inventory.queries';
import { useWarehouses } from '../../../hooks/queries';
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
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import styles from '../components/InventoryPage.module.css';

const ALL = 'all';

export const AdjustmentListPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState<string>(ALL);

  const { data: adjustments = [], isLoading, error, refetch } = useAdjustments();
  const { data: warehouses = [] } = useWarehouses();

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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return adjustments.filter((adjustment) => {
      if (warehouseFilter !== ALL && String(adjustment.warehouse_id) !== warehouseFilter) return false;
      if (!term) return true;
      return (
        adjustment.code.toLowerCase().includes(term) ||
        (adjustment.note ?? '').toLowerCase().includes(term) ||
        (adjustment.stock_entries?.code ?? '').toLowerCase().includes(term)
      );
    });
  }, [adjustments, search, warehouseFilter]);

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

  const hasFilters = search !== '' || warehouseFilter !== ALL;
  const subtitle = isLoading
    ? 'Cargando…'
    : hasFilters
      ? `${filtered.length} de ${adjustments.length} ajustes`
      : `${adjustments.length} ${adjustments.length === 1 ? 'ajuste registrado' : 'ajustes registrados'}`;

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

      <div className={styles.toolbar}>
        <Input
          type="search"
          icon="bx-search"
          placeholder="Buscar por código, nota o ingreso…"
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
        <DataTable
          caption="Ajustes"
          columns={columns}
          rows={filtered}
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
                description="Prueba con otro código o almacén."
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
      )}
    </div>
  );
};