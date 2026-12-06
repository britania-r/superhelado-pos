// src/features/inventory/transfers/components/ConfirmReceiptModal.tsx

import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import type { StockTransferDetail, TransferItem } from '../../../../types';
import { useConfirmTransfer } from '../../../../hooks/inventory.queries';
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
import styles from './ConfirmReceiptModal.module.css';

interface ConfirmReceiptModalProps {
  transfer: StockTransferDetail;
  isOpen: boolean;
  onClose: () => void;
}

interface ReceivedInput {
  packs: string;
  loose: string;
}

interface LineCheck {
  item: TransferItem;
  /** Recibido en unidades; null si la casilla no se puede leer */
  received: number | null;
  error?: string;
  warning?: string;
}

/** Casillas con lo enviado: lo normal es que llegue completo */
const fullInput = (item: TransferItem): ReceivedInput => {
  const factor = item.units?.factor ?? 1;
  const split = splitUnits(item.quantity, factor);
  return {
    packs: factor > 1 ? String(split.packs) : '',
    loose: factor > 1 && split.loose === 0 ? '' : String(split.loose),
  };
};

const checkLine = (item: TransferItem, input: ReceivedInput | undefined): LineCheck => {
  const factor = item.units?.factor ?? 1;
  const packs = factor === 1 ? { value: null, invalid: false } : parseWhole(input?.packs ?? '');
  const loose = parseWhole(input?.loose ?? '');

  if (packs.invalid || loose.invalid) {
    return { item, received: null, error: 'Usa solo números enteros' };
  }

  // Ambas casillas vacías = no llegó nada
  const received = (packs.value ?? 0) * factor + (loose.value ?? 0);
  if (received > item.quantity) {
    return {
      item,
      received,
      error: `No puede llegar más de lo enviado (${formatQuantity(item.quantity, item.units)}). Si sobró, corrige el origen con un ajuste.`,
    };
  }

  const warning =
    factor > 1 && loose.value !== null && loose.value >= factor
      ? `Ojo: ${loose.value} sueltas forman ${formatMixed(loose.value, item.units)}.`
      : undefined;

  return { item, received, warning };
};

/* Confirma la llegada de un envío. Lo recibido entra al destino;
   si llegó menos, la diferencia queda registrada como faltante del envío
   (el origen ya lo descontó al enviarlo) y la nota es obligatoria. */
export const ConfirmReceiptModal = ({ transfer, isOpen, onClose }: ConfirmReceiptModalProps) => {
  const confirmTransfer = useConfirmTransfer();
  const [inputs, setInputs] = useState<Record<number, ReceivedInput>>({});
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const items = useMemo(
    () =>
      [...transfer.stock_transfer_items].sort((a, b) =>
        (a.products?.name ?? '').localeCompare(b.products?.name ?? '', 'es')
      ),
    [transfer.stock_transfer_items]
  );

  // Al abrir: todo llegó completo, sin nota
  useEffect(() => {
    if (!isOpen) return;
    setInputs(Object.fromEntries(items.map((item) => [item.id, fullInput(item)])));
    setNote('');
    setSubmitted(false);
  }, [isOpen, items]);

  const checks = items.map((item) => checkLine(item, inputs[item.id]));
  const hasErrors = checks.some((check) => check.error);
  const withDifference = checks.filter((check) => check.received !== null && check.received !== check.item.quantity);
  const noteRequired = withDifference.length > 0;
  const noteError = submitted && noteRequired && note.trim() === '' ? 'Explica por qué llegó distinto' : undefined;

  const destinationName = transfer.destination?.name ?? 'el destino';

  const setLine = (itemId: number, value: ReceivedInput) => setInputs((prev) => ({ ...prev, [itemId]: value }));

  const markAllComplete = () => setInputs(Object.fromEntries(items.map((item) => [item.id, fullInput(item)])));

  const handleSubmit = async () => {
    setSubmitted(true);
    if (hasErrors || (noteRequired && note.trim() === '')) return;

    try {
      const result = await confirmTransfer.mutateAsync({
        id: transfer.id,
        input: {
          note: note.trim(),
          items: checks.map((check) => ({
            product_id: check.item.product_id,
            quantity_received: check.received ?? 0,
          })),
        },
      });
      toast.success(`Envío ${result.code} confirmado.`);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Confirmar recepción de ${transfer.code}`}
      description={`${transfer.origin?.name ?? 'Origen'} → ${destinationName}`}
      size="md"
      dismissible={!confirmTransfer.isPending}
    >
      <div className={styles.body}>
        <p className={styles.intro}>
          Revisa lo que llegó a <strong>{destinationName}</strong>. Las casillas ya tienen lo enviado; cambia solo lo
          que llegó distinto. Si algo no llegó, déjalo en 0.
        </p>

        <ul className={styles.list}>
          {checks.map((check, index) => {
            const { item } = check;
            const input = inputs[item.id] ?? { packs: '', loose: '' };
            const missing = check.received !== null && !check.error ? item.quantity - check.received : 0;
            const showError = submitted && check.error;

            return (
              <li key={item.id} className={cx(styles.item, showError && styles.itemInvalid)}>
                <div className={styles.itemHead}>
                  <span className={styles.name}>{item.products?.name ?? 'Producto eliminado'}</span>
                  <span className={styles.sent}>Enviado: {formatQuantity(item.quantity, item.units)}</span>
                </div>

                <QuantityInputs
                  unit={item.units}
                  packs={input.packs}
                  loose={input.loose}
                  labelSuffix={`recibido, línea ${index + 1}`}
                  disabled={confirmTransfer.isPending}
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
                      {formatQuantity(missing, item.units)} · entran {formatQuantity(check.received ?? 0, item.units)}
                    </span>
                  ) : (
                    <span className={styles.ok}>
                      <i className="bx bx-check" aria-hidden="true" /> Llegó completo
                    </span>
                  )}
                  {check.warning && !check.error && <span className={styles.warning}>{check.warning}</span>}
                </div>
              </li>
            );
          })}
        </ul>

        {withDifference.length > 0 && (
          <div className={styles.differenceBar}>
            <Alert tone="warning">
              {withDifference.length === 1 ? '1 producto llegó' : `${withDifference.length} productos llegaron`} con
              menos de lo enviado. Lo que falta no vuelve a {transfer.origin?.name ?? 'el origen'}: queda registrado
              como faltante de este envío.
            </Alert>
            <Button variant="ghost" size="sm" icon="bx-reset" onClick={markAllComplete} disabled={confirmTransfer.isPending}>
              Todo llegó completo
            </Button>
          </div>
        )}

        <Field
          label="Nota de recepción"
          htmlFor="receive-note"
          error={noteError}
          required={noteRequired}
          hint={noteRequired ? 'Obligatoria cuando llega distinto. Ej.: 2 cajas llegaron mojadas.' : 'Opcional.'}
        >
          <Textarea
            id="receive-note"
            rows={2}
            value={note}
            disabled={confirmTransfer.isPending}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>

        {submitted && hasErrors && <Alert tone="danger">Revisa las cantidades marcadas en rojo.</Alert>}

        <FormActions>
          <Button variant="secondary" onClick={onClose} disabled={confirmTransfer.isPending}>
            Cancelar
          </Button>
          <Button icon="bx-check-circle" onClick={handleSubmit} loading={confirmTransfer.isPending}>
            Confirmar recepción
          </Button>
        </FormActions>
      </div>
    </Modal>
  );
};