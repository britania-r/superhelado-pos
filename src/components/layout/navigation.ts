// src/components/layout/navigation.ts

import { ACCESS, type Role } from '../../lib/roles';

/** id del menú (lo usan los botones que lo abren o contraen) */
export const SIDEBAR_ID = 'app-sidebar';

export interface NavItem {
  path: string;
  icon: string; // clase de Boxicons
  label: string;
  /** Mismos permisos que la ruta en AppRouter (ver src/lib/roles.ts) */
  roles: readonly Role[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operación',
    items: [
      { path: '/', icon: 'bx-grid-alt', label: 'Punto de venta', roles: ACCESS.sales },
      { path: '/sales', icon: 'bx-receipt', label: 'Ventas', roles: ACCESS.sales },
      { path: '/cash-daily', icon: 'bx-calculator', label: 'Caja diaria', roles: ACCESS.sales },
      { path: '/reports', icon: 'bx-bar-chart-alt-2', label: 'Reportes', roles: ACCESS.admin },
    ],
  },
  {
    label: 'Almacén',
    items: [
      { path: '/warehouse/dispatches', icon: 'bx-package', label: 'Salidas', roles: ACCESS.warehouse },
      { path: '/warehouse/stock', icon: 'bx-box', label: 'Stock', roles: ACCESS.warehouse },
    ],
  },
  {
    label: 'Inventario',
    items: [
      { path: '/inventory/stock', icon: 'bx-box', label: 'Stock', roles: ACCESS.admin },
      { path: '/inventory/entries', icon: 'bx-log-in-circle', label: 'Ingresos', roles: ACCESS.admin },
      { path: '/inventory/adjustments', icon: 'bx-slider-alt', label: 'Ajustes', roles: ACCESS.admin },
      { path: '/inventory/transfers', icon: 'bx-transfer', label: 'Envíos', roles: ACCESS.admin },
      { path: '/inventory/dispatches', icon: 'bx-export', label: 'Salidas', roles: ACCESS.admin },
      { path: '/inventory/warehouses', icon: 'bx-building-house', label: 'Almacenes', roles: ACCESS.admin },
    ],
  },
  {
    label: 'Gestión',
    items: [
      { path: '/management/products', icon: 'bx-package', label: 'Productos', roles: ACCESS.admin },
      { path: '/management/categories', icon: 'bx-category', label: 'Categorías', roles: ACCESS.admin },
      { path: '/management/stores', icon: 'bx-store-alt', label: 'Tiendas', roles: ACCESS.admin },
      { path: '/management/cities', icon: 'bx-map', label: 'Ciudades', roles: ACCESS.admin },
      { path: '/management/users', icon: 'bx-group', label: 'Usuarios', roles: ACCESS.admin },
      { path: '/management/payment-methods', icon: 'bx-credit-card', label: 'Métodos de pago', roles: ACCESS.admin },
    ],
  },
];

/** Grupos con solo los enlaces que el rol puede ver (sin grupos vacíos) */
export const getNavGroupsForRole = (role: Role): NavGroup[] =>
  NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(role)),
  })).filter((group) => group.items.length > 0);

/** Nombre de la sección actual, para la barra superior del celular */
export const getSectionLabel = (pathname: string): string | undefined => {
  const items = NAV_GROUPS.flatMap((group) => group.items);
  const match = items
    .filter((item) =>
      item.path === '/' ? pathname === '/' : pathname === item.path || pathname.startsWith(`${item.path}/`)
    )
    .sort((a, b) => b.path.length - a.path.length)[0];
  return match?.label;
};