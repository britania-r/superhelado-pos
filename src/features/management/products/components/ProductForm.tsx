// src/features/management/products/components/ProductForm.tsx

import { Controller, useForm, type SubmitHandler, useFieldArray } from 'react-hook-form';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { getProductDetails } from '../../../../api/products.api';
import { useCategories, useStores, useUnits, useUpsertProduct } from '../../../../hooks/queries';
import type { ProductType, ProductWithDetails } from '../../../../types';
import { getErrorMessage } from '../../../../lib/errors';
import { PRODUCT_TYPE_DESCRIPTIONS, PRODUCT_TYPE_LABELS, categoryFitsProduct } from '../../../../lib/labels';
import { formatNumber, parseDecimal, parseWhole } from '../../../../lib/quantity';
import { formatDocDate } from '../../../../lib/dates';
import { cx } from '../../../../lib/cx';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Textarea } from '../../../../components/ui/Textarea';
import { Checkbox } from '../../../../components/ui/Checkbox';
import { Switch } from '../../../../components/ui/Switch';
import { Spinner } from '../../../../components/ui/Spinner';
import { Button } from '../../../../components/ui/Button';
import { FormActions } from '../../../../components/ui/FormActions';
import { SearchableSelect, type SelectOption } from '../../../../components/ui/SearchableSelect';
import styles from './ProductForm.module.css';

interface StorePriceField {
  store_id: string;
  price: number;
  /** Visible en el Punto de Venta de esa tienda */
  is_active: boolean;
}

interface ProductFormData {
  name: string;
  description: string;
  /** 0 = sin categoría (solo permitido en productos de solo almacén) */
  category_id: number;
  product_type: ProductType;
  /** Presentación, como texto para el selector ('' = sin elegir) */
  unit_id: string;
  /** Cuánto trae la presentación (solo caja, paquete, plancha y balde) */
  unit_factor: string;
  /** Código opcional (A1, B12…) */
  code: string;
  /** Precio de compra por presentación, como texto ('' = sin precio) */
  purchase_price: string;
  imageFile?: FileList;
  storePrices: StorePriceField[];
}

const PRODUCT_TYPE_ICONS: Record<ProductType, string> = {
  venta: 'bx-store-alt',
  almacen: 'bx-package',
  venta_almacen: 'bx-transfer-alt',
};

const PRODUCT_TYPE_OPTIONS: SelectOption<ProductType>[] = (['venta', 'almacen', 'venta_almacen'] as const).map(
  (type) => ({
    value: type,
    label: PRODUCT_TYPE_LABELS[type],
    description: PRODUCT_TYPE_DESCRIPTIONS[type],
    icon: PRODUCT_TYPE_ICONS[type],
  })
);

interface ProductFormProps {
  productToEdit: ProductWithDetails | null;
  onFormSubmit: () => void;
  /** Muestra el botón Cancelar */
  onCancel?: () => void;
}

