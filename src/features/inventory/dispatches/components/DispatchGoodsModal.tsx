// src/features/inventory/dispatches/components/DispatchGoodsModal.tsx

import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import type { DispatchItem, StockDispatchDetail } from '../../../../types';
import { useDispatchGoods } from '../../../../hooks/inventory.queries';
import { getErrorMessage } from '../../../../lib/errors';
import { formatMixed, formatQuantity, parseWhole, splitUnits } from '../../../../lib/quantity';
import { cx } from '../../../../lib/cx';
import { Modal } from '../../../../components/ui/Modal';
import { Field } from '../../../../components/ui/Field';
import { Textarea } from '../../../../components/ui/Textarea';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import { Alert } from '../../../../components/ui/Alert';
import { QuantityInputs } from '../../components/QuantityInputs';
import styles from './DispatchGoodsModal.module.css';

interface DispatchGoodsModalProps {
  dispatch: StockDispatchDetail;
  /** Stock físico del almacén por producto (unidades); undefined si aún no carga */
  stock?: Map<string, number>;
  isOpen: boolean;
  onClose: () => void;
}

interface QtyInput {
  packs: string;
  loose: string;
}

interface LineCheck {
  item: DispatchItem;
  /** Despachado en unidades; null si la casilla no se puede leer */
  dispatched: number | null;
  error?: string;
  warning?: string;
}

/** Casillas con lo pedido: lo normal es que salga completo */
const fullInput = (item: DispatchItem): QtyInput => {
  const factor = item.units?.factor ?? 1;
  const split = splitUnits(item.quantity, factor);
  return {
    packs: factor > 1 ? String(split.packs) : '',
    loose: factor > 1 && split.loose === 0 ? '' : String(split.loose),
  };
};

const checkLine = (item: DispatchItem, input: QtyInput | undefined, inStock: number | undefined): LineCheck => {
  const factor = item.units?.factor ?? 1;
  const packs = factor === 1 ? { value: null, invalid: false } : parseWhole(input?.packs ?? '');
  const loose = parseWhole(input?.loose ?? '');

  if (packs.invalid || loose.invalid) {
    return { item, dispatched: null, error: 'Usa solo números enteros' };
  }

  // Ambas casillas vacías = no sale nada de este producto
  const dispatched = (packs.value ?? 0) * factor + (loose.value ?? 0);

  if (dispatched > item.quantity) {
    return {
      item,
      dispatched,
      error: `No puede salir más de lo pedido (${formatQuantity(item.quantity, item.units)}).`,
    };
  }

  if (inStock !== undefined && dispatched > inStock) {
    return {
      item,
      dispatched,
      error: `En el almacén solo hay ${formatQuantity(Math.max(inStock, 0), item.units)}. Despacha eso y explica la diferencia.`,
    };
  }

  const warning =
    factor > 1 && loose.value !== null && loose.value >= factor
      ? `Ojo: ${loose.value} sueltas forman ${formatMixed(loose.value, item.units)}.`
      : undefined;

  return { item, dispatched, warning };
};

/* El almacenero confirma lo que sale. Lo despachado se descuenta del almacén.
   Si sale menos de lo pedido, la nota es obligatoria y queda una incidencia
   para que el administrador la resuelva. */
