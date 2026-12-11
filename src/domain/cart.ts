import type { CartItem, Product, ShopState } from '../types/commerce';
import { availability, availabilityLabel } from './products';

/** Flat delivery fee while the owner handles drop-offs herself. */
export const DELIVERY_FEE_UGX = 5000;

export type CartLine = {
  product: Product;
  quantity: number;
  lineTotal: number;
  issue: string | null;
};

export type CartDetails = {
  lines: CartLine[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  itemCount: number;
  ready: boolean;
};

export function cartDetails(products: Product[], cart: CartItem[], now = new Date()): CartDetails {
  const lines = cart.flatMap((item) => {
    const product = products.find((entry) => entry.id === item.productId);
    if (!product) {
      return [];
    }
    const state = availability(product, now);
    let issue: string | null = null;
    if (!state.available) issue = `${product.name} is ${availabilityLabel(product, now).toLowerCase()}.`;
    else if (item.quantity > product.stockQuantity) issue = `Only ${product.stockQuantity} of ${product.name} are in stock.`;
    else if (!Number.isInteger(item.quantity) || item.quantity < 1) issue = `Choose a valid quantity for ${product.name}.`;
    return [
      {
        product,
        quantity: item.quantity,
        lineTotal: product.sellingPrice * item.quantity,
        issue,
      },
    ];
  });

  const missing = cart.filter((item) => !products.some((product) => product.id === item.productId)).length;
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const deliveryFee = lines.length > 0 ? DELIVERY_FEE_UGX : 0;
  const ready = lines.length > 0 && missing === 0 && lines.every((line) => line.issue === null);

  return {
    lines,
    subtotal,
    deliveryFee,
    total: subtotal + deliveryFee,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    ready,
  };
}

export function changeQuantity(
  state: ShopState,
  productId: string,
  quantity: number,
  now = new Date(),
): { state: ShopState } | { error: string } {
  if (quantity <= 0) {
    return { state: { ...state, cart: state.cart.filter((item) => item.productId !== productId) } };
  }
  if (!Number.isInteger(quantity)) return { error: 'Quantity has to be a whole number.' };

  const product = state.products.find((entry) => entry.id === productId);
  if (!product) return { error: 'That product is not in the shop.' };

  const current = state.cart.find((item) => item.productId === productId)?.quantity ?? 0;
  const stateNow = availability(product, now);
  if (!stateNow.available && quantity > current) {
    return { error: `${product.name} is ${availabilityLabel(product, now).toLowerCase()}.` };
  }
  if (quantity > product.stockQuantity) return { error: `Only ${product.stockQuantity} in stock.` };

  const exists = state.cart.some((item) => item.productId === productId);
  const cart = exists
    ? state.cart.map((item) => (item.productId === productId ? { ...item, quantity } : item))
    : [...state.cart, { productId, quantity }];
  return { state: { ...state, cart } };
}

export function removeFromCart(state: ShopState, productId: string): ShopState {
  return { ...state, cart: state.cart.filter((item) => item.productId !== productId) };
}
