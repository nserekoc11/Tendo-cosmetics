import React, { useState } from 'react';
import { Alert, Image, Modal, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShop } from '../data/store';
import { formatUgx, parseWholeNumber } from '../domain/format';
import type { CategoryId, Order, OrderStatus, Product, ProductInput } from '../types/commerce';
import { allowedOrderTransitions, orderStatusLabel, paymentStatusLabel } from '../domain/orders';
import { OrderDetails } from '../components/order-details';
import { colors, radii, spacing } from '../theme/tokens';
import { PillButton, SafeAreaScrollView, ShopIcon, pageStyles } from '../components/ui';

type Draft = { name: string; description: string; price: string; cost: string; stock: string; categoryId: CategoryId; imageUrl: string; active: boolean };
const emptyDraft: Draft = { name: '', description: '', price: '', cost: '', stock: '1', categoryId: 'skincare', imageUrl: '', active: true };

export default function OwnerScreen() {
  const { state, ready, authReady, error, user, isOwner, ownerAccess, retryOwnerAccess, categories, categoryManagementAvailable, categoryManagementError, createCategory, renameCategory, deleteCategory, addProduct, updateProduct, adjustInventory, uploadProductImage, updateOrderStatus, recordPayment } = useShop();
  const [editing, setEditing] = useState<Product | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [open, setOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<{ uri: string; base64: string; mimeType: string } | null>(null);
  const [imageMessage, setImageMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [orderFilter, setOrderFilter] = useState<OrderStatus | 'all'>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [categoryNameInput, setCategoryNameInput] = useState('');
  const [categoryEditId, setCategoryEditId] = useState<string | null>(null);
  const [categoryEditName, setCategoryEditName] = useState('');
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [productsExpanded, setProductsExpanded] = useState(true);
  const [ordersExpanded, setOrdersExpanded] = useState(false);
  const [productCategoryOpen, setProductCategoryOpen] = useState(false);
  const [productCategoryName, setProductCategoryName] = useState('');
  const [productCategoryError, setProductCategoryError] = useState<string | null>(null);
  const [creatingProductCategory, setCreatingProductCategory] = useState(false);
  const [retryingAccess, setRetryingAccess] = useState(false);
  const [accessMessage, setAccessMessage] = useState<string | null>(null);
  const retryAccess = async () => {
    setRetryingAccess(true); setAccessMessage(null);
    const result = await retryOwnerAccess();
    setRetryingAccess(false);
    if (result) setAccessMessage(result);
  };
  if (!authReady || ownerAccess === 'loading') return <SafeAreaView edges={['top']} style={pageStyles.page}><View style={pageStyles.content}><Text style={pageStyles.eyebrow}>STORE MANAGEMENT</Text><Text style={pageStyles.title}>Checking account access</Text><Text style={[pageStyles.body, { marginTop: 8 }]}>Restoring your saved session and verifying store permissions.</Text></View></SafeAreaView>;
  if (!user) return <SafeAreaView edges={['top']} style={pageStyles.page}><View style={pageStyles.content}><Text style={pageStyles.eyebrow}>STORE MANAGEMENT</Text><Text style={pageStyles.title}>Owner sign in required</Text><Text style={[pageStyles.body, { marginTop: 8 }]}>Sign in with an owner account to manage shared products, inventory, orders, and payment confirmations.</Text><Text onPress={() => router.push({ pathname: '/auth', params: { returnTo: '/owner' } })} style={{ color: colors.blushDark, fontWeight: '700', marginTop: 16 }}>Sign in to your account</Text></View></SafeAreaView>;
  if (ownerAccess === 'unavailable') return <SafeAreaView edges={['top']} style={pageStyles.page}><View style={pageStyles.content}><Text style={pageStyles.eyebrow}>STORE MANAGEMENT</Text><Text style={pageStyles.title}>Could not verify owner access</Text><Text style={[pageStyles.body, { marginTop: 8 }]}>Your account is signed in, but Supabase could not verify its role. Check your connection and retry; no owner access is granted until the database confirms it.</Text>{accessMessage ? <Text style={{ color: colors.danger, marginTop: 10 }}>{accessMessage}</Text> : null}<Pressable accessibilityRole="button" disabled={retryingAccess} onPress={() => void retryAccess()} style={{ alignSelf: 'flex-start', backgroundColor: colors.blushSoft, borderRadius: radii.pill, paddingHorizontal: 14, paddingVertical: 10, marginTop: 16 }}><Text style={styles.categoryAction}>{retryingAccess ? 'Checking access…' : 'Retry access check'}</Text></Pressable></View></SafeAreaView>;
  if (!isOwner) return <SafeAreaView edges={['top']} style={pageStyles.page}><View style={pageStyles.content}><Text style={pageStyles.eyebrow}>STORE MANAGEMENT</Text><Text style={pageStyles.title}>{ownerAccess === 'not-configured' ? 'Owner access not configured' : 'Could not verify owner access'}</Text><Text style={[pageStyles.body, { marginTop: 8 }]}>{ownerAccess === 'not-configured' ? 'This signed-in account has not been promoted to owner. Ask an administrator to grant owner access in Supabase.' : 'Supabase could not verify store permissions. Check the migration and backend connection.'}</Text></View></SafeAreaView>;

  const startNew = () => { setEditing(null); setDraft(emptyDraft); setSelectedImage(null); setImageMessage(null); setProductCategoryOpen(false); setProductCategoryName(''); setProductCategoryError(null); setOpen(true); };
  const startEdit = (product: Product) => {
    setEditing(product);
    setDraft({ name: product.name, description: product.description, price: String(product.sellingPrice), cost: String(product.costPrice), stock: String(product.stockQuantity), categoryId: product.categoryId, imageUrl: product.imageUrl, active: product.isActive });
    setSelectedImage(null);
    setImageMessage(null);
    setProductCategoryOpen(false);
    setProductCategoryName('');
    setProductCategoryError(null);
    setOpen(true);
  };
  const setImageFromAsset = (asset: ImagePicker.ImagePickerAsset) => {
    if ((asset.fileSize ?? 0) > 5 * 1024 * 1024) {
      setImageMessage('Choose a product image smaller than 5 MB.');
      return;
    }
    if (!asset.base64) {
      setImageMessage('Could not read the image. Choose or take another photo and try again.');
      return;
    }
    setSelectedImage({ uri: asset.uri, base64: asset.base64, mimeType: asset.mimeType ?? 'image/jpeg' });
    setImageMessage(null);
  };
  const chooseImage = async () => {
    setImageMessage(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8, base64: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset) setImageFromAsset(asset);
    } catch (error) { setImageMessage(`Could not open photos: ${error instanceof Error ? error.message : 'Try again.'}`); }
  };
  const takePhoto = async () => {
    setImageMessage(null);
    if (Platform.OS === 'web') {
      setImageMessage('Camera capture is unavailable on web. Use Choose and upload product photo instead.');
      return;
    }
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setImageMessage(permission.canAskAgain
          ? 'Camera permission is needed to take a product photo.'
          : 'Camera access is disabled. Enable it in your device settings to take a photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8, base64: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset) setImageFromAsset(asset);
      else setImageMessage('No photo was returned. Try taking the photo again.');
    } catch (error) {
      setImageMessage(`Could not open the camera: ${error instanceof Error ? error.message : 'Try again.'}`);
    }
  };
  const save = async () => {
    const price = parseWholeNumber(draft.price);
    const cost = parseWholeNumber(draft.cost || '0');
    const stock = parseWholeNumber(draft.stock);
    if (!draft.name.trim() || price === null || price < 1 || cost === null || stock === null) {
      Alert.alert('Check product details', 'Enter a product name, a valid price, cost, and whole number stock quantity.');
      return;
    }
    setSaving(true);
    try {
      let imageUrl = draft.imageUrl.trim();
      if (selectedImage) {
        const upload = await uploadProductImage(selectedImage.base64, selectedImage.mimeType);
        if ('error' in upload) { Alert.alert('Image not uploaded', upload.error); return; }
        imageUrl = upload.url;
      }
      const input: ProductInput = { name: draft.name.trim(), description: draft.description.trim(), categoryId: draft.categoryId, sellingPrice: price, costPrice: cost, stockQuantity: stock, imageUrl: imageUrl || 'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80', expiryDate: editing?.expiryDate ?? null, isActive: draft.active };
      const error = editing ? await updateProduct(editing.id, input) : await addProduct(input);
      if (error) { Alert.alert('Product not saved', error); return; }
      setOpen(false);
      setSelectedImage(null);
    } catch (error) { Alert.alert('Product not saved', error instanceof Error ? error.message : 'Try again.'); }
    finally { setSaving(false); }
  };
  const changeProduct = async (id: string, patch: Partial<ProductInput>) => {
    const error = await updateProduct(id, patch);
    if (error) Alert.alert('Product not updated', error);
  };
  const changeStock = async (id: string, delta: number) => {
    const error = await adjustInventory(id, delta);
    if (error) Alert.alert('Inventory not updated', error);
  };
  const submitCategory = async () => {
    const name = categoryNameInput.trim();
    if (name.length < 2 || name.length > 40) { setCategoryError('Enter a category name between 2 and 40 characters.'); return; }
    if (categories.some((category) => category.name.trim().toLowerCase() === name.toLowerCase())) { setCategoryError('A category with this name already exists.'); return; }
    setCategoryBusy(true); setCategoryError(null);
    try {
      const result = await createCategory(name);
      if ('error' in result) { setCategoryError(result.error); return; }
      setCategoryNameInput('');
    } catch (error) {
      setCategoryError(error instanceof Error ? error.message : 'Could not create the category. Try again.');
    } finally {
      setCategoryBusy(false);
    }
  };
  const submitProductCategory = async () => {
    const name = productCategoryName.trim();
    if (name.length < 2 || name.length > 40) {
      setProductCategoryError('Enter a category name between 2 and 40 characters.');
      return;
    }
    if (categories.some((category) => category.name.trim().toLowerCase() === name.toLowerCase())) {
      setProductCategoryError('A category with this name already exists.');
      return;
    }
    setCreatingProductCategory(true);
    setProductCategoryError(null);
    try {
      const result = await createCategory(name);
      if ('error' in result) {
        setProductCategoryError(result.error);
        return;
      }
      setDraft((current) => ({ ...current, categoryId: result.category.id }));
      setProductCategoryName('');
      setProductCategoryOpen(false);
    } catch (error) {
      setProductCategoryError(error instanceof Error ? error.message : 'Could not create the category. Try again.');
    } finally {
      setCreatingProductCategory(false);
    }
  };
  const submitRename = async () => {
    if (!categoryEditId) return;
    const name = categoryEditName.trim();
    if (name.length < 2 || name.length > 40) { setCategoryError('Enter a category name between 2 and 40 characters.'); return; }
    setCategoryBusy(true); setCategoryError(null);
    const error = await renameCategory(categoryEditId, name);
    setCategoryBusy(false);
    if (error) { setCategoryError(error); return; }
    setCategoryEditId(null); setCategoryEditName('');
  };
  const confirmDeleteCategory = (id: string, name: string) => Alert.alert('Delete category?', `Delete “${name}”? Categories with assigned products must be reassigned before they can be deleted.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { setCategoryBusy(true); setCategoryError(null); void deleteCategory(id).then((result) => { setCategoryBusy(false); if (result) setCategoryError(result); }); } },
  ]);

  const lowStock = state.products.filter((product) => !product.isArchived && product.stockQuantity <= 5).length;
  return <SafeAreaScrollView contentContainerStyle={pageStyles.content}>
    <Text style={pageStyles.eyebrow}>AUTHORIZED OWNER VIEW</Text><Text style={pageStyles.title}>Your shop, at a glance</Text>
    {!ready ? <Text style={pageStyles.body}>Loading shared shop data…</Text> : error ? <Text style={{ color: colors.danger, marginTop: 8 }}>{error}</Text> : null}
    <View style={styles.stats}><Stat label="Products" value={String(state.products.filter((p) => !p.isArchived).length)} /><Stat label="Low stock" value={String(lowStock)} /><Stat label="Orders" value={String(state.orders.length)} /></View>
    <View style={styles.callout}><Text style={styles.calloutTitle}>Shared shop data</Text><Text style={pageStyles.body}>Product and inventory updates are saved to Supabase and appear for customers on other devices. Sample products are marked below.</Text></View>
    <View style={styles.categoryManager}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${categoriesExpanded ? 'Collapse' : 'Expand'} Manage Categories`} accessibilityState={{ expanded: categoriesExpanded }} onPress={() => setCategoriesExpanded((expanded) => !expanded)} style={styles.collapsibleHeading}>
        <Text style={styles.sectionTitle}>Manage Categories</Text><ShopIcon name={categoriesExpanded ? 'chevron-up' : 'chevron-down'} color={colors.blushDark} size={16} />
      </Pressable>
      <View style={!categoriesExpanded && styles.collapsedContent}>
        {categoryManagementAvailable
          ? <Text style={styles.categoryHint}>Categories are shared with customers and available in the product editor.</Text>
          : <Text style={styles.categoryHint}>{categoryManagementError ?? 'Category list is not available. Category operations will be checked by Supabase.'}</Text>}
        <View style={styles.categoryCreate}><TextInput value={categoryNameInput} onChangeText={setCategoryNameInput} placeholder="New category name" placeholderTextColor={colors.muted} maxLength={40} style={[pageStyles.field, styles.categoryInput]} /><Pressable disabled={categoryBusy} onPress={() => void submitCategory()} style={[styles.addButton, categoryBusy && styles.disabled]}><Text style={styles.addText}>Add</Text></Pressable></View>
        {categories.map((category) => <View key={category.id} style={styles.categoryRow}>
          {categoryManagementAvailable && categoryEditId === category.id
            ? <><TextInput value={categoryEditName} onChangeText={setCategoryEditName} maxLength={40} style={[pageStyles.field, styles.categoryInput, { flex: 1 }]} /><Pressable disabled={categoryBusy} onPress={() => void submitRename()}><Text style={styles.categoryAction}>Save</Text></Pressable><Pressable disabled={categoryBusy} onPress={() => setCategoryEditId(null)}><Text style={styles.categoryAction}>Cancel</Text></Pressable></>
            : <><Text style={styles.categoryName}>{category.name}</Text>{categoryManagementAvailable ? <><Pressable disabled={categoryBusy} onPress={() => { setCategoryEditId(category.id); setCategoryEditName(category.name); setCategoryError(null); }}><Text style={styles.categoryAction}>Rename</Text></Pressable><Pressable disabled={categoryBusy} onPress={() => confirmDeleteCategory(category.id, category.name)}><Text style={styles.categoryDelete}>Delete</Text></Pressable></> : null}</>}
        </View>)}
        {categoryError ? <Text accessibilityRole="alert" style={styles.categoryError}>{categoryError}</Text> : null}
      </View>
    </View>
    <View style={styles.section}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${productsExpanded ? 'Collapse' : 'Expand'} Products & Inventory`} accessibilityState={{ expanded: productsExpanded }} onPress={() => setProductsExpanded((expanded) => !expanded)} style={styles.sectionToggle}>
        <Text style={styles.sectionTitle}>Products & inventory</Text><ShopIcon name={productsExpanded ? 'chevron-up' : 'chevron-down'} color={colors.blushDark} size={16} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Add Product" onPress={startNew} style={styles.addButton}><Text style={styles.addText}>Add Product</Text></Pressable>
    </View>
    <View style={!productsExpanded && styles.collapsedContent}>
      {state.products.map((product) => <View key={product.id} style={styles.productRow}><View style={styles.productHead}><View style={{ flex: 1 }}><Text style={styles.productName}>{product.name}{product.isSample ? '  · Sample' : ''}</Text><Text style={styles.productMeta}>{formatUgx(product.sellingPrice)} · Cost {formatUgx(product.costPrice)}</Text></View><Pressable onPress={() => startEdit(product)} style={styles.edit}><Text style={styles.editText}>Edit</Text></Pressable></View><View style={styles.inventory}><Text style={[styles.stock, product.stockQuantity <= 5 && { color: colors.warning }]}>{product.stockQuantity === 0 ? 'Sold out' : `${product.stockQuantity} in stock`}</Text><View style={styles.stockButtons}><Pressable onPress={() => void changeStock(product.id, -1)} style={styles.stockButton}><Text>−</Text></Pressable><Pressable onPress={() => void changeStock(product.id, 1)} style={styles.stockButton}><Text>＋</Text></Pressable></View><Text onPress={() => void changeProduct(product.id, { isActive: !product.isActive })} style={styles.toggle}>{product.isActive ? 'Active' : 'Inactive'}</Text></View></View>)}
    </View>
    <View style={orderStyles.section}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${ordersExpanded ? 'Collapse' : 'Expand'} Orders`} accessibilityState={{ expanded: ordersExpanded }} onPress={() => setOrdersExpanded((expanded) => !expanded)} style={styles.collapsibleHeading}>
        <Text style={styles.sectionTitle}>Orders</Text><ShopIcon name={ordersExpanded ? 'chevron-up' : 'chevron-down'} color={colors.blushDark} size={16} />
      </Pressable>
      <View style={!ordersExpanded && styles.collapsedContent}>
        <Text style={orderStyles.hint}>Review deliveries, move orders through each step, and confirm received payments.</Text>
        <View style={orderStyles.filters}>
          {(['all', 'pending', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'] as const).map((filter) => <Pressable key={filter} onPress={() => setOrderFilter(filter)} style={[orderStyles.filter, orderFilter === filter && orderStyles.filterActive]}><Text style={[orderStyles.filterText, orderFilter === filter && orderStyles.filterTextActive]}>{filter === 'all' ? 'All' : orderStatusLabel(filter)}</Text></Pressable>)}
        </View>
        {state.orders.filter((order) => orderFilter === 'all' || order.status === orderFilter).length === 0
          ? <Text style={orderStyles.hint}>No {orderFilter === 'all' ? '' : `${orderStatusLabel(orderFilter).toLowerCase()} `}orders yet.</Text>
          : state.orders.filter((order) => orderFilter === 'all' || order.status === orderFilter).map((order) => <Pressable key={order.id} onPress={() => setSelectedOrderId(order.id)} style={orderStyles.card}>
            <View style={orderStyles.orderTop}><Text style={orderStyles.orderId}>{order.id}</Text><Text style={orderStyles.orderStatus}>{orderStatusLabel(order.status)}</Text></View>
            <Text style={orderStyles.customer}>{order.customerName} · {order.phone}</Text>
            <Text style={orderStyles.delivery}>{order.area} · {order.address}</Text>
            <View style={orderStyles.orderBottom}><Text style={orderStyles.payment}>{paymentStatusLabel(order.paymentStatus)}</Text><Text style={orderStyles.total}>{formatUgx(order.total)}</Text></View>
          </Pressable>)}
      </View>
    </View>
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
      <SafeAreaScrollView edges={['top']} style={styles.modal} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
        <View style={styles.modalHeading}><Text style={pageStyles.title}>{editing ? 'Edit product' : 'Add a product'}</Text><Text onPress={() => setOpen(false)} style={styles.close}>Close</Text></View>
        <Field label="Product name" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} />
        <Field label="Description" value={draft.description} onChangeText={(description) => setDraft({ ...draft, description })} multiline />
        <View style={styles.categoryFormHeading}><Text style={pageStyles.label}>Category</Text><Pressable accessibilityRole="button" onPress={() => { setProductCategoryOpen((current) => !current); setProductCategoryError(null); }}><Text style={styles.categoryAction}>{productCategoryOpen ? 'Cancel new category' : 'Create new category'}</Text></Pressable></View>
        <View style={styles.categoryWrap}>{categories.map((category) => <Pressable key={category.id} accessibilityRole="button" accessibilityState={{ selected: draft.categoryId === category.id }} onPress={() => setDraft({ ...draft, categoryId: category.id })} style={[styles.categoryChip, draft.categoryId === category.id && styles.categorySelected]}><Text style={[styles.categoryChipText, draft.categoryId === category.id && styles.categoryChipTextSelected]}>{category.name}</Text></Pressable>)}</View>
        {productCategoryOpen ? <View style={styles.inlineCategoryForm}>
          <TextInput value={productCategoryName} onChangeText={setProductCategoryName} placeholder="New category name" placeholderTextColor={colors.muted} maxLength={40} style={[pageStyles.field, styles.inlineCategoryInput]} accessibilityLabel="New category name" />
          <Pressable accessibilityRole="button" disabled={creatingProductCategory} onPress={() => void submitProductCategory()} style={[styles.addButton, creatingProductCategory && styles.disabled]}><Text style={styles.addText}>{creatingProductCategory ? 'Creating…' : 'Create category'}</Text></Pressable>
          {productCategoryError ? <Text accessibilityRole="alert" style={styles.categoryError}>{productCategoryError}</Text> : null}
        </View> : null}
        <Field label="Selling price (UGX)" value={draft.price} onChangeText={(price) => setDraft({ ...draft, price })} keyboardType="number-pad" />
        <Field label="Cost price (UGX)" value={draft.cost} onChangeText={(cost) => setDraft({ ...draft, cost })} keyboardType="number-pad" />
        <Field label="Stock quantity" value={draft.stock} onChangeText={(stock) => setDraft({ ...draft, stock })} keyboardType="number-pad" />
        <Field label="Image URL (optional)" value={draft.imageUrl} onChangeText={(imageUrl) => setDraft({ ...draft, imageUrl })} autoCapitalize="none" />
        <View style={styles.imageActions}>
          <Pressable accessibilityRole="button" onPress={() => void chooseImage()} style={styles.uploadButton}><Text style={styles.uploadText}>{selectedImage ? 'Choose a different product photo' : 'Choose and upload product photo'}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => void takePhoto()} style={styles.cameraButton}><Text style={styles.uploadText}>Take Photo</Text></Pressable>
        </View>
        {imageMessage ? <Text accessibilityRole="alert" style={styles.categoryError}>{imageMessage}</Text> : null}
        {selectedImage || draft.imageUrl ? <Image source={{ uri: selectedImage?.uri ?? draft.imageUrl }} style={styles.imagePreview} /> : null}
        <View style={styles.activeRow}><Text style={pageStyles.label}>Available in customer shop</Text><Switch value={draft.active} onValueChange={(active) => setDraft({ ...draft, active })} trackColor={{ true: colors.blush }} /></View>
        <PillButton title={saving ? 'Saving product…' : editing ? 'Save changes' : 'Add product'} disabled={saving} onPress={save} />
      </SafeAreaScrollView>
    </Modal>
    <OwnerOrderModal
      order={state.orders.find((item) => item.id === selectedOrderId) ?? null}
      onClose={() => setSelectedOrderId(null)}
      onStatus={async (orderId, status) => {
          const error = await updateOrderStatus(orderId, status);
        if (error) Alert.alert('Status not changed', error);
        else if (status === 'cancelled') setSelectedOrderId(null);
      }}
      onPayment={async (orderId) => {
          const error = await recordPayment(orderId);
        if (error) Alert.alert('Payment not recorded', error);
      }}
    />
  </SafeAreaScrollView>;
}

function OwnerOrderModal({ order, onClose, onStatus, onPayment }: { order: Order | null; onClose: () => void; onStatus: (orderId: string, status: OrderStatus) => void; onPayment: (orderId: string) => void }) {
  const changeStatus = (status: OrderStatus) => {
    if (!order) return;
    if (status === 'cancelled') {
      Alert.alert('Cancel this order?', 'Its reserved stock will be restored to inventory.', [
        { text: 'Keep order', style: 'cancel' },
        { text: 'Cancel order', style: 'destructive', onPress: () => onStatus(order.id, status) },
      ]);
      return;
    }
    onStatus(order.id, status);
  };
  const confirmPayment = () => {
    if (!order) return;
    Alert.alert('Record payment received?', 'Only confirm this after the money has actually reached the store.', [
      { text: 'Go back', style: 'cancel' },
      { text: 'Yes, received', onPress: () => onPayment(order.id) },
    ]);
  };
  return <Modal visible={Boolean(order)} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    {order ? <SafeAreaScrollView edges={['top']} style={orderStyles.modal} contentContainerStyle={orderStyles.modalContent}>
      <View style={orderStyles.modalHeader}><Text style={orderStyles.modalTitle}>Order details</Text><Text onPress={onClose} style={orderStyles.close}>Close</Text></View>
      <OrderDetails order={order} />
      <Text style={orderStyles.actionTitle}>Update status</Text>
      <View style={orderStyles.actions}>{allowedOrderTransitions(order.status).map((status) => <Pressable key={status} onPress={() => changeStatus(status)} style={[orderStyles.action, status === 'cancelled' && orderStyles.cancelAction]}><Text style={[orderStyles.actionText, status === 'cancelled' && orderStyles.cancelText]}>{status === 'cancelled' ? 'Cancel order' : `Mark ${orderStatusLabel(status).toLowerCase()}`}</Text></Pressable>)}</View>
      {order.paymentStatus === 'paid' ? <Text style={orderStyles.paid}>Payment received</Text> : order.status === 'cancelled' ? null : <Pressable onPress={confirmPayment} style={orderStyles.paymentButton}><Text style={orderStyles.paymentButtonText}>Record payment received</Text></Pressable>}
      <Text style={orderStyles.deliveryNote}>Delivery handled by the store owner. The order data keeps the delivery handler separate for future courier integration.</Text>
    </SafeAreaScrollView> : null}
  </Modal>;
}

function Stat({ label, value }: { label: string; value: string }) { return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>; }
function Field(props: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; keyboardType?: 'default' | 'number-pad'; autoCapitalize?: 'none' | 'sentences' }) {
  return <><Text style={pageStyles.label}>{props.label}</Text><TextInput value={props.value} onChangeText={props.onChangeText} multiline={props.multiline} keyboardType={props.keyboardType} autoCapitalize={props.autoCapitalize} style={[pageStyles.field, props.multiline && { minHeight: 90, textAlignVertical: 'top' }]} /></>;
}

