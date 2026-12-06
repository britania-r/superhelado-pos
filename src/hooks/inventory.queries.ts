// src/hooks/inventory.queries.ts

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  createAdjustment,
  createEntry,
  getAdjustment,
  getAdjustments,
  getEntries,
  getEntry,
  getInventoryProducts,
  getStock,
  type CreateAdjustmentInput,
  type CreateEntryInput,
} from '../api/inventory.api';

/* Todo lo que cambia el stock refresca: stock, ingresos, ajustes y sus detalles */
const invalidateInventory = (qc: QueryClient) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['inventory-stock'] }),
    qc.invalidateQueries({ queryKey: ['stock-entries'] }),
    qc.invalidateQueries({ queryKey: ['stock-entry'] }),
    qc.invalidateQueries({ queryKey: ['stock-adjustments'] }),
    qc.invalidateQueries({ queryKey: ['stock-adjustment'] }),
  ]);

// ─── Productos de inventario ───
export const useInventoryProducts = () =>
  useQuery({
    queryKey: ['inventory-products'],
    queryFn: getInventoryProducts,
  });

// ─── Stock ───
/** null = todos los almacenes. enabled=false mientras no haya almacén elegido. */
export const useStock = (warehouseId: number | null, enabled = true) =>
  useQuery({
    queryKey: ['inventory-stock', warehouseId],
    queryFn: () => getStock(warehouseId),
    enabled,
    // El stock cambia con cada operación: mejor no mostrar datos viejos
    staleTime: 0,
  });

// ─── Ingresos ───
export const useEntries = () =>
  useQuery({
    queryKey: ['stock-entries'],
    queryFn: getEntries,
    staleTime: 0,
  });

export const useEntry = (id: number | null) =>
  useQuery({
    queryKey: ['stock-entry', id],
    queryFn: () => getEntry(id as number),
    enabled: id !== null,
  });

export const useCreateEntry = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEntryInput) => createEntry(input),
    onSuccess: () => invalidateInventory(qc),
  });
};

// ─── Ajustes ───
export const useAdjustments = () =>
  useQuery({
    queryKey: ['stock-adjustments'],
    queryFn: getAdjustments,
    staleTime: 0,
  });

export const useAdjustment = (id: number | null) =>
  useQuery({
    queryKey: ['stock-adjustment', id],
    queryFn: () => getAdjustment(id as number),
    enabled: id !== null,
  });

export const useCreateAdjustment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAdjustmentInput) => createAdjustment(input),
    onSuccess: () => invalidateInventory(qc),
  });
};