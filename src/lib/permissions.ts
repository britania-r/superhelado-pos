// src/lib/permissions.ts
// Quién puede modificar a quién en Usuarios.
// La base de datos (profiles_guard) y la Edge Function admin-users aplican las mismas reglas;
// aquí solo sirven para mostrar u ocultar botones y explicar por qué.

import type { Profile } from '../types';

/** Administrador principal: el único que modifica a otros administradores.
    Si cambia, cámbialo también en el SQL (is_super_admin) y en las Edge Functions. */
export const SUPER_ADMIN_EMAIL = 'rocky@rockydev7.com';

export const isSuperAdminEmail = (email: string | null | undefined) =>
  email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL;

/** Quien está usando la app */
export interface Actor {
  id: string;
  email: string | null;
}

export interface UserPermissions {
  isSelf: boolean;
  /** Editar datos y cambiar la contraseña */
  canEdit: boolean;
  /** Activar o desactivar */
  canToggleActive: boolean;
  /** Por qué no se puede editar (null = sí se puede) */
  lockedReason: string | null;
  /** Por qué no se puede activar o desactivar (null = sí se puede) */
  toggleLockedReason: string | null;
}

export const getUserPermissions = (actor: Actor | null, target: Profile): UserPermissions => {
  if (!actor) {
    return {
      isSelf: false,
      canEdit: false,
      canToggleActive: false,
      lockedReason: 'Inicia sesión de nuevo',
      toggleLockedReason: 'Inicia sesión de nuevo',
    };
  }

  const isSelf = actor.id === target.id;
  let lockedReason: string | null = null;
  if (!isSelf && isSuperAdminEmail(target.email)) {
    lockedReason = 'Es el administrador principal: solo él puede modificar su cuenta';
  } else if (!isSelf && target.role === 'admin' && !isSuperAdminEmail(actor.email)) {
    lockedReason = 'Solo el administrador principal puede modificar a otros administradores';
  }

  const toggleLockedReason = lockedReason ?? (isSelf ? 'No puedes desactivar tu propia cuenta' : null);

  return {
    isSelf,
    canEdit: lockedReason === null,
    canToggleActive: toggleLockedReason === null,
    lockedReason,
    toggleLockedReason,
  };
};

/** Solo el administrador principal puede dar el rol de administrador */
export const canGrantAdmin = (actor: Actor | null) => isSuperAdminEmail(actor?.email);