const styles = StyleSheet.create({ stats: { flexDirection: 'row', gap: 9, marginTop: spacing.lg }, stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radii.md, padding: 14 }, statValue: { color: colors.ink, fontSize: 23, fontWeight: '700' }, statLabel: { color: colors.muted, fontSize: 11, marginTop: 3 }, callout: { backgroundColor: colors.blushSoft, borderRadius: radii.md, padding: 15, marginTop: 16 }, calloutTitle: { color: colors.blushDark, fontSize: 13, fontWeight: '700', marginBottom: 5 }, categoryManager: { backgroundColor: colors.surface, borderRadius: radii.md, padding: 15, marginTop: 18 }, categoryHint: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7 }, categoryCreate: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 12 }, categoryInput: { flex: 1, marginTop: 0, minHeight: 42 }, categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 10 }, categoryName: { color: colors.ink, fontSize: 13, fontWeight: '600', flex: 1 }, categoryAction: { color: colors.blushDark, fontSize: 11, fontWeight: '700', padding: 5 }, categoryDelete: { color: colors.danger, fontSize: 11, fontWeight: '700', padding: 5 }, categoryError: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 10 }, disabled: { opacity: 0.5 }, section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 10 }, collapsibleHeading: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sectionToggle: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 12 }, sectionIndicator: { color: colors.blushDark, fontSize: 20, fontWeight: '700', paddingHorizontal: 8 }, collapsedContent: { display: 'none' }, sectionTitle: { color: colors.ink, fontWeight: '700', fontSize: 17 }, addButton: { backgroundColor: colors.blush, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 9 }, addText: { color: colors.white, fontWeight: '700', fontSize: 12 }, productRow: { backgroundColor: colors.surface, padding: 14, borderRadius: radii.md, marginBottom: 9 }, productHead: { flexDirection: 'row', alignItems: 'center', gap: 10 }, productName: { color: colors.ink, fontWeight: '700', fontSize: 13 }, productMeta: { color: colors.muted, fontSize: 11, marginTop: 5 }, edit: { backgroundColor: colors.blushSoft, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 8 }, editText: { color: colors.blushDark, fontSize: 12, fontWeight: '700' }, inventory: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }, stock: { flex: 1, color: colors.success, fontWeight: '600', fontSize: 12 }, stockButtons: { flexDirection: 'row', gap: 6 }, stockButton: { width: 32, height: 30, borderRadius: 15, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }, toggle: { color: colors.blushDark, fontWeight: '600', fontSize: 11, paddingLeft: 4 }, uploadButton: { flex: 1, alignItems: 'center', marginTop: 0, borderRadius: radii.pill, backgroundColor: colors.blushSoft, paddingHorizontal: 10, paddingVertical: 9 }, cameraButton: { flex: 1, alignItems: 'center', marginTop: 0, borderRadius: radii.pill, backgroundColor: colors.blushSoft, paddingHorizontal: 10, paddingVertical: 9 }, uploadText: { color: colors.blushDark, fontSize: 11, fontWeight: '700', textAlign: 'center' }, imageActions: { flexDirection: 'row', gap: 8, marginTop: 9 }, imagePreview: { width: 130, height: 130, borderRadius: radii.md, backgroundColor: colors.blushSoft, marginTop: 10 }, modal: { flex: 1, backgroundColor: colors.background }, modalContent: { padding: 20, paddingBottom: 44 }, modalHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }, close: { color: colors.blushDark, fontWeight: '700', padding: 8 }, categoryWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 9 }, categoryFormHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }, inlineCategoryForm: { marginTop: 10, gap: 8 }, inlineCategoryInput: { flex: 1, marginTop: 0 }, categoryChip: { backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radii.pill }, categoryChipText: { color: colors.muted, fontSize: 11 }, categorySelected: { backgroundColor: colors.blushSoft }, categoryChipTextSelected: { color: colors.blushDark, fontWeight: '700' }, activeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 15 } });

