// src/features/inventory/transfers/TransferDetailPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useCancelTransfer, useSendTransfer, useTransfer } from '../../../hooks/inventory.queries';
import type { TransferItem } from '../../../types';
import { formatDateTime } from '../../../lib/dates';
import { formatQuantity, round2 } from '../../../lib/quantity';
import { getErrorMessage } from '../../../lib/errors';
import { TRANSFER_STATUS_BADGES, TRANSFER_STATUS_LABELS } from '../../../lib/labels';
import { cx } from '../../../lib/cx';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Alert } from '../../../components/ui/Alert';
import { Spinner } from '../../../components/ui/Spinner';
import { Modal } from '../../../components/ui/Modal';
import { Field } from '../../../components/ui/Field';
import { Textarea } from '../../../components/ui/Textarea';
import { FormActions } from '../../../components/ui/FormActions';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { ConfirmReceiptModal } from './components/ConfirmReceiptModal';
import styles from '../components/InventoryPage.module.css';

/** "6 dic. 2026, 10:15\npor Ana" */
const stamp = (at: string | null, by: { full_name: string | null } | null) =>
  at ? `${formatDateTime(at)}${by?.full_name ? `\npor ${by.full_name}` : ''}` : null;

export const TransferDetailPage = () => {
  const { transferId } = useParams<{ transferId: string }>();
  const navigate = useNavigate();
  const id = transferId && /^\d+$/.test(transferId) ? Number(transferId) : null;

  const [sendOpen, setSendOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitted, setCancelSubmitted] = useState(false);

  const { data: transfer, isLoading, error, refetch } = useTransfer(id);
  const sendTransfer = useSendTransfer();
  const cancelTransfer = useCancelTransfer();

  const items = useMemo<TransferItem[]>(
    () =>
      transfer
        ? [...transfer.stock_transfer_items].sort((a, b) =>
            (a.products?.name ?? '').localeCompare(b.products?.name ?? '', 'es')
          )
        : [],
    [transfer]
  );

  const backButton = (
    <Button variant="ghost" size="sm" icon="bx-arrow-back" onClick={() => navigate('/inventory/transfers')} className={styles.back}>
      Envíos
    </Button>
  );

  if (isLoading) {
    return (
      <div>
        {backButton}
        <div className={styles.loading}>
          <Spinner size="lg" label="" />
          <p>Cargando envío…</p>
        </div>
      </div>
    );
  }

  if (error || !transfer) {
    return (
      <div>
        {backButton}
        <EmptyState
          tone={error ? 'danger' : 'neutral'}
          icon={error ? 'bx-error-circle' : 'bx-search-alt'}
          title={error ? 'No se pudo cargar el envío' : 'Envío no encontrado'}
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

  const originName = transfer.origin?.name ?? 'Origen';
  const destinationName = transfer.destination?.name ?? 'Destino';
  const status = transfer.status;
  const badge = TRANSFER_STATUS_BADGES[status];
  const isConfirmed = status === 'confirmado';
  const missingCount = items.filter(
    (item) => item.quantity_received !== null && item.quantity_received < item.quantity
  ).length;

  const handleSend = async () => {
    try {
      const result = await sendTransfer.mutateAsync(transfer.id);
      toast.success(`Envío ${result.code} marcado como enviado.`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSendOpen(false);
    }
  };

  const openCancel = () => {
    setCancelReason('');
    setCancelSubmitted(false);
    setCancelOpen(true);
  };

  const handleCancel = async () => {
    setCancelSubmitted(true);
    if (cancelReason.trim() === '') return;
    try {
      const result = await cancelTransfer.mutateAsync({ id: transfer.id, reason: cancelReason.trim() });
      toast.success(`Envío ${result.code} anulado.`);
      setCancelOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const columns: DataTableColumn<TransferItem>[] = [
    {
      key: 'product',
      header: 'Producto',
      width: '30%',
      strong: true,
      mobile: 'title',
      render: (item) => item.products?.name ?? 'Producto eliminado',
    },
    {
      key: 'sent',
      header: 'Enviado',
      render: (item) => <span className={styles.qty}>{formatQuantity(item.quantity, item.units)}</span>,
    },
  ];

  // Recibido y faltante solo existen cuando ya se confirmó
  if (isConfirmed) {
    columns.push(
      {
        key: 'received',
        header: 'Recibido',
        render: (item) => (
          <span className={styles.qtyStrong}>{formatQuantity(item.quantity_received ?? 0, item.units)}</span>
        ),
      },
      {
        key: 'missing',
        header: 'Faltante',
        render: (item) => {
          const missing = round2(item.quantity - (item.quantity_received ?? 0));
          return missing > 0 ? (
            <span className={cx(styles.qty, styles.negative)}>{formatQuantity(missing, item.units)}</span>
          ) : (
            <span className={styles.muted}>—</span>
          );
        },
      }
    );
  }

  /* Qué pasa con el stock en cada estado */
  const statusAlert = (() => {
    switch (status) {
      case 'en_proceso':
        return (
          <Alert tone="info" title="Aún no sale del almacén">
            Lo de este envío queda reservado en {originName}: no se puede usar en otro envío, pero el stock todavía no
            se mueve. Al marcarlo como enviado, sale de {originName} y queda en tránsito.
          </Alert>
        );
      case 'enviado':
        return (
          <Alert tone="info" title="En camino">
            Ya salió de {originName}. Cuando llegue, confirma la recepción: lo recibido entra a {destinationName}.
          </Alert>
        );
      case 'confirmado':
        return missingCount > 0 ? (
          <Alert tone="warning" title="Llegó con faltantes">
            {missingCount === 1 ? '1 producto llegó' : `${missingCount} productos llegaron`} con menos de lo enviado.
            Lo que falta salió de {originName} y no entró a {destinationName}.
          </Alert>
        ) : (
          <Alert tone="success" title="Recibido completo">
            Todo lo enviado entró a {destinationName}.
          </Alert>
        );
      case 'anulado':
        return (
          <Alert tone="info" icon="bx-x-circle" title="Anulado">
            Se anuló antes de enviarse: el stock nunca se movió y lo reservado volvió a estar disponible.
          </Alert>
        );
    }
  })();

  const actions =
    status === 'en_proceso' ? (
      <>
        <Button variant="ghost" icon="bx-x-circle" onClick={openCancel} iconOnlyOnMobile>
          Anular
        </Button>
        <Button variant="secondary" icon="bx-edit" onClick={() => navigate(`/inventory/transfers/${transfer.id}/edit`)} iconOnlyOnMobile>
          Editar
        </Button>
        <Button icon="bx-send" onClick={() => setSendOpen(true)}>
          Enviar
        </Button>
      </>
    ) : status === 'enviado' ? (
      <Button icon="bx-check-circle" onClick={() => setReceiveOpen(true)}>
        Confirmar recepción
      </Button>
    ) : (
      <Button icon="bx-plus" onClick={() => navigate('/inventory/transfers/new')} iconOnlyOnMobile>
        Nuevo envío
      </Button>
    );

  return (
    <div>
      {backButton}

      <PageHeader title={transfer.code} subtitle={`${originName} → ${destinationName}`} actions={actions} />

      <div className={styles.stack}>
        {statusAlert}

        <section className={styles.card} aria-label="Datos del envío">
          <dl className={styles.info}>
            <div>
              <dt>Estado</dt>
              <dd>
                <Badge tone={badge.tone} icon={badge.icon}>
                  {TRANSFER_STATUS_LABELS[status]}
                </Badge>
              </dd>
            </div>
            <div>
              <dt>Origen</dt>
              <dd>
                {originName}
                {transfer.origin?.cities?.name ? `\n${transfer.origin.cities.name}` : ''}
              </dd>
            </div>
            <div>
              <dt>Destino</dt>
              <dd>
                {destinationName}
                {transfer.destination?.cities?.name ? `\n${transfer.destination.cities.name}` : ''}
              </dd>
            </div>
            <div>
              <dt>Creado</dt>
              <dd>{stamp(transfer.created_at, transfer.created)}</dd>
            </div>
            {transfer.sent_at && (
              <div>
                <dt>Enviado</dt>
                <dd>{stamp(transfer.sent_at, transfer.sent)}</dd>
              </div>
            )}
            {transfer.confirmed_at && (
              <div>
                <dt>Recibido</dt>
                <dd>{stamp(transfer.confirmed_at, transfer.confirmed)}</dd>
              </div>
            )}
            {transfer.cancelled_at && (
              <div>
                <dt>Anulado</dt>
                <dd>{stamp(transfer.cancelled_at, transfer.cancelled)}</dd>
              </div>
            )}
            <div>
              <dt>Nota</dt>
              <dd>{transfer.note || <span className={styles.empty}>Sin nota</span>}</dd>
            </div>
            {transfer.receive_note && (
              <div>
                <dt>Nota de recepción</dt>
                <dd>{transfer.receive_note}</dd>
              </div>
            )}
            {transfer.cancel_reason && (
              <div>
                <dt>Motivo de anulación</dt>
                <dd>{transfer.cancel_reason}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className={styles.card} aria-labelledby="transfer-detail-items">
          <header className={styles.cardHeader}>
            <h2 id="transfer-detail-items" className={styles.cardTitle}>Productos</h2>
            <span className={styles.cardHint}>
              {items.length} {items.length === 1 ? 'producto' : 'productos'}
            </span>
          </header>

          <DataTable
            caption={`Productos de ${transfer.code}`}
            columns={columns}
            rows={items}
            rowKey={(item) => item.id}
          />
        </section>
      </div>

      <ConfirmDialog
        isOpen={sendOpen}
        title={`¿Enviar ${transfer.code}?`}
        message={
          <>
            Sale de <strong>{originName}</strong> y queda en tránsito hacia <strong>{destinationName}</strong>. Después
            ya no se puede editar ni anular; solo confirmar lo que llegue.
          </>
        }
        confirmLabel="Enviar"
        icon="bx-send"
        loading={sendTransfer.isPending}
        onConfirm={handleSend}
        onCancel={() => setSendOpen(false)}
      />

      <Modal
        isOpen={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Anular ${transfer.code}`}
        description={`${originName} → ${destinationName}`}
        size="sm"
        dismissible={!cancelTransfer.isPending}
      >
        <div className={styles.stack}>
          <p className={styles.cardHint}>
            El stock no se mueve y lo reservado vuelve a estar disponible en {originName}. El código queda usado.
          </p>
          <Field
            label="Motivo"
            htmlFor="cancel-reason"
            error={cancelSubmitted && cancelReason.trim() === '' ? 'Escribe por qué se anula' : undefined}
            required
          >
            <Textarea
              id="cancel-reason"
              rows={2}
              value={cancelReason}
              disabled={cancelTransfer.isPending}
              onChange={(event) => setCancelReason(event.target.value)}
            />
          </Field>
          <FormActions>
            <Button variant="secondary" onClick={() => setCancelOpen(false)} disabled={cancelTransfer.isPending}>
              Volver
            </Button>
            <Button variant="danger" icon="bx-x-circle" onClick={handleCancel} loading={cancelTransfer.isPending}>
              Anular envío
            </Button>
          </FormActions>
        </div>
      </Modal>

      {status === 'enviado' && (
        <ConfirmReceiptModal transfer={transfer} isOpen={receiveOpen} onClose={() => setReceiveOpen(false)} />
      )}
    </div>
  );
};