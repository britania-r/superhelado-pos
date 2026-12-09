// src/api/inventory.api.ts

import { supabase } from '../config/supabaseClient';
import { withCost } from './products.api';
import type {
  AdjustmentReason,
  DocumentItemInput,
  InventoryProduct,
  StockAdjustment,
  StockAdjustmentDetail,
  StockDispatch,
  StockDispatchDetail,
  StockEntry,
  StockEntryDetail,
  StockRow,
  StockTransfer,
  StockTransferDetail,
} from '../types';

/* Lectura: consultas normales. La base solo deja leer al admin; el almacenero
   solo ve las salidas de su almacén y el stock de su almacén (inv_stock).
   Escritura: SOLO por funciones de la base (create_stock_entry, create_stock_adjustment,
   *_stock_transfer, *_stock_dispatch, resolve_dispatch_incident), que validan todo
   y mueven el stock y el kardex en una sola operación. */

/** Cuántos documentos trae cada lista (los más recientes) */
const LIST_LIMIT = 300;

const UNIT_SELECT = 'units (id, name, plural, abbreviation, factor, base, is_base)';
const ITEM_SELECT = `id, product_id, unit_id, quantity_in_unit, quantity, unit_factor, products (name, code), ${UNIT_SELECT}`;

/* La presentación del catálogo no sabe cuánto trae una caja o un balde: eso
   lo define cada producto (y cada línea guarda lo que traía ese día).
   Aquí se arma la presentación completa, así el resto de la app solo usa
   units.factor sin preguntarse de dónde viene. */
type WithUnit = { unit_factor: number | null; units: { factor: number | null } | null };

const withFactor = <T extends WithUnit>(row: T): T =>
  ({
    ...row,
    units: row.units ? { ...row.units, factor: Number(row.unit_factor ?? row.units.factor ?? 1) } : null,
  }) as T;
const DOC_WAREHOUSE_SELECT = 'warehouses (name, city_id, cities (name))';

// ─── Productos de inventario ───
export const getInventoryProducts = async (): Promise<InventoryProduct[]> => {
  const { data, error } = await supabase
    .from('products')
    .select(`id, name, code, product_type, image_url, unit_id, unit_factor, product_costs (purchase_price, price_date), ${UNIT_SELECT}`)
    .in('product_type', ['almacen', 'venta_almacen'])
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  // El precio de compra solo le llega al admin (product_costs)
  return ((data ?? []) as unknown as InventoryProduct[]).map((row) => withFactor(withCost(row)));
};

// ─── Stock ───
/** null = todos los almacenes */
export const getStock = async (warehouseId: number | null): Promise<StockRow[]> => {
  const { data, error } = await supabase.rpc('inv_stock', { p_warehouse_id: warehouseId });
  if (error) throw new Error(error.message);
  return (data ?? []) as StockRow[];
};

// ─── Ingresos ───
export const getEntries = async (): Promise<StockEntry[]> => {
  const { data, error } = await supabase
    .from('stock_entries')
    .select(
      `id, code, warehouse_id, entry_date, note, created_at, total_amount, unpriced_items, ${DOC_WAREHOUSE_SELECT}, profiles (full_name), stock_entry_items (count)`
    )
    .order('id', { ascending: false })
    .limit(LIST_LIMIT);

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as StockEntry[];
};

export const getEntry = async (id: number): Promise<StockEntryDetail | null> => {
  const { data, error } = await supabase
    .from('stock_entries')
    .select(`
      id, code, warehouse_id, entry_date, note, created_at, total_amount, unpriced_items,
      ${DOC_WAREHOUSE_SELECT}, profiles (full_name),
      stock_entry_items (${ITEM_SELECT}, unit_price, line_total),
      stock_adjustments (id, code, note, created_at, stock_adjustment_items (product_id, quantity))
    `)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const entry = data as unknown as StockEntryDetail | null;
  return entry && { ...entry, stock_entry_items: entry.stock_entry_items.map(withFactor) };
};

export interface CreateEntryInput {
  warehouse_id: number;
  entry_date: string;
  note: string;
  /** Cantidad en la unidad base y precio por presentación (null = sin precio) */
  items: DocumentItemInput[];
}

export const createEntry = async (input: CreateEntryInput): Promise<{ id: number; code: string }> => {
  const { data, error } = await supabase.rpc('create_stock_entry', { p_data: input });
  if (error) throw new Error(error.message);
  return data as { id: number; code: string };
};

