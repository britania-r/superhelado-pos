// src/types/index.ts

export type LoginData = {
  email: string;
  password: string;
};

export type Role = 'admin' | 'vendedor' | 'almacenero';

export type Profile = {
  id: string;
  /** Lo traen las consultas de profiles.api (select id, email, full_name…) */
  email?: string | null;
  full_name: string | null;
  role: Role;
  /** Solo vendedores */
  store_id: string | null;
  /** Solo almaceneros */
  warehouse_id: number | null;
  /** false = desactivado: no puede iniciar sesión */
  is_active: boolean;
  stores?: {
    name: string;
  } | null;
};

export type City = {
  id: number;
  name: string;
  is_active: boolean;
  created_at?: string;
};

export type Store = {
  id: string;
  name: string;
  address: string | null;
  city_id: number;
  cities?: { name: string } | null;
  created_at?: string;
};

export type Warehouse = {
  id: number;
  name: string;
  city_id: number;
  address: string | null;
  is_active: boolean;
  cities?: { name: string } | null;
  created_at?: string;
};

/** En qué se cuenta el stock: unidades (enteras) o kilos (hasta 2 decimales) */
export type UnitBase = 'unidad' | 'kg';

/** Presentación del catálogo: unidad, docena, caja, balde… */
export type Unit = {
  id: number;
  name: string;
  plural: string;
  abbreviation: string;
  /** Cuánto trae (docena = 12). null = lo define cada producto (caja, paquete, plancha, balde) */
  factor: number | null;
  base: UnitBase;
  /** La presentación es la unidad base misma (Unidad, Kg) */
  is_base: boolean;
};

/** Presentación ya con lo que trae: la de un producto o la de una línea de documento */
export type Presentation = Omit<Unit, 'factor'> & {
  factor: number;
};

/** venta: solo POS · almacen: solo inventario · venta_almacen: ambos */
export type ProductType = 'venta' | 'almacen' | 'venta_almacen';

/** Mismos valores que el tipo de producto: dónde se usa la categoría */
export type CategoryType = ProductType;

export type Category = {
  id: number;
  name: string;
  category_type: CategoryType;
  created_at?: string;
};


export type Product = {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  /** null solo en productos de solo almacén */
  category_id: number | null;
  product_type: ProductType;
  /** Presentación; null en productos solo de venta */
  unit_id: number | null;
  /** Cuánto trae la presentación de este producto (caja x 24 → 24); null en productos solo de venta */
  unit_factor: number | null;
  /** Código opcional (A1, B12…); no se repite */
  code: string | null;
  /** Precio de compra por presentación (solo productos de inventario).
      Viene de product_costs, que solo lee el admin: a otros usuarios les llega null */
  purchase_price: number | null;
  /** Fecha de ese precio (del último ingreso o del último cambio a mano) */
  purchase_price_date: string | null;
  created_at?: string;
};

export type StoreProductLink = {
  store_id: string;
  product_id: string;
  price: number;
  /** false = el producto sigue asignado a la tienda (con su precio) pero no aparece en el POS */
  is_active: boolean;
  stores?: {
    name: string;
  } | null;
};

export type ProductWithDetails = Product & {
  categories: {
    name: string;
  } | null;
  /** La traen la gestión y el detalle (no el POS) */
  units?: Unit | null;
  store_products: StoreProductLink[];
};

export type CartItem = {
  id: string;
  name: string;
  image_url: string | null;
  price: number;
  quantity: number;
};

export interface CartState {
  /** Tienda a la que pertenece el pedido actual (los precios son por tienda) */
  storeId: string | null;
  items: CartItem[];
  /** Cambia la tienda del pedido. Si es distinta a la actual, vacía el carrito. */
  setStore: (storeId: string | null) => void;
  addToCart: (product: ProductWithDetails, price: number) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, newQuantity: number) => void;
  /** Actualiza el precio de un ítem (cuando la BD avisa que el precio cambió) */
  updatePrice: (productId: string, newPrice: number) => void;
  clearCart: () => void;
  getTotalItems: () => number;
  getTotal: () => number;
}

export type PaymentMethod = {
  id: number;
  name: string;
  description: string | null;
  created_at?: string;
};

