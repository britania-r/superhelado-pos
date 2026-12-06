// src/lib/quantity.ts

import type { Unit } from '../types';

/* El stock se guarda siempre en UNIDADES.
   En pantalla se escribe y se muestra en la presentación del producto:
   1.5 millares = 1500 u · 2.5 docenas = 30 u */

type UnitLike = Pick<Unit, 'name' | 'plural' | 'factor'>;

const numberFormat = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 });

export const formatNumber = (value: number) => numberFormat.format(value);

/** Evita restos de coma flotante (1.1 × 1000 = 1100.0000000000002) */
const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** Presentación → unidades: 1.5 millares → 1500 */
export const toUnits = (quantityInUnit: number, unit: Pick<Unit, 'factor'>) =>
  round3(quantityInUnit * unit.factor);

/** Unidades → presentación: 1500 → 1.5 (millares) */
export const toUnitQuantity = (units: number, unit: Pick<Unit, 'factor'>) => round3(units / unit.factor);

/** ¿Son unidades enteras? (0.5 docena = 6 u sí; 0.1 docena = 1.2 u no) */
export const isWholeUnits = (units: number) => Math.abs(units - Math.round(units)) < 1e-9;

/** "1.5 millares", "1 docena", "30 unidades" */
export const formatInUnit = (units: number, unit: UnitLike) => {
  const quantity = toUnitQuantity(units, unit);
  const label = Math.abs(quantity) === 1 ? unit.name : unit.plural;
  return `${formatNumber(quantity)} ${label.toLowerCase()}`;
};

/** "1.5 millares · 1,500 u"; en productos por unidad solo "1,500 u" */
export const formatQuantity = (units: number, unit?: UnitLike | null) => {
  if (!unit || unit.factor === 1) return `${formatNumber(units)} u`;
  return `${formatInUnit(units, unit)} · ${formatNumber(units)} u`;
};

/** Con signo, para ajustes: "+1.5 millares · 1,500 u" / "−100 u" */
export const formatSignedQuantity = (units: number, unit?: UnitLike | null) => {
  const sign = units > 0 ? '+' : units < 0 ? '−' : '';
  return `${sign}${formatQuantity(Math.abs(units), unit)}`;
};

/** Texto escrito → número. Acepta "1.5" y "1,5". null si está vacío o no es un número. */
export const parseQuantity = (text: string): number | null => {
  const clean = text.trim().replace(',', '.');
  if (clean === '') return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
};