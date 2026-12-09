// src/features/reports/print/PrintHeader.tsx
// Encabezado común de los documentos impresos: logo, título, período, tienda y quién lo generó.

import type { ReactNode } from 'react';
import { formatDay, type DateRange, type ReportPeriod } from '../lib/periods';
import { signedPercent } from '../lib/format';
import type { Change } from '../lib/metrics';
import styles from './printDocument.module.css';

/** Datos que comparten todos los documentos */
export interface PrintContext {
  period: ReportPeriod;
  /** "Todas las tiendas" o el nombre de la tienda */
  storeName: string;
  allStores: boolean;
  /** Nombre de quien lo genera */
  generatedBy: string | null;
  generatedAt: Date;
}

/** "1 dic 2026 al 7 dic 2026" (siempre con año: el papel se guarda) */
export const rangeText = ({ start, end }: DateRange) =>
  start === end ? formatDay(start, 'shortYear') : `${formatDay(start, 'shortYear')} al ${formatDay(end, 'shortYear')}`;

const generatedFormat = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** Nombre sugerido del PDF: "Ranking de productos - Todas las tiendas - 2026-12-01 al 2026-12-07" */
export const printFileName = (title: string, context: PrintContext) => {
  const { start, end } = context.period.current;
  const dates = start === end ? start : `${start} al ${end}`;
  return [title, context.storeName, dates].join(' - ').replace(/[\\/:*?"<>|]/g, '-');
};

interface PrintHeaderProps {
  context: PrintContext;
  kicker: string;
  title: string;
  subtitle?: ReactNode;
}

export const PrintHeader = ({ context, kicker, title, subtitle }: PrintHeaderProps) => (
  <header className={styles.header}>
    <div className={styles.brand}>
      <img className={styles.logo} src="/brand/chepys-logo.webp" alt="Chepys" />
      <div>
        <p className={styles.kicker}>{kicker}</p>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
    </div>

    <dl className={styles.meta}>
      <dt>Período</dt>
      <dd>{rangeText(context.period.current)}</dd>
      <dt>Se compara con</dt>
      <dd>{rangeText(context.period.previous)}</dd>
      <dt>Tienda</dt>
      <dd>{context.storeName}</dd>
      <dt>Generado</dt>
      <dd>
        {generatedFormat.format(context.generatedAt)}
        {context.generatedBy ? ` · ${context.generatedBy}` : ''}
      </dd>
    </dl>
  </header>
);

/** Variación en texto con color: "+12.5%" verde, "−3%" rojo, "Nuevo" si antes no se vendía */
export const PrintChange = ({ change }: { change: Change }) => {
  if (change.ratio === null) return <span className={styles.up}>Nuevo</span>;
  if (Math.abs(change.ratio) < 0.0005) return <span className={styles.muted}>Igual</span>;
  return <span className={change.ratio > 0 ? styles.up : styles.down}>{signedPercent(change.ratio)}</span>;
};