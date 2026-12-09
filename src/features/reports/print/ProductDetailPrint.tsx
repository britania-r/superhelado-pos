// src/features/reports/print/ProductDetailPrint.tsx
// Reporte detallado de un producto para imprimir o guardar en PDF:
// cifras con comparación, ventas en el tiempo, tiendas, pagos, precios y horas.

import { useState, type ReactNode } from 'react';
import type { RptProductDetail } from '../../../types';
import { compare, type AbcClass, type Change } from '../lib/metrics';
import { addDays, countDays, formatDay, isoToDate, isoWeekday, limaDay, todayInLima } from '../lib/periods';
import { WEEKDAYS, WEEKDAYS_SHORT, hourRangeLabel, int, money, moneyCompact, percent, plural, signedPercent } from '../lib/format';
import { PrintHeader, type PrintContext } from './PrintHeader';
import styles from './printDocument.module.css';

/** Cifras del período anterior (vienen del ranking ya cargado) */
export interface DetailPrevious {
  total_sales: number;
  units: number;
  tickets: number;
}

/** Puesto del producto en el ranking del período */
export interface DetailRank {
  rank: number;
  of: number;
  share: number;
  ticketShare: number;
  abc: AbcClass;
}

interface ProductDetailPrintProps {
  context: PrintContext;
  detail: RptProductDetail;
  previous: DetailPrevious;
  /** null si no se vendió en el período */
  rank: DetailRank | null;
}

/* ── Agrupar por día, semana o mes según el largo del período ── */

type BucketMode = 'day' | 'week' | 'month';

interface Bucket {
  key: string;
  /** Texto corto para el gráfico */
  axis: string;
  /** Texto completo para la tabla */
  label: string;
  total_sales: number;
  units: number;
  tickets: number;
}

const BUCKET_TITLES: Record<BucketMode, { title: string; column: string }> = {
  day: { title: 'Ventas por día', column: 'Día' },
  week: { title: 'Ventas por semana', column: 'Semana' },
  month: { title: 'Ventas por mes', column: 'Mes' },
};

const monthShort = new Intl.DateTimeFormat('es-PE', { month: 'short', timeZone: 'UTC' });
const monthLong = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortMonth = (iso: string) => monthShort.format(isoToDate(iso)).replace('.', '');

const bucketize = (days: RptProductDetail['by_day']): { mode: BucketMode; buckets: Bucket[] } => {
  const mode: BucketMode = days.length <= 31 ? 'day' : days.length <= 120 ? 'week' : 'month';
  if (days.length === 0) return { mode, buckets: [] };
  const first = days[0].day;
  const last = days[days.length - 1].day;
  const multiYear = first.slice(0, 4) !== last.slice(0, 4);

  const map = new Map<string, Bucket & { end: string }>();
  for (const day of days) {
    let key: string;
    if (mode === 'day') key = day.day;
    else if (mode === 'week') {
      /* Semanas de lunes a domingo; la primera y la última pueden quedar incompletas */
      const monday = addDays(day.day, -(isoWeekday(day.day) - 1));
      key = monday < first ? first : monday;
    } else key = day.day.slice(0, 7);

    const bucket = map.get(key) ?? { key, axis: '', label: '', total_sales: 0, units: 0, tickets: 0, end: day.day };
    bucket.total_sales += day.total_sales;
    bucket.units += day.units;
    bucket.tickets += day.tickets;
    bucket.end = day.day;
    map.set(key, bucket);
  }

  const buckets = [...map.values()].map((bucket) => {
    if (mode === 'day') {
      return { ...bucket, axis: String(Number(bucket.key.slice(8))), label: formatDay(bucket.key, 'weekdayShort') };
    }
    if (mode === 'week') {
      const sameMonth = bucket.key.slice(0, 7) === bucket.end.slice(0, 7);
      const label =
        bucket.key === bucket.end
          ? formatDay(bucket.key, 'short')
          : sameMonth
            ? `${Number(bucket.key.slice(8))}–${formatDay(bucket.end, 'short')}`
            : `${formatDay(bucket.key, 'short')} – ${formatDay(bucket.end, 'short')}`;
      return { ...bucket, axis: formatDay(bucket.key, 'short'), label };
    }
    const firstDay = `${bucket.key}-01`;
    return {
      ...bucket,
      axis: multiYear ? `${shortMonth(firstDay)} ${bucket.key.slice(2, 4)}` : shortMonth(firstDay),
      label: monthLong.format(isoToDate(firstDay)).replace(/^./, (c) => c.toUpperCase()),
    };
  });
  return { mode, buckets };
};

