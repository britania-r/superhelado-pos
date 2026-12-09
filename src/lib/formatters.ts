// src/lib/formatters.ts

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
  }).format(amount);
};

/** Precio de compra: "S/ 48.00", "S/ 0.085" (hasta 4 decimales, mínimo 2) */
const priceFormat = new Intl.NumberFormat('es-PE', {
  style: 'currency',
  currency: 'PEN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export const formatPrice = (amount: number): string => priceFormat.format(amount);