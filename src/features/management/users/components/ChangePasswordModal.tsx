// src/features/management/users/components/ChangePasswordModal.tsx
// Ponerle una contraseña nueva a un usuario (o a uno mismo).

import { useEffect, useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import toast from 'react-hot-toast';
import type { Profile } from '../../../../types';
import { useSetUserPassword } from '../../../../hooks/queries';
import { getErrorMessage } from '../../../../lib/errors';
import { Modal } from '../../../../components/ui/Modal';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Checkbox } from '../../../../components/ui/Checkbox';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import styles from './ChangePasswordModal.module.css';

const MIN_PASSWORD = 6;
const MAX_PASSWORD = 72;

interface PasswordFormData {
  password: string;
  confirm: string;
}

interface ChangePasswordModalProps {
  /** null = cerrado */
  user: Profile | null;
  isSelf: boolean;
  onClose: () => void;
}

export const ChangePasswordModal = ({ user, isSelf, onClose }: ChangePasswordModalProps) => {
  const [showPasswords, setShowPasswords] = useState(false);
  const setPassword = useSetUserPassword();
  const {
    register,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<PasswordFormData>({ defaultValues: { password: '', confirm: '' } });

  /* Cada vez que se abre para otro usuario, el formulario empieza vacío */
  useEffect(() => {
    reset({ password: '', confirm: '' });
    setShowPasswords(false);
  }, [user, reset]);

  const name = user?.full_name || user?.email || 'este usuario';

  const onSubmit: SubmitHandler<PasswordFormData> = async (data) => {
    if (!user) return;
    try {
      await setPassword.mutateAsync({ id: user.id, password: data.password });
      toast.success(isSelf ? 'Tu contraseña se cambió.' : 'Contraseña cambiada.');
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Modal
      isOpen={!!user}
      onClose={onClose}
      title={isSelf ? 'Cambiar mi contraseña' : 'Cambiar contraseña'}
      description={
        isSelf
          ? 'La usarás la próxima vez que inicies sesión.'
          : `${name} la usará la próxima vez que inicie sesión. Compártela de forma segura.`
      }
      size="sm"
      dismissible={!isSubmitting}
    >
      <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
        <Field
          label="Contraseña nueva"
          htmlFor="new-password"
          error={errors.password?.message}
          hint={`Mínimo ${MIN_PASSWORD} caracteres.`}
          required
        >
          <Input
            id="new-password"
            type={showPasswords ? 'text' : 'password'}
            icon="bx-lock-alt"
            autoComplete="new-password"
            {...register('password', {
              required: 'Escribe la contraseña nueva',
              minLength: { value: MIN_PASSWORD, message: `Mínimo ${MIN_PASSWORD} caracteres` },
              maxLength: { value: MAX_PASSWORD, message: `Máximo ${MAX_PASSWORD} caracteres` },
            })}
          />
        </Field>

        <Field label="Repite la contraseña" htmlFor="confirm-password" error={errors.confirm?.message} required>
          <Input
            id="confirm-password"
            type={showPasswords ? 'text' : 'password'}
            icon="bx-lock-alt"
            autoComplete="new-password"
            {...register('confirm', {
              required: 'Repite la contraseña',
              validate: (value) => value === getValues('password') || 'Las contraseñas no coinciden',
            })}
          />
        </Field>

        <Checkbox
          label="Mostrar contraseñas"
          checked={showPasswords}
          onChange={(event) => setShowPasswords(event.target.checked)}
        />

        <FormActions>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" icon="bx-key" loading={isSubmitting}>
            Cambiar contraseña
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
};