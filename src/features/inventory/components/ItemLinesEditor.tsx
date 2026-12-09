// src/features/inventory/components/ItemLinesEditor.tsx

import { useMemo } from 'react';
import type { InventoryProduct } from '../../../types';
import { PRODUCT_TYPE_LABELS, describeUnit } from '../../../lib/labels';
import { formatQuantity, round2 } from '../../../lib/quantity';
import { formatCurrency } from '../../../lib/formatters';
import { Input } from '../../../components/ui/Input';
import { cx } from '../../../lib/cx';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { SegmentedControl, type SegmentedOption } from '../../../components/ui/SegmentedControl';
import { getLineInfo, lineTotal, newLine, parsePrice, type ItemLine, type LineDirection } from './itemLines';
import { QuantityInputs } from './QuantityInputs';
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
  /** Stock por producto (unidades). Si se pasa, se muestra en cada línea. */
  stock?: Map<string, number>;
  /** Cómo se llama ese stock en la ayuda: "Stock actual" o "Disponible" */
  stockLabel?: string;
  /** Las líneas nuevas suman o restan (envíos: restan del origen) */
  newLineDirection?: LineDirection;
  /** Ingresos: cada línea lleva su precio por presentación (se llena con el del producto) */
  withPrice?: boolean;
  /** Error por línea (key → mensaje) */
  errors?: Record<string, string>;
  disabled?: boolean;
}

/* Lista de productos con su cantidad en dos casillas: presentaciones + sueltas.
   Debajo de cada línea se ve el total en unidades, el stock (si se pasa)
   y un aviso si las sueltas forman presentaciones completas. */
export const ItemLinesEditor = ({
  products,
  productsLoading = false,
  lines,
  onChange,
  withDirection = false,
  stock,
  stockLabel = 'Stock actual',
  newLineDirection = 'add',
  withPrice = false,
  errors = {},
  disabled = false,
}: ItemLinesEditorProps) => {
  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);

  const updateLine = (key: string, patch: Partial<ItemLine>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  const removeLine = (key: string) => {
    const rest = lines.filter((line) => line.key !== key);
    onChange(rest.length > 0 ? rest : [newLine(newLineDirection)]);
  };

  const addLine = () => onChange([...lines, newLine(newLineDirection)]);

  return (
    <div className={styles.editor}>
      <ul className={styles.list}>
        {lines.map((line, index) => {
          const product = productsById.get(line.productId);
          const info = getLineInfo(line, product);
          const units = info.error ? null : info.units;
          const current = product && stock ? stock.get(product.id) ?? 0 : null;
          const signedUnits = units === null ? null : line.direction === 'remove' ? -units : units;
          const remaining = current !== null && signedUnits !== null ? round2(current + signedUnits) : null;
          const error = errors[line.key];

          /* Cada producto una sola vez: se ocultan los ya elegidos en otras líneas */
          const takenIds = new Set(lines.filter((other) => other.key !== line.key).map((other) => other.productId));
          const options: SelectOption[] = products
            .filter((item) => !takenIds.has(item.id))
            .map((item) => ({
              value: item.id,
              label: item.name,
              // El código va en la descripción: así también se busca por código
              description: [item.code, describeUnit(item.units), PRODUCT_TYPE_LABELS[item.product_type]]
                .filter(Boolean)
                .join(' · '),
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
                  onChange={(productId) => {
                    // En ingresos, el precio se llena con el último precio de compra del producto
                    const chosen = productsById.get(productId);
                    const price = !withPrice
                      ? line.price
                      : chosen?.purchase_price != null
                        ? String(Number(chosen.purchase_price))
                        : '';
                    updateLine(line.key, { productId, price });
                  }}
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
                  <QuantityInputs
                    unit={product ? product.units : null}
                    packs={line.packs}
                    loose={line.loose}
                    disabled={disabled || !product}
                    invalid={!!error}
                    labelSuffix={`línea ${index + 1}`}
                    onChange={(value) => updateLine(line.key, value)}
                  />
                </div>

                {withPrice && (
                  <div className={styles.price}>
                    <Input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0.00"
                      icon="bx-money"
                      value={line.price}
                      disabled={disabled || !product}
                      invalid={!!error && parsePrice(line.price).invalid}
                      aria-label={`Precio por ${product ? product.units.name.toLowerCase() : 'presentación'}, línea ${index + 1}`}
                      onChange={(event) =>
                        updateLine(line.key, { price: event.target.value.replace(/[^\d.,]/g, '') })
                      }
                    />
                    <span className={styles.priceLabel}>
                      {product ? `por ${product.units.name.toLowerCase()}` : 'precio'}
                    </span>
                  </div>
                )}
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
                    {product && units !== null && units > 0 && (
                      <span>= {formatQuantity(units, product.units)}</span>
                    )}
                    {withPrice && product && units !== null && units > 0 && (() => {
                      const price = parsePrice(line.price);
                      if (price.invalid) return null;
                      return price.value === null ? (
                        <span className={styles.noPrice}>Sin precio</span>
                      ) : (
                        <span>Total {formatCurrency(lineTotal(price.value, units, product.units.factor))}</span>
                      );
                    })()}
                    {product && current !== null && (
                      <span>
                        {stockLabel}: {formatQuantity(current, product.units)}
                        {remaining !== null && signedUnits !== 0 && (
                          remaining >= 0
                            ? <> → queda {formatQuantity(remaining, product.units)}</>
                            : <> → no alcanza: faltan {formatQuantity(-remaining, product.units)}</>
                        )}
                      </span>
                    )}
                  </>
                )}
              </p>

              {!error && info.warning && (
                <p className={styles.warning} role="status">
                  <i className="bx bx-info-circle" aria-hidden="true" />
                  {info.warning}
                </p>
              )}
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