// ─── Ajustes ───
export const getAdjustments = async (): Promise<StockAdjustment[]> => {
  const { data, error } = await supabase
    .from('stock_adjustments')
    .select(`id, code, warehouse_id, reason_type, note, entry_id, created_at, ${DOC_WAREHOUSE_SELECT}, profiles (full_name), stock_entries (code), stock_adjustment_items (count)`)
    .order('id', { ascending: false })
    .limit(LIST_LIMIT);

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as StockAdjustment[];
};

export const getAdjustment = async (id: number): Promise<StockAdjustmentDetail | null> => {
  const { data, error } = await supabase
    .from('stock_adjustments')
    .select(`
      id, code, warehouse_id, reason_type, note, entry_id, created_at, ${DOC_WAREHOUSE_SELECT}, profiles (full_name),
      stock_entries (code),
      stock_adjustment_items (${ITEM_SELECT})
    `)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const adjustment = data as unknown as StockAdjustmentDetail | null;
  return adjustment && { ...adjustment, stock_adjustment_items: adjustment.stock_adjustment_items.map(withFactor) };
};

export interface CreateAdjustmentInput {
  /** Se ignora si es la corrección de un ingreso (se usa el almacén del ingreso) */
  warehouse_id?: number;
  reason_type: AdjustmentReason;
  note: string;
  /** Corrección de un ingreso */
  entry_id?: number;
  items: DocumentItemInput[];
}

export const createAdjustment = async (input: CreateAdjustmentInput): Promise<{ id: number; code: string }> => {
  const { data, error } = await supabase.rpc('create_stock_adjustment', { p_data: input });
  if (error) throw new Error(error.message);
  return data as { id: number; code: string };
};

// ─── Envíos ───
/* El envío tiene dos almacenes y varias personas: cada relación se pide por el
   nombre de su llave (definido en la migración de la fase 3). */
const TRANSFER_SELECT = `
  id, code, status, origin_warehouse_id, destination_warehouse_id, note, receive_note, cancel_reason,
  created_at, updated_at, sent_at, confirmed_at, cancelled_at,
  origin:warehouses!stock_transfers_origin_fkey (name, city_id, cities (name)),
  destination:warehouses!stock_transfers_destination_fkey (name, city_id, cities (name)),
  created:profiles!stock_transfers_created_by_fkey (full_name),
  sent:profiles!stock_transfers_sent_by_fkey (full_name),
  confirmed:profiles!stock_transfers_confirmed_by_fkey (full_name),
  cancelled:profiles!stock_transfers_cancelled_by_fkey (full_name)
`;

export const getTransfers = async (): Promise<StockTransfer[]> => {
  const { data, error } = await supabase
    .from('stock_transfers')
    .select(`${TRANSFER_SELECT}, stock_transfer_items (count)`)
    .order('id', { ascending: false })
    .limit(LIST_LIMIT);

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as StockTransfer[];
};

export const getTransfer = async (id: number): Promise<StockTransferDetail | null> => {
  const { data, error } = await supabase
    .from('stock_transfers')
    .select(`${TRANSFER_SELECT}, stock_transfer_items (${ITEM_SELECT}, quantity_received)`)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const transfer = data as unknown as StockTransferDetail | null;
  return transfer && { ...transfer, stock_transfer_items: transfer.stock_transfer_items.map(withFactor) };
};

export interface TransferInput {
  origin_warehouse_id: number;
  destination_warehouse_id: number;
  note: string;
  /** Cantidades en unidades (positivas) */
  items: DocumentItemInput[];
}

type DocResult = { id: number; code: string };

export const createTransfer = async (input: TransferInput): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('create_stock_transfer', { p_data: input });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

export const updateTransfer = async (id: number, input: TransferInput): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('update_stock_transfer', { p_transfer_id: id, p_data: input });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

export const sendTransfer = async (id: number): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('send_stock_transfer', { p_transfer_id: id });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

export interface ConfirmTransferInput {
  note: string;
  /** Recibido por producto (unidades) */
  items: { product_id: string; quantity_received: number }[];
}

export const confirmTransfer = async (id: number, input: ConfirmTransferInput): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('confirm_stock_transfer', { p_transfer_id: id, p_data: input });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

export const cancelTransfer = async (id: number, reason: string): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('cancel_stock_transfer', { p_transfer_id: id, p_reason: reason });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

