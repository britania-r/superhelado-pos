// src/features/inventory/components/itemLines.ts

import type { DocumentItemInput, InventoryProduct } from '../../../types';
import { formatQuantity, looseWarning, quantityRule, readQuantity } from '../../../lib/quantity';

/* Líneas de productos de un ingreso, ajuste, envío o salida mientras se editan.
   La cantidad se escribe en dos casillas: presentaciones (cajas, millares,
   baldes…) enteras + sueltas (unidades enteras o kilos con 2 decimales).
   En presentaciones de una sola unidad (unidad, botella, kg) solo hay una casilla.
   Al guardar se envía el total en la unidad base (unidades o kilos). */

export type LineDirection = 'add' | 'remove';

export interface ItemLine {
  key: string;
  productId: string;
  /** Presentaciones enteras (texto de la casilla) */
  packs: string;
  /** Sueltas: unidades o kilos (texto de la casilla) */
  loose: string;
  /** Solo en ajustes: sumar o restar */
  direction: LineDirection;
  /** Solo en ingresos: precio por presentación (texto de la casilla; vacío = sin precio) */
  price: string;
}

let lineSeq = 0;

export const newLine = (direction: LineDirection = 'add'): ItemLine => {
  lineSeq += 1;
  return { key: `line-${lineSeq}`, productId: '', packs: '', loose: '', direction, price: '' };
};

export interface LineInfo {
  /** Total en la unidad base (sin signo); null si aún no se puede calcular */
  units: number | null;
  /** Lo que impide guardar la línea */
  error?: string;
  /** Aviso que no impide guardar (sueltas que forman presentaciones) */
  warning?: string;
}

/** Lee las dos casillas de una línea y calcula el total en la unidad base */
export const getLineInfo = (line: ItemLine, product: InventoryProduct | undefined): LineInfo => {
  const hasInput = line.packs.trim() !== '' || line.loose.trim() !== '';

  if (!product) {
    return { units: null, error: hasInput ? 'Elige el producto' : undefined };
  }

  const read = readQuantity(line, product.units);

  if (read.invalid) {
    return { units: null, error: quantityRule(product.units) };
  }
  if (read.empty || read.total === null) {
    return { units: null, error: 'Escribe la cantidad' };
  }
  if (read.total <= 0) {
    return { units: 0, error: 'La cantidad debe ser mayor que cero' };
  }

  const ojo = looseWarning(read.loose, product.units);
  const warning = ojo ? `${ojo} En total se registrará ${formatQuantity(read.total, product.units)}.` : undefined;

  return { units: read.total, warning };
};

export interface LinesValidation {
  /** Error por línea (key → mensaje) */
  errors: Record<string, string>;
  /** Error general (sin líneas) */
  formError: string | null;
  /** Listo para enviar: cantidades en la unidad base, con signo en ajustes */
  items: DocumentItemInput[];
}

interface ValidateOptions {
  /** Stock actual por producto (unidad base), para avisar si se resta de más */
  stock?: Map<string, number>;
  /** Ingresos: cada línea lleva su precio por presentación */
  withPrice?: boolean;
}

/** Casilla de precio: hasta 4 decimales (punto o coma). value null = sin precio */
export const parsePrice = (text: string): { value: number | null; invalid: boolean } => {
  const clean = text.trim().replace(',', '.');
  if (clean === '') return { value: null, invalid: false };
  if (!/^\d+(\.\d{1,4})?$/.test(clean)) return { value: null, invalid: true };
  return { value: Number(clean), invalid: false };
};

/** Total de la línea: precio por presentación × presentaciones (cantidad ÷ lo que trae), a 2 decimales */
export const lineTotal = (price: number, units: number, factor: number) =>
  Math.round(((price * units) / factor) * 100) / 100;

export const validateLines = (
  lines: ItemLine[],
  productsById: Map<string, InventoryProduct>,
  { stock, withPrice = false }: ValidateOptions = {}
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

    const price = withPrice ? parsePrice(line.price) : { value: null, invalid: false };
    if (price.invalid) {
      errors[line.key] = 'El precio va con hasta 4 decimales (ej. 48.50)';
      return;
    }

    items.push({
      product_id: product.id,
      quantity: info.units * (line.direction === 'remove' ? -1 : 1),
      ...(withPrice ? { unit_price: price.value } : {}),
    });
  });

  const hasLineErrors = Object.keys(errors).length > 0;
  const formError = !hasLineErrors && items.length === 0 ? 'Agrega al menos un producto con su cantidad.' : null;

  return { errors, formError, items };
};