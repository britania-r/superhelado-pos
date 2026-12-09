// src/features/inventory/entries/EntryListPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useEntries } from '../../../hooks/inventory.queries';
import { useWarehouses } from '../../../hooks/queries';
import type { StockEntry } from '../../../types';
import { formatDateTime, formatDocDate } from '../../../lib/dates';
import { formatCurrency } from '../../../lib/formatters';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { Input } from '../../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import styles from '../components/InventoryPage.module.css';

const ALL = 'all';

export const EntryListPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState<string>(ALL);

  const { data: entries = [], isLoading, error, refetch } = useEntries();
  const { data: warehouses = [] } = useWarehouses();

  const openEntry = (entry: StockEntry) => navigate(`/inventory/entries/${entry.id}`);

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
    return entries.filter((entry) => {
      if (warehouseFilter !== ALL && String(entry.warehouse_id) !== warehouseFilter) return false;
      if (!term) return true;
      return entry.code.toLowerCase().includes(term) || (entry.note ?? '').toLowerCase().includes(term);
    });
  }, [entries, search, warehouseFilter]);

  const columns: DataTableColumn<StockEntry>[] = [
    {
      key: 'code',
      header: 'Código',
      width: '16%',
      mobile: 'title',
      render: (entry) => (
        <button type="button" className={styles.code} onClick={() => openEntry(entry)}>
          {entry.code}
        </button>
      ),
    },
    {
      key: 'date',
      header: 'Fecha',
      render: (entry) => (
        <span className={styles.cellStack}>
          <span>{formatDocDate(entry.entry_date)}</span>
          <span className={styles.cellSub}>Registrado {formatDateTime(entry.created_at)}</span>
        </span>
      ),
    },
    {
      key: 'warehouse',
      header: 'Almacén',
      render: (entry) => (
        <span className={styles.cellStack}>
          <span>{entry.warehouses?.name ?? '—'}</span>
          <span className={styles.cellSub}>{entry.warehouses?.cities?.name}</span>
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Productos',
      align: 'center',
      render: (entry) => entry.stock_entry_items?.[0]?.count ?? 0,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (entry) => {
        const count = entry.stock_entry_items?.[0]?.count ?? 0;
        if (entry.unpriced_items >= count) return <span className={styles.muted}>Sin precios</span>;
        return (
          <span className={styles.cellStack}>
            <span className={styles.qtyStrong}>{formatCurrency(Number(entry.total_amount))}</span>
            {entry.unpriced_items > 0 && <span className={styles.cellSub}>{entry.unpriced_items} sin precio</span>}
          </span>
        );
      },
    },
    {
      key: 'by',
      header: 'Registrado por',
      muted: true,
      render: (entry) => entry.profiles?.full_name || '—',
    },
    {
      key: 'note',
      header: 'Nota',
      muted: true,
      mobile: 'subtitle',
      render: (entry) => entry.note,
    },
  ];

  const hasFilters = search !== '' || warehouseFilter !== ALL;
  const subtitle = isLoading
    ? 'Cargando…'
    : hasFilters
      ? `${filtered.length} de ${entries.length} ingresos`
      : `${entries.length} ${entries.length === 1 ? 'ingreso registrado' : 'ingresos registrados'}`;

  return (
    <div>
      <PageHeader
        title="Ingresos"
        subtitle={!error && subtitle}
        actions={
          <Button icon="bx-plus" onClick={() => navigate('/inventory/entries/new')} iconOnlyOnMobile>
            Nuevo ingreso
          </Button>
        }
      />

      <div className={styles.toolbar}>
        <Input
          type="search"
          icon="bx-search"
          placeholder="Buscar por código o nota…"
          aria-label="Buscar ingreso"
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
          title="No se pudieron cargar los ingresos"
          description={error.message}
          action={
            <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <DataTable
          caption="Ingresos"
          columns={columns}
          rows={filtered}
          rowKey={(entry) => entry.id}
          loading={isLoading}
          actions={(entry) => (
            <IconButton
              icon="bx-show"
              label={`Ver ${entry.code}`}
              tooltip="Ver detalle"
              variant="brand"
              size="sm"
              onClick={() => openEntry(entry)}
            />
          )}
          empty={
            hasFilters ? (
              <EmptyState
                icon="bx-search-alt"
                title="No se encontraron ingresos"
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
                icon="bx-log-in-circle"
                title="Aún no hay ingresos"
                description="Registra lo que llega a cada almacén; el stock se actualiza al instante."
                action={
                  <Button icon="bx-plus" onClick={() => navigate('/inventory/entries/new')}>
                    Nuevo ingreso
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