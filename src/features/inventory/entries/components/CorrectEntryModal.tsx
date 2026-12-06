// src/features/inventory/entries/components/CorrectEntryModal.tsx

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import type { Unit } from '../../../../types';
import { useCreateAdjustment } from '../../../../hooks/inventory.queries';
import { getErrorMessage } from '../../../../lib/errors';
import {
  formatQuantity,
  formatSignedQuantity,
  isWholeUnits,
  parseQuantity,
  toUnitQuantity,
  toUnits,
} from '../../../../lib/quantity';
import { Modal } from '../../../../components/ui/Modal';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Textarea } from '../../../../components/ui/Textarea';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import { Alert } from '../../../../components/ui/Alert';
import styles from '../../components/InventoryPage.module.css';

export interface EntryLineToCorrect {
  productId: string;
  productName: string;
  unit: Unit;
  /** Lo registrado en el ingreso (unidades) */
  registered: number;
  /** Lo registrado más las correcciones anteriores (unidades) */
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
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (line) {
      setQuantity(String(toUnitQuantity(line.current, line.unit)));
      setNote('');
      setSubmitted(false);
    }
  }, [line]);

  if (!line) return null;

  const parsed = parseQuantity(quantity);
  const newUnits = parsed === null ? null : toUnits(parsed, line.unit);
  const delta = newUnits === null ? null : Math.round((newUnits - line.current) * 1000) / 1000;

  let error: string | undefined;
  if (parsed === null) error = 'Escribe la cantidad correcta';
  else if (parsed < 0) error = 'No puede ser negativa';
  else if (newUnits !== null && !isWholeUnits(newUnits)) error = `No da unidades enteras (${newUnits} u)`;
  else if (delta === 0) error = 'Es la misma cantidad que ya figura';

  const handleSubmit = async () => {
    setSubmitted(true);
    if (error || delta === null) return;

    try {
      const result = await createAdjustment.mutateAsync({
        entry_id: entryId,
        reason_type: 'error_registro',
        note: note.trim() || `Corrección de ${entryCode}`,
        items: [{ product_id: line.productId, quantity: Math.round(delta) }],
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
          label={`Cantidad correcta (${line.unit.plural.toLowerCase()})`}
          htmlFor="correct-quantity"
          error={submitted ? error : undefined}
          hint={
            !error && delta !== null
              ? `Se creará un ajuste de ${formatSignedQuantity(delta, line.unit)} en ${warehouseName}.`
              : undefined
          }
          required
        >
          <Input
            id="correct-quantity"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={quantity}
            disabled={createAdjustment.isPending}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </Field>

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