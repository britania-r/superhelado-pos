// src/api/categories.api.ts

import { supabase } from '../config/supabaseClient';
import type { Category, CategoryType } from '../types';

/* Las categorías se guardan directo en la tabla (solo el admin puede escribir).
   La base revisa el tipo: al cambiarlo, no deja productos en una categoría
   que ya no les sirva (control categories_type_guard). */

export interface CategoryInput {
  name: string;
  category_type: CategoryType;
}

export const getCategories = async (): Promise<Category[]> => {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, category_type, created_at')
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as Category[];
};

export const createCategory = async (input: CategoryInput): Promise<Category> => {
  const { data, error } = await supabase
    .from('categories')
    .insert([{ name: input.name.trim(), category_type: input.category_type }])
    .select('id, name, category_type, created_at')
    .single();

  if (error) throw new Error(error.message);
  return data as Category;
};

export const updateCategory = async (id: number, input: CategoryInput): Promise<Category> => {
  const { data, error } = await supabase
    .from('categories')
    .update({ name: input.name.trim(), category_type: input.category_type })
    .eq('id', id)
    .select('id, name, category_type, created_at')
    .single();

  if (error) throw new Error(error.message);
  return data as Category;
};

export const deleteCategory = async (id: number): Promise<void> => {
  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) throw new Error(error.message);
};