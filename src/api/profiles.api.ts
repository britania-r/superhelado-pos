// src/api/profiles.api.ts

import { supabase } from "../config/supabaseClient";
import type { Profile, Role } from "../types";

const PROFILE_SELECT = 'id, email, full_name, role, store_id, warehouse_id, is_active';

export const getProfile = async (userId: string): Promise<Profile | null> => {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_SELECT)
    .eq('id', userId)
    .single();

  if (error) {
    console.error("Error fetching profile:", error);
    return null;
  }
  return data;
};

export const getAllProfilesForAdmin = async (): Promise<Profile[]> => {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_SELECT)
    .order('full_name', { ascending: true });

  if (error) {
    console.error("Error fetching all profiles for admin:", error);
    throw new Error(error.message);
  }
  return data || [];
};

export interface CreateUserData {
  email: string;
  password: string;
  full_name: string;
  role: Role;
  /** Solo vendedores */
  store_id?: string | null;
  /** Solo almaceneros */
  warehouse_id?: number | null;
}

export interface UpdateProfileData {
  full_name?: string;
  role?: Role;
  store_id?: string | null;
  warehouse_id?: number | null;
}

/* Llama a una Edge Function. Si responde con error, devuelve su mensaje en español
   (supabase-js solo dice "Edge Function returned a non-2xx status code"). */
const invokeFunction = async <T>(name: string, body: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.functions.invoke(name, { body });

  if (error) {
    let message = error.message;
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        const payload = await context.clone().json();
        if (payload?.error) message = payload.error;
      } catch {
        /* La respuesta no traía JSON: se queda el mensaje original */
      }
    }
    console.error(`Error en la función ${name}:`, message);
    throw new Error(message);
  }

  if (data?.error) {
    throw new Error(data.error);
  }
  return data as T;
};

export const createNewUser = async (userData: CreateUserData): Promise<Profile> => {
  if (!userData.password) {
    throw new Error('La contraseña es obligatoria.');
  }
  if (!userData.email || !userData.full_name || !userData.role) {
    throw new Error('Faltan datos: correo, nombre y rol son obligatorios.');
  }

  const data = await invokeFunction<{ user: Profile }>('create-user', {
    email: userData.email,
    password: userData.password,
    full_name: userData.full_name,
    role: userData.role,
    store_id: userData.store_id ?? null,
    warehouse_id: userData.warehouse_id ?? null,
  });
  return data.user;
};

export const updateProfile = async (userId: string, profileData: UpdateProfileData): Promise<Profile> => {
  const { data, error } = await supabase
    .from('profiles')
    .update(profileData)
    .eq('id', userId)
    .select(PROFILE_SELECT)
    .single();

  if (error) {
    console.error("Error updating profile:", error);
    throw new Error(error.message);
  }
  return data;
};

/** Activa o desactiva un usuario. Desactivado no puede iniciar sesión (Edge Function admin-users). */
export const setUserActive = async (userId: string, isActive: boolean): Promise<Profile> => {
  const data = await invokeFunction<{ user: Profile }>('admin-users', {
    action: 'set_active',
    user_id: userId,
    is_active: isActive,
  });
  return data.user;
};

/** Le pone una contraseña nueva a un usuario (Edge Function admin-users) */
export const setUserPassword = async (userId: string, password: string): Promise<void> => {
  await invokeFunction('admin-users', {
    action: 'set_password',
    user_id: userId,
    password,
  });
};