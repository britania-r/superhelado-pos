// src/features/inventory/entries/EntryDetailPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useEntry } from '../../../hooks/inventory.queries';
import type { DocumentItem, EntryItem } from '../../../types';
import { formatDateTime, formatDocDate } from '../../../lib/dates';
import { formatQuantity, formatSignedQuantity, round2 } from '../../../lib/quantity';
import { productLabel } from '../../../lib/labels';
import { formatCurrency, formatPrice } from '../../../lib/formatters';
import { cx } from '../../../lib/cx';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { Badge } from '../../../components/ui/Badge';
import { Spinner } from '../../../components/ui/Spinner';
import { CorrectEntryModal, type EntryLineToCorrect } from './components/CorrectEntryModal';
import styles from '../components/InventoryPage.module.css';

interface EntryRow {
  item: EntryItem;
  /** Suma de correcciones (unidades, con signo) */
  corrected: number;
  /** Códigos de los ajustes que lo corrigieron */
  corrections: string[];
}

export const EntryDetailPage = () => {
  const { entryId } = useParams<{ entryId: string }>();
  const navigate = useNavigate();
  const id = entryId && /^\d+$/.test(entryId) ? Number(entryId) : null;
  const [lineToCorrect, setLineToCorrect] = useState<EntryLineToCorrect | null>(null);

  const { data: entry, isLoading, error, refetch } = useEntry(id);

  const rows = useMemo<EntryRow[]>(() => {
    if (!entry) return [];
    return [...entry.stock_entry_items]
      .sort((a, b) => (a.products?.name ?? '').localeCompare(b.products?.name ?? '', 'es'))
      .map((item) => {
        let corrected = 0;
        const corrections: string[] = [];
        entry.stock_adjustments.forEach((adjustment) => {
          adjustment.stock_adjustment_items
            .filter((adjItem) => adjItem.product_id === item.product_id)
            .forEach((adjItem) => {
              corrected = round2(corrected + adjItem.quantity);
              corrections.push(adjustment.code);
            });
        });
        return { item, corrected, corrections };
      });
  }, [entry]);

  const backButton = (
    <Button variant="ghost" size="sm" icon="bx-arrow-back" onClick={() => navigate('/inventory/entries')} className={styles.back}>
      Ingresos
    </Button>
  );

  if (isLoading) {
    return (
      <div>
        {backButton}
        <div className={styles.loading}>
          <Spinner size="lg" label="" />
          <p>Cargando ingreso…</p>
        </div>
      </div>
    );
  }

  if (error || !entry) {
    return (
      <div>
        {backButton}
        <EmptyState
          tone={error ? 'danger' : 'neutral'}
          icon={error ? 'bx-error-circle' : 'bx-search-alt'}
          title={error ? 'No se pudo cargar el ingreso' : 'Ingreso no encontrado'}
          description={error?.message}
          action={
            error ? (
              <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()}>
                Reintentar
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const warehouseName = entry.warehouses?.name ?? 'Almacén';

  const columns: DataTableColumn<EntryRow>[] = [
    {
      key: 'product',
      header: 'Producto',
      width: '30%',
      strong: true,
      mobile: 'title',
      render: (row) => productLabel(row.item.products),
    },
    {
      key: 'registered',
      header: 'Registrado',
      render: (row) => <span className={styles.qty}>{formatQuantity(row.item.quantity, row.item.units)}</span>,
    },
    {
      key: 'corrections',
      header: 'Correcciones',
      render: (row) =>
        row.corrections.length === 0 ? (
          <span className={styles.muted}>—</span>
        ) : (
          <span className={styles.cellStack}>
            <span className={cx(styles.qty, row.corrected < 0 ? styles.negative : styles.positive)}>
              {formatSignedQuantity(row.corrected, row.item.units)}
            </span>
            <span className={styles.cellSub}>{row.corrections.join(', ')}</span>
          </span>
        ),
    },
    {
      key: 'final',
      header: 'Cantidad final',
      render: (row) => (
        <span className={styles.qtyStrong}>
          {formatQuantity(round2(row.item.quantity + row.corrected), row.item.units)}
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Precio',
      render: (row) =>
        row.item.unit_price === null ? (
          <span className={styles.muted}>Sin precio</span>
        ) : (
          <span className={styles.qty}>
            {formatPrice(Number(row.item.unit_price))}
            {row.item.units ? ` / ${row.item.units.name.toLowerCase()}` : ''}
          </span>
        ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (row) =>
        row.item.line_total === null ? (
          <span className={styles.muted}>—</span>
        ) : (
          <span className={styles.qtyStrong}>{formatCurrency(Number(row.item.line_total))}</span>
        ),
    },
  ];

  return (
    <div>
      {backButton}

      <PageHeader
        title={entry.code}
        subtitle={`${warehouseName} · ${formatDocDate(entry.entry_date)}`}
        actions={
          <Button icon="bx-plus" onClick={() => navigate('/inventory/entries/new')} iconOnlyOnMobile>
            Nuevo ingreso
          </Button>
        }
      />

      <div className={styles.stack}>
        <section className={styles.card} aria-label="Datos del ingreso">
          <dl className={styles.info}>
            <div>
              <dt>Almacén</dt>
              <dd>{warehouseName}</dd>
            </div>
            <div>
              <dt>Ciudad</dt>
              <dd>{entry.warehouses?.cities?.name ?? '—'}</dd>
            </div>
            <div>
              <dt>Fecha del ingreso</dt>
              <dd>{formatDocDate(entry.entry_date)}</dd>
            </div>
            <div>
              <dt>Registrado</dt>
              <dd>
                {formatDateTime(entry.created_at)}
                {entry.profiles?.full_name ? `\npor ${entry.profiles.full_name}` : ''}
              </dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>
                {formatCurrency(Number(entry.total_amount))}
                {entry.unpriced_items > 0 ? `\n${entry.unpriced_items} sin precio` : ''}
              </dd>
            </div>
            <div>
              <dt>Nota</dt>
              <dd>{entry.note || <span className={styles.empty}>Sin nota</span>}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.card} aria-labelledby="entry-detail-items">
          <header className={styles.cardHeader}>
            <h2 id="entry-detail-items" className={styles.cardTitle}>Productos</h2>
            {entry.stock_adjustments.length > 0 && (
              <Badge tone="warning" icon="bx-edit">
                {entry.stock_adjustments.length === 1 ? '1 corrección' : `${entry.stock_adjustments.length} correcciones`}
              </Badge>
            )}
          </header>
          <p className={styles.cardHint}>
            Si una cantidad quedó mal, usa “Corregir”: se crea un ajuste por la diferencia y el kardex conserva la
            historia. Los precios y el total son los de lo registrado.
          </p>

          <DataTable
            caption={`Productos de ${entry.code}`}
            columns={columns}
            rows={rows}
            rowKey={(row) => row.item.id}
            actions={(row) =>
              row.item.units ? (
                <IconButton
                  icon="bx-edit"
                  label={`Corregir ${row.item.products?.name ?? 'producto'}`}
                  tooltip="Corregir cantidad"
                  variant="brand"
                  size="sm"
                  onClick={() =>
                    setLineToCorrect({
                      productId: row.item.product_id,
                      productName: productLabel(row.item.products, 'Producto'),
                      unit: row.item.units as NonNullable<DocumentItem['units']>,
                      registered: row.item.quantity,
                      current: round2(row.item.quantity + row.corrected),
                    })
                  }
                />
              ) : null
            }
          />
        </section>

        {entry.stock_adjustments.length > 0 && (
          <section className={styles.card} aria-labelledby="entry-detail-corrections">
            <h2 id="entry-detail-corrections" className={styles.cardTitle}>Correcciones</h2>
            <ul className={styles.plainList}>
              {entry.stock_adjustments
                .slice()
                .sort((a, b) => a.id - b.id)
                .map((adjustment) => (
                  <li key={adjustment.id} className={styles.cellStack}>
                    <button
                      type="button"
                      className={styles.code}
                      onClick={() => navigate(`/inventory/adjustments/${adjustment.id}`)}
                    >
                      {adjustment.code}
                    </button>
                    <span className={styles.cellSub}>
                      {formatDateTime(adjustment.created_at)}
                      {adjustment.note ? ` · ${adjustment.note}` : ''}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        )}
      </div>

      <CorrectEntryModal
        entryId={entry.id}
        entryCode={entry.code}
        warehouseName={warehouseName}
        line={lineToCorrect}
        onClose={() => setLineToCorrect(null)}
      />
    </div>
  );
};