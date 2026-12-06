// src/features/inventory/components/itemLines.ts

import type { DocumentItemInput, InventoryProduct } from '../../../types';
import { formatQuantity, isWholeUnits, parseQuantity, toUnits } from '../../../lib/quantity';

/* Líneas de productos de un ingreso o ajuste mientras se editan.
   La cantidad se escribe en la presentación del producto (texto, para
   aceptar "1.5" o "1,5"); al guardar se envía en unidades. */

export type LineDirection = 'add' | 'remove';

export interface ItemLine {
  key: string;
  productId: string;
  /** Lo que escribió el usuario, en la presentación del producto */
  quantity: string;
  /** Solo en ajustes: sumar o restar */
  direction: LineDirection;
}

let lineSeq = 0;

export const newLine = (direction: LineDirection = 'add'): ItemLine => {
  lineSeq += 1;
  return { key: `line-${lineSeq}`, productId: '', quantity: '', direction };
};

/** Unidades de una línea (sin signo), o null si la cantidad no es un número */
export const lineUnits = (line: ItemLine, product: InventoryProduct | undefined): number | null => {
  if (!product) return null;
  const quantity = parseQuantity(line.quantity);
  return quantity === null ? null : toUnits(quantity, product.units);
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
    const isEmpty = !line.productId && line.quantity.trim() === '';
    if (isEmpty) return; // las líneas en blanco no cuentan

    const product = productsById.get(line.productId);
    if (!product) {
      errors[line.key] = 'Elige el producto';
      return;
    }

    const quantity = parseQuantity(line.quantity);
    if (quantity === null) {
      errors[line.key] = 'Escribe la cantidad';
      return;
    }
    if (quantity <= 0) {
      errors[line.key] = 'La cantidad debe ser mayor que cero';
      return;
    }

    const units = toUnits(quantity, product.units);
    if (!isWholeUnits(units)) {
      errors[line.key] = `No da unidades enteras (${units} u). Ej.: 0.5 docena = 6 u`;
      return;
    }

    if (line.direction === 'remove' && stock) {
      const available = stock.get(product.id) ?? 0;
      if (units > available) {
        errors[line.key] = `Solo hay ${formatQuantity(available, product.units)}`;
        return;
      }
    }

    items.push({
      product_id: product.id,
      quantity: Math.round(units) * (line.direction === 'remove' ? -1 : 1),
    });
  });

  const hasLineErrors = Object.keys(errors).length > 0;
  const formError = !hasLineErrors && items.length === 0 ? 'Agrega al menos un producto con su cantidad.' : null;

  return { errors, formError, items };
};