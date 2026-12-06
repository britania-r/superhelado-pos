// src/features/inventory/warehouses/WarehouseManagementPage.tsx

import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useDeleteWarehouse, useProfiles, useWarehouses } from '../../../hooks/queries';
import type { Warehouse } from '../../../types';
import { getDeleteErrorMessage } from '../../../lib/errors';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { Badge } from '../../../components/ui/Badge';
import { WarehouseForm } from './components/WarehouseForm';

export const WarehouseManagementPage = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null);
  const [warehouseToDelete, setWarehouseToDelete] = useState<Warehouse | null>(null);

  const { data: warehouses = [], isLoading, error, refetch } = useWarehouses();
  const { data: profiles = [] } = useProfiles();
  const deleteWarehouse = useDeleteWarehouse();

  const columns = useMemo<DataTableColumn<Warehouse>[]>(() => {
    /* Almaceneros asignados a cada almacén */
    const keepers = new Map<number, string[]>();
    profiles.forEach((profile) => {
      if (profile.role !== 'almacenero' || profile.warehouse_id === null) return;
      const name = profile.full_name || profile.email || 'Sin nombre';
      keepers.set(profile.warehouse_id, [...(keepers.get(profile.warehouse_id) ?? []), name]);
    });

    return [
      {
        key: 'name',
        header: 'Nombre',
        width: '26%',
        strong: true,
        mobile: 'title',
        render: (warehouse) => warehouse.name,
      },
      {
        key: 'city',
        header: 'Ciudad',
        render: (warehouse) => warehouse.cities?.name,
        fallback: 'Sin ciudad',
      },
      {
        key: 'address',
        header: 'Dirección',
        muted: true,
        mobile: 'subtitle',
        fallback: 'Sin dirección',
        render: (warehouse) => warehouse.address,
      },
      {
        key: 'keepers',
        header: 'Almacenero',
        render: (warehouse) => {
          const names = keepers.get(warehouse.id);
          return names ? names.join(', ') : <Badge tone="warning" icon="bx-error">Sin asignar</Badge>;
        },
      },
      {
        key: 'status',
        header: 'Estado',
        render: (warehouse) =>
          warehouse.is_active ? (
            <Badge tone="success" icon="bx-check-circle">Activo</Badge>
          ) : (
            <Badge tone="neutral" icon="bx-minus-circle">Inactivo</Badge>
          ),
      },
    ];
  }, [profiles]);

  const handleOpenCreateModal = () => {
    setEditingWarehouse(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (warehouse: Warehouse) => {
    setEditingWarehouse(warehouse);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingWarehouse(null);
  };

  const handleWarehouseSaved = (successMessage: string) => {
    handleCloseModal();
    toast.success(successMessage);
  };

  const handleConfirmDelete = async () => {
    if (!warehouseToDelete) return;
    try {
      await deleteWarehouse.mutateAsync(warehouseToDelete.id);
      toast.success('Almacén eliminado.');
    } catch (err) {
      toast.error(getDeleteErrorMessage(err, warehouseToDelete.name));
    } finally {
      setWarehouseToDelete(null);
    }
  };

  const count = warehouses.length;
  const subtitle = isLoading
    ? 'Cargando…'
    : `${count} ${count === 1 ? 'almacén registrado' : 'almacenes registrados'}`;

  return (
    <div>
      <PageHeader
        title="Almacenes"
        subtitle={!error && subtitle}
        actions={
          <Button icon="bx-plus" onClick={handleOpenCreateModal} iconOnlyOnMobile>
            Añadir almacén
          </Button>
        }
      />

      {error ? (
        <EmptyState
          tone="danger"
          icon="bx-error-circle"
          title="No se pudieron cargar los almacenes"
          description={error.message}
          action={
            <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <DataTable
          caption="Almacenes"
          columns={columns}
          rows={warehouses}
          rowKey={(warehouse) => warehouse.id}
          loading={isLoading}
          actions={(warehouse) => (
            <>
              <IconButton
                icon="bx-pencil"
                label={`Editar ${warehouse.name}`}
                tooltip="Editar"
                variant="brand"
                size="sm"
                onClick={() => handleOpenEditModal(warehouse)}
              />
              <IconButton
                icon="bx-trash"
                label={`Eliminar ${warehouse.name}`}
                tooltip="Eliminar"
                variant="danger"
                size="sm"
                onClick={() => setWarehouseToDelete(warehouse)}
              />
            </>
          )}
          empty={
            <EmptyState
              icon="bx-building-house"
              title="Aún no hay almacenes"
              description="Crea un almacén por cada lugar donde guardas mercadería."
              action={
                <Button icon="bx-plus" onClick={handleOpenCreateModal}>
                  Añadir almacén
                </Button>
              }
            />
          }
        />
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingWarehouse ? 'Editar almacén' : 'Nuevo almacén'}
        description="Cada almacén pertenece a una ciudad y solo despacha a tiendas de esa ciudad."
      >
        <WarehouseForm
          warehouseToEdit={editingWarehouse}
          onFormSubmit={handleWarehouseSaved}
          onClose={handleCloseModal}
        />
      </Modal>

      <ConfirmDialog
        isOpen={!!warehouseToDelete}
        title="¿Eliminar almacén?"
        message={
          warehouseToDelete && (
            <>
              Se eliminará <strong>{warehouseToDelete.name}</strong>. Solo se puede eliminar si no
              tiene almaceneros asignados; si ya se usa, márcalo como inactivo.
            </>
          )
        }
        confirmLabel="Eliminar"
        tone="danger"
        icon="bx-trash"
        loading={deleteWarehouse.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setWarehouseToDelete(null)}
      />
    </div>
  );
};