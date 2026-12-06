// src/features/management/cities/components/CityForm.tsx

import { Controller, useForm, type SubmitHandler } from 'react-hook-form';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { createCity, updateCity } from '../../../../api/cities.api';
import type { City } from '../../../../types';
import { getErrorMessage } from '../../../../lib/errors';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Switch } from '../../../../components/ui/Switch';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import styles from './CityForm.module.css';

interface CityFormData {
  name: string;
  is_active: boolean;
}

interface CityFormProps {
  cityToEdit: City | null;
  onFormSubmit: (successMessage: string) => void;
  onClose: () => void;
}

export const CityForm = ({ cityToEdit, onFormSubmit, onClose }: CityFormProps) => {
  const { register, control, handleSubmit, reset, formState: { isSubmitting, errors } } = useForm<CityFormData>();
  const queryClient = useQueryClient();

  useEffect(() => {
    reset(
      cityToEdit
        ? { name: cityToEdit.name, is_active: cityToEdit.is_active }
        : { name: '', is_active: true }
    );
  }, [cityToEdit, reset]);

  const onSubmit: SubmitHandler<CityFormData> = async (data) => {
    try {
      if (cityToEdit) {
        await updateCity(cityToEdit.id, data);
      } else {
        await createCity(data);
      }
      // Las tiendas y almacenes muestran el nombre de la ciudad
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cities'] }),
        queryClient.invalidateQueries({ queryKey: ['stores'] }),
        queryClient.invalidateQueries({ queryKey: ['warehouses'] }),
      ]);
      onFormSubmit(cityToEdit ? 'Ciudad actualizada.' : 'Ciudad creada.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
      <Field label="Nombre" htmlFor="city-name" error={errors.name?.message} required>
        <Input
          id="city-name"
          icon="bx-map"
          placeholder="Cusco"
          autoComplete="off"
          disabled={isSubmitting}
          {...register('name', {
            validate: (value) => value.trim() !== '' || 'El nombre es obligatorio',
          })}
        />
      </Field>

      <Controller
        name="is_active"
        control={control}
        render={({ field }) => (
          <div className={styles.status}>
            <Switch
              checked={field.value}
              onChange={field.onChange}
              disabled={isSubmitting}
              label={field.value ? 'Activa' : 'Inactiva'}
            />
            <p className={styles.hint}>
              Una ciudad inactiva no aparece al crear tiendas, almacenes ni usuarios nuevos.
            </p>
          </div>
        )}
      />

      <FormActions>
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {cityToEdit ? 'Guardar cambios' : 'Crear ciudad'}
        </Button>
      </FormActions>
    </form>
  );
};