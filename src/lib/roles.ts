// src/lib/roles.ts

import type { Role } from '../types';

export type { Role };

/**
 * Quién entra a cada parte de la app.
 * Lo usan las rutas (AppRouter → RoleRoute) y el menú (navigation.ts),
 * así un permiso se cambia en un solo lugar.
 * La seguridad real está en la base (RLS y funciones); esto evita
 * que alguien abra por URL una pantalla que no le corresponde.
 */
export const ACCESS: Record<'sales' | 'admin' | 'warehouse', readonly Role[]> = {
  /** Punto de venta, ventas y caja diaria */
  sales: ['admin', 'vendedor'],
  /** Reportes, gestión e inventario */
  admin: ['admin'],
  /** Panel del almacenero */
  warehouse: ['almacenero'],
};

/**
 * Página de inicio de cada rol: adonde se le manda al entrar
 * o si abre una ruta que no le corresponde.
 * Debe ser una ruta a la que ese rol tenga acceso (si no, habría un bucle).
 */
const HOME_BY_ROLE: Record<Role, string> = {
  admin: '/',
  vendedor: '/',
  almacenero: '/warehouse/dispatches',
};

export const getHomePath = (role: Role): string => HOME_BY_ROLE[role] ?? '/';

export const canAccess = (role: Role, allowed: readonly Role[]): boolean => allowed.includes(role);