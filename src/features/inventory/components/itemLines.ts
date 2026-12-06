// src/features/inventory/components/itemLines.ts

import type { DocumentItemInput, InventoryProduct } from '../../../types';
import { formatMixed, formatQuantity, parseWhole } from '../../../lib/quantity';

/* Líneas de productos de un ingreso o ajuste mientras se editan.
   La cantidad se escribe en dos casillas de números enteros:
   presentaciones (cientos, millares…) + sueltas (unidades).
   En productos por unidad solo se usa la casilla de sueltas.
   Al guardar se envía el total en unidades. */

export type LineDirection = 'add' | 'remove';

export interface ItemLine {
  key: string;
  productId: string;
  /** Presentaciones enteras (texto de la casilla) */
  packs: string;
  /** Unidades sueltas (texto de la casilla) */
  loose: string;
  /** Solo en ajustes: sumar o restar */
  direction: LineDirection;
}

let lineSeq = 0;

export const newLine = (direction: LineDirection = 'add'): ItemLine => {
  lineSeq += 1;
  return { key: `line-${lineSeq}`, productId: '', packs: '', loose: '', direction };
};

export interface LineInfo {
  /** Total en unidades (sin signo); null si aún no se puede calcular */
  units: number | null;
  /** Lo que impide guardar la línea */
  error?: string;
  /** Aviso que no impide guardar (sueltas que forman presentaciones) */
  warning?: string;
}

/** Lee las dos casillas de una línea y calcula el total en unidades */
export const getLineInfo = (line: ItemLine, product: InventoryProduct | undefined): LineInfo => {
  const hasInput = line.packs.trim() !== '' || line.loose.trim() !== '';

  if (!product) {
    return { units: null, error: hasInput ? 'Elige el producto' : undefined };
  }

  const factor = product.units.factor;
  const packs = factor === 1 ? { value: null, invalid: false } : parseWhole(line.packs);
  const loose = parseWhole(line.loose);

  if (packs.invalid || loose.invalid) {
    return { units: null, error: 'Usa solo números enteros, sin decimales ni signos' };
  }
  if (packs.value === null && loose.value === null) {
    return { units: null, error: 'Escribe la cantidad' };
  }

  const units = (packs.value ?? 0) * factor + (loose.value ?? 0);
  if (units <= 0) {
    return { units: 0, error: 'La cantidad debe ser mayor que cero' };
  }

  let warning: string | undefined;
  if (factor > 1 && loose.value !== null && loose.value >= factor) {
    warning =
      `Ojo: ${loose.value} sueltas forman ${formatMixed(loose.value, product.units)}. ` +
      `En total se registrará ${formatQuantity(units, product.units)}.`;
  }

  return { units, warning };
};

export interface LinesValidation {
  /** Error por línea (key → mensaje) */
  errors: Record<string, string>;
  /** Error general (sin líneas) */
  formError: string | null;
  /** Listo para enviar: cantidades en unidades, con signo en ajustes */
  items: DocumentItemInput[];
}

interface ValidateOptions {
  /** Stock actual por producto (unidades), para avisar si se resta de más */
  stock?: Map<string, number>;
}

export const validateLines = (
  lines: ItemLine[],
  productsById: Map<string, InventoryProduct>,
  { stock }: ValidateOptions = {}
): LinesValidation => {
  const errors: Record<string, string> = {};
  const items: DocumentItemInput[] = [];

  lines.forEach((line) => {
    const isEmpty = !line.productId && line.packs.trim() === '' && line.loose.trim() === '';
    if (isEmpty) return; // las líneas en blanco no cuentan

    const product = productsById.get(line.productId);
    const info = getLineInfo(line, product);

    if (info.error || info.units === null || !product) {
      errors[line.key] = info.error ?? 'Elige el producto';
      return;
    }

    if (line.direction === 'remove' && stock) {
      const available = stock.get(product.id) ?? 0;
      if (info.units > available) {
        errors[line.key] = `Solo hay ${formatQuantity(available, product.units)}`;
        return;
      }
    }

    items.push({
      product_id: product.id,
      quantity: info.units * (line.direction === 'remove' ? -1 : 1),
    });
  });

  const hasLineErrors = Object.keys(errors).length > 0;
  const formError = !hasLineErrors && items.length === 0 ? 'Agrega al menos un producto con su cantidad.' : null;

  return { errors, formError, items };
};