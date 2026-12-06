// src/api/units.api.ts

import { supabase } from '../config/supabaseClient';
import type { Unit } from '../types';

/** Presentaciones fijas: unidad, docena, ciento, millar (de menor a mayor) */
export const getUnits = async (): Promise<Unit[]> => {
  const { data, error } = await supabase
    .from('units')
    .select('id, name, plural, abbreviation, factor')
    .order('factor', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
};