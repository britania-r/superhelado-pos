// src/api/stores.api.ts

import { supabase } from "../config/supabaseClient";
import type { Store } from "../types";

export interface StoreInput {
  name: string;
  address?: string;
  city_id: number;
}

const STORE_SELECT = '*, cities (name)';

// Obtener todas las tiendas (con el nombre de su ciudad)
export const getStores = async (): Promise<Store[]> => {
  const { data, error } = await supabase
    .from('stores')
    .select(STORE_SELECT)
    .order('name', { ascending: true });

  if (error) {
    console.error("Error fetching stores:", error);
    throw new Error(error.message);
  }

  return data || [];
};

// Crear una nueva tienda
export const createStore = async (storeData: StoreInput): Promise<Store> => {
  const { data, error } = await supabase
    .from('stores')
    .insert([storeData])
    .select(STORE_SELECT)
    .single();

  if (error) {
    console.error("Error creating store:", error);
    throw new Error(error.message);
  }

  return data;
};

// Actualizar una tienda existente
export const updateStore = async (id: string, storeData: StoreInput): Promise<Store> => {
  const { data, error } = await supabase
    .from('stores')
    .update(storeData)
    .eq('id', id)
    .select(STORE_SELECT)
    .single();

  if (error) {
    console.error("Error updating store:", error);
    throw new Error(error.message);
  }

  return data;
};

// Borrar una tienda
export const deleteStore = async (id: string): Promise<void> => {
    const { error } = await supabase
        .from('stores')
        .delete()
        .eq('id', id);

    if (error) {
        console.error("Error deleting store:", error);
        throw new Error(error.message);
    }
};