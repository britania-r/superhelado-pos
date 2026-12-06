// src/features/inventory/warehouses/components/WarehouseForm.tsx

import { Controller, useForm, type SubmitHandler } from 'react-hook-form';
import { useEffect, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { createWarehouse, updateWarehouse } from '../../../../api/warehouses.api';
import { useCities } from '../../../../hooks/queries';
import type { Warehouse } from '../../../../types';
import { getErrorMessage } from '../../../../lib/errors';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Textarea } from '../../../../components/ui/Textarea';
import { Switch } from '../../../../components/ui/Switch';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import { SearchableSelect, type SelectOption } from '../../../../components/ui/SearchableSelect';
import styles from './WarehouseForm.module.css';

interface WarehouseFormData {
  name: string;
  /** Como texto para el selector; se convierte a número al guardar */
  city_id: string;
  address: string;
  is_active: boolean;
}

interface WarehouseFormProps {
  warehouseToEdit: Warehouse | null;
  onFormSubmit: (successMessage: string) => void;
  onClose: () => void;
}

export const WarehouseForm = ({ warehouseToEdit, onFormSubmit, onClose }: WarehouseFormProps) => {
  const { data: cities = [], isLoading: citiesLoading } = useCities();
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting, errors },
  } = useForm<WarehouseFormData>();

  useEffect(() => {
    reset(
      warehouseToEdit
        ? {
            name: warehouseToEdit.name,
            city_id: String(warehouseToEdit.city_id),
            address: warehouseToEdit.address ?? '',
            is_active: warehouseToEdit.is_active,
          }
        : { name: '', city_id: '', address: '', is_active: true }
    );
  }, [warehouseToEdit, reset]);

  /* Ciudades activas, más la actual si se desactivó después */
  const cityOptions = useMemo<SelectOption[]>(
    () =>
      cities
        .filter((city) => city.is_active || city.id === warehouseToEdit?.city_id)
        .map((city) => ({
          value: String(city.id),
          label: city.name,
          description: city.is_active ? undefined : 'Inactiva',
          icon: 'bx-map',
        })),
    [cities, warehouseToEdit]
  );

  const onSubmit: SubmitHandler<WarehouseFormData> = async (data) => {
    const input = {
      name: data.name,
      city_id: Number(data.city_id),
      address: data.address,
      is_active: data.is_active,
    };

    try {
      if (warehouseToEdit) {
        await updateWarehouse(warehouseToEdit.id, input);
      } else {
        await createWarehouse(input);
      }
      await queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      onFormSubmit(warehouseToEdit ? 'Almacén actualizado.' : 'Almacén creado.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
      <div className={styles.grid}>
        <Field label="Nombre" htmlFor="warehouse-name" error={errors.name?.message} required>
          <Input
            id="warehouse-name"
            icon="bx-building-house"
            placeholder="Almacén Puno"
            autoComplete="off"
            disabled={isSubmitting}
            {...register('name', {
              validate: (value) => value.trim() !== '' || 'El nombre es obligatorio',
            })}
          />
        </Field>

        <Field label="Ciudad" htmlFor="warehouse-city" error={errors.city_id?.message} required>
          <Controller
            name="city_id"
            control={control}
            rules={{ required: 'La ciudad es obligatoria' }}
            render={({ field }) => (
              <SearchableSelect
                ref={field.ref}
                value={field.value}
                options={cityOptions}
                loading={citiesLoading}
                disabled={isSubmitting}
                icon="bx-map"
                label="Ciudad"
                placeholder="Selecciona una ciudad"
                searchPlaceholder="Buscar ciudad…"
                emptyMessage="No hay ciudades con ese nombre"
                onBlur={field.onBlur}
                onChange={field.onChange}
              />
            )}
          />
        </Field>

        <Field label="Dirección" htmlFor="warehouse-address" hint="Opcional." className={styles.full}>
          <Textarea
            id="warehouse-address"
            rows={2}
            placeholder="Jr. Los Incas 456"
            disabled={isSubmitting}
            {...register('address')}
          />
        </Field>

        <Controller
          name="is_active"
          control={control}
          render={({ field }) => (
            <div className={styles.full}>
              <Switch
                checked={field.value}
                onChange={field.onChange}
                disabled={isSubmitting}
                label={field.value ? 'Activo' : 'Inactivo'}
              />
              <p className={styles.hint}>
                Un almacén inactivo no aparece al registrar movimientos ni al asignar almaceneros nuevos.
              </p>
            </div>
          )}
        />
      </div>

      <FormActions>
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {warehouseToEdit ? 'Guardar cambios' : 'Crear almacén'}
        </Button>
      </FormActions>
    </form>
  );
};