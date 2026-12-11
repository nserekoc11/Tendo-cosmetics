import type { Product, ShopState } from '../types/commerce';
import { photos } from './photos';

const timestamp = '2026-11-01T09:00:00.000Z';

function product(
  id: string,
  name: string,
  description: string,
  categoryId: Product['categoryId'],
  sellingPrice: number,
  costPrice: number,
  stockQuantity: number,
  imageUrl: string,
): Product {
  return {
    id, name, description, categoryId, sellingPrice, costPrice, stockQuantity,
    imageUrl, expiryDate: null, isActive: true, isArchived: false, isSample: true,
    createdAt: timestamp, updatedAt: timestamp,
  };
}

export const sampleProducts: Product[] = [
  product('glow-cream', 'Glow Daily Moisturiser', 'A lightweight daily moisturiser that leaves skin feeling soft and hydrated.', 'skincare', 42000, 26000, 12, photos.cream),
  product('radiance-serum', 'Radiance Vitamin C Serum', 'A brightening serum for a fresh, dewy-looking complexion.', 'skincare', 58000, 35000, 7, photos.skincare),
  product('soft-matte-lipstick', 'Soft Matte Lipstick', 'Comfortable, richly pigmented colour for all-day wear.', 'lipsticks', 28000, 16000, 16, photos.lipstick),
  product('everyday-palette', 'Everyday Eye Palette', 'Versatile warm neutral shades for everyday looks.', 'makeup', 65000, 40000, 4, photos.makeup),
  product('blush-perfume', 'Blush Eau de Parfum', 'A graceful floral fragrance with a soft, lasting finish.', 'perfumes', 85000, 54000, 8, photos.perfume),
  product('nourish-hair-oil', 'Nourish Hair Oil', 'A silky blend to help smooth and nourish dry hair.', 'hair-care', 35000, 21000, 10, photos.hair),
  product('shea-body-lotion', 'Shea Body Lotion', 'Rich shea moisture for comfortable, supple skin.', 'body-care', 39000, 23000, 6, photos.body),
  product('soft-brush-set', 'Soft Brush Set', 'A practical set of soft brushes for a polished makeup routine.', 'beauty-accessories', 52000, 30000, 9, photos.brushes),
];

export const initialShopState: ShopState = {
  products: sampleProducts,
  orders: [],
  cart: [],
  adjustments: [],
};
