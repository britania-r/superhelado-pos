// src/components/print/usePrintJob.tsx
// Imprime (o guarda como PDF) un documento armado para papel, sin la pantalla de fondo.
//
// Cómo funciona: el documento se dibuja en un <div class="print-root"> al final del <body>.
// En pantalla no se ve; al imprimir, global.css oculta todo lo demás y solo sale ese documento.
// El título de la pestaña pasa a ser el nombre sugerido del PDF.
//
// El documento se queda en la página hasta que se llama a clear() (al cerrar el modal) o se
// imprime otro: en celulares la vista previa se arma después de window.print() y, si se
// quitara antes, saldría en blanco.

import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface PrintJob {
  id: number;
  /** Nombre sugerido del archivo al guardar como PDF */
  title: string;
  content: ReactNode;
}

/** Dibuja el contenido en el contenedor de impresión (oculto en pantalla) */
const PrintPortal = ({ children }: { children: ReactNode }) => {
  const [node] = useState(() => {
    const element = document.createElement('div');
    element.className = 'print-root';
    return element;
  });

  useLayoutEffect(() => {
    document.body.appendChild(node);
    return () => node.remove();
  }, [node]);

  return createPortal(children, node);
};

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/* Espera a que carguen las imágenes del documento (logo, foto del producto), máximo 4 s */
const waitForImages = (root: Element | null) => {
  const images = root ? Array.from(root.querySelectorAll('img')) : [];
  const pending = images
    .filter((image) => !image.complete)
    .map(
      (image) =>
        new Promise<void>((resolve) => {
          image.addEventListener('load', () => resolve(), { once: true });
          image.addEventListener('error', () => resolve(), { once: true });
        })
    );
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 4000));
  return Promise.race([Promise.all(pending).then(() => undefined), timeout]);
};

export const usePrintJob = () => {
  const [job, setJob] = useState<PrintJob | null>(null);
  const [preparing, setPreparing] = useState(false);

  useEffect(() => {
    if (!job) return;
    let cancelled = false;
    const previousTitle = document.title;
    const restoreTitle = () => {
      document.title = previousTitle;
    };

    const run = async () => {
      await nextFrame();
      await waitForImages(document.querySelector('.print-root'));
      await document.fonts?.ready;
      if (cancelled) return;
      document.title = job.title;
      window.addEventListener('afterprint', restoreTitle, { once: true });
      setPreparing(false);
      window.print();
    };
    run();

    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', restoreTitle);
      restoreTitle();
    };
  }, [job]);

  return {
    /** Arma el documento y abre el diálogo de impresión */
    print: (title: string, content: ReactNode) => {
      setPreparing(true);
      setJob((current) => ({ id: (current?.id ?? 0) + 1, title, content }));
    },
    /** Quita el documento de la página (por ejemplo al cerrar el modal) */
    clear: () => {
      setPreparing(false);
      setJob(null);
    },
    /** Se está armando el documento (todavía no se abre la ventana de impresión) */
    preparing,
    /** Hay que dibujarlo en el componente que imprime */
    printElement: job ? <PrintPortal key={job.id}>{job.content}</PrintPortal> : null,
  };
};