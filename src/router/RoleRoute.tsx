// src/router/RoleRoute.tsx

import { Navigate, Outlet } from 'react-router-dom';
import { useUserStore } from '../store/userStore';
import { canAccess, getHomePath, type Role } from '../lib/roles';

interface RoleRouteProps {
  /** Roles que pueden ver las rutas hijas */
  allow: readonly Role[];
}

/* Deja pasar solo a los roles indicados; el resto vuelve a su página de inicio.
   Va dentro de ProtectedRoute, que ya garantiza sesión y perfil cargados. */
export const RoleRoute = ({ allow }: RoleRouteProps) => {
  const { profile } = useUserStore();

  // ProtectedRoute no deja llegar aquí sin perfil; es solo por seguridad de tipos
  if (!profile) return null;

  if (!canAccess(profile.role, allow)) {
    return <Navigate to={getHomePath(profile.role)} replace />;
  }

  return <Outlet />;
};