import type { Product } from '../types/commerce';
import { parseDateOnly, startOfDay } from './format';

export const LOW_STOCK_AT = 5;
export const EXPIRY_WARNING_DAYS = 60;

export function isExpired(product: Product, now = new Date()): boolean {
  if (!product.expiryDate) return false;
  const expiry = parseDateOnly(product.expiryDate);
  if (!expiry) return false;
  return expiry < startOfDay(now);
}

export function expiryWarning(product: Product, now = new Date()): boolean {
  if (!product.expiryDate || isExpired(product, now)) return false;
  const expiry = parseDateOnly(product.expiryDate);
  if (!expiry) return false;
  const limit = startOfDay(now);
  limit.setDate(limit.getDate() + EXPIRY_WARNING_DAYS);
  return expiry <= limit;
}

export type Availability =
  | { available: true }
  | { available: false; reason: 'archived' | 'inactive' | 'sold_out' | 'expired' };

export function availability(product: Product, now = new Date()): Availability {
  if (product.isArchived) return { available: false, reason: 'archived' };
  if (!product.isActive) return { available: false, reason: 'inactive' };
  if (isExpired(product, now)) return { available: false, reason: 'expired' };
  if (product.stockQuantity <= 0) return { available: false, reason: 'sold_out' };
  return { available: true };
}

export function availabilityLabel(product: Product, now = new Date()): string {
  const state = availability(product, now);
  if (state.available) {
    if (product.stockQuantity <= LOW_STOCK_AT) return `${product.stockQuantity} left`;
    return 'In stock';
  }
  switch (state.reason) {
    case 'sold_out':
      return 'Sold out';
    case 'expired':
      return 'Expired';
    case 'inactive':
      return 'Unavailable';
    case 'archived':
      return 'Archived';
  }
}

/** Expired, inactive, and archived products stay out of the customer shop. Sold-out products remain visible. */
export function visibleToCustomers(product: Product, now = new Date()): boolean {
  return product.isActive && !product.isArchived && !isExpired(product, now);
}
