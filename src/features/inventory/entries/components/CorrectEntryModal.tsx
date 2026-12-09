// src/features/inventory/entries/components/CorrectEntryModal.tsx

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import type { Presentation } from '../../../../types';
import { useCreateAdjustment } from '../../../../hooks/inventory.queries';
import { getErrorMessage } from '../../../../lib/errors';
import {
  formatQuantity,
  formatSignedQuantity,
  looseWarning,
  quantityRule,
  readQuantity,
  round2,
  toQuantityText,
} from '../../../../lib/quantity';
import { Modal } from '../../../../components/ui/Modal';
import { Field } from '../../../../components/ui/Field';
import { Textarea } from '../../../../components/ui/Textarea';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import { Alert } from '../../../../components/ui/Alert';
import { QuantityInputs } from '../../components/QuantityInputs';
import styles from '../../components/InventoryPage.module.css';

export interface EntryLineToCorrect {
  productId: string;
  productName: string;
  /** Presentación de la línea, con lo que trae */
  unit: Presentation;
  /** Lo registrado en el ingreso (unidad base) */
  registered: number;
  /** Lo registrado más las correcciones anteriores (unidad base) */
  current: number;
}

interface CorrectEntryModalProps {
  entryId: number;
  entryCode: string;
  warehouseName: string;
  line: EntryLineToCorrect | null;
  onClose: () => void;
}

/* Corrige la cantidad de un producto de un ingreso.
   No edita el ingreso: crea un ajuste ligado a él por la diferencia,
   así el kardex conserva la historia completa. */
export const CorrectEntryModal = ({ entryId, entryCode, warehouseName, line, onClose }: CorrectEntryModalProps) => {
  const createAdjustment = useCreateAdjustment();
  const [packs, setPacks] = useState('');
  const [loose, setLoose] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // Al abrir, las casillas muestran la cantidad que figura hoy
  useEffect(() => {
    if (!line) return;
    const text = toQuantityText(line.current, line.unit);
    setPacks(text.packs);
    setLoose(text.loose);
    setNote('');
    setSubmitted(false);
  }, [line]);

  if (!line) return null;

  const read = readQuantity({ packs, loose }, line.unit);
  const newUnits = read.total;
  const delta = newUnits === null ? null : round2(newUnits - line.current);

  let error: string | undefined;
  if (read.invalid) error = quantityRule(line.unit);
  else if (read.empty) error = 'Escribe la cantidad correcta (puede ser 0)';
  else if (delta === 0) error = 'Es la misma cantidad que ya figura';

  const ojo = looseWarning(read.loose, line.unit);
  const warning =
    !error && ojo && newUnits !== null
      ? `${ojo} La cantidad correcta quedará en ${formatQuantity(newUnits, line.unit)}.`
      : null;

  const handleSubmit = async () => {
    setSubmitted(true);
    if (error || delta === null) return;

    try {
      const result = await createAdjustment.mutateAsync({
        entry_id: entryId,
        reason_type: 'error_registro',
        note: note.trim() || `Corrección de ${entryCode}`,
        items: [{ product_id: line.productId, quantity: delta }],
      });
      toast.success(`Corrección ${result.code} registrada.`);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Modal
      isOpen={!!line}
      onClose={onClose}
      title={`Corregir ${line.productName}`}
      description={`${entryCode} · ${warehouseName}`}
      size="sm"
    >
      <div className={styles.stack}>
        <Alert tone="info">
          Registrado: <strong>{formatQuantity(line.registered, line.unit)}</strong>
          {line.current !== line.registered && (
            <>
              {' '}· con correcciones: <strong>{formatQuantity(line.current, line.unit)}</strong>
            </>
          )}
        </Alert>

        <Field
          label="Cantidad correcta"
          htmlFor="correct-quantity"
          error={submitted ? error : undefined}
          hint={
            !error && delta !== null
              ? `Se creará un ajuste de ${formatSignedQuantity(delta, line.unit)} en ${warehouseName}.`
              : undefined
          }
          required
        >
          <QuantityInputs
            id="correct-quantity"
            unit={line.unit}
            packs={packs}
            loose={loose}
            disabled={createAdjustment.isPending}
            invalid={submitted && !!error}
            onChange={(value) => {
              setPacks(value.packs);
              setLoose(value.loose);
            }}
          />
        </Field>

        {warning && <Alert tone="warning">{warning}</Alert>}

        <Field label="Nota" htmlFor="correct-note" hint={`Opcional. Por defecto: "Corrección de ${entryCode}".`}>
          <Textarea
            id="correct-note"
            rows={2}
            value={note}
            disabled={createAdjustment.isPending}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>

        <FormActions>
          <Button variant="secondary" onClick={onClose} disabled={createAdjustment.isPending}>
            Cancelar
          </Button>
          <Button icon="bx-check" onClick={handleSubmit} loading={createAdjustment.isPending}>
            Registrar corrección
          </Button>
        </FormActions>
      </div>
    </Modal>
  );
};