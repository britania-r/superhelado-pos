// src/features/management/stores/components/StoreForm.tsx

import { Controller, useForm, type SubmitHandler } from 'react-hook-form';
import { useEffect, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { createStore, updateStore } from '../../../../api/stores.api';
import { useCities } from '../../../../hooks/queries';
import type { Store } from '../../../../types';
import { getErrorMessage } from '../../../../lib/errors';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Textarea } from '../../../../components/ui/Textarea';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import { SearchableSelect, type SelectOption } from '../../../../components/ui/SearchableSelect';
import styles from './StoreForm.module.css';

interface StoreFormData {
  name: string;
  address: string;
  /** Como texto para el selector; se convierte a número al guardar */
  city_id: string;
}

interface StoreFormProps {
  storeToEdit: Store | null;
  onFormSubmit: (successMessage: string) => void;
  onClose: () => void;
}

export const StoreForm = ({ storeToEdit, onFormSubmit, onClose }: StoreFormProps) => {
  const { register, control, handleSubmit, reset, formState: { isSubmitting, errors } } = useForm<StoreFormData>();
  const { data: cities = [], isLoading: citiesLoading } = useCities();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (storeToEdit) {
      reset({
        name: storeToEdit.name,
        address: storeToEdit.address || '',
        city_id: storeToEdit.city_id ? String(storeToEdit.city_id) : '',
      });
    } else {
      reset({ name: '', address: '', city_id: '' });
    }
  }, [storeToEdit, reset]);

  /* Ciudades activas, más la actual si se desactivó después */
  const cityOptions = useMemo<SelectOption[]>(
    () =>
      cities
        .filter((city) => city.is_active || city.id === storeToEdit?.city_id)
        .map((city) => ({
          value: String(city.id),
          label: city.name,
          description: city.is_active ? undefined : 'Inactiva',
          icon: 'bx-map',
        })),
    [cities, storeToEdit]
  );

  const onSubmit: SubmitHandler<StoreFormData> = async (data) => {
    const input = {
      name: data.name.trim(),
      address: data.address,
      city_id: Number(data.city_id),
    };

    try {
      let message = '';
      if (storeToEdit) {
        await updateStore(storeToEdit.id, input);
        message = 'Tienda actualizada con éxito!';
      } else {
        await createStore(input);
        message = 'Tienda creada con éxito!';
      }
      await queryClient.invalidateQueries({ queryKey: ['stores'] });
      onFormSubmit(message);
      onClose();
    } catch (err) {
      toast.error(`Error: ${getErrorMessage(err)}`);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
      <Field label="Nombre" htmlFor="store-name" error={errors.name?.message} required>
        <Input
          id="store-name"
          icon="bx-store-alt"
          placeholder="Tienda Centro"
          autoComplete="off"
          disabled={isSubmitting}
          {...register('name', { required: 'El nombre es obligatorio' })}
        />
      </Field>

      <Field label="Ciudad" htmlFor="store-city" error={errors.city_id?.message} required>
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

      <Field label="Dirección" htmlFor="store-address" hint="Opcional.">
        <Textarea
          id="store-address"
          rows={3}
          placeholder="Av. Principal 123"
          disabled={isSubmitting}
          {...register('address')}
        />
      </Field>

      <FormActions>
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {storeToEdit ? 'Guardar cambios' : 'Crear tienda'}
        </Button>
      </FormActions>
    </form>
  );
};