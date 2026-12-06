// src/api/warehouses.api.ts

import { supabase } from '../config/supabaseClient';
import type { Warehouse } from '../types';

export interface WarehouseInput {
  name: string;
  city_id: number;
  address: string;
  is_active: boolean;
}

const WAREHOUSE_SELECT = 'id, name, city_id, address, is_active, created_at, cities (name)';

/* La base exige el nombre sin espacios sobrantes; la dirección vacía queda en null */
const clean = (input: WarehouseInput) => ({
  name: input.name.trim(),
  city_id: input.city_id,
  address: input.address.trim() || null,
  is_active: input.is_active,
});

const friendly = (message: string) =>
  message.includes('duplicate key') ? 'Ya existe un almacén con ese nombre.' : message;

/* El admin recibe todos; un almacenero, solo el suyo (lo filtra la base) */
export const getWarehouses = async (): Promise<Warehouse[]> => {
  const { data, error } = await supabase
    .from('warehouses')
    .select(WAREHOUSE_SELECT)
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Warehouse[];
};

export const createWarehouse = async (input: WarehouseInput): Promise<Warehouse> => {
  const { data, error } = await supabase
    .from('warehouses')
    .insert(clean(input))
    .select(WAREHOUSE_SELECT)
    .single();

  if (error) throw new Error(friendly(error.message));
  return data as unknown as Warehouse;
};

export const updateWarehouse = async (id: number, input: WarehouseInput): Promise<Warehouse> => {
  const { data, error } = await supabase
    .from('warehouses')
    .update(clean(input))
    .eq('id', id)
    .select(WAREHOUSE_SELECT)
    .single();

  if (error) throw new Error(friendly(error.message));
  return data as unknown as Warehouse;
};

export const deleteWarehouse = async (id: number): Promise<void> => {
  const { error } = await supabase.from('warehouses').delete().eq('id', id);
  if (error) throw new Error(error.message);
};