import type { CategoryId, ShopCategory } from '../types/commerce';

export const CATEGORIES: ShopCategory[] = [
  { id: 'skincare', name: 'Skincare', blurb: 'Cleansers, moisturisers, and sunscreen' },
  { id: 'makeup', name: 'Makeup', blurb: 'Face and eye colour' },
  { id: 'lipsticks', name: 'Lipsticks', blurb: 'Lip colour and balm' },
  { id: 'perfumes', name: 'Perfumes', blurb: 'Fragrance for the day' },
  { id: 'hair-care', name: 'Hair Care', blurb: 'Moisture, oils, and kits' },
  { id: 'body-care', name: 'Body Care', blurb: 'Lotions and cream bars' },
  { id: 'beauty-accessories', name: 'Beauty Accessories', blurb: 'Brushes and clips' },
];

export const DELIVERY_AREAS = [
  'Nakawa',
  'Ntinda',
  'Bugolobi',
  'Kololo',
  'Kansanga',
  'Najjera',
  'Wandegeya',
  'Makerere',
  'Mukono',
  'Entebbe Road',
];

export function categoryName(id: CategoryId): string {
  return CATEGORIES.find((category) => category.id === id)?.name ?? 'Shop';
}
