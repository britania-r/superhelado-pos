// src/lib/errors.ts

export const getErrorMessage = (err: unknown) =>
  err instanceof Error ? err.message : 'Error desconocido';

/* Cuando un registro está en uso, Postgres responde en inglés, por ejemplo:
   'update or delete on table "stores" violates foreign key constraint
   "sales_store_id_fkey" on table "sales"'.
   Se toma la tabla que lo usa para explicarlo en español. */
const IN_USE_REASONS: Record<string, string> = {
  sales: 'tiene ventas registradas',
  profiles: 'tiene usuarios asignados',
  store_products: 'tiene productos asignados',
  products: 'tiene productos asignados',
  cash_shifts: 'tiene cajas registradas',
  stores: 'tiene tiendas asignadas',
  warehouses: 'tiene almacenes asignados',
  inventory_stock: 'tiene stock registrado',
  inventory_movements: 'tiene movimientos de inventario',
  stock_entries: 'tiene ingresos registrados',
  stock_entry_items: 'figura en ingresos registrados',
  stock_adjustments: 'tiene ajustes registrados',
  stock_adjustment_items: 'figura en ajustes registrados',
  stock_transfers: 'tiene envíos registrados',
  stock_transfer_items: 'figura en envíos registrados',
  stock_dispatches: 'tiene salidas registradas',
  stock_dispatch_items: 'figura en salidas registradas',
};

/** Texto para el toast cuando falla un eliminar */
export const getDeleteErrorMessage = (err: unknown, itemName: string) => {
  const message = getErrorMessage(err);
  if (!message.includes('foreign key')) return `Error al eliminar: ${message}`;

  const table = /on table "([^"]+)"\s*$/.exec(message)?.[1];
  const reason = (table && IN_USE_REASONS[table]) || 'está en uso en otros registros';
  return `No se puede eliminar ${itemName}: ${reason}.`;
};

/** Nombre repetido (índice único): Postgres responde "duplicate key value…" */
export const isDuplicateError = (err: unknown) => getErrorMessage(err).includes('duplicate key');