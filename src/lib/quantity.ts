// src/lib/quantity.ts

import type { Unit } from '../types';

/* El stock se guarda siempre en UNIDADES.
   En pantalla se escribe en dos casillas de números enteros:
   presentaciones + sueltas (5 cientos + 40 sueltas = 540 u),
   y se muestra igual: "5 cientos + 40 u · 540 u". */

type UnitLike = Pick<Unit, 'name' | 'plural' | 'factor'>;

const numberFormat = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 });

export const formatNumber = (value: number) => numberFormat.format(value);

/** 540 con ciento → { packs: 5, loose: 40 } */
export const splitUnits = (units: number, factor: number) => {
  if (factor <= 1) return { packs: 0, loose: units };
  const packs = Math.floor(units / factor);
  return { packs, loose: units - packs * factor };
};

/** "1 ciento", "5 cientos" */
const formatPacks = (packs: number, unit: UnitLike) =>
  `${formatNumber(packs)} ${(packs === 1 ? unit.name : unit.plural).toLowerCase()}`;

/** Solo la parte mixta: "5 cientos + 40 u", "3 millares", "40 u" */
export const formatMixed = (units: number, unit?: UnitLike | null) => {
  if (!unit || unit.factor === 1 || units < 0) return `${formatNumber(units)} u`;

  const { packs, loose } = splitUnits(units, unit.factor);
  if (packs === 0) return `${formatNumber(loose)} u`;
  return loose > 0 ? `${formatPacks(packs, unit)} + ${formatNumber(loose)} u` : formatPacks(packs, unit);
};

/**
 * "5 cientos + 40 u · 540 u", "3 millares · 3,000 u", "40 u".
 * En productos por unidad (o sin presentación) solo "540 u".
 */
export const formatQuantity = (units: number, unit?: UnitLike | null) => {
  const mixed = formatMixed(units, unit);
  const total = `${formatNumber(units)} u`;
  return mixed === total ? total : `${mixed} · ${total}`;
};

/** Con signo, para ajustes: "+5 cientos + 40 u · 540 u" / "−5 u" */
export const formatSignedQuantity = (units: number, unit?: UnitLike | null) => {
  const sign = units > 0 ? '+' : units < 0 ? '−' : '';
  return `${sign}${formatQuantity(Math.abs(units), unit)}`;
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