export type Sale = {
  id: string;
  created_at: string;
  store_id: string;
  user_id: string;
  total_amount: number;
  payment_method_id: number | null;
  paid_amount: number;
  change_amount: number;

  stores?: { name: string; } | null;
  profiles?: { full_name: string; } | null;
  payment_methods?: { name: string; } | null;

  sale_items?: SaleItemWithProduct[] | null;
};

export type SaleItem = {
  id: number;
  sale_id: string;
  product_id: string;
  quantity: number;
  price_at_sale: number;
};

export type SaleItemWithProduct = SaleItem & {
  products?: {
    name: string;
    image_url: string | null;
  } | null;
};

export type CashShift = {
  id: number;
  store_id: string;
  user_id: string;
  opened_at: string;
  closed_at: string | null;
  opening_balance: number;
  closing_balance: number | null;
  calculated_sales: number | null;

  stores?: { name: string; } | null;
  profiles?: { full_name: string; } | null;
};

export type ReportSalesByStoreResult = {
  store_id: string;
  store_name: string;
  total_sales: number;
};

export type ReportSalesByProductResult = {
  product_id: string;
  product_name: string;
  category_name: string;
  total_sales: number;
  total_quantity: number;
};

export type ReportTopSoldProductsResult = {
  product_id: string;
  product_name: string;
  category_name: string;
  total_quantity: number;
  total_sales: number;
};

export type DailyCashSummaryResult = {
  store_id:          string;
  store_name:        string;
  report_date:       string;
  opening_balance:   number;
  total_sales_day:   number;
  total_day_balance: number;
};

export type ReportSalesByPaymentMethodResult = {
  payment_method_id: number;
  payment_method_name: string;
  total_sales: number;
};

export type ReportTotalSalesSummaryResult = {
  total_sales: number;
  total_customers: number;
  total_products_sold: number;
};

export interface DailyProductSummary {
  product_name: string;
  total_qty: number;
  unit_price: number;
  subtotal: number;
}

export type V2ReportSalesByProductResult = {
  product_id: string;
  product_name: string;
  total_quantity: number;
  total_sales: number;
};

export type V3ReportSalesByProductResult = {
  product_id: string;
  product_name: string;
  total_quantity: number;
  total_sales: number;
};

export type DetailedSaleExportRow = {
  sale_id: string;
  sale_date: string;
  store_name: string;
  seller_name: string;
  payment_method: string;
  sale_total: number;
  product_name: string;
  quantity: number;
  price_at_sale: number;
  item_subtotal: number;
};

export type V2ReportSalesByPaymentMethodResult = {
  payment_method_name: string;
  total_sales: number;
};

export type V2DailyCashSummaryResult = {
  store_id: string;
  store_name: string;
  report_date: string;
  opening_balance: number;
  total_sales_day: number;
  total_day_balance: number;
};

export type V3DailyCashSummaryResult = {
  store_id: string;
  store_name: string;
  report_date: string;
  opening_balance: number;
  total_sales_day: number;
  total_day_balance: number;
  total_counted: number;
  total_difference: number;
};
/* ─── Reportes (funciones rpt_* de supabase/sql/reportes_rpcs.sql) ─── */

/** Una fila por día del rango (incluye días sin ventas en 0). day = 'YYYY-MM-DD' */
export type RptSalesByDay = {
  day: string;
  total_sales: number;
  tickets: number;
  units: number;
};

/** weekday: 1 = lunes … 7 = domingo; hour: 0–23 (hora de Lima) */
export type RptSalesByHour = {
  weekday: number;
  hour: number;
  total_sales: number;
  tickets: number;
};

/** tickets = en cuántas ventas apareció el producto */
export type RptSalesByProduct = {
  product_id: string;
  product_name: string;
  image_url: string | null;
  category_id: number | null;
  category_name: string;
  units: number;
  total_sales: number;
  tickets: number;
};

export type RptSalesByStore = {
  store_id: string;
  store_name: string;
  total_sales: number;
  tickets: number;
  units: number;
};

export type RptSalesByPaymentMethod = {
  payment_method_id: number | null;
  payment_method_name: string;
  total_sales: number;
  tickets: number;
};

/** last_sold_at = última venta antes del período (null = nunca se vendió) */
export type RptProductWithoutSales = {
  product_id: string;
  product_name: string;
  image_url: string | null;
  category_name: string;
  min_price: number;
  max_price: number;
  store_count: number;
  last_sold_at: string | null;
};

