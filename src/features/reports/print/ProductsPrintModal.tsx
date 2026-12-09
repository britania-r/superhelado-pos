// src/features/reports/print/ProductsPrintModal.tsx
// Elegir qué imprimir de Productos: el ranking del período o el detalle de un producto.
// Usa el período y la tienda que ya están elegidos arriba en el reporte.

import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { getReportProductDetail } from '../../../api/reports.api';
import { useProducts } from '../../../hooks/queries';
import { useUserStore } from '../../../store/userStore';
import { getErrorMessage } from '../../../lib/errors';
import { usePrintJob } from '../../../components/print/usePrintJob';
import { Modal } from '../../../components/ui/Modal';
import { Field } from '../../../components/ui/Field';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import type { RptProductWithoutSales, RptSalesByProduct } from '../../../types';
import type { ProductRow } from '../lib/metrics';
import type { ReportPeriod } from '../lib/periods';
import { money } from '../lib/format';
import { ProductRankingPrint, type RankingSort } from './ProductRankingPrint';
import { ProductDetailPrint } from './ProductDetailPrint';
import { printFileName, rangeText, type PrintContext } from './PrintHeader';
import styles from './ProductsPrintModal.module.css';

type PrintKind = 'ranking' | 'product';

const ALL_CATEGORIES = '__all__';

interface ProductsPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  period: ReportPeriod;
  storeId: string | null;
  storeName: string;
  /** Ranking del período (ordenado por soles) */
  rows: ProductRow[];
  /** El ranking ya cargó */
  rowsReady: boolean;
  previousProducts: RptSalesByProduct[] | undefined;
  /** undefined mientras carga */
  unsold: RptProductWithoutSales[] | undefined;
  /** Orden con el que se ve el ranking en pantalla */
  initialSort: RankingSort;
}

