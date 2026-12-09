// src/features/inventory/dispatches/components/ResolveIncidentModal.tsx

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import type { DispatchIncident, StockDispatchDetail } from '../../../../types';
import type { IncidentAdjustReason } from '../../../../api/inventory.api';
import { useResolveIncident } from '../../../../hooks/inventory.queries';
import { getErrorMessage } from '../../../../lib/errors';
import { formatQuantity, round2 } from '../../../../lib/quantity';
import { productLabel } from '../../../../lib/labels';
import { Modal } from '../../../../components/ui/Modal';
import { Field } from '../../../../components/ui/Field';
import { Textarea } from '../../../../components/ui/Textarea';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import { Alert } from '../../../../components/ui/Alert';
import { SegmentedControl, type SegmentedOption } from '../../../../components/ui/SegmentedControl';
import styles from '../../components/InventoryPage.module.css';

type Resolution = 'nota' | IncidentAdjustReason;

const RESOLUTION_OPTIONS: SegmentedOption<Resolution>[] = [
  { value: 'nota', label: 'Solo nota', icon: 'bx-message-detail' },
  { value: 'merma', label: 'Ajuste por merma', icon: 'bx-trash-alt' },
  { value: 'conteo', label: 'Ajuste por conteo', icon: 'bx-list-check' },
];

const RESOLUTION_HELP: Record<Resolution, string> = {
  nota: 'El stock queda como está. Úsalo si lo que faltó sí existe y se mandará después.',
  merma: 'Resta lo que faltó del almacén: se dañó, venció o se perdió.',
  conteo: 'Resta lo que faltó del almacén: el sistema tenía más de lo que había en realidad.',
};

interface ResolveIncidentModalProps {
  dispatch: StockDispatchDetail;
  incident: DispatchIncident | null;
  onClose: () => void;
}

/* El admin cierra una incidencia de faltante: con una nota, o además con un
   ajuste que resta del almacén lo que no salió (queda ligado a la incidencia). */
export const ResolveIncidentModal = ({ dispatch, incident, onClose }: ResolveIncidentModalProps) => {
  const resolveIncident = useResolveIncident();
  const [resolution, setResolution] = useState<Resolution>('nota');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!incident) return;
    setResolution('nota');
    setNote('');
    setSubmitted(false);
  }, [incident]);

  if (!incident) return null;

  const missingItems = dispatch.stock_dispatch_items.filter(
    (item) => item.quantity_dispatched !== null && item.quantity_dispatched < item.quantity
  );
  const warehouseName = dispatch.warehouse?.name ?? 'el almacén';
  const noteError = submitted && note.trim() === '' ? 'Escribe cómo se resolvió' : undefined;

  const handleSubmit = async () => {
    setSubmitted(true);
    if (note.trim() === '') return;

    try {
      const result = await resolveIncident.mutateAsync({
        incidentId: incident.id,
        input: { note: note.trim(), adjust_reason: resolution === 'nota' ? null : resolution },
      });
      toast.success(
        result.adjustment_code
          ? `Incidencia resuelta con el ajuste ${result.adjustment_code}.`
          : 'Incidencia resuelta.'
      );
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Modal
      isOpen={!!incident}
      onClose={onClose}
      title="Resolver incidencia"
      description={`${dispatch.code} · ${warehouseName}`}
      size="md"
      dismissible={!resolveIncident.isPending}
    >
      <div className={styles.stack}>
        <Alert tone="warning" title="Lo que reportó el almacén">
          “{incident.note}”
        </Alert>

        <div>
          <p className={styles.cardHint}>No salió:</p>
          <ul className={styles.plainList}>
            {missingItems.map((item) => (
              <li key={item.id}>
                <strong>{productLabel(item.products, 'Producto')}</strong>:{' '}
                {formatQuantity(round2(item.quantity - (item.quantity_dispatched ?? 0)), item.units)}
              </li>
            ))}
          </ul>
        </div>

        <Field label="¿Cómo se resuelve?" htmlFor="resolve-kind" hint={RESOLUTION_HELP[resolution]}>
          <SegmentedControl
            options={RESOLUTION_OPTIONS}
            value={resolution}
            onChange={setResolution}
            ariaLabel="Cómo se resuelve la incidencia"
            fullWidth
          />
        </Field>

        {resolution !== 'nota' && (
          <Alert tone="info">
            Se registrará un ajuste que resta de <strong>{warehouseName}</strong> lo que no salió.
          </Alert>
        )}

        <Field label="Nota" htmlFor="resolve-note" error={noteError} required>
          <Textarea
            id="resolve-note"
            rows={2}
            value={note}
            disabled={resolveIncident.isPending}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>

        <FormActions>
          <Button variant="secondary" onClick={onClose} disabled={resolveIncident.isPending}>
            Cancelar
          </Button>
          <Button icon="bx-check-circle" onClick={handleSubmit} loading={resolveIncident.isPending}>
            {resolution === 'nota' ? 'Resolver' : 'Ajustar y resolver'}
          </Button>
        </FormActions>
      </div>
    </Modal>
  );
};