/** Caja abierta en el período. Los campos de cierre son null si sigue abierta. */
export type RptCashShift = {
  shift_id: number;
  store_id: string;
  store_name: string;
  user_name: string | null;
  opened_at: string;
  closed_at: string | null;
  opening_balance: number;
  calculated_sales: number | null;
  expected_balance: number | null;
  counted_balance: number | null;
  balance_difference: number | null;
  /** Ventas reales de esa tienda ese día */
  day_sales: number;
};

/** Detalle de un producto en un rango (rpt_product_detail). Montos en soles. */
export type RptProductDetail = {
  product: {
    id: string;
    name: string;
    code: string | null;
    image_url: string | null;
    category_name: string;
  };
  totals: {
    total_sales: number;
    units: number;
    tickets: number;
    first_sale_at: string | null;
    last_sale_at: string | null;
  };
  /** Última venta antes del período (null = nunca antes) */
  last_sale_before: string | null;
  /** Un registro por día del rango, también los días sin ventas */
  by_day: Array<{ day: string; total_sales: number; units: number; tickets: number }>;
  by_store: Array<{ store_id: string; store_name: string; total_sales: number; units: number; tickets: number }>;
  /** weekday: 1 = lunes … 7 = domingo; hour: 0–23 (Lima) */
  by_hour: Array<{ weekday: number; hour: number; total_sales: number; units: number }>;
  by_payment_method: Array<{
    payment_method_id: number | null;
    payment_method_name: string;
    total_sales: number;
    units: number;
    tickets: number;
  }>;
  /** Precios a los que se vendió, del más antiguo al más reciente */
  by_price: Array<{ price: number; units: number; total_sales: number; tickets: number; first_at: string; last_at: string }>;
};
/* ─── Inventario (fase 2) ─── */

export type AdjustmentReason = 'error_registro' | 'merma' | 'conteo' | 'otro';

/** Producto que se controla en inventario, con su presentación */
export type InventoryProduct = {
  id: string;
  name: string;
  product_type: ProductType;
  image_url: string | null;
  unit_id: number;
  unit_factor: number;
  code: string | null;
  /** Último precio de compra por presentación; null si nunca se registró */
  purchase_price: number | null;
  /** Presentación con lo que trae este producto */
  units: Presentation;
};

/** Fila de inv_stock(): saldo de un producto en un almacén (cantidades en unidades) */
export type StockRow = {
  warehouse_id: number;
  warehouse_name: string;
  city_name: string;
  product_id: string;
  product_name: string;
  product_code: string | null;
  product_type: ProductType;
  unit_id: number;
  unit_name: string;
  unit_plural: string;
  /** Cuánto trae la presentación de este producto */
  unit_factor: number;
  unit_base: UnitBase;
  unit_is_base: boolean;
  /** Stock físico en el almacén */
  quantity: number;
  /** En envíos en proceso que salen de este almacén */
  committed_qty: number;
  /** Stock − comprometido */
  available_qty: number;
  /** En envíos enviados que vienen hacia este almacén */
  in_transit_qty: number;
  /** null si solo hay mercadería en tránsito (aún sin stock aquí) */
  updated_at: string | null;
};

/** Línea de un ingreso o ajuste. quantity en unidades (con signo en ajustes) */
export type DocumentItem = {
  id: number;
  product_id: string;
  unit_id: number;
  quantity_in_unit: number;
  quantity: number;
  /** Lo que traía la presentación cuando se registró la línea */
  unit_factor: number;
  products: { name: string; code: string | null } | null;
  /** Presentación de la línea, con lo que traía ese día */
  units: Presentation | null;
};

type DocumentWarehouse = {
  name: string;
  city_id: number;
  cities: { name: string } | null;
} | null;

export type StockEntry = {
  id: number;
  code: string;
  warehouse_id: number;
  entry_date: string;
  note: string | null;
  created_at: string;
  warehouses: DocumentWarehouse;
  profiles: { full_name: string | null } | null;
  /** Suma de los totales de las líneas con precio (S/) */
  total_amount: number;
  /** Líneas registradas sin precio */
  unpriced_items: number;
  /** En la lista llega como [{ count }] */
  stock_entry_items?: { count: number }[];
};

