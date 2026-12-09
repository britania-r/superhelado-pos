// src/features/inventory/dispatches/DispatchDetailPage.tsx

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  useCancelDispatch,
  useObserveDispatch,
  useReopenDispatch,
  useStock,
  useStockDispatch,
} from '../../../hooks/inventory.queries';
import { useUserStore } from '../../../store/userStore';
import type { DispatchIncident, DispatchItem } from '../../../types';
import { formatDateTime } from '../../../lib/dates';
import { formatQuantity, round2 } from '../../../lib/quantity';
import { getErrorMessage } from '../../../lib/errors';
import { DISPATCH_STATUS_BADGES, DISPATCH_STATUS_LABELS } from '../../../lib/labels';
import { cx } from '../../../lib/cx';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Alert } from '../../../components/ui/Alert';
import { Spinner } from '../../../components/ui/Spinner';
import { NoteModal } from '../components/NoteModal';
import { DispatchGoodsModal } from './components/DispatchGoodsModal';
import { DispatchIncidents } from './components/DispatchIncidents';
import { ResolveIncidentModal } from './components/ResolveIncidentModal';
import styles from '../components/InventoryPage.module.css';

type NoteAction = 'observe' | 'reopen' | 'cancel';

interface DispatchDetailPageProps {
  /** admin: /inventory/dispatches · warehouse: panel del almacenero (/warehouse/dispatches) */
  mode: 'admin' | 'warehouse';
}

/** "6 dic. 2026, 10:15\npor Ana" */
const stamp = (at: string | null, by: { full_name: string | null } | null) =>
  at ? `${formatDateTime(at)}${by?.full_name ? `\npor ${by.full_name}` : ''}` : null;

/* Detalle de una salida. Lo usan el admin y el almacenero: cambian los botones.
   La base es la que decide quién puede hacer qué; aquí solo se muestra lo que corresponde. */
