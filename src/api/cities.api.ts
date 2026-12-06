// src/api/cities.api.ts

import { supabase } from '../config/supabaseClient';
import type { City } from '../types';

export interface CityInput {
  name: string;
  is_active: boolean;
}

/* El nombre se guarda sin espacios al inicio o al final (la base lo exige) */
const clean = (input: CityInput): CityInput => ({
  name: input.name.trim(),
  is_active: input.is_active,
});

const friendly = (message: string) =>
  message.includes('duplicate key') ? 'Ya existe una ciudad con ese nombre.' : message;

export const getCities = async (): Promise<City[]> => {
  const { data, error } = await supabase
    .from('cities')
    .select('id, name, is_active, created_at')
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
};

export const createCity = async (input: CityInput): Promise<City> => {
  const { data, error } = await supabase
    .from('cities')
    .insert(clean(input))
    .select('id, name, is_active, created_at')
    .single();

  if (error) throw new Error(friendly(error.message));
  return data;
};

export const updateCity = async (id: number, input: CityInput): Promise<City> => {
  const { data, error } = await supabase
    .from('cities')
    .update(clean(input))
    .eq('id', id)
    .select('id, name, is_active, created_at')
    .single();

  if (error) throw new Error(friendly(error.message));
  return data;
};

export const deleteCity = async (id: number): Promise<void> => {
  const { error } = await supabase.from('cities').delete().eq('id', id);
  if (error) throw new Error(error.message);
};