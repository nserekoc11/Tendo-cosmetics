import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Session, User } from '@supabase/supabase-js';
import type { CheckoutInput, Order, OrderStatus, Product, ProductInput, SavedAddress, SavedAddressInput, ShopCategory, ShopState } from '../types/commerce';
import * as Linking from 'expo-linking';
import { createId } from '../domain/format';
import { availability, availabilityLabel } from '../domain/products';
import { normalizeEmail, safeAuthReturnPath, type AuthReturnPath } from '../domain/auth';
import { cartDetails } from '../domain/cart';
import { canTransitionOrder } from '../domain/orders';
import { supabase, supabaseConfigured } from './supabase';
import { CATEGORIES } from './categories';

const CART_KEY = 'tendo-cart-v1';
const CATALOG_CACHE_KEY = 'tendo-catalog-cache-v1';
const LOCAL_STATE_KEY = 'tendo-shop-state-v1';
const CUSTOMER_DATA_VERSION = 'v1';
const RECENTLY_VIEWED_LIMIT = 20;
const SAVED_ADDRESS_LIMIT = 20;
type OwnerAccess = 'loading' | 'signed-out' | 'owner' | 'not-configured' | 'unavailable';
type CreateCategoryResult = { category: ShopCategory } | { error: string };
type CategoryOperationResult = { data: unknown } | { error: string };
type CustomerData = {
  scope: string;
  ready: boolean;
  wishlistIds: string[];
  recentlyViewedIds: string[];
  addresses: SavedAddress[];
  secureAddressStorageAvailable: boolean;
  error: string | null;
};

function customerScope(userId: string | null) { return userId ? `user-${userId}` : 'guest'; }
function customerStorageKey(scope: string, collection: 'wishlist' | 'recent') { return `tendo-${collection}-${CUSTOMER_DATA_VERSION}-${scope}`; }
function addressIndexKey(userId: string) { return `tendo.addresses.${CUSTOMER_DATA_VERSION}.${userId}.index`; }
function addressRecordKey(userId: string, addressId: string) { return `tendo.addresses.${CUSTOMER_DATA_VERSION}.${userId}.${addressId}`; }
function emptyCustomerData(scope: string): CustomerData {
  return { scope, ready: false, wishlistIds: [], recentlyViewedIds: [], addresses: [], secureAddressStorageAvailable: false, error: null };
}
function parseIdList(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? [...new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0))] : [];
  } catch { return []; }
}
function parseAddresses(value: string | null): string[] { return parseIdList(value); }
function uniqueIds(ids: string[]) { return [...new Set(ids)]; }
async function loadSecureAddresses(userId: string): Promise<SavedAddress[]> {
  const index = parseAddresses(await SecureStore.getItemAsync(addressIndexKey(userId)));
  const rows = await Promise.all(index.map(async (id) => {
    const serialized = await SecureStore.getItemAsync(addressRecordKey(userId, id));
    if (!serialized) return null;
    const value = JSON.parse(serialized) as SavedAddress;
    return value && value.id === id && typeof value.fullName === 'string' && typeof value.phone === 'string' && typeof value.address === 'string' && typeof value.area === 'string'
      ? value : null;
  }));
  return rows.filter((row): row is SavedAddress => row !== null);
}
export type AuthActionResult = { status: 'ok' } | { status: 'pending' } | { status: 'error'; reason: 'already_exists' | 'credentials' | 'network' | 'generic' };
type StoreContextValue = {
  state: ShopState; ready: boolean; authReady: boolean; error: string | null; catalogMessage: string | null;
  categories: ShopCategory[]; categoryManagementAvailable: boolean; categoryManagementError: string | null;
  sharedCatalogReady: boolean; ownerAccess: OwnerAccess; user: User | null; isOwner: boolean; configured: boolean;
  customerDataReady: boolean; wishlistIds: string[]; recentlyViewedIds: string[]; addresses: SavedAddress[];
  secureAddressStorageAvailable: boolean; customerDataError: string | null;
  toggleWishlist: (productId: string) => Promise<string | null>;
  recordProductView: (productId: string) => Promise<string | null>;
  saveAddress: (input: SavedAddressInput, addressId?: string) => Promise<string | null>;
  deleteAddress: (addressId: string) => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (name: string, email: string, password: string, returnTo?: AuthReturnPath) => Promise<AuthActionResult>;
  resendConfirmation: (email: string, returnTo?: AuthReturnPath) => Promise<boolean>;
  signOut: () => Promise<string | null>;
  retryOwnerAccess: () => Promise<string | null>;
  addToCart: (productId: string, quantity?: number) => string | null;
  setCartQuantity: (productId: string, quantity: number) => void;
  removeCartItem: (productId: string) => void;
  addProduct: (input: ProductInput) => Promise<string | null>;
  createCategory: (name: string) => Promise<CreateCategoryResult>;
  renameCategory: (id: string, name: string) => Promise<string | null>;
  deleteCategory: (id: string) => Promise<string | null>;
  updateProduct: (id: string, patch: Partial<ProductInput>) => Promise<string | null>;
  adjustInventory: (id: string, delta: number) => Promise<string | null>;
  uploadProductImage: (base64: string, mimeType: string) => Promise<{ url: string } | { error: string }>;
  placeOrder: (input: CheckoutInput, checkoutToken: string) => Promise<PlaceOrderResult>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<string | null>;
  recordPayment: (orderId: string) => Promise<string | null>;
};
export type PlaceOrderResult = { order: Order; duplicate: boolean } | { error: string };
const StoreContext = createContext<StoreContextValue | null>(null);

