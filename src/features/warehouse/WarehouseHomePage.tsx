// src/features/warehouse/WarehouseHomePage.tsx

import { useUserStore } from '../../store/userStore';
import { useWarehouses } from '../../hooks/queries';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';

/* Inicio del almacenero. En la fase de salidas aquí aparecerán
   las salidas por armar de su almacén; por ahora solo lo confirma. */
export const WarehouseHomePage = () => {
  const { profile } = useUserStore();
  const { data: warehouses = [], isLoading } = useWarehouses();

  const warehouse = warehouses.find((item) => item.id === profile?.warehouse_id);
  const subtitle = isLoading
    ? 'Cargando…'
    : warehouse
      ? `${warehouse.name}${warehouse.cities?.name ? ` · ${warehouse.cities.name}` : ''}`
      : 'Sin almacén asignado';

  return (
    <div>
      <PageHeader title="Salidas por armar" subtitle={subtitle} />

      <EmptyState
        icon="bx-package"
        title="Aún no hay salidas por armar"
        description="Cuando el administrador prepare una salida para tu almacén, aparecerá aquí para que la armes y la confirmes."
      />
    </div>
  );
};