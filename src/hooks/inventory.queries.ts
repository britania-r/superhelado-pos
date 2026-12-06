// src/hooks/inventory.queries.ts

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  cancelTransfer,
  confirmTransfer,
  createAdjustment,
  createEntry,
  createTransfer,
  getAdjustment,
  getAdjustments,
  getEntries,
  getEntry,
  getInventoryProducts,
  getStock,
  getTransfer,
  getTransfers,
  sendTransfer,
  updateTransfer,
  type ConfirmTransferInput,
  type CreateAdjustmentInput,
  type CreateEntryInput,
  type TransferInput,
} from '../api/inventory.api';

/* Todo lo que cambia el stock refresca: stock, ingresos, ajustes, envíos y sus detalles */
const invalidateInventory = (qc: QueryClient) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['inventory-stock'] }),
    qc.invalidateQueries({ queryKey: ['stock-entries'] }),
    qc.invalidateQueries({ queryKey: ['stock-entry'] }),
    qc.invalidateQueries({ queryKey: ['stock-adjustments'] }),
    qc.invalidateQueries({ queryKey: ['stock-adjustment'] }),
    qc.invalidateQueries({ queryKey: ['stock-transfers'] }),
    qc.invalidateQueries({ queryKey: ['stock-transfer'] }),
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

// ─── Envíos ───
export const useTransfers = () =>
  useQuery({
    queryKey: ['stock-transfers'],
    queryFn: getTransfers,
    staleTime: 0,
  });

export const useTransfer = (id: number | null) =>
  useQuery({
    queryKey: ['stock-transfer', id],
    queryFn: () => getTransfer(id as number),
    enabled: id !== null,
    staleTime: 0,
  });

export const useCreateTransfer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TransferInput) => createTransfer(input),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useUpdateTransfer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: TransferInput }) => updateTransfer(id, input),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useSendTransfer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => sendTransfer(id),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useConfirmTransfer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: ConfirmTransferInput }) => confirmTransfer(id, input),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useCancelTransfer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => cancelTransfer(id, reason),
    onSuccess: () => invalidateInventory(qc),
  });
};