function mapProduct(row: any, costPrice = 0): Product {
  return {
    id: row.id, name: row.name, description: row.description ?? '', categoryId: row.category_id,
    sellingPrice: Number(row.selling_price), costPrice, stockQuantity: row.stock_quantity,
    imageUrl: row.image_url ?? '', expiryDate: row.expiry_date, isActive: row.is_active,
    isArchived: row.is_archived, isSample: row.is_sample ?? false,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

function mapOrder(row: any): Order {
  return {
    id: row.id, customerId: row.customer_id, checkoutToken: row.checkout_token,
    customerName: row.customer_name, phone: row.phone, address: row.address, area: row.area,
    instructions: row.instructions ?? '',
    items: (row.order_items ?? []).map((item: any) => ({
      productId: item.product_id, name: item.product_name, categoryId: item.category_id,
      sellingPrice: Number(item.selling_price), costPrice: 0,
      quantity: item.quantity, imageUrl: item.image_url ?? '',
    })),
    subtotal: Number(row.subtotal), deliveryFee: Number(row.delivery_fee), total: Number(row.total),
    paymentMethod: row.payment_method, paymentStatus: row.payment_status, status: row.status,
    deliveryHandler: row.delivery_handler, stockRestored: row.stock_restored,
    isSample: false, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

function productPayload(input: ProductInput) {
  return {
    name: input.name, description: input.description, category_id: input.categoryId,
    selling_price: input.sellingPrice, cost_price: input.costPrice, stock_quantity: input.stockQuantity,
    image_url: input.imageUrl, expiry_date: input.expiryDate, is_active: input.isActive,
  };
}

function decodeBase64(value: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = value.replace(/[^A-Za-z0-9+/=]/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array(Math.floor(clean.length * 3 / 4) - padding);
  let buffer = 0;
  let bits = 0;
  let offset = 0;
  for (const character of clean) {
    if (character === '=') break;
    const digit = alphabet.indexOf(character);
    if (digit < 0) continue;
    buffer = (buffer << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[offset++] = (buffer >> bits) & 0xff;
    }
    buffer &= (1 << bits) - 1;
  }
  return bytes;
}

export function StoreProvider({ children }: React.PropsWithChildren) {
  const [state, setState] = useState<ShopState>({ products: [], orders: [], cart: [], adjustments: [] });
  const stateRef = useRef(state);
  const [user, setUser] = useState<User | null>(null);
  const [customerData, setCustomerData] = useState<CustomerData>(() => emptyCustomerData('guest'));
  const customerDataRef = useRef(customerData);
  const activeCustomerScopeRef = useRef('guest');
  const customerDataLoadVersionRef = useRef(0);
  const customerDataLoadPromiseRef = useRef<Promise<void>>(Promise.resolve());
  const customerStorageWritesRef = useRef(new Map<string, Promise<void>>());
  const [isOwner, setIsOwner] = useState(false);
  const [ownerAccess, setOwnerAccess] = useState<OwnerAccess>('loading');
  const [authReady, setAuthReady] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catalogMessage, setCatalogMessage] = useState<string | null>(null);
  const [sharedCatalogReady, setSharedCatalogReady] = useState(false);
  const [categories, setCategories] = useState<ShopCategory[]>(CATEGORIES);
  const [categoryManagementAvailable, setCategoryManagementAvailable] = useState(false);
  const [categoryManagementError, setCategoryManagementError] = useState<string | null>('Category management requires the latest Supabase migration and a connection.');
  const authUserRef = useRef<User | null>(null);
  const authResolutionRef = useRef(0);
  const authEventVersionRef = useRef(0);
  const refreshVersionRef = useRef(0);
  const sharedProductIdsRef = useRef(new Set<string>());

  const updateCustomerData = useCallback((scope: string, update: (current: CustomerData) => CustomerData) => {
    const current = customerDataRef.current.scope === scope ? customerDataRef.current : emptyCustomerData(scope);
    const next = update(current);
    customerDataRef.current = next;
    setCustomerData(next);
    return next;
  }, []);

  const persistCustomerIds = useCallback(async (scope: string, collection: 'wishlist' | 'recent', ids: string[]) => {
    const key = customerStorageKey(scope, collection);
    const previous = customerStorageWritesRef.current.get(key) ?? Promise.resolve();
    const write = previous.catch(() => undefined).then(() => AsyncStorage.setItem(key, JSON.stringify(ids)));
    customerStorageWritesRef.current.set(key, write);
    await write;
  }, []);

  useEffect(() => {
    const userId = user?.id ?? null;
    const scope = customerScope(userId);
    const request = ++customerDataLoadVersionRef.current;
    activeCustomerScopeRef.current = scope;
    const initial = emptyCustomerData(scope);
    customerDataRef.current = initial;
    const load = (async () => {
      const keys = [customerStorageKey(scope, 'wishlist'), customerStorageKey(scope, 'recent')];
      let storedByKey = new Map<string, string | null>();
      let loadError: string | null = null;
      try { storedByKey = new Map(await AsyncStorage.multiGet(keys)); }
      catch { loadError = 'Saved products could not be loaded from this device.'; }
      let secureAddressStorageAvailable = false;
      let addresses: SavedAddress[] = [];
      if (userId && Platform.OS !== 'web') {
        try {
          secureAddressStorageAvailable = await SecureStore.isAvailableAsync();
          if (secureAddressStorageAvailable) addresses = await loadSecureAddresses(userId);
        } catch {
          secureAddressStorageAvailable = false;
          loadError = 'Saved delivery addresses could not be read securely from this device.';
        }
      }
      if (request !== customerDataLoadVersionRef.current || activeCustomerScopeRef.current !== scope) return;
      const latest = customerDataRef.current.scope === scope ? customerDataRef.current : initial;
      const loadedWishlist = parseIdList(storedByKey.get(keys[0]) ?? null);
      const loadedRecent = parseIdList(storedByKey.get(keys[1]) ?? null);
      const readyData: CustomerData = {
        ...latest,
        ready: true,
        wishlistIds: uniqueIds([...latest.wishlistIds, ...loadedWishlist]),
        recentlyViewedIds: uniqueIds([...latest.recentlyViewedIds, ...loadedRecent]).slice(0, RECENTLY_VIEWED_LIMIT),
        addresses: latest.addresses.length ? latest.addresses : addresses,
        secureAddressStorageAvailable,
        error: loadError,
      };
      customerDataRef.current = readyData;
      setCustomerData(readyData);
    })();
    customerDataLoadPromiseRef.current = load;
    return () => { if (request === customerDataLoadVersionRef.current) customerDataLoadVersionRef.current += 1; };
  }, [user?.id]);

  const commit = useCallback((update: (current: ShopState) => ShopState) => {
    const next = update(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  const readLocalProducts = useCallback(async () => {
    try {
      const saved = await AsyncStorage.getItem(LOCAL_STATE_KEY);
      if (saved) {
        const snapshot = JSON.parse(saved) as Partial<ShopState>;
        if (Array.isArray(snapshot.products) && snapshot.products.length > 0) return snapshot.products;
      }
      const cached = await AsyncStorage.getItem(CATALOG_CACHE_KEY);
      return cached ? JSON.parse(cached) as Product[] : [] as Product[];
    } catch { return [] as Product[]; }
  }, []);

  const refresh = useCallback(async (currentUser: User | null, owner: boolean, useCache = false) => {
    const request = ++refreshVersionRef.current;
    const isCurrent = () => request === refreshVersionRef.current;
    const showLocalFallback = async (status: 'offline' | 'empty', detail?: string) => {
      if (owner && sharedProductIdsRef.current.size > 0) {
        if (isCurrent()) {
          setCatalogMessage(status === 'empty'
            ? 'The latest refresh returned no shared products. Keeping the previously loaded owner catalog.'
            : `Could not refresh the shared catalog${detail ? `: ${detail}` : ''}. Keeping the previously loaded owner catalog.`);
          setError(null);
        }
        return;
      }
      const localProducts = await readLocalProducts();
      if (!isCurrent()) return;
      sharedProductIdsRef.current = new Set();
      setSharedCatalogReady(false);
      commit((current) => ({ ...current, products: localProducts }));
      if (status === 'empty') {
        setCatalogMessage(localProducts.length
          ? 'The shared catalog is empty. Showing saved offline products as a setup fallback; these are not live inventory. Online ordering requires a populated shared catalog.'
          : 'The shared catalog is empty. Apply the Supabase migration and add shared products to enable online ordering.');
      } else {
        setCatalogMessage(localProducts.length
          ? `Could not load the shared catalog${detail ? `: ${detail}` : ''}. Showing saved offline products as a fallback; these are not live inventory. Online ordering is unavailable.`
          : `Could not load the shared catalog${detail ? `: ${detail}` : ''}. Check Supabase setup or your connection.`);
      }
    };
    if (!supabase) {
      setCategories(CATEGORIES);
      setCategoryManagementAvailable(false);
      setCategoryManagementError('Category management is unavailable until Supabase is configured and the category migration is applied.');
      await showLocalFallback('offline', 'Supabase is not configured');
      if (isCurrent()) setReady(true);
      return;
    }
    let catalogLoaded = false;
    try {
      const { data: categoryRows, error: categoryError } = await supabase.from('categories').select('id,name,blurb').order('name', { ascending: true });
      if (categoryError) {
        if (isCurrent()) {
          setCategoryManagementAvailable(false);
          const schemaUnavailable = ['42P01', 'PGRST205'].includes(categoryError.code ?? '');
          setCategoryManagementError(schemaUnavailable
            ? 'Shared categories are unavailable. Apply the dynamic category migration in Supabase and reconnect.'
            : 'Could not load shared categories. The list may be incomplete; check your connection and category read access.');
        }
      } else if (isCurrent()) {
        const fetchedCategories = (categoryRows ?? []).map((row: any) => ({ id: row.id as string, name: row.name as string, blurb: (row.blurb as string | null) ?? '' }));
        setCategories(fetchedCategories);
        setCategoryManagementAvailable(true);
        setCategoryManagementError(null);
      }
      const productQuery = owner
        ? supabase.from('products').select('*').order('created_at', { ascending: false })
        : supabase.from('customer_products').select('*').order('created_at', { ascending: false });
      const { data: productRows, error: productsError } = await productQuery;
      if (productsError) throw productsError;
      let costByProduct = new Map<string, number>();
      if (owner) {
        const { data: costs, error: costsError } = await supabase.from('product_costs').select('product_id,cost_price');
        if (costsError) throw costsError;
        costByProduct = new Map((costs ?? []).map((row: any) => [row.product_id, Number(row.cost_price)]));
      }
      if (!isCurrent()) return;
      const products = (productRows ?? []).map((row: any) => mapProduct(row, costByProduct.get(row.id) ?? 0));
      if (products.length === 0) {
        setError(null);
        await showLocalFallback('empty');
      } else {
        sharedProductIdsRef.current = new Set(products.map((product) => product.id));
        setSharedCatalogReady(true);
        setCatalogMessage(null);
        commit((current) => ({ ...current, products }));
        setError(null);
        await AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(products.map((product) => ({ ...product, costPrice: 0 })))).catch(() => undefined);
      }
      catalogLoaded = true;
      if (!isCurrent()) return;
      if (currentUser) {
        const { data: orderRows, error: ordersError } = await supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
        if (ordersError) throw ordersError;
        if (!isCurrent()) return;
        const orders = (orderRows ?? []).map(mapOrder);
        commit((current) => ({ ...current, orders }));
        await AsyncStorage.setItem(`tendo-orders-${currentUser.id}`, JSON.stringify(orders)).catch(() => undefined);
      } else if (isCurrent()) commit((current) => ({ ...current, orders: [] }));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not connect to the shop.';
      if (!isCurrent()) return;
      if (catalogLoaded) {
        setError(`Could not refresh orders. ${message}`);
        if (useCache && currentUser) {
          try {
            const cachedOrders = await AsyncStorage.getItem(`tendo-orders-${currentUser.id}`);
            if (cachedOrders && isCurrent()) commit((current) => ({ ...current, orders: JSON.parse(cachedOrders) as Order[] }));
          } catch { /* Keep the current in-memory orders when an offline cache is unreadable. */ }
        }
        return;
      }
      await showLocalFallback('offline', message);
      if (useCache) {
        try {
          const cachedOrders = currentUser ? await AsyncStorage.getItem(`tendo-orders-${currentUser.id}`) : null;
          if (cachedOrders && isCurrent()) commit((current) => ({ ...current, orders: JSON.parse(cachedOrders) as Order[] }));
        } catch { /* Keep the current in-memory orders when an offline cache is unreadable. */ }
      }
    } finally { if (isCurrent()) setReady(true); }
  }, [commit, readLocalProducts]);

  const resolveRole = useCallback(async (session: Session | null) => {
    const resolution = ++authResolutionRef.current;
    const currentUser = session?.user ?? null;
    const isGoogleUser = currentUser?.app_metadata?.provider === 'google';
    if (isGoogleUser) console.warn('[GOOGLE-AUTH-DEBUG] store role resolution started', { hasSession: true });
    const previousUser = authUserRef.current;
    authUserRef.current = currentUser;
    if (previousUser?.id !== currentUser?.id) setAuthReady(false);
    if (!currentUser) {
      setUser(null);
      if (resolution !== authResolutionRef.current) return;
      setIsOwner(false);
      setOwnerAccess('signed-out');
      setAuthReady(true);
      await refresh(null, false, true);
      return;
    }
    const isEmailPasswordUser = currentUser.app_metadata?.provider === 'email';
    if (isEmailPasswordUser && !currentUser.email_confirmed_at && !currentUser.confirmed_at) {
      setUser(null);
      setIsOwner(false);
      setOwnerAccess('signed-out');
      setAuthReady(true);
      if (supabase) await supabase.auth.signOut().catch(() => undefined);
      if (resolution === authResolutionRef.current) await refresh(null, false, true);
      return;
    }
    setUser(currentUser);
    setOwnerAccess('loading');
    let owner = false;
    if (supabase) {
      let profile: { role: string } | null = null;
      let roleError: { message: string } | null = null;
      try {
        const result = await supabase.from('customer_profiles').select('role').eq('id', currentUser.id).maybeSingle();
        profile = result.data;
        roleError = result.error;
      } catch (cause) {
        roleError = { message: cause instanceof Error ? cause.message : 'The profile request failed.' };
      }
      if (resolution !== authResolutionRef.current) return;
      if (!roleError) owner = profile?.role === 'owner';
      else setError('Could not verify account permissions. Check your connection and try again.');
      setOwnerAccess(roleError ? 'unavailable' : owner ? 'owner' : 'not-configured');
      if (isGoogleUser) console.warn('[GOOGLE-AUTH-DEBUG] store profile role lookup completed', { succeeded: !roleError });
    } else {
      setOwnerAccess('unavailable');
    }
    if (resolution !== authResolutionRef.current) return;
    setIsOwner(owner);
    setAuthReady(true);
    if (isGoogleUser) console.warn('[GOOGLE-AUTH-DEBUG] store authentication and role resolution completed', { ownerAccess: owner ? 'owner' : 'customer' });
    await refresh(currentUser, owner, true);
  }, [refresh]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(CART_KEY).then((saved) => {
      if (!mounted || !saved) return;
      try { commit((current) => ({ ...current, cart: JSON.parse(saved) })); } catch { /* Ignore invalid cart cache. */ }
    });
    const subscription = supabase?.auth.onAuthStateChange((event, session) => {
      authEventVersionRef.current += 1;
      if (session?.user.app_metadata?.provider === 'google') {
        console.warn('[GOOGLE-AUTH-DEBUG] store auth-state event received', { event });
      }
      setTimeout(() => { if (mounted) void resolveRole(session); }, 0);
    }).data.subscription;
    const initialEventVersion = authEventVersionRef.current;
    if (supabase) {
      supabase.auth.getSession().then(({ data, error: sessionError }) => {
        if (!mounted || authEventVersionRef.current !== initialEventVersion) return;
        if (sessionError) {
          setError('Could not restore your account session. Check your connection and try again.');
          setOwnerAccess('unavailable');
          setAuthReady(true);
          void refresh(null, false, true);
        } else void resolveRole(data.session);
      }).catch(() => {
        if (!mounted || authEventVersionRef.current !== initialEventVersion) return;
        setError('Could not restore your account session. Check your connection and try again.');
        setOwnerAccess('unavailable');
        setAuthReady(true);
        void refresh(null, false, true);
      });
    } else {
      Promise.resolve().then(() => { if (mounted) void resolveRole(null); });
    }
    return () => { mounted = false; subscription?.unsubscribe(); };
  }, [commit, refresh, resolveRole]);

  useEffect(() => { AsyncStorage.setItem(CART_KEY, JSON.stringify(state.cart)).catch(() => undefined); }, [state.cart]);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channel = client.channel(`tendo-shop-${user?.id ?? 'guest'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => { void refresh(user, isOwner, true); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () => { void refresh(user, isOwner, true); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { if (user) void refresh(user, isOwner, true); })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [user, isOwner, refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return { status: 'error', reason: 'generic' } as const;
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
      if (authError) {
        if (authError.name === 'AuthRetryableFetchError') return { status: 'error', reason: 'network' } as const;
        if (/email not confirmed|email_not_confirmed/i.test(`${authError.code ?? ''} ${authError.message}`)) return { status: 'pending' } as const;
        return { status: 'error', reason: 'credentials' } as const;
      }
      if (data.user?.app_metadata?.provider === 'email' && !data.user.email_confirmed_at && !data.user.confirmed_at) {
        await supabase.auth.signOut();
        return { status: 'pending' } as const;
      }
      return { status: 'ok' } as const;
    } catch { return { status: 'error', reason: 'network' } as const; }
  }, []);
  const signUp = useCallback(async (name: string, email: string, password: string, returnTo: AuthReturnPath = '/(tabs)') => {
    if (!supabase) return { status: 'error', reason: 'generic' } as const;
    try {
      const emailRedirectTo = Linking.createURL('auth/callback', { queryParams: { returnTo: safeAuthReturnPath(returnTo) } });
      const { data, error: authError } = await supabase.auth.signUp({ email: normalizeEmail(email), password, options: { emailRedirectTo, data: { full_name: name.trim() } } });
      if (authError) {
        if (authError.name === 'AuthRetryableFetchError') return { status: 'error', reason: 'network' } as const;
        if (/already registered|already exists|user exists|already been registered/i.test(authError.message)) return { status: 'error', reason: 'already_exists' } as const;
        return { status: 'error', reason: 'generic' } as const;
      }
      if (data.session && (data.user?.email_confirmed_at || data.user?.confirmed_at)) return { status: 'ok' } as const;
      if (data.session) await supabase.auth.signOut();
      return { status: 'pending' } as const;
    } catch { return { status: 'error', reason: 'network' } as const; }
  }, []);
  const resendConfirmation = useCallback(async (email: string, returnTo: AuthReturnPath = '/(tabs)') => {
    if (!supabase) return false;
    try {
      const emailRedirectTo = Linking.createURL('auth/callback', { queryParams: { returnTo: safeAuthReturnPath(returnTo) } });
      const { error: resendError } = await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email), options: { emailRedirectTo } });
      return !resendError;
    } catch { return false; }
  }, []);
  const signOut = useCallback(async () => {
    if (!supabase) return 'Supabase is not configured yet.';
    const { error: authError } = await supabase.auth.signOut();
    return authError?.message ?? null;
  }, []);
  const retryOwnerAccess = useCallback(async () => {
    if (!supabase) return 'Account services are not configured.';
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) return 'Could not restore your sign-in session. Check your connection and try again.';
      if (!data.session) return 'You are signed out. Sign in again to check store access.';
      await resolveRole(data.session);
      return null;
    } catch {
      return 'Could not verify account permissions. Check your connection and try again.';
    }
  }, [resolveRole]);

  const toggleWishlist = useCallback(async (productId: string) => {
    const scope = customerScope(user?.id ?? null);
    await customerDataLoadPromiseRef.current;
    if (activeCustomerScopeRef.current !== scope) return 'Your account changed. Try again.';
    const previousIds = customerDataRef.current.wishlistIds;
    const isSaved = previousIds.includes(productId);
    const wishlistIds = isSaved ? previousIds.filter((id) => id !== productId) : [productId, ...previousIds];
    updateCustomerData(scope, (current) => ({ ...current, wishlistIds }));
    try {
      await persistCustomerIds(scope, 'wishlist', wishlistIds);
      return null;
    } catch {
      updateCustomerData(scope, (current) => ({ ...current, wishlistIds: previousIds }));
      return 'Your wishlist change could not be saved on this device.';
    }
  }, [persistCustomerIds, updateCustomerData, user?.id]);

  const recordProductView = useCallback(async (productId: string) => {
    const scope = customerScope(user?.id ?? null);
    await customerDataLoadPromiseRef.current;
    if (activeCustomerScopeRef.current !== scope) return 'Your account changed. Try again.';
    const previousIds = customerDataRef.current.recentlyViewedIds;
    const recentlyViewedIds = [productId, ...previousIds.filter((id) => id !== productId)].slice(0, RECENTLY_VIEWED_LIMIT);
    if (previousIds[0] === productId) return null;
    updateCustomerData(scope, (current) => ({ ...current, recentlyViewedIds }));
    try {
      await persistCustomerIds(scope, 'recent', recentlyViewedIds);
      return null;
    } catch {
      return 'Your recently viewed list could not be saved on this device.';
    }
  }, [persistCustomerIds, updateCustomerData, user?.id]);

  const saveAddress = useCallback(async (input: SavedAddressInput, addressId?: string) => {
    const userId = user?.id;
    if (!userId) return 'Sign in to save delivery addresses to your account.';
    const scope = customerScope(userId);
    await customerDataLoadPromiseRef.current;
    if (activeCustomerScopeRef.current !== scope) return 'Your account changed. Try again.';
    const current = customerDataRef.current;
    if (!current.secureAddressStorageAvailable) return 'Secure address storage is unavailable on this device.';
    const existing = addressId ? current.addresses.find((address) => address.id === addressId) : undefined;
    if (addressId && !existing) return 'This saved address could not be found.';
    if (!existing && current.addresses.length >= SAVED_ADDRESS_LIMIT) return `You can save up to ${SAVED_ADDRESS_LIMIT} addresses.`;
    const value: SavedAddress = {
      id: existing?.id ?? createId('address'),
      label: input.label.trim().slice(0, 40) || 'Delivery address',
      fullName: input.fullName.trim().slice(0, 80),
      phone: input.phone.trim().slice(0, 32),
      address: input.address.trim().slice(0, 180),
      area: input.area.trim().slice(0, 80),
      instructions: input.instructions.trim().slice(0, 120),
    };
    if (!value.fullName || !value.phone || !value.address || !value.area) return 'Name, phone, address, and delivery area are required.';
    if (value.phone.replace(/\D/g, '').length < 7) return 'Enter a valid contact phone number.';
    if (JSON.stringify(value).length > 1500) return 'This address is too long to store securely. Shorten the address or instructions.';
    try {
      await SecureStore.setItemAsync(addressRecordKey(userId, value.id), JSON.stringify(value));
      if (!existing) {
        const ids = uniqueIds([value.id, ...current.addresses.map((address) => address.id)]);
        try {
          await SecureStore.setItemAsync(addressIndexKey(userId), JSON.stringify(ids));
        } catch (cause) {
          await SecureStore.deleteItemAsync(addressRecordKey(userId, value.id)).catch(() => undefined);
          throw cause;
        }
      }
      updateCustomerData(scope, (data) => ({ ...data, addresses: [value, ...data.addresses.filter((address) => address.id !== value.id)] }));
      return null;
    } catch {
      return 'The address could not be saved securely on this device.';
    }
  }, [updateCustomerData, user?.id]);

  const deleteAddress = useCallback(async (addressId: string) => {
    const userId = user?.id;
    if (!userId) return 'Sign in to manage saved delivery addresses.';
    const scope = customerScope(userId);
    await customerDataLoadPromiseRef.current;
    if (activeCustomerScopeRef.current !== scope) return 'Your account changed. Try again.';
    const current = customerDataRef.current;
    if (!current.addresses.some((address) => address.id === addressId)) return 'This saved address could not be found.';
    try {
      const ids = current.addresses.filter((address) => address.id !== addressId).map((address) => address.id);
      await SecureStore.setItemAsync(addressIndexKey(userId), JSON.stringify(ids));
      updateCustomerData(scope, (data) => ({ ...data, addresses: data.addresses.filter((address) => address.id !== addressId) }));
      await SecureStore.deleteItemAsync(addressRecordKey(userId, addressId)).catch(() => undefined);
      return null;
    } catch {
      return 'The saved address could not be removed.';
    }
  }, [updateCustomerData, user?.id]);

  const addToCart = useCallback((productId: string, quantity = 1) => {
    let problem: string | null = null;
    commit((current) => {
      const product = current.products.find((item) => item.id === productId);
      if (!product || !availability(product).available || product.stockQuantity < 1) {
        problem = product ? `${product.name} is ${availabilityLabel(product).toLowerCase()}.` : 'This product is currently unavailable.'; return current;
      }
      const old = current.cart.find((item) => item.productId === productId)?.quantity ?? 0;
      if (!Number.isInteger(quantity) || quantity < 1 || old + quantity > product.stockQuantity) { problem = `Only ${product.stockQuantity} available.`; return current; }
      return { ...current, cart: current.cart.some((item) => item.productId === productId)
        ? current.cart.map((item) => item.productId === productId ? { ...item, quantity: item.quantity + quantity } : item)
        : [...current.cart, { productId, quantity }] };
    });
    return problem;
  }, [commit]);
  const setCartQuantity = useCallback((productId: string, quantity: number) => commit((current) => {
    const product = current.products.find((item) => item.id === productId);
    if (quantity <= 0) return { ...current, cart: current.cart.filter((item) => item.productId !== productId) };
    if (!Number.isInteger(quantity) || !product || quantity > product.stockQuantity || (quantity > (current.cart.find((item) => item.productId === productId)?.quantity ?? 0) && !availability(product).available)) return current;
    return { ...current, cart: current.cart.map((item) => item.productId === productId ? { ...item, quantity } : item) };
  }), [commit]);
  const removeCartItem = useCallback((productId: string) => commit((current) => ({ ...current, cart: current.cart.filter((item) => item.productId !== productId) })), [commit]);

  const addProduct = useCallback(async (input: ProductInput) => {
    if (!supabase || !isOwner) return 'Only an authorized owner can add products.';
    const id = `product-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const { error: saveError } = await supabase.rpc('owner_save_product', { p_id: id, p_product: productPayload(input), p_stock_delta: null });
    if (saveError) return saveError.message;
    await refresh(user, isOwner); return null;
  }, [isOwner, refresh, user]);
  const manageCategory = useCallback(async (rpc: 'owner_create_category' | 'owner_rename_category' | 'owner_delete_category', args: Record<string, string>, allowWhenCategoriesUnavailable = false): Promise<CategoryOperationResult> => {
    if (!supabase || !isOwner) return { error: 'Only an authorized owner can manage product categories.' };
    if (!categoryManagementAvailable && !allowWhenCategoriesUnavailable) return { error: categoryManagementError ?? 'Category management is unavailable. Reconnect and try again.' };
    const { data, error: categoryError } = await supabase.rpc(rpc, args);
    if (categoryError) {
      if (['PGRST202', '42883', '42P01', 'PGRST205'].includes(categoryError.code ?? '')) {
        const message = 'Category management is unavailable. Apply the new category migration in Supabase, then reconnect.';
        setCategoryManagementAvailable(false);
        setCategoryManagementError(message);
        return { error: message };
      }
      return { error: categoryError.message };
    }
    await refresh(user, isOwner);
    return { data };
  }, [categoryManagementAvailable, categoryManagementError, isOwner, refresh, user]);
  const createCategory = useCallback(async (name: string): Promise<CreateCategoryResult> => {
    const result = await manageCategory('owner_create_category', { p_name: name }, true);
    if ('error' in result) return result;
    const rowValue = Array.isArray(result.data) ? result.data[0] : result.data;
    if (!rowValue || typeof rowValue !== 'object') {
      return { error: 'The category was created, but its details could not be loaded. Refresh the shop and try again.' };
    }
    const row = rowValue as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.name !== 'string') {
      return { error: 'The category was created, but its details could not be loaded. Refresh the shop and try again.' };
    }
    const category = { id: row.id, name: row.name, blurb: '' };
    setCategories((current) => [...current.filter((item) => item.id !== category.id), category]
      .sort((left, right) => left.name.localeCompare(right.name)));
    return { category };
  }, [manageCategory]);
  const renameCategory = useCallback(async (id: string, name: string) => {
    const result = await manageCategory('owner_rename_category', { p_category_id: id, p_name: name });
    return 'error' in result ? result.error : null;
  }, [manageCategory]);
  const deleteCategory = useCallback(async (id: string) => {
    const result = await manageCategory('owner_delete_category', { p_category_id: id });
    return 'error' in result ? result.error : null;
  }, [manageCategory]);
  const updateProduct = useCallback(async (id: string, patch: Partial<ProductInput>) => {
    if (!supabase || !isOwner) return 'Only an authorized owner can update products.';
    const previous = stateRef.current.products.find((product) => product.id === id);
    if (!previous) return 'This product could not be found.';
    const merged: ProductInput = { name: previous.name, description: previous.description, categoryId: previous.categoryId, sellingPrice: previous.sellingPrice, costPrice: previous.costPrice, stockQuantity: previous.stockQuantity, imageUrl: previous.imageUrl, expiryDate: previous.expiryDate, isActive: previous.isActive, ...patch };
    const { error: saveError } = await supabase.rpc('owner_save_product', { p_id: id, p_product: productPayload(merged), p_stock_delta: merged.stockQuantity - previous.stockQuantity });
    if (saveError) return saveError.message;
    await refresh(user, isOwner); return null;
  }, [isOwner, refresh, user]);
  const adjustInventory = useCallback(async (id: string, delta: number) => {
    if (!supabase || !isOwner) return 'Only an authorized owner can update inventory.';
    const { error: inventoryError } = await supabase.rpc('owner_adjust_inventory', { p_product_id: id, p_delta: delta });
    if (inventoryError) return inventoryError.message;
    await refresh(user, isOwner); return null;
  }, [isOwner, refresh, user]);
  const uploadProductImage = useCallback(async (base64: string, mimeType: string) => {
    if (!supabase || !isOwner) return { error: 'Only an authorized owner can upload product images.' };
    const extensionByMime: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    const extension = extensionByMime[mimeType];
    if (!extension) return { error: 'Choose a JPEG, PNG, or WebP image.' };
    if (base64.length > Math.ceil(5 * 1024 * 1024 * 4 / 3) + 4) return { error: 'Choose an image smaller than 5 MB.' };
    const bytes = decodeBase64(base64);
    if (!bytes.length || bytes.byteLength > 5 * 1024 * 1024) return { error: 'Choose an image smaller than 5 MB.' };
    const path = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${extension}`;
    const payload = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const { error: uploadError } = await supabase.storage.from('product-images').upload(path, payload, { contentType: mimeType, cacheControl: '31536000', upsert: false });
    if (uploadError) return { error: uploadError.message };
    const { data } = supabase.storage.from('product-images').getPublicUrl(path);
    return { url: data.publicUrl };
  }, [isOwner]);

  const placeOrder = useCallback(async (input: CheckoutInput, checkoutToken: string): Promise<PlaceOrderResult> => {
    if (!supabaseConfigured || !supabase) return { error: 'Online checkout is unavailable until Supabase is configured.' };
    if (!sharedCatalogReady || stateRef.current.cart.some((item) => !sharedProductIdsRef.current.has(item.productId))) return { error: 'Online ordering requires the shared catalog and backend to be ready. Local or offline fallback products cannot be ordered online.' };
    if (!user) return { error: 'Sign in to place your order.' };
    if (!ready) return { error: 'The shop is still loading. Please try again.' };
    const required = [input.fullName, input.phone, input.address, input.area];
    if (required.some((value) => !value.trim()) || !input.paymentMethod || !['cash_on_delivery', 'mobile_money'].includes(input.paymentMethod)) return { error: 'Complete your contact, delivery, and payment details before placing the order.' };
    if (input.phone.replace(/\D/g, '').length < 7) return { error: 'Enter a valid contact phone number.' };
    const details = cartDetails(stateRef.current.products, stateRef.current.cart);
    if (!details.ready) return { error: 'Your cart has changed. Review item availability and quantities, then try again.' };
    const { data: id, error: orderError } = await supabase.rpc('place_order', {
      p_checkout_token: checkoutToken,
      p_customer_name: input.fullName.trim(), p_phone: input.phone.trim(), p_address: input.address.trim(),
      p_area: input.area.trim(), p_instructions: input.instructions.trim(), p_payment_method: input.paymentMethod,
      p_items: stateRef.current.cart.map(({ productId, quantity }) => ({ product_id: productId, quantity })),
    });
    if (orderError || !id) return { error: orderError?.message ?? 'The order could not be placed.' };
    await refresh(user, isOwner);
    const order = stateRef.current.orders.find((entry) => entry.id === id);
    if (!order) return { error: 'Your order was created, but could not be reloaded. Refresh your orders before retrying.' };
    commit((current) => ({ ...current, cart: [] }));
    return { order, duplicate: false };
  }, [commit, isOwner, ready, refresh, sharedCatalogReady, user]);

  const updateOrderStatus = useCallback(async (orderId: string, status: OrderStatus) => {
    if (!supabase || !isOwner) return 'Only an authorized owner can change order status.';
    const current = stateRef.current.orders.find((order) => order.id === orderId);
    if (!current) return 'This order could not be found.';
    if (!canTransitionOrder(current.status, status)) return `An order cannot move from ${current.status.replaceAll('_', ' ')} to ${status.replaceAll('_', ' ')}.`;
    const { error: changeError } = await supabase.rpc('owner_transition_order', { p_order_id: orderId, p_status: status });
    if (changeError) return changeError.message;
    await refresh(user, isOwner); return null;
  }, [isOwner, refresh, user]);
  const recordPayment = useCallback(async (orderId: string) => {
    if (!supabase || !isOwner) return 'Only an authorized owner can confirm payment.';
    const { error: paymentError } = await supabase.rpc('owner_record_payment', { p_order_id: orderId });
    if (paymentError) return paymentError.message;
    await refresh(user, isOwner); return null;
  }, [isOwner, refresh, user]);

  const currentScope = customerScope(user?.id ?? null);
  const currentCustomerData = customerData.scope === currentScope ? customerData : emptyCustomerData(currentScope);
  const value = useMemo(() => ({
    state, ready, authReady, error, catalogMessage, categories, categoryManagementAvailable, categoryManagementError, sharedCatalogReady, ownerAccess, user, isOwner, configured: supabaseConfigured,
    customerDataReady: currentCustomerData.ready, wishlistIds: currentCustomerData.wishlistIds, recentlyViewedIds: currentCustomerData.recentlyViewedIds,
    addresses: currentCustomerData.addresses, secureAddressStorageAvailable: currentCustomerData.secureAddressStorageAvailable, customerDataError: currentCustomerData.error,
    toggleWishlist, recordProductView, saveAddress, deleteAddress,
    signIn, signUp, resendConfirmation, signOut, retryOwnerAccess, addToCart, setCartQuantity, removeCartItem, addProduct, createCategory, renameCategory, deleteCategory, updateProduct, adjustInventory, uploadProductImage, placeOrder, updateOrderStatus, recordPayment,
  }), [state, ready, authReady, error, catalogMessage, categories, categoryManagementAvailable, categoryManagementError, sharedCatalogReady, ownerAccess, user, isOwner, currentCustomerData, toggleWishlist, recordProductView, saveAddress, deleteAddress, signIn, signUp, resendConfirmation, signOut, retryOwnerAccess, addToCart, setCartQuantity, removeCartItem, addProduct, createCategory, renameCategory, deleteCategory, updateProduct, adjustInventory, uploadProductImage, placeOrder, updateOrderStatus, recordPayment]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useShop() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useShop must be used inside StoreProvider');
  return value;
}
