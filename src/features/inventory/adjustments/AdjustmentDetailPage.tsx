// src/features/inventory/adjustments/AdjustmentDetailPage.tsx

import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAdjustment } from '../../../hooks/inventory.queries';
import type { DocumentItem } from '../../../types';
import { formatDateTime } from '../../../lib/dates';
import { formatSignedQuantity } from '../../../lib/quantity';
import { ADJUSTMENT_REASON_LABELS } from '../../../lib/labels';
import { cx } from '../../../lib/cx';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import styles from '../components/InventoryPage.module.css';

export const AdjustmentDetailPage = () => {
  const { adjustmentId } = useParams<{ adjustmentId: string }>();
  const navigate = useNavigate();
  const id = adjustmentId && /^\d+$/.test(adjustmentId) ? Number(adjustmentId) : null;

  const { data: adjustment, isLoading, error, refetch } = useAdjustment(id);

  const items = useMemo(
    () =>
      [...(adjustment?.stock_adjustment_items ?? [])].sort((a, b) =>
        (a.products?.name ?? '').localeCompare(b.products?.name ?? '', 'es')
      ),
    [adjustment]
  );

  const backButton = (
    <Button variant="ghost" size="sm" icon="bx-arrow-back" onClick={() => navigate('/inventory/adjustments')} className={styles.back}>
      Ajustes
    </Button>
  );

  if (isLoading) {
    return (
      <div>
        {backButton}
        <div className={styles.loading}>
          <Spinner size="lg" label="" />
          <p>Cargando ajuste…</p>
        </div>
      </div>
    );
  }

  if (error || !adjustment) {
    return (
      <div>
        {backButton}
        <EmptyState
          tone={error ? 'danger' : 'neutral'}
          icon={error ? 'bx-error-circle' : 'bx-search-alt'}
          title={error ? 'No se pudo cargar el ajuste' : 'Ajuste no encontrado'}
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

  const warehouseName = adjustment.warehouses?.name ?? 'Almacén';

  const columns: DataTableColumn<DocumentItem>[] = [
    {
      key: 'product',
      header: 'Producto',
      width: '45%',
      strong: true,
      mobile: 'title',
      render: (item) => item.products?.name ?? 'Producto eliminado',
    },
    {
      key: 'quantity',
      header: 'Cantidad',
      render: (item) => (
        <span className={cx(styles.qtyStrong, item.quantity < 0 ? styles.negative : styles.positive)}>
          {formatSignedQuantity(item.quantity, item.units)}
        </span>
      ),
    },
  ];

  return (
    <div>
      {backButton}

      <PageHeader
        title={adjustment.code}
        subtitle={`${warehouseName} · ${ADJUSTMENT_REASON_LABELS[adjustment.reason_type]}`}
        actions={
          <Button icon="bx-plus" onClick={() => navigate('/inventory/adjustments/new')} iconOnlyOnMobile>
            Nuevo ajuste
          </Button>
        }
      />

      <div className={styles.stack}>
        <section className={styles.card} aria-label="Datos del ajuste">
          <dl className={styles.info}>
            <div>
              <dt>Almacén</dt>
              <dd>
                {warehouseName}
                {adjustment.warehouses?.cities?.name ? ` · ${adjustment.warehouses.cities.name}` : ''}
              </dd>
            </div>
            <div>
              <dt>Motivo</dt>
              <dd>{ADJUSTMENT_REASON_LABELS[adjustment.reason_type]}</dd>
            </div>
            {adjustment.entry_id && (
              <div>
                <dt>Corrige</dt>
                <dd>
                  <button
                    type="button"
                    className={styles.code}
                    onClick={() => navigate(`/inventory/entries/${adjustment.entry_id}`)}
                  >
                    {adjustment.stock_entries?.code ?? 'Ver ingreso'}
                  </button>
                </dd>
              </div>
            )}
            <div>
              <dt>Registrado</dt>
              <dd>
                {formatDateTime(adjustment.created_at)}
                {adjustment.profiles?.full_name ? `\npor ${adjustment.profiles.full_name}` : ''}
              </dd>
            </div>
            <div>
              <dt>Nota</dt>
              <dd>{adjustment.note || <span className={styles.empty}>Sin nota</span>}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.card} aria-labelledby="adjustment-detail-items">
          <h2 id="adjustment-detail-items" className={styles.cardTitle}>Productos</h2>
          <DataTable
            caption={`Productos de ${adjustment.code}`}
            columns={columns}
            rows={items}
            rowKey={(item) => item.id}
          />
        </section>
      </div>
    </div>
  );
};