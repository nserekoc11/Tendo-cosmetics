/** Category IDs are stored in Supabase and may be created by an authorized owner. */
export type CategoryId = string;

export type ShopCategory = { id: CategoryId; name: string; blurb: string };

export type Product = {
  id: string;
  name: string;
  description: string;
  categoryId: CategoryId;
  /** Whole shillings. Never a formatted currency string. */
  sellingPrice: number;
  /** Whole shillings, kept so later sales can estimate profit. */
  costPrice: number;
  stockQuantity: number;
  imageUrl: string;
  /** YYYY-MM-DD, or null when the product has no expiry. */
  expiryDate: string | null;
  isActive: boolean;
  isArchived: boolean;
  /** True for the built-in demo catalog, false for products the owner adds. */
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductInput = {
  name: string;
  description: string;
  categoryId: CategoryId;
  sellingPrice: number;
  costPrice: number;
  stockQuantity: number;
  imageUrl: string;
  expiryDate: string | null;
  isActive: boolean;
};

export type CartItem = {
  productId: string;
  quantity: number;
};

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'cash_on_delivery' | 'mobile_money';

/** Paid only after the owner records that the money was actually received. */
export type PaymentStatus = 'pending' | 'unpaid' | 'paid';

/**
 * Who carries the parcel.
 * This version only supports the store owner. A courier such as SafeBoda can be added later.
 */
export type DeliveryHandler = 'store_owner';

export type OrderItem = {
  productId: string;
  name: string;
  categoryId: CategoryId;
  sellingPrice: number;
  costPrice: number;
  quantity: number;
  imageUrl: string;
};

export type Order = {
  id: string;
  /** Supabase Auth user UUID. */
  customerId: string;
  /** Idempotency key scoped to this authenticated customer. */
  checkoutToken: string;
  customerName: string;
  phone: string;
  address: string;
  area: string;
  instructions: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  deliveryHandler: DeliveryHandler;
  /** True after cancellation has restored the order's reserved stock. */
  stockRestored: boolean;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CheckoutInput = {
  fullName: string;
  phone: string;
  address: string;
  area: string;
  instructions: string;
  paymentMethod: PaymentMethod | null;
};

export type SavedAddress = {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  address: string;
  area: string;
  instructions: string;
};

export type SavedAddressInput = Omit<SavedAddress, 'id'>;

export type StockReason = 'restock' | 'damaged' | 'expired' | 'correction' | 'sale' | 'cancellation';

export type StockAdjustment = {
  id: string;
  productId: string;
  delta: number;
  reason: StockReason;
  note: string;
  createdAt: string;
};

export type ShopState = {
  products: Product[];
  orders: Order[];
  cart: CartItem[];
  adjustments: StockAdjustment[];
};