/** Línea de un ingreso: con su precio por presentación y su total (null = sin precio) */
export type EntryItem = DocumentItem & {
  unit_price: number | null;
  line_total: number | null;
};

export type StockEntryDetail = Omit<StockEntry, 'stock_entry_items'> & {
  stock_entry_items: EntryItem[];
  /** Ajustes que corrigen este ingreso */
  stock_adjustments: {
    id: number;
    code: string;
    note: string | null;
    created_at: string;
    stock_adjustment_items: { product_id: string; quantity: number }[];
  }[];
};

export type StockAdjustment = {
  id: number;
  code: string;
  warehouse_id: number;
  reason_type: AdjustmentReason;
  note: string | null;
  entry_id: number | null;
  created_at: string;
  warehouses: DocumentWarehouse;
  profiles: { full_name: string | null } | null;
  stock_entries: { code: string } | null;
  stock_adjustment_items?: { count: number }[];
};

export type StockAdjustmentDetail = Omit<StockAdjustment, 'stock_adjustment_items'> & {
  stock_adjustment_items: DocumentItem[];
};

/** Lo que se envía a create_stock_entry / create_stock_adjustment (cantidades en unidades) */
export type DocumentItemInput = {
  product_id: string;
  quantity: number;
  /** Solo ingresos: precio por presentación; null = sin precio */
  unit_price?: number | null;
};

/* ─── Envíos (fase 3) ─── */

export type TransferStatus = 'en_proceso' | 'enviado' | 'confirmado' | 'anulado';

type ProfileName = { full_name: string | null } | null;

/** Línea de un envío: quantity = enviado; quantity_received = recibido (null hasta confirmar) */
export type TransferItem = DocumentItem & {
  quantity_received: number | null;
};

export type StockTransfer = {
  id: number;
  code: string;
  status: TransferStatus;
  origin_warehouse_id: number;
  destination_warehouse_id: number;
  note: string | null;
  receive_note: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
  confirmed_at: string | null;
  cancelled_at: string | null;
  origin: DocumentWarehouse;
  destination: DocumentWarehouse;
  created: ProfileName;
  sent: ProfileName;
  confirmed: ProfileName;
  cancelled: ProfileName;
  /** En la lista llega como [{ count }] */
  stock_transfer_items?: { count: number }[];
};

export type StockTransferDetail = Omit<StockTransfer, 'stock_transfer_items'> & {
  stock_transfer_items: TransferItem[];
};

// ─── Salidas a tiendas ───
export type DispatchStatus = 'por_armar' | 'observada' | 'despachada' | 'anulada';
export type IncidentKind = 'observacion' | 'faltante';
export type IncidentStatus = 'abierta' | 'resuelta';

/** Línea de una salida: quantity = pedido; quantity_dispatched = despachado (null hasta despachar) */
export type DispatchItem = DocumentItem & {
  quantity_dispatched: number | null;
};

/** Observación (sin despachar) o faltante (despachó menos de lo pedido) */
export type DispatchIncident = {
  id: number;
  dispatch_id: number;
  kind: IncidentKind;
  note: string;
  status: IncidentStatus;
  reported_at: string;
  resolution_note: string | null;
  resolved_at: string | null;
  adjustment_id: number | null;
  reported: ProfileName;
  resolved: ProfileName;
  /** Ajuste con el que se resolvió un faltante (el almacenero no lo ve: llega null) */
  adjustment: { id: number; code: string } | null;
};

export type StockDispatch = {
  id: number;
  code: string;
  status: DispatchStatus;
  warehouse_id: number;
  store_id: string;
  note: string | null;
  dispatch_note: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  dispatched_at: string | null;
  cancelled_at: string | null;
  warehouse: DocumentWarehouse;
  store: { name: string; city_id: number } | null;
  created: ProfileName;
  dispatched: ProfileName;
  cancelled: ProfileName;
  /** En la lista llega como [{ count }] */
  stock_dispatch_items?: { count: number }[];
  /** En la lista: solo tipo y estado, para marcar las que tienen incidencia abierta */
  stock_dispatch_incidents?: { kind: IncidentKind; status: IncidentStatus }[];
};

export type StockDispatchDetail = Omit<StockDispatch, 'stock_dispatch_items' | 'stock_dispatch_incidents'> & {
  stock_dispatch_items: DispatchItem[];
  stock_dispatch_incidents: DispatchIncident[];
};