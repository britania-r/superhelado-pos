// src/hooks/usePagedList.ts

import { useCallback, useEffect, useRef, useState } from 'react';
import { LIST_PAGE_SIZE } from '../api/inventory.api';

/* Página actual de una lista que se pagina en la base.
   · Vuelve a la página 1 cuando cambian los filtros.
   · Al pasar de página sube al inicio de la lista (topRef va en la barra de filtros).
   · usePageCount: si la lista se achica (se anuló o despachó algo) y la página
     ya no existe, salta a la última. */
export const usePagedList = (filters: unknown) => {
  const filtersKey = JSON.stringify(filters);
  const [state, setState] = useState({ key: filtersKey, page: 1 });
  const topRef = useRef<HTMLDivElement>(null);

  // Filtros nuevos → página 1 (se ajusta durante el render, sin esperar a un efecto)
  if (state.key !== filtersKey) setState({ key: filtersKey, page: 1 });
  const page = state.key === filtersKey ? state.page : 1;

  const setPage = useCallback((next: number) => {
    setState((current) => ({ ...current, page: Math.max(1, next) }));
  }, []);

  const goToPage = useCallback(
    (next: number) => {
      setPage(next);
      // La paginación está abajo: vuelve al inicio de la lista
      topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    },
    [setPage]
  );

  return { page, setPage, goToPage, topRef };
};

/** Total de páginas de la lista; si la página actual ya no existe, va a la última */
export const usePageCount = (
  total: number | undefined,
  { page, setPage }: { page: number; setPage: (page: number) => void }
) => {
  const totalPages = Math.max(1, Math.ceil((total ?? 0) / LIST_PAGE_SIZE));

  useEffect(() => {
    if (total !== undefined && page > totalPages) setPage(totalPages);
  }, [total, page, totalPages, setPage]);

  return totalPages;
};