export const DispatchDetailPage = ({ mode }: DispatchDetailPageProps) => {
  const { dispatchId } = useParams<{ dispatchId: string }>();
  const navigate = useNavigate();
  const id = dispatchId && /^\d+$/.test(dispatchId) ? Number(dispatchId) : null;
  const { profile } = useUserStore();
  const isAdmin = profile?.role === 'admin';
  const listPath = mode === 'admin' ? '/inventory/dispatches' : '/warehouse/dispatches';

  const [goodsOpen, setGoodsOpen] = useState(false);
  const [noteAction, setNoteAction] = useState<NoteAction | null>(null);
  const [incidentToResolve, setIncidentToResolve] = useState<DispatchIncident | null>(null);

  const { data: dispatch, isLoading, error, refetch } = useStockDispatch(id);
  const isPending = dispatch?.status === 'por_armar' || dispatch?.status === 'observada';
  const { data: stockRows = [] } = useStock(dispatch?.warehouse_id ?? null, !!dispatch && isPending);
  const observeDispatch = useObserveDispatch();
  const reopenDispatch = useReopenDispatch();
  const cancelDispatch = useCancelDispatch();

  /* Stock físico del almacén por producto (solo mientras está pendiente) */
  const stock = useMemo(
    () => (isPending && stockRows.length > 0 ? new Map(stockRows.map((row) => [row.product_id, row.quantity])) : undefined),
    [stockRows, isPending]
  );

  const items = useMemo<DispatchItem[]>(
    () =>
      dispatch
        ? [...dispatch.stock_dispatch_items].sort((a, b) =>
            (a.products?.name ?? '').localeCompare(b.products?.name ?? '', 'es')
          )
        : [],
    [dispatch]
  );

  const backButton = (
    <Button variant="ghost" size="sm" icon="bx-arrow-back" onClick={() => navigate(listPath)} className={styles.back}>
      Salidas
    </Button>
  );

  if (isLoading) {
    return (
      <div>
        {backButton}
        <div className={styles.loading}>
          <Spinner size="lg" label="" />
          <p>Cargando salida…</p>
        </div>
      </div>
    );
  }

  if (error || !dispatch) {
    return (
      <div>
        {backButton}
        <EmptyState
          tone={error ? 'danger' : 'neutral'}
          icon={error ? 'bx-error-circle' : 'bx-search-alt'}
          title={error ? 'No se pudo cargar la salida' : 'Salida no encontrada'}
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

  const warehouseName = dispatch.warehouse?.name ?? 'Almacén';
  const storeName = dispatch.store?.name ?? 'Tienda';
  const status = dispatch.status;
  const badge = DISPATCH_STATUS_BADGES[status];
  const isDispatched = status === 'despachada';
  const openIncident = dispatch.stock_dispatch_incidents.find((incident) => incident.status === 'abierta');
  const shortCount = items.filter(
    (item) => item.quantity_dispatched !== null && item.quantity_dispatched < item.quantity
  ).length;

  const noteLoading = observeDispatch.isPending || reopenDispatch.isPending || cancelDispatch.isPending;

  const handleNote = async (note: string) => {
    try {
      if (noteAction === 'observe') {
        const result = await observeDispatch.mutateAsync({ id: dispatch.id, note });
        toast.success(`Observación reportada en ${result.code}.`);
      } else if (noteAction === 'reopen') {
        const result = await reopenDispatch.mutateAsync({ id: dispatch.id, note });
        toast.success(`Salida ${result.code} devuelta al almacén.`);
      } else if (noteAction === 'cancel') {
        const result = await cancelDispatch.mutateAsync({ id: dispatch.id, reason: note });
        toast.success(`Salida ${result.code} anulada.`);
      }
      setNoteAction(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const columns: DataTableColumn<DispatchItem>[] = [
    {
      key: 'product',
      header: 'Producto',
      width: '30%',
      strong: true,
      mobile: 'title',
      render: (item) => item.products?.name ?? 'Producto eliminado',
    },
    {
      key: 'requested',
      header: 'Pedido',
      render: (item) => <span className={styles.qtyStrong}>{formatQuantity(item.quantity, item.units)}</span>,
    },
  ];

  if (isPending) {
    columns.push({
      key: 'stock',
      header: 'En almacén',
      render: (item) => {
        if (!stock) return <span className={styles.muted}>—</span>;
        const inStock = stock.get(item.product_id) ?? 0;
        return inStock < item.quantity ? (
          <span className={styles.cellStack}>
            <span className={cx(styles.qty, styles.negative)}>{formatQuantity(inStock, item.units)}</span>
            <span className={styles.cellSub}>No alcanza para lo pedido</span>
          </span>
        ) : (
          <span className={styles.qty}>{formatQuantity(inStock, item.units)}</span>
        );
      },
    });
  }

  if (isDispatched) {
    columns.push(
      {
        key: 'dispatched',
        header: 'Despachado',
        render: (item) => <span className={styles.qty}>{formatQuantity(item.quantity_dispatched ?? 0, item.units)}</span>,
      },
      {
        key: 'missing',
        header: 'Faltante',
        render: (item) => {
          const missing = round2(item.quantity - (item.quantity_dispatched ?? 0));
          return missing > 0 ? (
            <span className={cx(styles.qty, styles.negative)}>{formatQuantity(missing, item.units)}</span>
          ) : (
            <span className={styles.muted}>—</span>
          );
        },
      }
    );
  }

  /* Qué pasa en cada estado, dicho para quien está mirando */
  const statusAlert = (() => {
    switch (status) {
      case 'por_armar':
        return isAdmin ? (
          <Alert tone="info" title="Esperando al almacén">
            Lo pedido queda reservado en {warehouseName}. El stock no se mueve hasta que el almacenero la despache.
          </Alert>
        ) : (
          <Alert tone="info" title="Ármala y despáchala">
            Revisa que esté todo. Si falta algo, puedes despachar lo que hay (con una nota) o reportar una observación
            sin despachar.
          </Alert>
        );
      case 'observada':
        return (
          <Alert tone="warning" title="El almacén reportó una observación">
            “{openIncident?.note ?? 'Sin detalle'}”.{' '}
            {isAdmin
              ? 'Resuélvela: edita la salida, devuélvela al almacén con una nota o anúlala.'
              : 'Esperando que el administrador la resuelva.'}
          </Alert>
        );
      case 'despachada':
        return shortCount > 0 ? (
          <Alert tone="warning" title={openIncident ? 'Despachada con faltantes · incidencia abierta' : 'Despachada con faltantes'}>
            {shortCount === 1 ? '1 producto salió' : `${shortCount} productos salieron`} con menos de lo pedido.
            {openIncident && isAdmin && ' Revisa la incidencia más abajo.'}
          </Alert>
        ) : (
          <Alert tone="success" title="Despachada completa">
            Todo lo pedido salió de {warehouseName} hacia {storeName}.
          </Alert>
        );
      case 'anulada':
        return (
          <Alert tone="info" icon="bx-x-circle" title="Anulada">
            Se anuló antes de despacharse: el stock nunca se movió y lo reservado volvió a estar disponible.
          </Alert>
        );
    }
  })();

  const editPath = `/inventory/dispatches/${dispatch.id}/edit`;

  const actions = (() => {
    if (status === 'por_armar') {
      return isAdmin ? (
        <>
          <Button variant="ghost" icon="bx-x-circle" onClick={() => setNoteAction('cancel')} iconOnlyOnMobile>
            Anular
          </Button>
          <Button variant="secondary" icon="bx-edit" onClick={() => navigate(editPath)} iconOnlyOnMobile>
            Editar
          </Button>
          <Button icon="bx-export" onClick={() => setGoodsOpen(true)}>
            Despachar
          </Button>
        </>
      ) : (
        <>
          <Button variant="secondary" icon="bx-error" onClick={() => setNoteAction('observe')} iconOnlyOnMobile>
            Reportar observación
          </Button>
          <Button icon="bx-export" onClick={() => setGoodsOpen(true)}>
            Despachar
          </Button>
        </>
      );
    }
    if (status === 'observada' && isAdmin) {
      return (
        <>
          <Button variant="ghost" icon="bx-x-circle" onClick={() => setNoteAction('cancel')} iconOnlyOnMobile>
            Anular
          </Button>
          <Button variant="secondary" icon="bx-edit" onClick={() => navigate(editPath)} iconOnlyOnMobile>
            Editar
          </Button>
          <Button icon="bx-undo" onClick={() => setNoteAction('reopen')}>
            Devolver al almacén
          </Button>
        </>
      );
    }
    if (isAdmin && mode === 'admin') {
      return (
        <Button icon="bx-plus" onClick={() => navigate('/inventory/dispatches/new')} iconOnlyOnMobile>
          Nueva salida
        </Button>
      );
    }
    return undefined;
  })();

  const noteConfig = {
    observe: {
      title: `Reportar observación en ${dispatch.code}`,
      intro:
        'La salida queda observada, sin despachar, hasta que el administrador la resuelva. Úsalo si falta mercadería o algo está mal.',
      label: 'Observación',
      hint: 'Ej.: solo hay 500 vasos; las cajas de conos llegaron mojadas.',
      requiredMessage: 'Describe qué pasa',
      confirmLabel: 'Reportar',
      confirmIcon: 'bx-error',
      confirmVariant: 'primary' as const,
    },
    reopen: {
      title: `Devolver ${dispatch.code} al almacén`,
      intro: 'Vuelve a "por armar" sin cambios, para que el almacenero la despache. Si hay que cambiar cantidades, usa Editar.',
      label: 'Qué se hizo',
      hint: 'Ej.: se registró un ingreso y ya hay mercadería.',
      requiredMessage: 'Escribe qué se hizo',
      confirmLabel: 'Devolver',
      confirmIcon: 'bx-undo',
      confirmVariant: 'primary' as const,
    },
    cancel: {
      title: `Anular ${dispatch.code}`,
      intro: `El stock no se mueve y lo reservado vuelve a estar disponible en ${warehouseName}. El código queda usado.`,
      label: 'Motivo',
      hint: undefined,
      requiredMessage: 'Escribe por qué se anula',
      confirmLabel: 'Anular salida',
      confirmIcon: 'bx-x-circle',
      confirmVariant: 'danger' as const,
    },
  };
  const currentNote = noteAction ? noteConfig[noteAction] : null;

  return (
    <div>
      {backButton}

      <PageHeader title={dispatch.code} subtitle={`${warehouseName} → ${storeName}`} actions={actions} />

      <div className={styles.stack}>
        {statusAlert}

        <section className={styles.card} aria-label="Datos de la salida">
          <dl className={styles.info}>
            <div>
              <dt>Estado</dt>
              <dd>
                <Badge tone={badge.tone} icon={badge.icon}>
                  {DISPATCH_STATUS_LABELS[status]}
                </Badge>
              </dd>
            </div>
            <div>
              <dt>Almacén</dt>
              <dd>
                {warehouseName}
                {dispatch.warehouse?.cities?.name ? `\n${dispatch.warehouse.cities.name}` : ''}
              </dd>
            </div>
            <div>
              <dt>Tienda</dt>
              <dd>{storeName}</dd>
            </div>
            <div>
              <dt>Creada</dt>
              <dd>{stamp(dispatch.created_at, dispatch.created)}</dd>
            </div>
            {dispatch.dispatched_at && (
              <div>
                <dt>Despachada</dt>
                <dd>{stamp(dispatch.dispatched_at, dispatch.dispatched)}</dd>
              </div>
            )}
            {dispatch.cancelled_at && (
              <div>
                <dt>Anulada</dt>
                <dd>{stamp(dispatch.cancelled_at, dispatch.cancelled)}</dd>
              </div>
            )}
            <div>
              <dt>Nota</dt>
              <dd>{dispatch.note || <span className={styles.empty}>Sin nota</span>}</dd>
            </div>
            {dispatch.dispatch_note && (
              <div>
                <dt>Nota de despacho</dt>
                <dd>{dispatch.dispatch_note}</dd>
              </div>
            )}
            {dispatch.cancel_reason && (
              <div>
                <dt>Motivo de anulación</dt>
                <dd>{dispatch.cancel_reason}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className={styles.card} aria-labelledby="dispatch-detail-items">
          <header className={styles.cardHeader}>
            <h2 id="dispatch-detail-items" className={styles.cardTitle}>Productos</h2>
            <span className={styles.cardHint}>
              {items.length} {items.length === 1 ? 'producto' : 'productos'}
            </span>
          </header>

          <DataTable
            caption={`Productos de ${dispatch.code}`}
            columns={columns}
            rows={items}
            rowKey={(item) => item.id}
          />
        </section>

        {dispatch.stock_dispatch_incidents.length > 0 && (
          <section className={styles.card} aria-labelledby="dispatch-detail-incidents">
            <header className={styles.cardHeader}>
              <h2 id="dispatch-detail-incidents" className={styles.cardTitle}>Incidencias</h2>
              {openIncident && (
                <Badge tone="warning" icon="bx-time-five">
                  1 abierta
                </Badge>
              )}
            </header>
            <DispatchIncidents
              incidents={dispatch.stock_dispatch_incidents}
              isAdmin={isAdmin}
              onResolve={setIncidentToResolve}
              onOpenAdjustment={(adjustmentId) => navigate(`/inventory/adjustments/${adjustmentId}`)}
            />
          </section>
        )}
      </div>

      {status === 'por_armar' && (
        <DispatchGoodsModal dispatch={dispatch} stock={stock} isOpen={goodsOpen} onClose={() => setGoodsOpen(false)} />
      )}

      {currentNote && (
        <NoteModal
          isOpen={noteAction !== null}
          title={currentNote.title}
          description={`${warehouseName} → ${storeName}`}
          intro={currentNote.intro}
          label={currentNote.label}
          hint={currentNote.hint}
          requiredMessage={currentNote.requiredMessage}
          confirmLabel={currentNote.confirmLabel}
          confirmIcon={currentNote.confirmIcon}
          confirmVariant={currentNote.confirmVariant}
          loading={noteLoading}
          onSubmit={handleNote}
          onClose={() => setNoteAction(null)}
        />
      )}

      {isAdmin && (
        <ResolveIncidentModal
          dispatch={dispatch}
          incident={incidentToResolve}
          onClose={() => setIncidentToResolve(null)}
        />
      )}
    </div>
  );
};