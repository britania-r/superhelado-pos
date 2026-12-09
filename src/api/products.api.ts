// src/api/products.api.ts
import { supabase } from '../config/supabaseClient';
import type { ProductType, ProductWithDetails } from '../types';

/* Producto con su categoría y TODAS sus tiendas (activas o no).
   Lo usan la gestión y el detalle.
   El precio de compra está en product_costs, que solo puede leer el admin:
   a cualquier otro usuario le llega vacío. */
const PRODUCT_WITH_STORES_SELECT = `
  *,
  categories (name),
  units (id, name, plural, abbreviation, factor, base, is_base),
  product_costs (purchase_price, price_date),
  store_products (store_id, price, is_active, stores (name))
`;

type CostRow = { purchase_price: number; price_date: string };

/** Pasa product_costs a purchase_price / purchase_price_date del producto */
export const withCost = <T extends object>(row: T & { product_costs?: CostRow | CostRow[] | null }) => {
  const { product_costs, ...rest } = row;
  const cost = Array.isArray(product_costs) ? product_costs[0] : product_costs;
  return {
    ...rest,
    purchase_price: cost ? Number(cost.purchase_price) : null,
    purchase_price_date: cost?.price_date ?? null,
  } as unknown as T;
};

// 1. Obtener todos los productos para la página de GESTIÓN (vista de admin)
export const getProducts = async (): Promise<ProductWithDetails[]> => {
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_WITH_STORES_SELECT)
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching admin products:', error);
    throw new Error(error.message);
  }
  return ((data ?? []) as ProductWithDetails[]).map(withCost);
};

// 2. Productos para el PUNTO DE VENTA de UNA tienda.
//    El filtro se hace en el servidor: solo llegan productos asignados a esa
//    tienda y ACTIVOS en ella (store_products!inner descarta el resto).
export const getPosProducts = async (storeId: string): Promise<ProductWithDetails[]> => {
  const { data, error } = await supabase
    .from('products')
    .select(`
      *,
      categories (name),
      store_products!inner (store_id, price, is_active)
    `)
    .eq('store_products.store_id', storeId)
    .eq('store_products.is_active', true)
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching POS products:', error);
    throw new Error(error.message);
  }

  return data || [];
};

// 3. Obtener los detalles de un solo producto (para la vista única)
//    Trae toda la info, incluyendo todos los precios y estados por tienda
export const getProductDetails = async (productId: string): Promise<ProductWithDetails | null> => {
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_WITH_STORES_SELECT)
    .eq('id', productId)
    .single();

  if (error) {
    console.error(`Error fetching product details for ${productId}:`, error);
    return null;
  }
  return data ? withCost(data as ProductWithDetails) : null;
};

// 4. Borrar un producto
export const deleteProduct = async (id: string) => {
  const { error } = await supabase.from('products').delete().eq('id', id);

  if (error) {
    // 23503 = violación de llave foránea: el producto se usa en otro lado
    if (error.code === '23503') {
      const usedInInventory = /inventory_|stock_/.test(error.message);
      throw new Error(
        usedInInventory
          ? 'Este producto tiene movimientos de inventario y no se puede eliminar.'
          : 'Este producto tiene ventas registradas y no se puede eliminar. ' +
            'Desactívalo en las tiendas para ocultarlo del Punto de Venta.'
      );
    }
    throw new Error(error.message);
  }
};

// 5. Crear o actualizar un producto.
//    La imagen se sube primero a Storage; después la base guarda el producto
//    y sus precios por tienda en UNA sola operación (save_product): si algo
//    falla, no queda nada a medias.
export interface StorePriceInput {
  store_id: string;
  price: number;
  is_active: boolean;
}

export interface UpsertProductData {
  name: string;
  description?: string | null;
  /** null solo en productos de solo almacén */
  category_id: number | null;
  product_type: ProductType;
  /** Presentación; se ignora en productos solo de venta */
  unit_id: number | null;
  /** Cuánto trae la presentación (solo caja, paquete, plancha y balde; en las demás lo pone la base) */
  unit_factor: number | null;
  /** Código opcional, sin repetirse */
  code: string | null;
  /** Precio de compra por presentación (solo productos de inventario) */
  purchase_price: number | null;
  imageFile?: File;
  image_url?: string | null; // Para pasar la URL existente
  /** Vacío en productos de solo almacén */
  storePrices: StorePriceInput[];
}

export const upsertProduct = async (productData: UpsertProductData, existingProductId?: string) => {
  let imageUrl = productData.image_url || null;

  // Manejo de la imagen (Subida a Storage)
  if (productData.imageFile) {
    const file = productData.imageFile;
    const fileName = `${Date.now()}_${file.name}`;
    const { error: uploadError } = await supabase.storage
      .from('product-images')
      .upload(fileName, file);

    if (uploadError) throw new Error(`Error subiendo imagen: ${uploadError.message}`);

    const { data: urlData } = supabase.storage.from('product-images').getPublicUrl(fileName);
    imageUrl = urlData.publicUrl;
  }

  const sellsInStores = productData.product_type !== 'almacen';

  const { data: productId, error } = await supabase.rpc('save_product', {
    p_product_id: existingProductId ?? null,
    p_data: {
      name: productData.name,
      description: productData.description || null,
      category_id: productData.category_id || null,
      image_url: imageUrl,
      product_type: productData.product_type,
      unit_id: productData.product_type === 'venta' ? null : productData.unit_id,
      unit_factor: productData.product_type === 'venta' ? null : productData.unit_factor,
      code: productData.code?.trim() || null,
      purchase_price: productData.product_type === 'venta' ? null : productData.purchase_price,
      stores: sellsInStores
        ? productData.storePrices.map((sp) => ({
            store_id: sp.store_id,
            price: sp.price,
            is_active: sp.is_active,
          }))
        : [],
    },
  });

  if (error) throw new Error(error.message);

  return { id: productId as string };
};

// 6. Activar / desactivar un producto en una o varias tiendas.
//    El producto sigue asignado a la tienda y conserva su precio.
export const setStoreProductActive = async (
  productId: string,
  storeIds: string[],
  isActive: boolean,
): Promise<void> => {
  if (storeIds.length === 0) return;

  const { data, error } = await supabase
    .from('store_products')
    .update({ is_active: isActive })
    .eq('product_id', productId)
    .in('store_id', storeIds)
    .select('store_id');

  if (error) {
    console.error('Error updating store product status:', error);
    throw new Error(error.message);
  }

  // Con RLS, un usuario sin permiso no recibe error: simplemente no se actualiza nada
  if (!data || data.length === 0) {
    throw new Error('No se actualizó ninguna tienda. Verifica que tengas permisos de administrador.');
  }
};