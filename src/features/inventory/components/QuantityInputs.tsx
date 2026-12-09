// src/features/inventory/components/QuantityInputs.tsx

import type { Presentation } from '../../../types';
import { allowsDecimals } from '../../../lib/quantity';
import { Input } from '../../../components/ui/Input';
import styles from './QuantityInputs.module.css';

interface QuantityInputsProps {
  /** Presentación del producto (con lo que trae); null mientras no se elija producto */
  unit: Pick<Presentation, 'name' | 'plural' | 'factor' | 'base' | 'is_base'> | null;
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

/* Cantidad en dos casillas: presentaciones (enteras) + sueltas.
   Las sueltas son unidades enteras, o kilos con hasta 2 decimales.
   Presentaciones de una sola unidad (unidad, botella, kg): una sola casilla. */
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
  const single = !unit || unit.factor === 1;
  const decimals = allowsDecimals(unit?.base);

  /* Solo dígitos: el teclado del celular muestra números */
  const digits = (text: string) => text.replace(/[^\d]/g, '');
  /* Kilos: dígitos y un separador decimal (punto o coma) */
  const decimal = (text: string) => {
    const clean = text.replace(/[^\d.,]/g, '').replace(',', '.');
    const [whole, ...rest] = clean.split('.');
    return rest.length > 0 ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
  };

  /* Nombre de la casilla de sueltas */
  const looseLabel = single
    ? unit && !unit.is_base
      ? unit.plural.toLowerCase()
      : decimals
        ? 'kg'
        : 'unidades'
    : decimals
      ? 'kg sueltos'
      : 'sueltas';

  return (
    <div className={styles.group}>
      {!single && (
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
          id={single ? id : undefined}
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          autoComplete="off"
          placeholder="0"
          value={loose}
          disabled={disabled || !unit}
          invalid={invalid}
          aria-label={`${looseLabel}${suffix}`}
          onChange={(event) =>
            onChange({ packs, loose: decimals ? decimal(event.target.value) : digits(event.target.value) })
          }
        />
        <span className={styles.label}>{looseLabel}</span>
      </div>
    </div>
  );
};