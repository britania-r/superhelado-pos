// src/lib/quantity.ts

import type { Presentation, UnitBase } from '../types';

/* El stock se guarda siempre en la UNIDAD BASE del producto:
   unidades (enteras) o kilos (hasta 2 decimales).
   En pantalla se escribe en dos casillas: presentaciones + sueltas
   (5 cajas + 3 sueltas = 123 u · 2 baldes + 3.5 kg = 43.5 kg),
   y se muestra igual: "5 cajas + 3 u · 123 u".
   Las presentaciones de una sola unidad (unidad, botella, kg) usan una casilla. */

type PresentationLike = Pick<Presentation, 'name' | 'plural' | 'factor' | 'base' | 'is_base'>;

const numberFormat = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 });

export const formatNumber = (value: number) => numberFormat.format(value);

/** Redondeo a 2 decimales (evita 3.4999999 al restar kilos) */
export const round2 = (value: number) => Math.round(value * 100) / 100;

/** "u" o "kg": cómo se escribe la unidad base */
export const baseLabel = (base: UnitBase | undefined | null) => (base === 'kg' ? 'kg' : 'u');

/** ¿La cantidad admite decimales? Solo lo que se cuenta en kilos */
export const allowsDecimals = (base: UnitBase | undefined | null) => base === 'kg';

/** 123 u con caja x 24 → { packs: 5, loose: 3 } · 43.5 kg con balde x 20 → { packs: 2, loose: 3.5 } */
export const splitUnits = (total: number, factor: number) => {
  if (factor <= 1) return { packs: 0, loose: round2(total) };
  const packs = Math.floor(total / factor + 1e-9);
  return { packs, loose: Math.max(round2(total - packs * factor), 0) };
};

/** "1 caja", "5 cajas" */
const formatPacks = (packs: number, unit: PresentationLike) =>
  `${formatNumber(packs)} ${(packs === 1 ? unit.name : unit.plural).toLowerCase()}`;

/** Presentación de una sola unidad: "40 u", "3.5 kg", "5 botellas", "1 botella" */
const formatSingle = (total: number, unit: PresentationLike) =>
  unit.is_base
    ? `${formatNumber(total)} ${baseLabel(unit.base)}`
    : `${formatNumber(total)} ${(total === 1 ? unit.name : unit.plural).toLowerCase()}`;

/** Solo la parte mixta: "5 cajas + 3 u", "3 millares", "40 u", "2 baldes + 3.5 kg" */
export const formatMixed = (total: number, unit?: PresentationLike | null) => {
  if (!unit) return `${formatNumber(total)} u`;
  const label = baseLabel(unit.base);
  if (unit.factor === 1) return formatSingle(total, unit);
  if (total < 0) return `${formatNumber(total)} ${label}`;

  const { packs, loose } = splitUnits(total, unit.factor);
  if (packs === 0) return `${formatNumber(loose)} ${label}`;
  return loose > 0 ? `${formatPacks(packs, unit)} + ${formatNumber(loose)} ${label}` : formatPacks(packs, unit);
};

/**
 * "5 cajas + 3 u · 123 u", "3 millares · 3,000 u", "2 baldes + 3.5 kg · 43.5 kg".
 * Presentaciones de una sola unidad: "540 u", "3.5 kg", "5 botellas".
 */
export const formatQuantity = (total: number, unit?: PresentationLike | null) => {
  if (unit && unit.factor === 1) return formatSingle(total, unit);
  const mixed = formatMixed(total, unit);
  const whole = `${formatNumber(total)} ${baseLabel(unit?.base)}`;
  return mixed === whole ? whole : `${mixed} · ${whole}`;
};

/** Con signo, para ajustes: "+5 cajas + 3 u · 123 u" / "−5 u" */
export const formatSignedQuantity = (total: number, unit?: PresentationLike | null) => {
  const sign = total > 0 ? '+' : total < 0 ? '−' : '';
  return `${sign}${formatQuantity(Math.abs(total), unit)}`;
};

/**
 * Casilla de número entero.
 * value: null si está vacía · invalid: true si tiene algo que no es un entero ≥ 0.
 */
export const parseWhole = (text: string): { value: number | null; invalid: boolean } => {
  const clean = text.trim();
  if (clean === '') return { value: null, invalid: false };
  if (!/^\d+$/.test(clean)) return { value: null, invalid: true };
  return { value: Number(clean), invalid: false };
};

/** Casilla con hasta 2 decimales (acepta punto o coma): "2.5", "0,75" */
export const parseDecimal = (text: string): { value: number | null; invalid: boolean } => {
  const clean = text.trim().replace(',', '.');
  if (clean === '') return { value: null, invalid: false };
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return { value: null, invalid: true };
  return { value: Number(clean), invalid: false };
};

/* ─── Las dos casillas (presentaciones + sueltas) ─── */

export interface QuantityText {
  packs: string;
  loose: string;
}

export interface QuantityRead {
  /** Total en la unidad base; null si está vacía o no se puede leer */
  total: number | null;
  /** Lo escrito en sueltas (para avisar si forman presentaciones) */
  loose: number | null;
  empty: boolean;
  invalid: boolean;
}

/** Lee las casillas según la presentación: presentaciones enteras; sueltas enteras o con 2 decimales en kilos */
export const readQuantity = (text: QuantityText, unit?: PresentationLike | null): QuantityRead => {
  const factor = unit?.factor ?? 1;
  const packs = factor === 1 ? { value: null, invalid: false } : parseWhole(text.packs);
  const loose = allowsDecimals(unit?.base) ? parseDecimal(text.loose) : parseWhole(text.loose);
  const invalid = packs.invalid || loose.invalid;
  const empty = packs.value === null && loose.value === null;
  const total = invalid || empty ? null : round2((packs.value ?? 0) * factor + (loose.value ?? 0));
  return { total, loose: loose.value, empty, invalid };
};

/** Casillas llenas con una cantidad: 123 u en caja x 24 → { packs: '5', loose: '3' } */
export const toQuantityText = (total: number, unit?: PresentationLike | null): QuantityText => {
  const factor = unit?.factor ?? 1;
  if (factor === 1) return { packs: '', loose: String(round2(total)) };
  const { packs, loose } = splitUnits(total, factor);
  if (packs === 0 && loose === 0) return { packs: '', loose: '0' };
  return { packs: packs > 0 ? String(packs) : '', loose: loose > 0 ? String(loose) : '' };
};

/** Qué se puede escribir en las casillas, para el mensaje de error */
export const quantityRule = (unit?: PresentationLike | null) => {
  if (!allowsDecimals(unit?.base)) return 'Usa solo números enteros, sin decimales ni signos';
  return unit && unit.factor !== 1
    ? `${unit.plural} en números enteros; kilos con hasta 2 decimales (ej. 3.5)`
    : 'Usa números con hasta 2 decimales (ej. 2.5)';
};

/** Aviso si las sueltas alcanzan para una presentación: "Ojo: 30 u forman 1 caja + 6 u." */
export const looseWarning = (loose: number | null, unit?: PresentationLike | null) => {
  if (!unit || unit.factor === 1 || loose === null || loose < unit.factor) return undefined;
  const what = unit.base === 'kg' ? 'kg sueltos' : 'sueltas';
  return `Ojo: ${formatNumber(loose)} ${what} forman ${formatMixed(loose, unit)}.`;
};