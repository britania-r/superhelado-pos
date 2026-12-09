// src/hooks/inventory.queries.ts

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  cancelDispatch,
  cancelTransfer,
  confirmTransfer,
  createAdjustment,
  createDispatch,
  createEntry,
  createTransfer,
  dispatchGoods,
  getAdjustment,
  getAdjustments,
  getDispatch,
  getDispatches,
  getEntries,
  getEntry,
  getInventoryProducts,
  getStock,
  getStockPage,
  getTransfer,
  getTransfers,
  observeDispatch,
  reopenDispatch,
  resolveIncident,
  sendTransfer,
  updateDispatch,
  updateTransfer,
  type ConfirmTransferInput,
  type CreateAdjustmentInput,
  type CreateEntryInput,
  type DispatchGoodsInput,
  type DispatchInput,
  type ListFilters,
  type ResolveIncidentInput,
  type StockFilters,
  type TransferInput,
} from '../api/inventory.api';

/* Todo lo que cambia el stock refresca: stock, ingresos, ajustes, envíos, salidas y sus detalles
   (cada lista con todas sus páginas y filtros) */
const invalidateInventory = (qc: QueryClient) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['inventory-stock'] }),
    qc.invalidateQueries({ queryKey: ['inventory-stock-page'] }),
    qc.invalidateQueries({ queryKey: ['stock-entries'] }),
    qc.invalidateQueries({ queryKey: ['stock-entry'] }),
    qc.invalidateQueries({ queryKey: ['stock-adjustments'] }),
    qc.invalidateQueries({ queryKey: ['stock-adjustment'] }),
    qc.invalidateQueries({ queryKey: ['stock-transfers'] }),
    qc.invalidateQueries({ queryKey: ['stock-transfer'] }),
    qc.invalidateQueries({ queryKey: ['stock-dispatches'] }),
    qc.invalidateQueries({ queryKey: ['stock-dispatch'] }),
  ]);

// ─── Productos de inventario ───
export const useInventoryProducts = () =>
  useQuery({
    queryKey: ['inventory-products'],
    queryFn: getInventoryProducts,
  });

/* Listas por páginas: cada combinación de filtros y página es su propia consulta.
   Mientras llega la nueva página se sigue mostrando la anterior (keepPreviousData),
   así la tabla no parpadea al buscar o al pasar de página. */

// ─── Stock ───
/** Todo el stock de un almacén (formularios). null = todos. enabled=false mientras no haya almacén elegido. */
export const useStock = (warehouseId: number | null, enabled = true) =>
  useQuery({
    queryKey: ['inventory-stock', warehouseId],
    queryFn: () => getStock(warehouseId),
    enabled,
    // El stock cambia con cada operación: mejor no mostrar datos viejos
    staleTime: 0,
  });

/** Pantalla de stock, por páginas */
export const useStockPage = (filters: StockFilters, page: number, enabled = true) =>
  useQuery({
    queryKey: ['inventory-stock-page', filters, page],
    queryFn: () => getStockPage(filters, page),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

// ─── Ingresos ───
export const useEntries = (filters: ListFilters, page: number) =>
  useQuery({
    queryKey: ['stock-entries', filters, page],
    queryFn: () => getEntries(filters, page),
    placeholderData: keepPreviousData,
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
export const useAdjustments = (filters: ListFilters, page: number) =>
  useQuery({
    queryKey: ['stock-adjustments', filters, page],
    queryFn: () => getAdjustments(filters, page),
    placeholderData: keepPreviousData,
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
export const useTransfers = (filters: ListFilters, page: number) =>
  useQuery({
    queryKey: ['stock-transfers', filters, page],
    queryFn: () => getTransfers(filters, page),
    placeholderData: keepPreviousData,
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

// ─── Salidas a tiendas ───
/** Lista del admin y panel del almacenero (la base le da solo las de su almacén) */
export const useStockDispatches = (filters: ListFilters, page: number, enabled = true) =>
  useQuery({
    queryKey: ['stock-dispatches', filters, page],
    queryFn: () => getDispatches(filters, page),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

export const useStockDispatch = (id: number | null) =>
  useQuery({
    queryKey: ['stock-dispatch', id],
    queryFn: () => getDispatch(id as number),
    enabled: id !== null,
    staleTime: 0,
  });

export const useCreateDispatch = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DispatchInput) => createDispatch(input),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useUpdateDispatch = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: DispatchInput }) => updateDispatch(id, input),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useReopenDispatch = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) => reopenDispatch(id, note),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useCancelDispatch = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => cancelDispatch(id, reason),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useObserveDispatch = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) => observeDispatch(id, note),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useDispatchGoods = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: DispatchGoodsInput }) => dispatchGoods(id, input),
    onSuccess: () => invalidateInventory(qc),
  });
};

export const useResolveIncident = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ incidentId, input }: { incidentId: number; input: ResolveIncidentInput }) =>
      resolveIncident(incidentId, input),
    onSuccess: () => invalidateInventory(qc),
  });
};