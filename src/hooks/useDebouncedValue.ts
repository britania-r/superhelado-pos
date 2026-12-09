// src/hooks/useDebouncedValue.ts

import { useEffect, useState } from 'react';

/** El mismo valor, pero recién cuando deja de cambiar por `delay` ms.
    Sirve para buscar mientras se escribe sin pedirle a la base en cada tecla. */
export const useDebouncedValue = <T>(value: T, delay = 300): T => {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
};