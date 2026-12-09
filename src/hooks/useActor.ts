// src/hooks/useActor.ts
// Quién está usando la app (id y correo), para las reglas de permisos de usuarios.

import { useMemo } from 'react';
import { useUserStore } from '../store/userStore';
import type { Actor } from '../lib/permissions';

export const useActor = (): Actor | null => {
  const user = useUserStore((state) => state.user);
  const profileEmail = useUserStore((state) => state.profile?.email ?? null);

  return useMemo(
    () => (user ? { id: user.id, email: user.email ?? profileEmail } : null),
    [user, profileEmail]
  );
};