/* ── Gráfico de columnas estático (para papel no hace falta interacción) ── */

const niceMax = (value: number) => {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const steps = [1, 2, 2.5, 5, 10];
  const step = steps.find((s) => s * power >= value) ?? 10;
  return step * power;
};

const PrintColumns = ({ buckets }: { buckets: Bucket[] }) => {
  const width = 700;
  const height = 170;
  const left = 46;
  const right = 6;
  const top = 14;
  const bottom = 20;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const max = niceMax(Math.max(...buckets.map((bucket) => bucket.total_sales), 0));
  const slot = plotWidth / buckets.length;
  const barWidth = Math.max(2, Math.min(36, slot * 0.68));
  const labelEvery = Math.ceil(buckets.length / 16);
  const showValues = buckets.length <= 14;
  const y = (value: number) => top + plotHeight - (value / max) * plotHeight;

  return (
    <svg className={styles.chart} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Ventas en soles en el tiempo">
      {[0, 0.5, 1].map((ratio) => (
        <g key={ratio}>
          <line x1={left} x2={width - right} y1={y(max * ratio)} y2={y(max * ratio)} stroke={ratio === 0 ? '#D6D2C2' : '#ECEAE1'} strokeWidth="1" />
          <text x={left - 6} y={y(max * ratio) + 3} textAnchor="end" fontSize="9" fill="#5F6488">
            {moneyCompact(max * ratio)}
          </text>
        </g>
      ))}
      {buckets.map((bucket, index) => {
        const x = left + slot * index + (slot - barWidth) / 2;
        const barTop = y(bucket.total_sales);
        return (
          <g key={bucket.key}>
            {bucket.total_sales > 0 && (
              <rect x={x} y={barTop} width={barWidth} height={top + plotHeight - barTop} rx={Math.min(3, barWidth / 3)} fill="#3B4CA0" />
            )}
            {showValues && bucket.total_sales > 0 && (
              <text x={x + barWidth / 2} y={barTop - 3} textAnchor="middle" fontSize="8" fill="#232A5C">
                {moneyCompact(bucket.total_sales)}
              </text>
            )}
            {index % labelEvery === 0 && (
              <text x={x + barWidth / 2} y={height - 6} textAnchor="middle" fontSize="9" fill="#5F6488">
                {bucket.axis}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

/* ── Cifras ── */

const ChangeNote = ({ change, format }: { change: Change; format: (value: number) => string }) => {
  if (change.current === 0 && change.previous === 0) return <>Tampoco hubo antes</>;
  if (change.ratio === null) return <>Antes no se vendía</>;
  if (Math.abs(change.ratio) < 0.0005) return <>Igual que antes ({format(change.previous)})</>;
  return (
    <>
      <span className={change.ratio > 0 ? styles.up : styles.down}>{signedPercent(change.ratio)}</span> · antes{' '}
      {format(change.previous)}
    </>
  );
};

const Kpi = ({ label, value, note }: { label: string; value: string; note: ReactNode }) => (
  <div className={styles.kpi}>
    <p className={styles.kpiLabel}>{label}</p>
    <p className={styles.kpiValue}>{value}</p>
    <p className={styles.kpiNote}>{note}</p>
  </div>
);

const shareOf = (value: number, total: number) => (total > 0 ? value / total : 0);

/* Foto del producto; si no carga (sin internet, enlace roto) se muestra su inicial */
const ProductImage = ({ src, name }: { src: string | null; name: string }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className={styles.productImageEmpty} aria-hidden="true">
        {name.charAt(0)}
      </span>
    );
  }
  return <img className={styles.productImage} src={src} alt="" onError={() => setFailed(true)} />;
};

const daysAgoText = (timestamp: string) => {
  const days = countDays(limaDay(timestamp), todayInLima()) - 1;
  if (days <= 0) return 'hoy';
  return days === 1 ? 'ayer' : `hace ${int(days)} días`;
};

const dateTimeFormat = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const dateTime = (timestamp: string) => dateTimeFormat.format(new Date(timestamp));

export const ProductDetailPrint = ({ context, detail, previous, rank }: ProductDetailPrintProps) => {
  const { product, totals } = detail;
  const hasSales = totals.tickets > 0;
  const avgPrice = shareOf(totals.total_sales, totals.units);
  const previousAvgPrice = shareOf(previous.total_sales, previous.units);
  const { mode, buckets } = bucketize(detail.by_day);
  /* Si el período cruza de año, las fechas cortas llevan el año */
  const dayFormat = context.period.current.start.slice(0, 4) === context.period.current.end.slice(0, 4) ? 'short' : 'shortYear';

  /* Horas: días de la semana × horas con ventas, en unidades */
  const hours = detail.by_hour.map((row) => row.hour);
  const minHour = hours.length > 0 ? Math.min(...hours) : 0;
  const maxHour = hours.length > 0 ? Math.max(...hours) : 0;
  const hourColumns = Array.from({ length: maxHour - minHour + 1 }, (_, index) => minHour + index);
  const cell = new Map(detail.by_hour.map((row) => [`${row.weekday}-${row.hour}`, row.units]));
  const maxCell = Math.max(1, ...detail.by_hour.map((row) => row.units));
  const unitsByHour = new Map<number, number>();
  const unitsByWeekday = new Map<number, number>();
  for (const row of detail.by_hour) {
    unitsByHour.set(row.hour, (unitsByHour.get(row.hour) ?? 0) + row.units);
    unitsByWeekday.set(row.weekday, (unitsByWeekday.get(row.weekday) ?? 0) + row.units);
  }
  const peakHour = [...unitsByHour.entries()].sort((a, b) => b[1] - a[1])[0];
  const peakWeekday = [...unitsByWeekday.entries()].sort((a, b) => b[1] - a[1])[0];

  const tags = [product.category_name, product.code ? `Código ${product.code}` : null].filter(Boolean).join(' · ');

  return (
    <article className={styles.doc}>
      <PrintHeader context={context} kicker="Reporte de producto" title="Detalle del producto" />

      <div className={styles.productHero}>
        <ProductImage src={product.image_url} name={product.name} />
        <div>
          <h2 className={styles.productTitle}>{product.name}</h2>
          <p className={styles.productTags}>{tags}</p>
        </div>
      </div>

      <div className={`${styles.kpis} ${styles.kpis3}`}>
        <Kpi label="Ventas" value={money(totals.total_sales)} note={<ChangeNote change={compare(totals.total_sales, previous.total_sales)} format={money} />} />
        <Kpi label="Unidades" value={int(totals.units)} note={<ChangeNote change={compare(totals.units, previous.units)} format={int} />} />
        <Kpi
          label="N.º de ventas"
          value={int(totals.tickets)}
          note={<ChangeNote change={compare(totals.tickets, previous.tickets)} format={int} />}
        />
        <Kpi
          label="Precio promedio"
          value={hasSales ? money(avgPrice) : '—'}
          note={
            hasSales && previous.units > 0 ? (
              <ChangeNote change={compare(avgPrice, previousAvgPrice)} format={money} />
            ) : (
              'Ventas ÷ unidades'
            )
          }
        />
        <Kpi
          label="Participación"
          value={rank ? percent(rank.share) : '0%'}
          note={rank ? `De todo lo vendido · aparece en ${percent(rank.ticketShare)} de las ventas` : 'De todo lo vendido'}
        />
        <Kpi
          label="Puesto"
          value={rank ? `#${int(rank.rank)}` : '—'}
          note={rank ? `De ${plural(rank.of, 'producto')} vendidos · Clase ${rank.abc}` : 'No entró al ranking'}
        />
      </div>

      {!hasSales ? (
        <div className={styles.notice}>
          <strong>Este producto no se vendió en el período.</strong>{' '}
          {detail.last_sale_before
            ? `Su última venta fue el ${dateTime(detail.last_sale_before)} (${daysAgoText(detail.last_sale_before)}).`
            : `No tiene ninguna venta registrada${context.allStores ? '' : ' en esta tienda'}.`}
        </div>
      ) : (
        <>
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{BUCKET_TITLES[mode].title}</h2>
            <p className={styles.sectionHint}>
              Primera venta del período: {dateTime(totals.first_sale_at!)} · Última: {dateTime(totals.last_sale_at!)}
            </p>
            <div className={styles.keepTogether}>
              <PrintColumns buckets={buckets} />
            </div>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{BUCKET_TITLES[mode].column}</th>
                  <th className={styles.num}>Ventas</th>
                  <th className={styles.num}>Unidades</th>
                  <th className={styles.num}>N.º de ventas</th>
                  <th className={styles.num}>% del período</th>
                </tr>
              </thead>
              <tbody>
                {buckets.map((bucket) => (
                  <tr key={bucket.key}>
                    <td>{bucket.label}</td>
                    {bucket.tickets > 0 ? (
                      <>
                        <td className={`${styles.num} ${styles.strong}`}>{money(bucket.total_sales)}</td>
                        <td className={styles.num}>{int(bucket.units)}</td>
                        <td className={styles.num}>{int(bucket.tickets)}</td>
                        <td className={styles.num}>{percent(shareOf(bucket.total_sales, totals.total_sales))}</td>
                      </>
                    ) : (
                      <td className={`${styles.num} ${styles.muted}`} colSpan={4}>
                        Sin ventas
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className={styles.num}>{money(totals.total_sales)}</td>
                  <td className={styles.num}>{int(totals.units)}</td>
                  <td className={styles.num}>{int(totals.tickets)}</td>
                  <td className={styles.num}>100%</td>
                </tr>
              </tfoot>
            </table>
          </section>

          <div className={styles.columns}>
            {context.allStores && detail.by_store.length > 0 && (
              <section className={`${styles.section} ${styles.keepTogether}`}>
                <h2 className={styles.sectionTitle}>Por tienda</h2>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Tienda</th>
                      <th className={styles.num}>Ventas</th>
                      <th className={styles.num}>%</th>
                      <th className={styles.num}>Unid.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.by_store.map((row) => (
                      <tr key={row.store_id}>
                        <td>{row.store_name}</td>
                        <td className={`${styles.num} ${styles.strong}`}>{money(row.total_sales)}</td>
                        <td className={styles.num}>{percent(shareOf(row.total_sales, totals.total_sales))}</td>
                        <td className={styles.num}>{int(row.units)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <section className={`${styles.section} ${styles.keepTogether}`}>
              <h2 className={styles.sectionTitle}>Métodos de pago</h2>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Método</th>
                    <th className={styles.num}>Ventas</th>
                    <th className={styles.num}>%</th>
                    <th className={styles.num}>N.º</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.by_payment_method.map((row) => (
                    <tr key={row.payment_method_id ?? 'none'}>
                      <td>{row.payment_method_name}</td>
                      <td className={`${styles.num} ${styles.strong}`}>{money(row.total_sales)}</td>
                      <td className={styles.num}>{percent(shareOf(row.total_sales, totals.total_sales))}</td>
                      <td className={styles.num}>{int(row.tickets)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className={`${styles.section} ${styles.keepTogether}`}>
              <h2 className={styles.sectionTitle}>Precios cobrados</h2>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th className={styles.num}>Precio</th>
                    <th className={styles.num}>Unid.</th>
                    <th className={styles.num}>Ventas</th>
                    <th className={styles.num}>Desde</th>
                    <th className={styles.num}>Hasta</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.by_price.map((row) => (
                    <tr key={row.price}>
                      <td className={`${styles.num} ${styles.strong}`}>{money(row.price)}</td>
                      <td className={styles.num}>{int(row.units)}</td>
                      <td className={styles.num}>{money(row.total_sales)}</td>
                      <td className={styles.num}>{formatDay(limaDay(row.first_at), dayFormat)}</td>
                      <td className={styles.num}>{formatDay(limaDay(row.last_at), dayFormat)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          <section className={`${styles.section} ${styles.keepTogether}`}>
            <h2 className={styles.sectionTitle}>¿Cuándo se vende?</h2>
            <p className={styles.sectionHint}>
              Unidades vendidas por día de la semana y hora (hora de Perú). Más oscuro = más unidades.
              {peakHour && peakWeekday && (
                <>
                  {' '}
                  Se vende más de <strong>{hourRangeLabel(peakHour[0])}</strong> y los{' '}
                  <strong>{WEEKDAYS[peakWeekday[0]].toLowerCase()}</strong>.
                </>
              )}
            </p>
            <table className={styles.heat}>
              <thead>
                <tr>
                  <th scope="col" aria-label="Día" />
                  {hourColumns.map((hour) => (
                    <th key={hour} scope="col">
                      {hour}h
                    </th>
                  ))}
                  <th scope="col" className={styles.heatTotal}>
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3, 4, 5, 6, 7].map((weekday) => (
                  <tr key={weekday}>
                    <th scope="row">{WEEKDAYS_SHORT[weekday]}</th>
                    {hourColumns.map((hour) => {
                      const units = cell.get(`${weekday}-${hour}`) ?? 0;
                      const strength = units / maxCell;
                      return (
                        <td
                          key={hour}
                          style={
                            units > 0
                              ? {
                                  background: `rgba(59, 76, 160, ${(0.12 + strength * 0.78).toFixed(2)})`,
                                  color: strength > 0.45 ? '#FFFFFF' : '#232A5C',
                                }
                              : undefined
                          }
                        >
                          {units > 0 ? int(units) : ''}
                        </td>
                      );
                    })}
                    <td className={styles.heatTotal}>{int(unitsByWeekday.get(weekday) ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      <aside className={styles.notes}>
        <strong>Cómo leer este reporte</strong>
        <ul>
          <li>
            <strong>Comparación:</strong> cada cifra se compara con {rangeTextLower(context)}, un período del mismo largo
            justo antes.
          </li>
          <li>
            <strong>N.º de ventas:</strong> en cuántas ventas (tickets) estuvo el producto.
            {hasSales && ` En promedio, ${(totals.units / totals.tickets).toFixed(1)} unidades por venta.`}
          </li>
          <li>
            <strong>Participación y puesto:</strong> qué parte de todo lo vendido en soles viene de este producto y en
            qué lugar queda del ranking. Clase A = de los que juntan el primer 80% de las ventas.
          </li>
          {hasSales && (
            <li>
              <strong>Precios cobrados:</strong> si el precio cambió en el período, aquí se ve desde y hasta cuándo se
              cobró cada uno.
            </li>
          )}
        </ul>
      </aside>
    </article>
  );
};

const rangeTextLower = (context: PrintContext) => context.period.comparisonLabel.replace(/^vs /, '');