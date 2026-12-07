// src/features/inventory/components/NoteModal.tsx

import { useEffect, useState, type ReactNode } from 'react';
import type { ButtonVariant } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { Field } from '../../../components/ui/Field';
import { Textarea } from '../../../components/ui/Textarea';
import { Button } from '../../../components/ui/Button';
import { FormActions } from '../../../components/ui/FormActions';
import styles from './InventoryPage.module.css';

interface NoteModalProps {
  isOpen: boolean;
  title: string;
  /** Segunda línea del título (código, almacén…) */
  description?: string;
  /** Texto que explica qué pasa al confirmar */
  intro?: ReactNode;
  label: string;
  hint?: string;
  /** Si se pasa, la nota es obligatoria y este es el mensaje cuando falta */
  requiredMessage?: string;
  confirmLabel: string;
  confirmIcon?: string;
  confirmVariant?: ButtonVariant;
  loading?: boolean;
  onSubmit: (note: string) => void;
  onClose: () => void;
}

/* Ventana con una sola nota: anular, reportar una observación, devolver una salida… */
export const NoteModal = ({
  isOpen,
  title,
  description,
  intro,
  label,
  hint,
  requiredMessage,
  confirmLabel,
  confirmIcon = 'bx-check',
  confirmVariant = 'primary',
  loading = false,
  onSubmit,
  onClose,
}: NoteModalProps) => {
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // Cada vez que se abre, empieza en blanco
  useEffect(() => {
    if (!isOpen) return;
    setNote('');
    setSubmitted(false);
  }, [isOpen]);

  const error = submitted && requiredMessage && note.trim() === '' ? requiredMessage : undefined;

  const handleSubmit = () => {
    setSubmitted(true);
    if (requiredMessage && note.trim() === '') return;
    onSubmit(note.trim());
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} description={description} size="sm" dismissible={!loading}>
      <div className={styles.stack}>
        {intro && <p className={styles.cardHint}>{intro}</p>}

        <Field label={label} htmlFor="note-modal-text" error={error} hint={hint} required={!!requiredMessage}>
          <Textarea
            id="note-modal-text"
            rows={3}
            value={note}
            disabled={loading}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>

        <FormActions>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Volver
          </Button>
          <Button variant={confirmVariant} icon={confirmIcon} onClick={handleSubmit} loading={loading}>
            {confirmLabel}
          </Button>
        </FormActions>
      </div>
    </Modal>
  );
};