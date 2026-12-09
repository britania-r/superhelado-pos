// src/lib/labels.ts

import type {
  AdjustmentReason,
  CategoryType,
  DispatchStatus,
  IncidentKind,
  ProductType,
  Role,
  TransferStatus,
  Unit,
} from '../types';
import { baseLabel, formatNumber } from './quantity';

/* Textos para mostrar en pantalla (los valores de la BD no cambian) */
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  vendedor: 'Vendedor',
  almacenero: 'Almacenero',
};

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  venta: 'Venta',
  almacen: 'Almacén',
  venta_almacen: 'Venta y almacén',
};

export const PRODUCT_TYPE_DESCRIPTIONS: Record<ProductType, string> = {
  venta: 'Solo se vende en el punto de venta',
  almacen: 'Solo se controla en inventario; no se vende',
  venta_almacen: 'Se vende y también se controla en inventario',
};

/** ¿El producto se controla en inventario? */
export const isInventoryProduct = (type: ProductType) => type !== 'venta';

/** ¿El producto se vende en el punto de venta? */
export const isSaleProduct = (type: ProductType) => type !== 'almacen';

/* ─── Tipos de categoría (mismos nombres que los de producto) ─── */
export const CATEGORY_TYPE_DESCRIPTIONS: Record<CategoryType, string> = {
  venta: 'Para productos de venta. Aparece en el punto de venta.',
  almacen: 'Para productos de solo almacén: insumos, envases, limpieza…',
  venta_almacen: 'Sirve para cualquier producto. Es la única para los de venta y almacén.',
};

/** Tono e ícono del tipo de categoría (para Badge) */
export const CATEGORY_TYPE_BADGES: Record<
  CategoryType,
  { tone: 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'danger'; icon: string }
> = {
  venta: { tone: 'neutral', icon: 'bx-store-alt' },
  almacen: { tone: 'accent', icon: 'bx-package' },
  venta_almacen: { tone: 'brand', icon: 'bx-transfer-alt' },
};

/**
 * ¿Un producto de este tipo puede ir en una categoría de ese tipo?
 * Misma regla que la base (category_fits_product):
 * venta → venta o venta y almacén · almacén → almacén o venta y almacén ·
 * venta y almacén → solo venta y almacén.
 */
export const categoryFitsProduct = (productType: ProductType, categoryType: CategoryType) =>
  productType === 'venta_almacen'
    ? categoryType === 'venta_almacen'
    : categoryType === productType || categoryType === 'venta_almacen';

/** ¿La categoría aparece en el punto de venta? */
export const isSaleCategory = (type: CategoryType) => type !== 'almacen';

/**
 * "Caja · 24 u", "Balde · 20 kg", "Millar · 1,000 u".
 * Las de una sola unidad quedan con su nombre: "Unidad", "Botella", "Kg".
 * Sin lo que trae (caja aún sin definir): solo "Caja".
 */
export const describeUnit = (unit: Pick<Unit, 'name' | 'base' | 'factor'>) =>
  unit.factor === null || unit.factor === 1
    ? unit.name
    : `${unit.name} · ${formatNumber(unit.factor)} ${baseLabel(unit.base)}`;

/** Nombre del producto con su código adelante si tiene: "A1 · VASITO 4 oz" */
export const productLabel = (product: { name: string; code?: string | null } | null | undefined, fallback = 'Producto eliminado') =>
  product ? (product.code ? `${product.code} · ${product.name}` : product.name) : fallback;

/** Presentación del catálogo con lo que trae un producto */
export const presentationOf = (unit: Unit, factor: number | null | undefined): Unit & { factor: number } => ({
  ...unit,
  factor: Number(factor ?? unit.factor ?? 1),
});

export const ADJUSTMENT_REASON_LABELS: Record<AdjustmentReason, string> = {
  error_registro: 'Error de registro',
  merma: 'Merma o daño',
  conteo: 'Conteo físico',
  otro: 'Otro',
};

export const ADJUSTMENT_REASON_DESCRIPTIONS: Record<AdjustmentReason, string> = {
  error_registro: 'Se registró una cantidad equivocada',
  merma: 'Producto vencido, roto o perdido',
  conteo: 'El conteo en el almacén no coincide con el sistema',
  otro: 'Explica el motivo en la nota',
};

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, string> = {
  en_proceso: 'En proceso',
  enviado: 'Enviado',
  confirmado: 'Confirmado',
  anulado: 'Anulado',
};

/** Tono e ícono del estado (para Badge) */
export const TRANSFER_STATUS_BADGES: Record<
  TransferStatus,
  { tone: 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'danger'; icon: string }
> = {
  en_proceso: { tone: 'warning', icon: 'bx-time-five' },
  enviado: { tone: 'brand', icon: 'bx-send' },
  confirmado: { tone: 'success', icon: 'bx-check-circle' },
  anulado: { tone: 'neutral', icon: 'bx-x-circle' },
};

export const DISPATCH_STATUS_LABELS: Record<DispatchStatus, string> = {
  por_armar: 'Por armar',
  observada: 'Observada',
  despachada: 'Despachada',
  anulada: 'Anulada',
};

/** Tono e ícono del estado de una salida (para Badge) */
export const DISPATCH_STATUS_BADGES: Record<
  DispatchStatus,
  { tone: 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'danger'; icon: string }
> = {
  por_armar: { tone: 'warning', icon: 'bx-package' },
  observada: { tone: 'danger', icon: 'bx-error' },
  despachada: { tone: 'success', icon: 'bx-check-circle' },
  anulada: { tone: 'neutral', icon: 'bx-x-circle' },
};

export const INCIDENT_KIND_LABELS: Record<IncidentKind, string> = {
  observacion: 'Observación',
  faltante: 'Faltante',
};

/** "María Pérez López" → "MP" */
export const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const second = parts.length > 1 ? parts[1][0] : parts[0][1] ?? '';
  return (first + second).toUpperCase();
};