// ─── Salidas a tiendas ───
/* Cada relación se pide por el nombre de su llave (migración de la fase 4).
   El almacenero no puede leer perfiles ajenos ni ajustes: esos datos le llegan null. */
const DISPATCH_SELECT = `
  id, code, status, warehouse_id, store_id, note, dispatch_note, cancel_reason,
  created_at, updated_at, dispatched_at, cancelled_at,
  warehouse:warehouses!stock_dispatches_warehouse_fkey (name, city_id, cities (name)),
  store:stores!stock_dispatches_store_fkey (name, city_id),
  created:profiles!stock_dispatches_created_by_fkey (full_name),
  dispatched:profiles!stock_dispatches_dispatched_by_fkey (full_name),
  cancelled:profiles!stock_dispatches_cancelled_by_fkey (full_name)
`;

const INCIDENT_SELECT = `
  id, dispatch_id, kind, note, status, reported_at, resolution_note, resolved_at, adjustment_id,
  reported:profiles!stock_dispatch_incidents_reported_by_fkey (full_name),
  resolved:profiles!stock_dispatch_incidents_resolved_by_fkey (full_name),
  adjustment:stock_adjustments!stock_dispatch_incidents_adjustment_fkey (id, code)
`;

export const getDispatches = async (): Promise<StockDispatch[]> => {
  const { data, error } = await supabase
    .from('stock_dispatches')
    .select(`${DISPATCH_SELECT}, stock_dispatch_items (count), stock_dispatch_incidents (kind, status)`)
    .order('id', { ascending: false })
    .limit(LIST_LIMIT);

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as StockDispatch[];
};

export const getDispatch = async (id: number): Promise<StockDispatchDetail | null> => {
  const { data, error } = await supabase
    .from('stock_dispatches')
    .select(
      `${DISPATCH_SELECT}, stock_dispatch_items (${ITEM_SELECT}, quantity_dispatched), stock_dispatch_incidents (${INCIDENT_SELECT})`
    )
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const dispatch = data as unknown as StockDispatchDetail | null;
  return dispatch && { ...dispatch, stock_dispatch_items: dispatch.stock_dispatch_items.map(withFactor) };
};

export interface DispatchInput {
  warehouse_id: number;
  store_id: string;
  note: string;
  /** Cantidades pedidas en unidades (positivas) */
  items: DocumentItemInput[];
  /** Solo al editar una salida observada: qué se cambió (resuelve la observación) */
  resolution_note?: string;
}

export const createDispatch = async (input: DispatchInput): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('create_stock_dispatch', { p_data: input });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

export const updateDispatch = async (id: number, input: DispatchInput): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('update_stock_dispatch', { p_dispatch_id: id, p_data: input });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

/** Observada → por armar, sin cambios (admin) */
export const reopenDispatch = async (id: number, note: string): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('reopen_stock_dispatch', { p_dispatch_id: id, p_note: note });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

export const cancelDispatch = async (id: number, reason: string): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('cancel_stock_dispatch', { p_dispatch_id: id, p_reason: reason });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

/** Por armar → observada, sin despachar (almacenero) */
export const observeDispatch = async (id: number, note: string): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('observe_stock_dispatch', { p_dispatch_id: id, p_note: note });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

export interface DispatchGoodsInput {
  note: string;
  /** Despachado por producto (unidades) */
  items: { product_id: string; quantity_dispatched: number }[];
}

/** Por armar → despachada: sale del almacén (almacenero) */
export const dispatchGoods = async (id: number, input: DispatchGoodsInput): Promise<DocResult> => {
  const { data, error } = await supabase.rpc('dispatch_stock_dispatch', { p_dispatch_id: id, p_data: input });
  if (error) throw new Error(error.message);
  return data as DocResult;
};

export type IncidentAdjustReason = 'merma' | 'conteo';

export interface ResolveIncidentInput {
  note: string;
  /** null = solo nota; merma/conteo = además resta lo que faltó con un ajuste */
  adjust_reason: IncidentAdjustReason | null;
}

export const resolveIncident = async (
  incidentId: number,
  input: ResolveIncidentInput
): Promise<DocResult & { adjustment_code: string | null }> => {
  const { data, error } = await supabase.rpc('resolve_dispatch_incident', { p_incident_id: incidentId, p_data: input });
  if (error) throw new Error(error.message);
  return data as DocResult & { adjustment_code: string | null };
};