export const DispatchGoodsModal = ({ dispatch, stock, isOpen, onClose }: DispatchGoodsModalProps) => {
  const dispatchGoods = useDispatchGoods();
  const [inputs, setInputs] = useState<Record<number, QtyInput>>({});
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const items = useMemo(
    () =>
      [...dispatch.stock_dispatch_items].sort((a, b) =>
        (a.products?.name ?? '').localeCompare(b.products?.name ?? '', 'es')
      ),
    [dispatch.stock_dispatch_items]
  );

  // Al abrir: todo sale completo, sin nota
  useEffect(() => {
    if (!isOpen) return;
    setInputs(Object.fromEntries(items.map((item) => [item.id, fullInput(item)])));
    setNote('');
    setSubmitted(false);
  }, [isOpen, items]);

  /* Si el stock ya cargó, un producto sin fila es 0 en el almacén */
  const stockOf = (productId: string) => (stock ? stock.get(productId) ?? 0 : undefined);
  const checks = items.map((item) => checkLine(item, inputs[item.id], stockOf(item.product_id)));
  const hasErrors = checks.some((check) => check.error);
  const short = checks.filter((check) => check.dispatched !== null && check.dispatched < check.item.quantity);
  const nothing = !hasErrors && checks.every((check) => (check.dispatched ?? 0) === 0);
  const noteRequired = short.length > 0;
  const noteError = submitted && noteRequired && note.trim() === '' ? 'Explica por qué sale menos de lo pedido' : undefined;

  const storeName = dispatch.store?.name ?? 'la tienda';

  const setLine = (itemId: number, value: QtyInput) => setInputs((prev) => ({ ...prev, [itemId]: value }));

  const markAllComplete = () => setInputs(Object.fromEntries(items.map((item) => [item.id, fullInput(item)])));

  const handleSubmit = async () => {
    setSubmitted(true);
    if (hasErrors || nothing || (noteRequired && note.trim() === '')) return;

    try {
      const result = await dispatchGoods.mutateAsync({
        id: dispatch.id,
        input: {
          note: note.trim(),
          items: checks.map((check) => ({
            product_id: check.item.product_id,
            quantity_dispatched: check.dispatched ?? 0,
          })),
        },
      });
      toast.success(
        noteRequired ? `Salida ${result.code} despachada con incidencia.` : `Salida ${result.code} despachada.`
      );
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Despachar ${dispatch.code}`}
      description={`${dispatch.warehouse?.name ?? 'Almacén'} → ${storeName}`}
      size="md"
      dismissible={!dispatchGoods.isPending}
    >
      <div className={styles.body}>
        <p className={styles.intro}>
          Las casillas ya tienen lo pedido. Cambia solo lo que <strong>no</strong> sale completo; si de un producto no
          sale nada, déjalo en 0.
        </p>

        <ul className={styles.list}>
          {checks.map((check, index) => {
            const { item } = check;
            const input = inputs[item.id] ?? { packs: '', loose: '' };
            const inStock = stockOf(item.product_id);
            const missing = check.dispatched !== null && !check.error ? item.quantity - check.dispatched : 0;
            const showError = submitted && check.error;

            return (
              <li key={item.id} className={cx(styles.item, showError && styles.itemInvalid)}>
                <div className={styles.itemHead}>
                  <span className={styles.name}>{item.products?.name ?? 'Producto eliminado'}</span>
                  <span className={styles.sent}>
                    Pedido: {formatQuantity(item.quantity, item.units)}
                    {inStock !== undefined && <> · En almacén: {formatQuantity(inStock, item.units)}</>}
                  </span>
                </div>

                <QuantityInputs
                  unit={item.units}
                  packs={input.packs}
                  loose={input.loose}
                  labelSuffix={`despachado, línea ${index + 1}`}
                  disabled={dispatchGoods.isPending}
                  invalid={!!showError}
                  onChange={(value) => setLine(item.id, value)}
                />

                <div className={styles.status}>
                  {check.error ? (
                    <span className={styles.error}>
                      <i className="bx bx-error-circle" aria-hidden="true" /> {check.error}
                    </span>
                  ) : missing > 0 ? (
                    <span className={styles.missing}>
                      <i className="bx bx-minus-circle" aria-hidden="true" /> Faltan{' '}
                      {formatQuantity(missing, item.units)} · salen {formatQuantity(check.dispatched ?? 0, item.units)}
                    </span>
                  ) : (
                    <span className={styles.ok}>
                      <i className="bx bx-check" aria-hidden="true" /> Sale completo
                    </span>
                  )}
                  {check.warning && !check.error && <span className={styles.warning}>{check.warning}</span>}
                </div>
              </li>
            );
          })}
        </ul>

        {short.length > 0 && !nothing && (
          <div className={styles.differenceBar}>
            <Alert tone="warning">
              {short.length === 1 ? '1 producto sale' : `${short.length} productos salen`} con menos de lo pedido.
              Se despacha lo que hay y queda una incidencia para el administrador.
            </Alert>
            <Button variant="ghost" size="sm" icon="bx-reset" onClick={markAllComplete} disabled={dispatchGoods.isPending}>
              Todo sale completo
            </Button>
          </div>
        )}

        {submitted && nothing && (
          <Alert tone="danger">
            No sale nada. Si no hay mercadería, cierra esta ventana y usa “Reportar observación”.
          </Alert>
        )}

        <Field
          label="Nota de despacho"
          htmlFor="dispatch-goods-note"
          error={noteError}
          required={noteRequired}
          hint={
            noteRequired
              ? 'Obligatoria cuando sale menos. Ej.: solo había 900 vasos en el almacén.'
              : 'Opcional. Ej.: lo recogió el motorizado de la tienda.'
          }
        >
          <Textarea
            id="dispatch-goods-note"
            rows={2}
            value={note}
            disabled={dispatchGoods.isPending}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>

        {submitted && hasErrors && <Alert tone="danger">Revisa las cantidades marcadas en rojo.</Alert>}

        <FormActions>
          <Button variant="secondary" onClick={onClose} disabled={dispatchGoods.isPending}>
            Cancelar
          </Button>
          <Button icon="bx-export" onClick={handleSubmit} loading={dispatchGoods.isPending}>
            Despachar
          </Button>
        </FormActions>
      </div>
    </Modal>
  );
};