export const ProductForm = ({ productToEdit, onFormSubmit, onCancel }: ProductFormProps) => {
  const { register, handleSubmit, reset, control, watch, setValue, getValues, formState: { errors, isSubmitting } } = useForm<ProductFormData>();
  const { fields, append, remove } = useFieldArray({ control, name: 'storePrices' });
  const upsertProduct = useUpsertProduct();

  const { data: categories = [] } = useCategories();
  const { data: allStores = [] } = useStores();
  const { data: units = [], isLoading: unitsLoading } = useUnits();
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const watchStorePrices = watch('storePrices') ?? [];
  const watchImageFile = watch('imageFile');
  const productType: ProductType = watch('product_type') ?? 'venta';
  const sellsInStores = productType !== 'almacen';
  const tracksInventory = productType !== 'venta';

  useEffect(() => {
    if (watchImageFile && watchImageFile.length > 0) {
      setSelectedFileName(watchImageFile[0].name);
    } else {
      setSelectedFileName(null);
    }
  }, [watchImageFile]);

  /* Vista previa de la imagen elegida, antes de guardar */
  const selectedFile = watchImageFile && watchImageFile.length > 0 ? watchImageFile[0] : null;
  const previewUrl = useMemo(() => (selectedFile ? URL.createObjectURL(selectedFile) : null), [selectedFile]);
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);
  const imageSrc = previewUrl ?? productToEdit?.image_url ?? null;
  /* Si la imagen actual no carga, se muestra la caja vacía en vez del ícono roto */
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const visibleImage = imageSrc && failedImage !== imageSrc ? imageSrc : null;

  useEffect(() => {
    const loadAndPopulateForm = async (product: ProductWithDetails) => {
      setLoadingDetails(true);
      try {
        const detailed = await getProductDetails(product.id);
        if (detailed) {
          reset({
            name: detailed.name,
            description: detailed.description || '',
            category_id: detailed.category_id ?? 0,
            product_type: detailed.product_type ?? 'venta',
            unit_id: detailed.unit_id ? String(detailed.unit_id) : '',
            // Solo caja, paquete, plancha y balde muestran cuánto trae; en las fijas lo pone la base
            unit_factor:
              detailed.unit_factor && detailed.units && detailed.units.factor === null
                ? String(Number(detailed.unit_factor))
                : '',
            code: detailed.code ?? '',
            purchase_price: detailed.purchase_price != null ? String(Number(detailed.purchase_price)) : '',
            storePrices: detailed.store_products.map((link) => ({
              store_id: link.store_id,
              price: link.price,
              is_active: link.is_active ?? true,
            })),
          });
        }
      } finally {
        setLoadingDetails(false);
      }
    };

    if (productToEdit) {
      loadAndPopulateForm(productToEdit);
    } else {
      reset({
        name: '',
        description: '',
        category_id: 0,
        product_type: 'venta',
        unit_id: '',
        unit_factor: '',
        code: '',
        purchase_price: '',
        storePrices: [],
      });
    }
    setSelectedFileName(null);
  }, [productToEdit, reset]);

  /* Solo las categorías que le sirven a este tipo de producto (misma regla que la base).
     En productos de solo almacén la categoría es opcional: se puede dejar vacía. */
  const fittingCategories = useMemo(
    () => categories.filter((category) => categoryFitsProduct(productType, category.category_type)),
    [categories, productType]
  );

  const categoryOptions = useMemo<SelectOption[]>(
    () => [
      ...(sellsInStores ? [] : [{ value: '0', label: 'Sin categoría', icon: 'bx-minus' }]),
      ...fittingCategories.map((category) => ({
        value: String(category.id),
        label: category.name,
        description: PRODUCT_TYPE_LABELS[category.category_type],
        icon: 'bx-category',
      })),
    ],
    [fittingCategories, sellsInStores]
  );

  /* Si cambia el tipo y la categoría elegida ya no le sirve, se quita y se avisa */
  const watchCategoryId: number | undefined = watch('category_id');
  const [clearedCategory, setClearedCategory] = useState<string | null>(null);
  useEffect(() => {
    if (!watchCategoryId || watchCategoryId <= 0) return;
    const current = categories.find((category) => category.id === watchCategoryId);
    if (current && !categoryFitsProduct(productType, current.category_type)) {
      setValue('category_id', 0, { shouldDirty: true });
      setClearedCategory(current.name);
    }
  }, [productType, watchCategoryId, categories, setValue]);

  // Al elegir otra categoría, el aviso ya no hace falta
  useEffect(() => {
    if (watchCategoryId && watchCategoryId > 0) setClearedCategory(null);
  }, [watchCategoryId]);

  const categoryHint = clearedCategory
    ? `${clearedCategory} no sirve para un producto de ${PRODUCT_TYPE_LABELS[productType].toLowerCase()}: elige otra.`
    : fittingCategories.length === 0
      ? `No hay categorías para productos de ${PRODUCT_TYPE_LABELS[productType].toLowerCase()}. Créalas en Gestión → Categorías.`
      : productType === 'venta_almacen'
        ? 'Solo categorías de venta y almacén.'
        : sellsInStores
          ? undefined
          : 'Opcional en productos de solo almacén.';

  /* Presentaciones: las fijas dicen cuánto traen; en caja, paquete, plancha y balde lo indica cada producto */
  const unitOptions = useMemo<SelectOption[]>(
    () =>
      units.map((unit) => ({
        value: String(unit.id),
        label: unit.name,
        description:
          unit.factor === null
            ? unit.base === 'kg'
              ? 'Indicas cuántos kilos trae'
              : 'Indicas cuántas unidades trae'
            : unit.factor === 1
              ? unit.base === 'kg'
                ? 'Por kilo, con decimales'
                : 'Se cuenta de a uno'
              : `${formatNumber(unit.factor)} unidades`,
        icon: unit.base === 'kg' ? 'bx-shopping-bag' : 'bx-cube',
      })),
    [units]
  );

  const watchUnitId = watch('unit_id');
  const selectedUnit = units.find((unit) => String(unit.id) === watchUnitId);
  /* Caja, paquete, plancha o balde: el producto indica cuánto trae */
  const needsFactor = tracksInventory && !!selectedUnit && selectedUnit.factor === null;
  const factorIsKg = selectedUnit?.base === 'kg';

  /** Precio de compra: vacío = sin precio; hasta 4 decimales */
  const readPrice = (text: string): { value: number | null; invalid: boolean } => {
    const clean = text.trim().replace(',', '.');
    if (clean === '') return { value: null, invalid: false };
    if (!/^\d+(\.\d{1,4})?$/.test(clean)) return { value: null, invalid: true };
    return { value: Number(clean), invalid: false };
  };
  const priceDate = productToEdit?.purchase_price_date;

  /** Cuánto trae, leído de la casilla; null si no es válido */
  const readFactor = (text: string) => {
    if (factorIsKg) {
      const kilos = parseDecimal(text);
      return !kilos.invalid && kilos.value !== null && kilos.value > 0 ? kilos.value : null;
    }
    const count = parseWhole(text);
    return !count.invalid && count.value !== null && count.value >= 2 ? count.value : null;
  };

  /* Tiendas que perdería al pasarlo a solo almacén */
  const storesToRemove = !sellsInStores ? fields.length : 0;

  const handleStoreCheckboxChange = (storeId: string, isChecked: boolean) => {
    const idx = fields.findIndex((f) => f.store_id === storeId);
    if (isChecked) {
      // Las tiendas nuevas arrancan visibles en el POS
      if (idx === -1) append({ store_id: storeId, price: 0, is_active: true });
    } else {
      if (idx !== -1) remove(idx);
    }
  };

  const handleActiveChange = (fieldIndex: number, isActive: boolean) => {
    setValue(`storePrices.${fieldIndex}.is_active`, isActive, { shouldDirty: true });
  };

  const onSubmit: SubmitHandler<ProductFormData> = async (data) => {
    try {
      const type = data.product_type ?? 'venta';
      await upsertProduct.mutateAsync({
        data: {
          name: data.name,
          description: data.description,
          category_id: data.category_id > 0 ? data.category_id : null,
          product_type: type,
          unit_id: type !== 'venta' && data.unit_id ? Number(data.unit_id) : null,
          unit_factor: type !== 'venta' && needsFactor ? readFactor(data.unit_factor ?? '') : null,
          code: data.code?.trim() || null,
          purchase_price: type !== 'venta' ? readPrice(data.purchase_price ?? '').value : null,
          imageFile: data.imageFile?.[0],
          image_url: productToEdit?.image_url,
          storePrices: (type === 'almacen' ? [] : data.storePrices ?? []).map((sp) => ({
            store_id: sp.store_id,
            price: sp.price,
            is_active: sp.is_active ?? true,
          })),
        },
        productId: productToEdit?.id,
      });

      // El hook ya refrescó gestión, detalle y POS (sin recargar la página)
      toast.success(productToEdit ? 'Producto actualizado con éxito!' : 'Producto creado con éxito!');
      onFormSubmit();
    } catch (err) {
      toast.error(`Error guardando el producto: ${getErrorMessage(err)}`);
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className={styles.form}
      noValidate
      aria-busy={loadingDetails || undefined}
    >
      {loadingDetails && (
        <div className={styles.loadingOverlay}>
          <Spinner label="" />
          Cargando producto…
        </div>
      )}

      <div className={styles.grid}>
        <div className={styles.mainFields}>
          <Field label="Nombre" htmlFor="product-name" error={errors.name?.message} required>
            <Input
              id="product-name"
              placeholder="Helado de fresa"
              autoComplete="off"
              {...register('name', { required: 'El nombre es obligatorio' })}
            />
          </Field>

          <Field
            label="Código"
            htmlFor="product-code"
            error={errors.code?.message}
            hint="Opcional, no se repite. Ej.: A1. Sirve para buscar el producto en inventario."
          >
            <Input
              id="product-code"
              icon="bx-barcode"
              autoComplete="off"
              placeholder="A1"
              {...register('code', {
                validate: (value) => (value ?? '').trim().length <= 30 || 'Hasta 30 caracteres',
              })}
            />
          </Field>

          <div className={styles.pair}>
            <Field label="Tipo de producto" htmlFor="product-type" error={errors.product_type?.message} required>
              <Controller
                name="product_type"
                control={control}
                rules={{ required: 'El tipo es obligatorio' }}
                render={({ field }) => (
                  <SearchableSelect
                    ref={field.ref}
                    value={field.value}
                    options={PRODUCT_TYPE_OPTIONS}
                    searchable={false}
                    label="Tipo de producto"
                    placeholder="Selecciona el tipo"
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                  />
                )}
              />
            </Field>

            {tracksInventory && (
              <Field
                label="Presentación"
                htmlFor="product-unit"
                error={errors.unit_id?.message}
                hint="Las cantidades se cargan en esta presentación más unidades sueltas."
                required
              >
                <Controller
                  name="unit_id"
                  control={control}
                  rules={{
                    validate: (value) =>
                      getValues('product_type') === 'venta' || !!value || 'La presentación es obligatoria',
                  }}
                  render={({ field }) => (
                    <SearchableSelect
                      ref={field.ref}
                      value={field.value}
                      options={unitOptions}
                      loading={unitsLoading}
                      searchable={false}
                      label="Presentación"
                      placeholder="Unidad, caja, kg…"
                      onBlur={field.onBlur}
                      onChange={field.onChange}
                    />
                  )}
                />
              </Field>
            )}
          </div>

          {needsFactor && selectedUnit && (
            <Field
              label={
                factorIsKg
                  ? `¿Cuántos kilos trae cada ${selectedUnit.name.toLowerCase()}?`
                  : `¿Cuántas unidades trae cada ${selectedUnit.name.toLowerCase()}?`
              }
              htmlFor="product-unit-factor"
              error={errors.unit_factor?.message}
              hint={
                factorIsKg
                  ? 'Ej.: 20 o 12.5. El stock se lleva en kilos.'
                  : 'Ej.: 24. El stock se lleva en unidades; cambiarlo después no mueve el stock.'
              }
              required
            >
              <Input
                id="product-unit-factor"
                inputMode={factorIsKg ? 'decimal' : 'numeric'}
                autoComplete="off"
                placeholder={factorIsKg ? '20' : '24'}
                {...register('unit_factor', {
                  validate: (value) =>
                    !needsFactor ||
                    readFactor(value ?? '') !== null ||
                    (factorIsKg ? 'Escribe los kilos, con hasta 2 decimales' : 'Escribe un número entero, 2 o más'),
                })}
              />
            </Field>
          )}

          {tracksInventory && (
            <Field
              label={`Precio de compra${selectedUnit ? ` por ${selectedUnit.name.toLowerCase()}` : ''}`}
              htmlFor="product-purchase-price"
              error={errors.purchase_price?.message}
              hint={
                priceDate
                  ? `Precio del ${formatDocDate(priceDate)}. Se actualiza solo con cada ingreso.`
                  : 'Opcional. Se actualiza solo con cada ingreso; el precio de venta va por tienda.'
              }
            >
              <Input
                id="product-purchase-price"
                icon="bx-money"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                {...register('purchase_price', {
                  validate: (value) =>
                    !readPrice(value ?? '').invalid || 'Escribe el precio con hasta 4 decimales (ej. 48.50)',
                })}
              />
            </Field>
          )}

          {storesToRemove > 0 && (
            <p className={styles.typeWarning} role="status">
              <i className="bx bx-info-circle" aria-hidden="true" />
              Al guardar se quitarán sus precios en {storesToRemove}{' '}
              {storesToRemove === 1 ? 'tienda' : 'tiendas'} y dejará de aparecer en el punto de venta.
            </p>
          )}

          <Field
            label="Categoría"
            htmlFor="product-category"
            error={errors.category_id?.message}
            hint={categoryHint}
            required={sellsInStores}
          >
            <Controller
              name="category_id"
              control={control}
              rules={{
                validate: (value) =>
                  getValues('product_type') === 'almacen' ||
                  (typeof value === 'number' && value > 0) ||
                  'La categoría es obligatoria',
              }}
              render={({ field }) => (
                <SearchableSelect
                  ref={field.ref}
                  value={field.value ? String(field.value) : ''}
                  options={categoryOptions}
                  label="Categoría"
                  placeholder="Selecciona una categoría"
                  searchPlaceholder="Buscar categoría…"
                  emptyMessage={
                    fittingCategories.length === 0 ? 'No hay categorías para este tipo' : 'No hay categorías con ese nombre'
                  }
                  onBlur={field.onBlur}
                  onChange={(value) => field.onChange(Number(value))}
                />
              )}
            />
          </Field>

          <Field label="Descripción" htmlFor="product-description" hint="Opcional.">
            <Textarea
              id="product-description"
              rows={3}
              placeholder="Dos bolas con topping a elección"
              {...register('description')}
            />
          </Field>
        </div>

        <Field label="Imagen" htmlFor="product-image" hint="PNG o JPG." className={styles.imageField}>
          <div
            className={cx(styles.dropzone, visibleImage && styles.hasImage, isDragging && styles.dragging)}
            onDragEnter={() => setIsDragging(true)}
            onDragLeave={() => setIsDragging(false)}
            onDrop={() => setIsDragging(false)}
          >
            {visibleImage ? (
              <img src={visibleImage} alt="" className={styles.preview} onError={() => setFailedImage(visibleImage)} />
            ) : (
              <span className={styles.dropIcon} aria-hidden="true">
                <i className="bx bx-image-add" />
              </span>
            )}
            <span className={styles.dropText}>
              <span className={styles.dropTitle}>
                {selectedFileName ?? (imageSrc ? 'Cambiar imagen' : 'Elige o arrastra una imagen')}
              </span>
              {!visibleImage && (
                <span className={styles.dropHint}>
                  {imageSrc ? 'No se pudo cargar la imagen actual' : 'Haz clic o suelta el archivo aquí'}
                </span>
              )}
            </span>
            {/* El input cubre toda la caja: sirve para hacer clic y para soltar el archivo */}
            <input
              id="product-image"
              type="file"
              accept="image/png, image/jpeg"
              className={styles.fileInput}
              {...register('imageFile')}
            />
          </div>
        </Field>
      </div>

      {!sellsInStores ? (
        <p className={styles.noStores}>
          <i className="bx bx-package" aria-hidden="true" />
          Los productos de solo almacén no se venden: no llevan precio por tienda ni aparecen en el
          punto de venta.
        </p>
      ) : (
        <fieldset className={styles.stores}>
          <legend className={styles.storesLegend}>Tiendas y precios</legend>
          <p className={styles.storesHelp}>
            Desmarcar una tienda borra su precio. Si solo quieres que no aparezca en el
            Punto de Venta, apaga “Visible en POS”.
          </p>

          <div className={styles.storeGrid}>
            {allStores.map((store) => {
              const fieldIndex = fields.findIndex((f) => f.store_id === store.id);
              const isChecked = fieldIndex !== -1;
              const isActive = isChecked ? (watchStorePrices[fieldIndex]?.is_active ?? true) : true;
              const priceError = isChecked ? errors.storePrices?.[fieldIndex]?.price : undefined;

              return (
                <div
                  key={store.id}
                  className={cx(
                    styles.storeCard,
                    isChecked && styles.storeChecked,
                    isChecked && !isActive && styles.storeHidden
                  )}
                >
                  <Checkbox
                    id={`store-check-${store.id}`}
                    checked={isChecked}
                    onChange={(e) => handleStoreCheckboxChange(store.id, e.target.checked)}
                    label={store.name}
                    description={store.address ?? undefined}
                    className={styles.storeCheck}
                  />

                  {isChecked && (
                    <div className={styles.storeBody}>
                      <div className={styles.priceField}>
                        <Input
                          type="number"
                          step="0.01"
                          inputMode="decimal"
                          prefixText="S/"
                          placeholder="0.00"
                          aria-label={`Precio en ${store.name}`}
                          invalid={!!priceError}
                          {...register(`storePrices.${fieldIndex}.price`, {
                            required: 'Precio es obligatorio',
                            valueAsNumber: true,
                            min: 0,
                          })}
                        />
                        {priceError && (
                          <p className={styles.priceError} role="alert">
                            <i className="bx bx-error-circle" aria-hidden="true" />
                            {priceError.message || 'Precio inválido'}
                          </p>
                        )}
                      </div>
                      <Switch
                        size="sm"
                        checked={isActive}
                        onChange={(value) => handleActiveChange(fieldIndex, value)}
                        label={isActive ? 'Visible en POS' : 'Oculto en POS'}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {errors.storePrices?.message && <p className={styles.storesError}>{errors.storePrices.message}</p>}
        </fieldset>
      )}

      <FormActions>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancelar
          </Button>
        )}
        <Button type="submit" loading={isSubmitting} disabled={loadingDetails}>
          {productToEdit ? 'Guardar cambios' : 'Crear producto'}
        </Button>
      </FormActions>
    </form>
  );
};