const orderStyles = StyleSheet.create({
  section: { marginTop: 26 },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7, marginBottom: 10 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginVertical: 6 },
  filter: { backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radii.pill },
  filterActive: { backgroundColor: colors.blushSoft },
  filterText: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  filterTextActive: { color: colors.blushDark },
  card: { backgroundColor: colors.surface, padding: 13, borderRadius: radii.md, marginTop: 9 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  orderId: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  orderStatus: { color: colors.blushDark, fontSize: 10, fontWeight: '700' },
  customer: { color: colors.ink, fontSize: 11, fontWeight: '600', marginTop: 8 },
  delivery: { color: colors.muted, fontSize: 10, marginTop: 4 },
  orderBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  payment: { color: colors.muted, fontSize: 10 },
  total: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  modal: { flex: 1, backgroundColor: colors.background },
  modalContent: { padding: 20, paddingBottom: 42 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  modalTitle: { color: colors.ink, fontSize: 21, fontWeight: '700' },
  close: { color: colors.blushDark, fontWeight: '700', padding: 8 },
  actionTitle: { color: colors.ink, fontSize: 14, fontWeight: '700', marginTop: 19, marginBottom: 9 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { backgroundColor: colors.blush, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 10 },
  actionText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  cancelAction: { backgroundColor: colors.dangerSoft },
  cancelText: { color: colors.danger },
  paymentButton: { backgroundColor: colors.successSoft, borderRadius: radii.pill, padding: 13, alignItems: 'center', marginTop: 13 },
  paymentButtonText: { color: colors.success, fontWeight: '700', fontSize: 12 },
  paid: { color: colors.success, fontWeight: '700', textAlign: 'center', padding: 12, marginTop: 10 },
  deliveryNote: { color: colors.muted, fontSize: 10, textAlign: 'center', lineHeight: 15, marginTop: 17 },
});
