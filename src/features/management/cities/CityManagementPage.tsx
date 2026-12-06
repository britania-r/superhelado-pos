// src/features/management/cities/CityManagementPage.tsx

import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useCities, useDeleteCity, useStores, useWarehouses } from '../../../hooks/queries';
import type { City } from '../../../types';
import { getDeleteErrorMessage } from '../../../lib/errors';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { Badge } from '../../../components/ui/Badge';
import { CityForm } from './components/CityForm';

const countLabel = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

export const CityManagementPage = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCity, setEditingCity] = useState<City | null>(null);
  const [cityToDelete, setCityToDelete] = useState<City | null>(null);

  const { data: cities = [], isLoading, error, refetch } = useCities();
  const { data: stores = [] } = useStores();
  const { data: warehouses = [] } = useWarehouses();
  const deleteCity = useDeleteCity();

  const columns = useMemo<DataTableColumn<City>[]>(() => {
    const storesByCity = new Map<number, number>();
    stores.forEach((store) => storesByCity.set(store.city_id, (storesByCity.get(store.city_id) ?? 0) + 1));

    const warehousesByCity = new Map<number, number>();
    warehouses.forEach((warehouse) =>
      warehousesByCity.set(warehouse.city_id, (warehousesByCity.get(warehouse.city_id) ?? 0) + 1)
    );

    return [
      {
        key: 'name',
        header: 'Nombre',
        width: '34%',
        strong: true,
        mobile: 'title',
        render: (city) => city.name,
      },
      {
        key: 'stores',
        header: 'Tiendas',
        render: (city) => countLabel(storesByCity.get(city.id) ?? 0, 'tienda', 'tiendas'),
      },
      {
        key: 'warehouses',
        header: 'Almacenes',
        render: (city) => countLabel(warehousesByCity.get(city.id) ?? 0, 'almacén', 'almacenes'),
      },
      {
        key: 'status',
        header: 'Estado',
        render: (city) =>
          city.is_active ? (
            <Badge tone="success" icon="bx-check-circle">Activa</Badge>
          ) : (
            <Badge tone="neutral" icon="bx-minus-circle">Inactiva</Badge>
          ),
      },
    ];
  }, [stores, warehouses]);

  const handleOpenCreateModal = () => {
    setEditingCity(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (city: City) => {
    setEditingCity(city);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingCity(null);
  };

  const handleCitySaved = (successMessage: string) => {
    handleCloseModal();
    toast.success(successMessage);
  };

  const handleConfirmDelete = async () => {
    if (!cityToDelete) return;
    try {
      await deleteCity.mutateAsync(cityToDelete.id);
      toast.success('Ciudad eliminada.');
    } catch (err) {
      toast.error(getDeleteErrorMessage(err, cityToDelete.name));
    } finally {
      setCityToDelete(null);
    }
  };

  const count = cities.length;
  const subtitle = isLoading
    ? 'Cargando…'
    : `${count} ${count === 1 ? 'ciudad registrada' : 'ciudades registradas'}`;

  return (
    <div>
      <PageHeader
        title="Ciudades"
        subtitle={!error && subtitle}
        actions={
          <Button icon="bx-plus" onClick={handleOpenCreateModal} iconOnlyOnMobile>
            Añadir ciudad
          </Button>
        }
      />

      {error ? (
        <EmptyState
          tone="danger"
          icon="bx-error-circle"
          title="No se pudieron cargar las ciudades"
          description={error.message}
          action={
            <Button variant="secondary" icon="bx-refresh" onClick={() => refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <DataTable
          caption="Ciudades"
          columns={columns}
          rows={cities}
          rowKey={(city) => city.id}
          loading={isLoading}
          actions={(city) => (
            <>
              <IconButton
                icon="bx-pencil"
                label={`Editar ${city.name}`}
                tooltip="Editar"
                variant="brand"
                size="sm"
                onClick={() => handleOpenEditModal(city)}
              />
              <IconButton
                icon="bx-trash"
                label={`Eliminar ${city.name}`}
                tooltip="Eliminar"
                variant="danger"
                size="sm"
                onClick={() => setCityToDelete(city)}
              />
            </>
          )}
          empty={
            <EmptyState
              icon="bx-map"
              title="Aún no hay ciudades"
              description="Crea las ciudades donde tienes tiendas y almacenes."
              action={
                <Button icon="bx-plus" onClick={handleOpenCreateModal}>
                  Añadir ciudad
                </Button>
              }
            />
          }
        />
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingCity ? 'Editar ciudad' : 'Nueva ciudad'}
        description="Las tiendas y los almacenes pertenecen a una ciudad."
        size="sm"
      >
        <CityForm cityToEdit={editingCity} onFormSubmit={handleCitySaved} onClose={handleCloseModal} />
      </Modal>

      <ConfirmDialog
        isOpen={!!cityToDelete}
        title="¿Eliminar ciudad?"
        message={
          cityToDelete && (
            <>
              Se eliminará <strong>{cityToDelete.name}</strong>. Solo se puede eliminar si no tiene
              tiendas ni almacenes; si los tiene, márcala como inactiva.
            </>
          )
        }
        confirmLabel="Eliminar"
        tone="danger"
        icon="bx-trash"
        loading={deleteCity.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setCityToDelete(null)}
      />
    </div>
  );
};