// src/api/units.api.ts

import { supabase } from '../config/supabaseClient';
import type { Unit } from '../types';

/* Presentaciones del catálogo, primero las que se cuentan en unidades y luego las de kilos:
   Unidad, Docena, Ciento, Millar, Botella, Paquete, Caja, Plancha, Kg, Balde.
   factor null = cada producto indica cuánto trae (caja, paquete, plancha, balde). */
export const getUnits = async (): Promise<Unit[]> => {
  const { data, error } = await supabase
    .from('units')
    .select('id, name, plural, abbreviation, factor, base, is_base')
    .order('id', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
};