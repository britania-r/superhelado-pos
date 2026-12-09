// src/features/reports/print/ProductRankingPrint.tsx
// Ranking de productos del período para imprimir o guardar en PDF.

import type { ProductRow } from '../lib/metrics';
import { formatDay, limaDay } from '../lib/periods';
import { int, money, percent, plural } from '../lib/format';
import type { RptProductWithoutSales } from '../../../types';
import { PrintChange, PrintHeader, type PrintContext } from './PrintHeader';
import styles from './printDocument.module.css';

export type RankingSort = 'sales' | 'units';

interface ProductRankingPrintProps {
  context: PrintContext;
  /** Filas ya filtradas por categoría y ordenadas */
  rows: ProductRow[];
  sortBy: RankingSort;
  /** null = todas las categorías */
  categoryName: string | null;
  /** Ventas de todos los productos del período (para la parte que representa la categoría) */
  periodSales: number;
  /** null = no se incluye la lista de productos sin ventas */
  unsold: RptProductWithoutSales[] | null;
}

const BADGE = { A: styles.badgeA, B: styles.badgeB, C: styles.badgeC } as const;

export const ProductRankingPrint = ({ context, rows, sortBy, categoryName, periodSales, unsold }: ProductRankingPrintProps) => {
  const sales = rows.reduce((sum, row) => sum + row.total_sales, 0);
  const units = rows.reduce((sum, row) => sum + row.units, 0);
  const shareSum = rows.reduce((sum, row) => sum + row.share, 0);
  const classA = rows.filter((row) => row.abc === 'A').length;
  const orderText = sortBy === 'sales' ? 'ordenado por ventas en soles' : 'ordenado por unidades';

  return (
    <article className={styles.doc}>
      <PrintHeader
        context={context}
        kicker="Reporte de productos"
        title="Ranking de productos"
        subtitle={`${categoryName ?? 'Todas las categorías'} · ${orderText}`}
      />

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>Ventas</p>
          <p className={styles.kpiValue}>{money(sales)}</p>
          <p className={styles.kpiNote}>
            {categoryName ? `${percent(periodSales > 0 ? sales / periodSales : 0)} de todo lo vendido` : 'Todo lo vendido'}
          </p>
        </div>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>Unidades</p>
          <p className={styles.kpiValue}>{int(units)}</p>
          <p className={styles.kpiNote}>Productos entregados</p>
        </div>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>Productos vendidos</p>
          <p className={styles.kpiValue}>{int(rows.length)}</p>
          <p className={styles.kpiNote}>Con al menos una venta</p>
        </div>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>Clase A</p>
          <p className={styles.kpiValue}>{plural(classA, 'producto')}</p>
          <p className={styles.kpiNote}>Los que más pesan en las ventas</p>
        </div>
      </div>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Ranking</h2>
        {rows.length === 0 ? (
          <p className={styles.empty}>No se vendió ningún producto{categoryName ? ' de esta categoría' : ''} en este período.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.rank}>#</th>
                <th>Producto</th>
                <th className={styles.num}>Unidades</th>
                <th className={styles.num}>Ventas</th>
                <th className={styles.num}>% de ventas</th>
                <th className={styles.num}>Aparece en</th>
                <th className={styles.center}>Clase</th>
                <th className={styles.num}>Variación</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.product_id}>
                  <td className={`${styles.rank} ${styles.num}`}>{index + 1}</td>
                  <td>
                    <span className={styles.productName}>{row.product_name}</span>
                    {!categoryName && <span className={styles.productMeta}>{row.category_name}</span>}
                  </td>
                  <td className={`${styles.num} ${sortBy === 'units' ? styles.strong : ''}`}>{int(row.units)}</td>
                  <td className={`${styles.num} ${sortBy === 'sales' ? styles.strong : ''}`}>{money(row.total_sales)}</td>
                  <td className={styles.num}>{percent(row.share)}</td>
                  <td className={styles.num}>{percent(row.ticketShare)}</td>
                  <td className={styles.center}>
                    <span className={`${styles.badge} ${BADGE[row.abc]}`}>{row.abc}</span>
                  </td>
                  <td className={styles.num}>
                    <PrintChange change={row.change} />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <td>Total ({plural(rows.length, 'producto')})</td>
                <td className={styles.num}>{int(units)}</td>
                <td className={styles.num}>{money(sales)}</td>
                <td className={styles.num}>{percent(shareSum)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      {unsold && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Productos sin ventas ({int(unsold.length)})</h2>
          <p className={styles.sectionHint}>
            Activos {context.allStores ? 'en alguna tienda' : 'en la tienda'} y sin ninguna venta en el período.
          </p>
          {unsold.length === 0 ? (
            <p className={styles.empty}>Todos los productos activos se vendieron al menos una vez.</p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className={styles.num}>Precio</th>
                  {context.allStores && <th className={styles.num}>Activo en</th>}
                  <th className={styles.num}>Última venta</th>
                </tr>
              </thead>
              <tbody>
                {unsold.map((row) => (
                  <tr key={row.product_id}>
                    <td>
                      <span className={styles.productName}>{row.product_name}</span>
                      {!categoryName && <span className={styles.productMeta}>{row.category_name}</span>}
                    </td>
                    <td className={styles.num}>
                      {row.min_price === row.max_price
                        ? money(row.min_price)
                        : `${money(row.min_price)} – ${money(row.max_price)}`}
                    </td>
                    {context.allStores && <td className={styles.num}>{plural(row.store_count, 'tienda')}</td>}
                    <td className={styles.num}>
                      {row.last_sold_at ? (
                        formatDay(limaDay(row.last_sold_at), 'shortYear')
                      ) : (
                        <span className={styles.warning}>Nunca</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <aside className={styles.notes}>
        <strong>Cómo leer este reporte</strong>
        <ul>
          <li>
            <strong>% de ventas:</strong> qué parte de todo lo vendido en soles viene de ese producto
            {categoryName ? ' (sobre todas las categorías, no solo esta)' : ''}.
          </li>
          <li>
            <strong>Aparece en:</strong> en qué parte de las ventas estuvo. 30% = 3 de cada 10 clientes lo llevaron.
          </li>
          <li>
            <strong>Clase A, B, C (regla 80/20):</strong> ordenando de mayor a menor venta, los A juntan el primer 80% de
            lo vendido y no deben faltar nunca; los B, el siguiente 15%; los C, el último 5%.
          </li>
          <li>
            <strong>Variación:</strong> ventas en soles comparadas con {rangeTextShort(context)}. "Nuevo" = antes no se
            vendía.
          </li>
        </ul>
      </aside>
    </article>
  );
};

const rangeTextShort = (context: PrintContext) => context.period.comparisonLabel.replace(/^vs /, '');