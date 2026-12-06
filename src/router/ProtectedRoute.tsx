// src/router/ProtectedRoute.tsx

import { Navigate, Outlet } from 'react-router-dom';
import { useUserStore } from '../store/userStore';
import { FullScreenLoader } from '../components/ui/FullScreenLoader';
import { ProfileErrorPage } from '../features/errors/ProfileErrorPage';

export const ProtectedRoute = () => {
  const { user, profile, isLoading } = useUserStore();

  if (isLoading) {
    return <FullScreenLoader />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Hay sesión pero no perfil: sin rol no se puede decidir qué mostrar
  if (!profile) {
    return <ProfileErrorPage />;
  }

  return <Outlet />;
};