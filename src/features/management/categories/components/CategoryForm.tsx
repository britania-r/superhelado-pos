// src/features/management/categories/components/CategoryForm.tsx

import { Controller, useForm, type SubmitHandler } from 'react-hook-form';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { createCategory, updateCategory } from '../../../../api/categories.api';
import type { Category, CategoryType } from '../../../../types';
import { getErrorMessage, isDuplicateError } from '../../../../lib/errors';
import { CATEGORY_TYPE_BADGES, CATEGORY_TYPE_DESCRIPTIONS, PRODUCT_TYPE_LABELS } from '../../../../lib/labels';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import { SearchableSelect, type SelectOption } from '../../../../components/ui/SearchableSelect';
import styles from './CategoryForm.module.css';

interface CategoryFormData {
  name: string;
  category_type: CategoryType;
}

interface CategoryFormProps {
  categoryToEdit: Category | null;
  onFormSubmit: () => void;
  onClose: () => void;
}

const TYPE_OPTIONS: SelectOption<CategoryType>[] = (['venta', 'almacen', 'venta_almacen'] as const).map((type) => ({
  value: type,
  label: PRODUCT_TYPE_LABELS[type],
  description: CATEGORY_TYPE_DESCRIPTIONS[type],
  icon: CATEGORY_TYPE_BADGES[type].icon,
}));

export const CategoryForm = ({ categoryToEdit, onFormSubmit, onClose }: CategoryFormProps) => {
  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    formState: { isSubmitting, errors },
  } = useForm<CategoryFormData>({ defaultValues: { name: '', category_type: 'venta' } });
  const queryClient = useQueryClient();

  useEffect(() => {
    reset(
      categoryToEdit
        ? { name: categoryToEdit.name, category_type: categoryToEdit.category_type }
        : { name: '', category_type: 'venta' }
    );
  }, [categoryToEdit, reset]);

  const selectedType = watch('category_type') ?? 'venta';
  /* Ampliar a "venta y almacén" siempre se puede; reducir, solo si sus productos siguen cabiendo */
  const isNarrowing =
    !!categoryToEdit && categoryToEdit.category_type === 'venta_almacen' && selectedType !== 'venta_almacen';
  const isSwitching =
    !!categoryToEdit &&
    categoryToEdit.category_type !== 'venta_almacen' &&
    selectedType !== 'venta_almacen' &&
    selectedType !== categoryToEdit.category_type;

  const onSubmit: SubmitHandler<CategoryFormData> = async (data) => {
    try {
      const input = { name: data.name, category_type: data.category_type };
      if (categoryToEdit) {
        await updateCategory(categoryToEdit.id, input);
      } else {
        await createCategory(input);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
        // Los productos muestran su categoría
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      ]);
      onFormSubmit();
      onClose();
    } catch (err) {
      toast.error(isDuplicateError(err) ? 'Ya existe una categoría con ese nombre.' : getErrorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
      <Field label="Nombre" htmlFor="category-name" error={errors.name?.message} required>
        <Input
          id="category-name"
          icon="bx-category"
          placeholder={selectedType === 'almacen' ? 'Insumos' : 'Helados'}
          autoComplete="off"
          disabled={isSubmitting}
          {...register('name', {
            validate: (value) => value.trim() !== '' || 'El nombre es obligatorio',
          })}
        />
      </Field>

      <Field
        label="Tipo"
        htmlFor="category-type"
        hint={
          isNarrowing || isSwitching
            ? 'Solo se puede cambiar si todos sus productos siguen cabiendo en el tipo nuevo.'
            : 'Define en qué productos se puede usar y si aparece en el punto de venta.'
        }
        required
      >
        <Controller
          name="category_type"
          control={control}
          render={({ field }) => (
            <SearchableSelect
              id="category-type"
              ref={field.ref}
              value={field.value}
              options={TYPE_OPTIONS}
              searchable={false}
              disabled={isSubmitting}
              label="Tipo de categoría"
              onBlur={field.onBlur}
              onChange={field.onChange}
            />
          )}
        />
      </Field>

      <FormActions>
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {categoryToEdit ? 'Guardar cambios' : 'Crear categoría'}
        </Button>
      </FormActions>
    </form>
  );
};