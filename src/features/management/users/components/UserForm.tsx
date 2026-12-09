// src/features/management/users/components/UserForm.tsx

import { Controller, useForm, type SubmitHandler } from 'react-hook-form';
import { useEffect, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { createNewUser, updateProfile, type CreateUserData, type UpdateProfileData } from '../../../../api/profiles.api';
import { useCities, useStores, useWarehouses } from '../../../../hooks/queries';
import { useActor } from '../../../../hooks/useActor';
import { canGrantAdmin } from '../../../../lib/permissions';
import type { Profile, Role } from '../../../../types';
import { getErrorMessage } from '../../../../lib/errors';
import { ROLE_LABELS } from '../../../../lib/labels';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../../../components/ui/SearchableSelect';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import styles from './UserForm.module.css';

interface UserFormData {
  email: string;
  password?: string;
  full_name: string;
  role: Role | '';
  /** Solo vendedores */
  store_id?: string | null;
  /** Solo almaceneros: filtra la lista de almacenes (no se guarda) */
  city_id?: string;
  /** Solo almaceneros, como texto para el selector */
  warehouse_id?: string;
}

interface UserFormProps {
  userToEdit: Profile | null;
  onUserSaved: () => void;
  onClose: () => void;
}

const ROLE_OPTIONS: SelectOption<Role>[] = [
  {
    value: 'admin',
    label: ROLE_LABELS.admin,
    description: 'Gestiona productos, usuarios, inventario y reportes',
    icon: 'bx-shield-quarter',
  },
  {
    value: 'vendedor',
    label: ROLE_LABELS.vendedor,
    description: 'Vende en la tienda que tenga asignada',
    icon: 'bx-user',
  },
  {
    value: 'almacenero',
    label: ROLE_LABELS.almacenero,
    description: 'Arma y confirma las salidas de su almacén',
    icon: 'bx-package',
  },
];

export const UserForm = ({ userToEdit, onUserSaved, onClose }: UserFormProps) => {
  const { data: stores = [], isLoading: storesLoading } = useStores();
  const { data: cities = [], isLoading: citiesLoading } = useCities();
  const { data: warehouses = [], isLoading: warehousesLoading } = useWarehouses();
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    getValues,
    setValue,
    formState: { isSubmitting, errors },
  } = useForm<UserFormData>();

  const actor = useActor();
  const isEditing = !!userToEdit;
  /* Nadie cambia su propio rol (la base tampoco lo permite) */
  const isSelf = !!userToEdit && userToEdit.id === actor?.id;
  const role = watch('role');

  /* Solo el administrador principal puede dar el rol de administrador */
  const roleOptions = useMemo<SelectOption<Role>[]>(
    () =>
      ROLE_OPTIONS.map((option) =>
        option.value === 'admin' && !canGrantAdmin(actor) && userToEdit?.role !== 'admin'
          ? { ...option, disabled: true, description: 'Solo lo asigna el administrador principal' }
          : option
      ),
    [actor, userToEdit]
  );
  const cityId = watch('city_id');

  useEffect(() => {
    if (userToEdit) {
      reset({
        email: userToEdit.email || '',
        full_name: userToEdit.full_name || '',
        role: userToEdit.role,
        store_id: userToEdit.store_id || undefined,
        city_id: undefined,
        warehouse_id: userToEdit.warehouse_id ? String(userToEdit.warehouse_id) : undefined,
        password: '',
      });
    } else {
      reset({
        email: '',
        full_name: '',
        role: '',
        store_id: undefined,
        city_id: undefined,
        warehouse_id: undefined,
        password: '',
      });
    }
  }, [userToEdit, reset]);

  /* Al editar un almacenero, la ciudad sale de su almacén (cuando la lista ya cargó) */
  useEffect(() => {
    if (!userToEdit?.warehouse_id || getValues('city_id')) return;
    const warehouse = warehouses.find((item) => item.id === userToEdit.warehouse_id);
    if (warehouse) setValue('city_id', String(warehouse.city_id));
  }, [userToEdit, warehouses, getValues, setValue]);

  const storeOptions = useMemo<SelectOption[]>(
    () =>
      stores.map((store) => ({
        value: store.id,
        label: store.name,
        description: store.cities?.name ?? store.address ?? undefined,
        icon: 'bx-store-alt',
      })),
    [stores]
  );

  /* Ciudades activas que tienen almacenes activos (más la del usuario que se edita) */
  const cityOptions = useMemo<SelectOption[]>(() => {
    const citiesWithWarehouses = new Set(
      warehouses
        .filter((warehouse) => warehouse.is_active || warehouse.id === userToEdit?.warehouse_id)
        .map((warehouse) => warehouse.city_id)
    );
    return cities
      .filter((city) => citiesWithWarehouses.has(city.id))
      .map((city) => ({ value: String(city.id), label: city.name, icon: 'bx-map' }));
  }, [cities, warehouses, userToEdit]);

  /* Almacenes de la ciudad elegida (activos, más el actual del usuario) */
  const warehouseOptions = useMemo<SelectOption[]>(
    () =>
      warehouses
        .filter((warehouse) => String(warehouse.city_id) === cityId)
        .filter((warehouse) => warehouse.is_active || warehouse.id === userToEdit?.warehouse_id)
        .map((warehouse) => ({
          value: String(warehouse.id),
          label: warehouse.name,
          description: warehouse.is_active ? warehouse.address ?? undefined : 'Inactivo',
          icon: 'bx-building-house',
        })),
    [warehouses, cityId, userToEdit]
  );

  const onSubmit: SubmitHandler<UserFormData> = async (data) => {
    const storeId = data.role === 'vendedor' ? data.store_id || null : null;
    const warehouseId = data.role === 'almacenero' && data.warehouse_id ? Number(data.warehouse_id) : null;

    try {
      if (userToEdit) {
        const updatePayload: UpdateProfileData = {
          full_name: data.full_name,
          role: data.role || undefined,
          store_id: storeId,
          warehouse_id: warehouseId,
        };
        await updateProfile(userToEdit.id, updatePayload);
        toast.success('Usuario actualizado con éxito!');
      } else {
        if (!data.password || data.password.length < 6) {
          throw new Error('La contraseña debe tener al menos 6 caracteres.');
        }
        if (!data.role) {
          throw new Error('El rol es obligatorio para crear un usuario.');
        }

        const createPayload: CreateUserData = {
          email: data.email,
          password: data.password,
          full_name: data.full_name,
          role: data.role,
          store_id: storeId,
          warehouse_id: warehouseId,
        };
        await createNewUser(createPayload);
        toast.success('Usuario creado con éxito!');
      }

      // Refresca la lista de usuarios sin recargar la página
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      onUserSaved();
      onClose();
    } catch (err) {
      toast.error(`Error: ${getErrorMessage(err)}`);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
      <div className={styles.grid}>
        <Field
          label="Nombre completo"
          htmlFor="user-full-name"
          error={errors.full_name?.message}
          required
          className={styles.full}
        >
          <Input
            id="user-full-name"
            icon="bx-user"
            placeholder="María Pérez"
            autoComplete="off"
            {...register('full_name', { required: 'El nombre completo es obligatorio' })}
          />
        </Field>

        <Field
          label="Correo electrónico"
          htmlFor="user-email"
          error={errors.email?.message}
          hint={isEditing ? 'El correo no se puede cambiar.' : undefined}
          required={!isEditing}
          className={isEditing ? styles.full : undefined}
        >
          <Input
            id="user-email"
            type="email"
            icon="bx-envelope"
            placeholder="maria@correo.com"
            autoComplete="off"
            disabled={isEditing}
            {...register('email', {
              required: !userToEdit ? 'El correo es obligatorio' : false,
              pattern: !userToEdit ? { value: /^\S+@\S+\.\S+$/, message: 'Correo inválido' } : undefined,
            })}
          />
        </Field>

        {!isEditing && (
          <Field
            label="Contraseña temporal"
            htmlFor="user-password"
            error={errors.password?.message}
            hint="Mínimo 6 caracteres."
            required
          >
            <Input
              id="user-password"
              type="password"
              icon="bx-lock-alt"
              autoComplete="new-password"
              {...register('password', {
                required: 'La contraseña es obligatoria',
                minLength: { value: 6, message: 'Mínimo 6 caracteres' },
              })}
            />
          </Field>
        )}

        <Field
          label="Rol"
          htmlFor="user-role"
          error={errors.role?.message}
          hint={isSelf ? 'No puedes cambiar tu propio rol.' : undefined}
          required
          className={role === 'vendedor' ? undefined : styles.full}
        >
          <Controller
            name="role"
            control={control}
            rules={{ required: 'El rol es obligatorio' }}
            render={({ field }) => (
              <SearchableSelect
                ref={field.ref}
                value={field.value}
                options={roleOptions}
                searchable={false}
                disabled={isSelf}
                label="Rol"
                placeholder="Selecciona un rol"
                onBlur={field.onBlur}
                /* Al cambiar de rol se limpian tienda, ciudad y almacén */
                onChange={(nextRole) =>
                  reset({
                    ...getValues(),
                    role: nextRole,
                    store_id: undefined,
                    city_id: undefined,
                    warehouse_id: undefined,
                  })
                }
              />
            )}
          />
        </Field>

        {role === 'vendedor' && (
          <Field label="Tienda" htmlFor="user-store" error={errors.store_id?.message} required>
            <Controller
              name="store_id"
              control={control}
              rules={{ required: 'La tienda es obligatoria para vendedores' }}
              render={({ field }) => (
                <SearchableSelect
                  ref={field.ref}
                  value={field.value}
                  options={storeOptions}
                  loading={storesLoading}
                  icon="bx-store-alt"
                  label="Tienda"
                  placeholder="Selecciona una tienda"
                  searchPlaceholder="Buscar tienda…"
                  emptyMessage="No hay tiendas con ese nombre"
                  onBlur={field.onBlur}
                  onChange={field.onChange}
                />
              )}
            />
          </Field>
        )}

        {role === 'almacenero' && (
          <>
            <Field label="Ciudad" htmlFor="user-city" error={errors.city_id?.message} required>
              <Controller
                name="city_id"
                control={control}
                rules={{ required: 'Elige la ciudad del almacén' }}
                render={({ field }) => (
                  <SearchableSelect
                    ref={field.ref}
                    value={field.value}
                    options={cityOptions}
                    loading={citiesLoading || warehousesLoading}
                    icon="bx-map"
                    label="Ciudad"
                    placeholder="Selecciona una ciudad"
                    searchPlaceholder="Buscar ciudad…"
                    emptyMessage="No hay ciudades con almacenes"
                    onBlur={field.onBlur}
                    onChange={(value) => {
                      field.onChange(value);
                      // El almacén elegido era de otra ciudad
                      setValue('warehouse_id', undefined);
                    }}
                  />
                )}
              />
            </Field>

            <Field label="Almacén" htmlFor="user-warehouse" error={errors.warehouse_id?.message} required>
              <Controller
                name="warehouse_id"
                control={control}
                rules={{ required: 'El almacén es obligatorio para almaceneros' }}
                render={({ field }) => (
                  <SearchableSelect
                    ref={field.ref}
                    value={field.value}
                    options={warehouseOptions}
                    loading={warehousesLoading}
                    disabled={!cityId}
                    icon="bx-building-house"
                    label="Almacén"
                    placeholder={cityId ? 'Selecciona un almacén' : 'Primero elige la ciudad'}
                    searchPlaceholder="Buscar almacén…"
                    emptyMessage="No hay almacenes activos en esta ciudad"
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                  />
                )}
              />
            </Field>
          </>
        )}
      </div>

      <FormActions>
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {isEditing ? 'Guardar cambios' : 'Crear usuario'}
        </Button>
      </FormActions>
    </form>
  );
};