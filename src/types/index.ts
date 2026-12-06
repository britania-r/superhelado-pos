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

/** Presentación de un producto de inventario. El stock se guarda en unidades. */
export type Unit = {
  id: number;
  name: string;
  plural: string;
  abbreviation: string;
  /** Unidades que tiene la presentación (docena = 12) */
  factor: number;
};

/** venta: solo POS · almacen: solo inventario · venta_almacen: ambos */
export type ProductType = 'venta' | 'almacen' | 'venta_almacen';

export type Category = {
  id: number;
  name: string;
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