// src/features/inventory/components/ItemLinesEditor.tsx

import { useMemo } from 'react';
import type { InventoryProduct } from '../../../types';
import { PRODUCT_TYPE_LABELS, describeUnit } from '../../../lib/labels';
import { formatQuantity } from '../../../lib/quantity';
import { cx } from '../../../lib/cx';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { SegmentedControl, type SegmentedOption } from '../../../components/ui/SegmentedControl';
import { lineUnits, newLine, type ItemLine, type LineDirection } from './itemLines';
import styles from './ItemLinesEditor.module.css';

const DIRECTION_OPTIONS: SegmentedOption<LineDirection>[] = [
  { value: 'add', label: 'Sumar', icon: 'bx-plus' },
  { value: 'remove', label: 'Restar', icon: 'bx-minus' },
];

interface ItemLinesEditorProps {
  products: InventoryProduct[];
  productsLoading?: boolean;
  lines: ItemLine[];
  onChange: (lines: ItemLine[]) => void;
  /** Ajustes: cada línea suma o resta */
  withDirection?: boolean;
  /** Stock actual por producto (unidades). Si se pasa, se muestra en cada línea. */
  stock?: Map<string, number>;
  /** Error por línea (key → mensaje) */
  errors?: Record<string, string>;
  disabled?: boolean;
}

/* Lista de productos con su cantidad, escrita en la presentación del producto.
   Debajo de cada línea se ve la conversión a unidades y, si hay, el stock. */
export const ItemLinesEditor = ({
  products,
  productsLoading = false,
  lines,
  onChange,
  withDirection = false,
  stock,
  errors = {},
  disabled = false,
}: ItemLinesEditorProps) => {
  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);

  const updateLine = (key: string, patch: Partial<ItemLine>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  const removeLine = (key: string) => {
    const rest = lines.filter((line) => line.key !== key);
    onChange(rest.length > 0 ? rest : [newLine()]);
  };

  const addLine = () => onChange([...lines, newLine()]);

  return (
    <div className={styles.editor}>
      <ul className={styles.list}>
        {lines.map((line, index) => {
          const product = productsById.get(line.productId);
          const units = lineUnits(line, product);
          const current = product && stock ? stock.get(product.id) ?? 0 : null;
          const signedUnits = units === null ? null : line.direction === 'remove' ? -units : units;
          const error = errors[line.key];

          /* Cada producto una sola vez: se ocultan los ya elegidos en otras líneas */
          const takenIds = new Set(lines.filter((other) => other.key !== line.key).map((other) => other.productId));
          const options: SelectOption[] = products
            .filter((item) => !takenIds.has(item.id))
            .map((item) => ({
              value: item.id,
              label: item.name,
              description: `${describeUnit(item.units)} · ${PRODUCT_TYPE_LABELS[item.product_type]}`,
              icon: 'bx-package',
            }));

          return (
            <li key={line.key} className={cx(styles.line, error && styles.lineInvalid)}>
              <span className={styles.number} aria-hidden="true">{index + 1}</span>

              <div className={styles.fields}>
                <SearchableSelect
                  value={line.productId}
                  options={options}
                  loading={productsLoading}
                  disabled={disabled}
                  label={`Producto de la línea ${index + 1}`}
                  placeholder="Elige un producto"
                  searchPlaceholder="Buscar producto…"
                  emptyMessage="No hay productos de inventario con ese nombre"
                  className={styles.product}
                  onChange={(productId) => updateLine(line.key, { productId })}
                />

                {withDirection && (
                  <SegmentedControl
                    options={DIRECTION_OPTIONS}
                    value={line.direction}
                    onChange={(direction) => updateLine(line.key, { direction })}
                    ariaLabel={`Sumar o restar en la línea ${index + 1}`}
                    className={styles.direction}
                  />
                )}

                <div className={styles.quantity}>
                  <Input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    value={line.quantity}
                    disabled={disabled || !product}
                    invalid={!!error}
                    aria-label={`Cantidad de la línea ${index + 1}`}
                    onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                  />
                  <span className={styles.unit}>{product ? product.units.plural.toLowerCase() : '—'}</span>
                </div>
              </div>

              <IconButton
                icon="bx-trash"
                label={`Quitar la línea ${index + 1}`}
                tooltip="Quitar"
                variant="ghost"
                size="sm"
                disabled={disabled}
                className={styles.remove}
                onClick={() => removeLine(line.key)}
              />

              <p className={cx(styles.helper, error && styles.helperError)} role={error ? 'alert' : undefined}>
                {error ? (
                  <>
                    <i className="bx bx-error-circle" aria-hidden="true" />
                    {error}
                  </>
                ) : (
                  <>
                    {product && units !== null && units > 0 && product.units.factor > 1 && (
                      <span>= {formatQuantity(units)}</span>
                    )}
                    {product && current !== null && (
                      <span>
                        Stock actual: {formatQuantity(current, product.units)}
                        {signedUnits !== null && signedUnits !== 0 && (
                          <> → queda {formatQuantity(current + signedUnits, product.units)}</>
                        )}
                      </span>
                    )}
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>

      <Button variant="secondary" size="sm" icon="bx-plus" onClick={addLine} disabled={disabled}>
        Agregar producto
      </Button>
    </div>
  );
};