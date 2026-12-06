// src/api/inventory.api.ts

import { supabase } from '../config/supabaseClient';
import type {
  AdjustmentReason,
  DocumentItemInput,
  InventoryProduct,
  StockAdjustment,
  StockAdjustmentDetail,
  StockEntry,
  StockEntryDetail,
  StockRow,
  StockTransfer,
  StockTransferDetail,
} from '../types';

/* Lectura: consultas normales (la base solo deja leer al admin).
   Escritura: SOLO por funciones de la base (create_stock_entry, create_stock_adjustment,
   create/update/send/confirm/cancel_stock_transfer), que validan todo y mueven el
   stock y el kardex en una sola operación. */

/** Cuántos documentos trae cada lista (los más recientes) */
const LIST_LIMIT = 300;

const ITEM_SELECT = 'id, product_id, unit_id, quantity_in_unit, quantity, products (name), units (id, name, plural, abbreviation, factor)';
const DOC_WAREHOUSE_SELECT = 'warehouses (name, city_id, cities (name))';

// ─── Productos de inventario ───
export const getInventoryProducts = async (): Promise<InventoryProduct[]> => {
  const { data, error } = await supabase
    .from('products')
    .select('id, name, product_type, image_url, unit_id, units (id, name, plural, abbreviation, factor)')
    .in('product_type', ['almacen', 'venta_almacen'])
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as InventoryProduct[];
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
    .select(`id, code, warehouse_id, entry_date, note, created_at, ${DOC_WAREHOUSE_SELECT}, profiles (full_name), stock_entry_items (count)`)
    .order('id', { ascending: false })
    .limit(LIST_LIMIT);

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as StockEntry[];
};

export const getEntry = async (id: number): Promise<StockEntryDetail | null> => {
  const { data, error } = await supabase
    .from('stock_entries')
    .select(`
      id, code, warehouse_id, entry_date, note, created_at, ${DOC_WAREHOUSE_SELECT}, profiles (full_name),
      stock_entry_items (${ITEM_SELECT}),
      stock_adjustments (id, code, note, created_at, stock_adjustment_items (product_id, quantity))
    `)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as unknown as StockEntryDetail | null;
};

export interface CreateEntryInput {
  warehouse_id: number;
  entry_date: string;
  note: string;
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
  return data as unknown as StockAdjustmentDetail | null;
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
  return data as unknown as StockTransferDetail | null;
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