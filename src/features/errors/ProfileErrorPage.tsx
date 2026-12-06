// src/features/errors/ProfileErrorPage.tsx

import { useState } from 'react';
import toast from 'react-hot-toast';
import { useUserStore } from '../../store/userStore';
import { Logo } from '../../components/ui/Logo';
import { Button } from '../../components/ui/Button';
import styles from './ProfileErrorPage.module.css';

/* Hay sesión pero no se pudo leer el perfil (sin conexión, o el usuario no tiene perfil).
   Sin perfil no se conoce el rol, así que no se muestra ninguna pantalla de la app. */
export const ProfileErrorPage = () => {
  const { logout } = useUserStore();
  const [isLeaving, setIsLeaving] = useState(false);

  const handleLogout = async () => {
    setIsLeaving(true);
    try {
      await logout();
    } catch {
      toast.error('No se pudo cerrar sesión. Inténtalo de nuevo.');
      setIsLeaving(false);
    }
  };

  return (
    <main className={styles.page}>
      <Logo variant="mark" className={styles.mark} alt="" />
      <h1 className={styles.title}>No pudimos cargar tu perfil</h1>
      <p className={styles.text}>
        Revisa tu conexión e inténtalo de nuevo. Si el problema sigue, pide al administrador que revise tu
        usuario.
      </p>

      <div className={styles.actions}>
        <Button icon="bx-refresh" onClick={() => window.location.reload()} disabled={isLeaving}>
          Reintentar
        </Button>
        <Button variant="secondary" icon="bx-log-out" onClick={handleLogout} loading={isLeaving}>
          Cerrar sesión
        </Button>
      </div>
    </main>
  );
};