export const ProductsPrintModal = ({
  isOpen,
  onClose,
  period,
  storeId,
  storeName,
  rows,
  rowsReady,
  previousProducts,
  unsold,
  initialSort,
}: ProductsPrintModalProps) => {
  const queryClient = useQueryClient();
  const profile = useUserStore((state) => state.profile);
  const { print, preparing, clear, printElement } = usePrintJob();
  const { data: products = [], isLoading: productsLoading } = useProducts();

  const [kind, setKind] = useState<PrintKind>('ranking');
  const [sortBy, setSortBy] = useState<RankingSort>(initialSort);
  const [category, setCategory] = useState<string>(ALL_CATEGORIES);
  const [includeUnsold, setIncludeUnsold] = useState(true);
  const [productId, setProductId] = useState<string>('');
  const [loadingDetail, setLoadingDetail] = useState(false);

  const allStores = storeId === null;
  const rowById = useMemo(() => new Map(rows.map((row) => [row.product_id, row])), [rows]);

  /* Categorías: las de lo vendido y las de los productos sin ventas */
  const categoryOptions = useMemo<SelectOption[]>(() => {
    const names = new Set<string>();
    rows.forEach((row) => names.add(row.category_name));
    unsold?.forEach((row) => names.add(row.category_name));
    return [
      { value: ALL_CATEGORIES, label: 'Todas las categorías', icon: 'bx-category' },
      ...[...names].sort((a, b) => a.localeCompare(b)).map((name) => ({ value: name, label: name, icon: 'bx-purchase-tag-alt' })),
    ];
  }, [rows, unsold]);

  /* Productos que se venden (no los de solo almacén); primero dice cuánto vendió en el período */
  const productOptions = useMemo<SelectOption[]>(() => {
    const sellable = products.filter(
      (product) =>
        product.product_type !== 'almacen' &&
        (allStores || rowById.has(product.id) || product.store_products.some((link) => link.store_id === storeId))
    );
    return sellable.map((product) => {
      const row = rowById.get(product.id);
      return {
        value: product.id,
        label: product.name,
        description: row
          ? `#${row.rank} · ${money(row.total_sales)} en el período`
          : `Sin ventas en el período${product.categories ? ` · ${product.categories.name}` : ''}`,
        icon: 'bx-package',
      };
    });
  }, [products, allStores, rowById, storeId]);

  const context = (): PrintContext => ({
    period,
    storeName,
    allStores,
    generatedBy: profile?.full_name || profile?.email || null,
    generatedAt: new Date(),
  });

  const printRanking = () => {
    const categoryName = category === ALL_CATEGORIES ? null : category;
    const filtered = categoryName ? rows.filter((row) => row.category_name === categoryName) : rows;
    const sorted =
      sortBy === 'sales' ? filtered : [...filtered].sort((a, b) => b.units - a.units || b.total_sales - a.total_sales);
    const unsoldRows = includeUnsold
      ? (unsold ?? []).filter((row) => !categoryName || row.category_name === categoryName)
      : null;
    const ctx = context();
    const title = categoryName ? `Ranking de productos (${categoryName})` : 'Ranking de productos';

    print(
      printFileName(title, ctx),
      <ProductRankingPrint
        context={ctx}
        rows={sorted}
        sortBy={sortBy}
        categoryName={categoryName}
        periodSales={rows.reduce((sum, row) => sum + row.total_sales, 0)}
        unsold={unsoldRows}
      />
    );
  };

  const printProduct = async () => {
    if (!productId) {
      toast.error('Elige un producto.');
      return;
    }
    setLoadingDetail(true);
    try {
      const range = { ...period.current, storeId };
      const detail = await queryClient.fetchQuery({
        queryKey: ['reports', 'product-detail', productId, range.start, range.end, storeId ?? 'all'],
        queryFn: () => getReportProductDetail(productId, range),
        staleTime: 60_000,
      });
      const before = previousProducts?.find((row) => row.product_id === productId);
      const row = rowById.get(productId);
      const ctx = context();

      print(
        printFileName(`Producto ${detail.product.name}`, ctx),
        <ProductDetailPrint
          context={ctx}
          detail={detail}
          previous={{ total_sales: before?.total_sales ?? 0, units: before?.units ?? 0, tickets: before?.tickets ?? 0 }}
          rank={
            row
              ? { rank: row.rank, of: rows.length, share: row.share, ticketShare: row.ticketShare, abc: row.abc }
              : null
          }
        />
      );
    } catch (error) {
      toast.error(`No se pudo armar el reporte: ${getErrorMessage(error)}`);
    } finally {
      setLoadingDetail(false);
    }
  };

  /* Al cerrar se quita el documento preparado: así Ctrl + P vuelve a imprimir la página */
  const handleClose = () => {
    clear();
    onClose();
  };

  /* Para imprimir hacen falta el ranking, el período anterior y (si se pide) la lista sin ventas */
  const waitingData =
    !rowsReady || previousProducts === undefined || (kind === 'ranking' && includeUnsold && unsold === undefined);

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title="Imprimir o guardar en PDF"
        description="Elige qué reporte de productos quieres."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={handleClose}>
              Cerrar
            </Button>
            <Button
              icon="bx-printer"
              loading={loadingDetail || preparing}
              disabled={waitingData || (kind === 'product' && !productId)}
              onClick={kind === 'ranking' ? printRanking : printProduct}
            >
              Imprimir / PDF
            </Button>
          </>
        }
      >
        <div className={styles.form}>
          <SegmentedControl
            options={[
              { value: 'ranking' as const, label: 'Ranking', icon: 'bx-trophy' },
              { value: 'product' as const, label: 'Un producto', icon: 'bx-package' },
            ]}
            value={kind}
            onChange={setKind}
            ariaLabel="Qué reporte imprimir"
            fullWidth
          />

          <div className={styles.scope}>
            <i className="bx bx-calendar" aria-hidden="true" />
            <div>
              <p className={styles.scopeMain}>
                {rangeText(period.current)} · {storeName}
              </p>
              <p className={styles.scopeHint}>Para otro período o tienda, cámbialos en los filtros del reporte.</p>
            </div>
          </div>

          {kind === 'ranking' ? (
            <>
              <div className={styles.group}>
                <span className={styles.groupLabel}>Ordenar por</span>
                <SegmentedControl
                  options={[
                    { value: 'sales' as const, label: 'Soles' },
                    { value: 'units' as const, label: 'Unidades' },
                  ]}
                  value={sortBy}
                  onChange={setSortBy}
                  ariaLabel="Ordenar el ranking por"
                  fullWidth
                />
              </div>

              <Field label="Categoría" htmlFor="print-category">
                <SearchableSelect
                  id="print-category"
                  options={categoryOptions}
                  value={category}
                  onChange={setCategory}
                  label="Categoría"
                  searchPlaceholder="Buscar categoría…"
                  emptyMessage="No hay categorías con ese nombre"
                />
              </Field>

              <Checkbox
                label="Incluir productos sin ventas"
                description="Al final, la lista de productos activos que no se vendieron en el período."
                checked={includeUnsold}
                onChange={(event) => setIncludeUnsold(event.target.checked)}
              />
            </>
          ) : (
            <Field
              label="Producto"
              htmlFor="print-product"
              hint="Trae ventas por día, tienda, método de pago, precios cobrados y horas."
            >
              <SearchableSelect
                id="print-product"
                options={productOptions}
                value={productId}
                onChange={setProductId}
                loading={productsLoading}
                label="Producto"
                placeholder="Elige un producto"
                searchPlaceholder="Buscar producto…"
                emptyMessage="No hay productos con ese nombre"
              />
            </Field>
          )}

          <p className={styles.tip}>
            <i className="bx bx-info-circle" aria-hidden="true" />
            <span>
              Se abre la ventana de impresión. Para el PDF, en <strong>Destino</strong> elige{' '}
              <strong>Guardar como PDF</strong>.
            </span>
          </p>
        </div>
      </Modal>

      {printElement}
    </>
  );
};