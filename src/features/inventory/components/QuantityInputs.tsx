// src/features/inventory/components/QuantityInputs.tsx

import type { Unit } from '../../../types';
import { Input } from '../../../components/ui/Input';
import styles from './QuantityInputs.module.css';

interface QuantityInputsProps {
  /** Presentación del producto; null mientras no se elija producto */
  unit: Pick<Unit, 'plural' | 'factor'> | null;
  packs: string;
  loose: string;
  onChange: (value: { packs: string; loose: string }) => void;
  disabled?: boolean;
  invalid?: boolean;
  /** Para lectores de pantalla, ej. "línea 2" */
  labelSuffix?: string;
  /** id de la primera casilla (para enlazarla con un <Field>) */
  id?: string;
}

/* Cantidad en dos casillas de números enteros: presentaciones + sueltas.
   Productos por unidad (factor 1): una sola casilla. */
export const QuantityInputs = ({
  unit,
  packs,
  loose,
  onChange,
  disabled = false,
  invalid = false,
  labelSuffix = '',
  id,
}: QuantityInputsProps) => {
  const suffix = labelSuffix ? ` (${labelSuffix})` : '';
  const onlyUnits = !unit || unit.factor === 1;

  /* Solo dígitos: el teclado del celular muestra números y no se aceptan decimales */
  const digits = (text: string) => text.replace(/[^\d]/g, '');

  return (
    <div className={styles.group}>
      {!onlyUnits && (
        <>
          <div className={styles.box}>
            <Input
              id={id}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={packs}
              disabled={disabled}
              invalid={invalid}
              aria-label={`${unit.plural}${suffix}`}
              onChange={(event) => onChange({ packs: digits(event.target.value), loose })}
            />
            <span className={styles.label}>{unit.plural.toLowerCase()}</span>
          </div>
          <span className={styles.plus} aria-hidden="true">+</span>
        </>
      )}

      <div className={styles.box}>
        <Input
          id={onlyUnits ? id : undefined}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={loose}
          disabled={disabled || !unit}
          invalid={invalid}
          aria-label={`${onlyUnits ? 'Unidades' : 'Sueltas'}${suffix}`}
          onChange={(event) => onChange({ packs, loose: digits(event.target.value) })}
        />
        <span className={styles.label}>{onlyUnits ? 'unidades' : 'sueltas'}</span>
      </div>
    </div>
  );
};