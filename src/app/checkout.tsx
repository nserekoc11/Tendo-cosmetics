import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { cartDetails } from '../domain/cart';
import { createId, formatUgx } from '../domain/format';
import { useShop } from '../data/store';
import { DELIVERY_AREAS } from '../data/categories';
import type { PaymentMethod } from '../types/commerce';
import { colors, radii, spacing } from '../theme/tokens';
import { PillButton, pageStyles } from '../components/ui';

export default function CheckoutScreen() {
  const { state, ready, error, user, placeOrder, addresses, customerDataReady, secureAddressStorageAvailable } = useShop();
  const details = cartDetails(state.products, state.cart);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [instructions, setInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutToken] = useState(() => createId('checkout'));
  const orderToRetry = state.orders.find((order) => order.checkoutToken === checkoutToken);

  const applyAddress = (savedAddress: (typeof addresses)[number]) => {
    setFullName(savedAddress.fullName);
    setPhone(savedAddress.phone);
    setAddress(savedAddress.address);
    setArea(savedAddress.area);
    setInstructions(savedAddress.instructions);
    setSelectedAddressId(savedAddress.id);
  };

  const submit = async () => {
    if (!user) { router.push({ pathname: '/auth', params: { returnTo: '/checkout' } }); return; }
    if (!ready || (!orderToRetry && details.lines.length === 0)) {
      Alert.alert('Your bag is empty', 'Add an available product before checkout.');
      return;
    }
    if (!fullName.trim() || !phone.trim() || !address.trim() || !area.trim() || !paymentMethod) {
      Alert.alert('Complete your details', 'Name, phone, delivery address, area, and payment method are required.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 7) {
      Alert.alert('Check your phone number', 'Enter a valid contact number so the store can reach you.');
      return;
    }
    if (!orderToRetry && !details.ready) {
      Alert.alert('Cart needs an update', 'One or more items are no longer available in the selected quantity.');
      return;
    }
    setSubmitting(true);
    const result = await placeOrder({ fullName, phone, address, area, instructions, paymentMethod }, checkoutToken);
    setSubmitting(false);
    if ('error' in result) {
      Alert.alert('Order not placed', result.error);
      return;
    }
    router.replace({ pathname: '/order-confirmation/[id]', params: { id: result.order.id } });
  };

  return <ScrollView style={pageStyles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={pageStyles.eyebrow}>ALMOST YOURS</Text><Text style={pageStyles.title}>Delivery details</Text>
    {!user ? <Text style={styles.footnote}>Sign in is required to place an order. Your checkout details stay on this screen while you sign in.</Text> : null}
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <Text style={[pageStyles.body, { marginTop: 6 }]}>We’ll use these details to bring your order to you.</Text>
    {user ? <View style={styles.savedAddresses}>
      <View style={styles.addressHeading}><Text style={pageStyles.label}>Saved delivery addresses</Text>{secureAddressStorageAvailable ? <Pressable accessibilityRole="button" onPress={() => router.push('/addresses')}><Text style={styles.manageAddresses}>Manage</Text></Pressable> : null}</View>
      {!customerDataReady ? <Text style={styles.footnote}>Loading saved addresses…</Text> : !secureAddressStorageAvailable ? <Text style={styles.addressUnavailable}>{Platform.OS === 'web'
        ? 'Saved addresses are unavailable on web. Enter your delivery details below; address saving is supported in the Android and iOS app.'
        : 'Secure address storage is unavailable on this device right now. Existing saved addresses are not removed; enter your delivery details below and try again later.'}</Text> : addresses.length === 0 ? <Text style={styles.footnote}>No saved addresses yet. Add one to fill these details next time.</Text> : addresses.map((savedAddress) => <Pressable key={savedAddress.id} accessibilityRole="button" accessibilityState={{ selected: selectedAddressId === savedAddress.id }} onPress={() => applyAddress(savedAddress)} style={[styles.savedAddress, selectedAddressId === savedAddress.id && styles.savedAddressSelected]}>
        <Text style={styles.savedAddressTitle}>{savedAddress.label}</Text><Text style={styles.savedAddressText}>{savedAddress.fullName} · {savedAddress.phone}</Text><Text style={styles.savedAddressText} numberOfLines={2}>{savedAddress.address}, {savedAddress.area}</Text>
      </Pressable>)}
    </View> : null}
    <Field label="Full name" value={fullName} onChangeText={(value) => { setFullName(value); setSelectedAddressId(null); }} placeholder="Your name" />
    <Field label="Phone number" value={phone} onChangeText={(value) => { setPhone(value); setSelectedAddressId(null); }} placeholder="e.g. 07XX XXX XXX" keyboardType="phone-pad" />
    <Field label="Delivery address" value={address} onChangeText={(value) => { setAddress(value); setSelectedAddressId(null); }} placeholder="Building, street, or landmark" multiline />
    <Text style={pageStyles.label}>Delivery area</Text>
    <View style={styles.areas}>{DELIVERY_AREAS.map((name) => <Pressable key={name} onPress={() => { setArea(name); setSelectedAddressId(null); }} style={[styles.area, area === name && styles.selectedArea]}><Text style={[styles.areaText, area === name && styles.selectedText]}>{name}</Text></Pressable>)}</View>
    <Field label="Other area or neighbourhood" value={area} onChangeText={(value) => { setArea(value); setSelectedAddressId(null); }} placeholder="Choose above or enter another area" />
    <Field label="Delivery instructions (optional)" value={instructions} onChangeText={(value) => { setInstructions(value); setSelectedAddressId(null); }} placeholder="Helpful directions for the store owner" multiline />

    <Text style={styles.heading}>Payment method</Text>
    <PaymentOption title="Cash on Delivery" detail="Pay the store owner when your order arrives." selected={paymentMethod === 'cash_on_delivery'} onPress={() => setPaymentMethod('cash_on_delivery')} />
    <PaymentOption title="Mobile Money" detail="Selection only. The order stays unpaid until the store confirms receipt." selected={paymentMethod === 'mobile_money'} onPress={() => setPaymentMethod('mobile_money')} />

    <View style={styles.summary}>
      <Text style={styles.heading}>Order summary</Text>
      {orderToRetry
        ? orderToRetry.items.map((item, index) => <View key={`${item.productId}-${index}`} style={styles.summaryLine}><Text style={styles.itemName}>{item.name} × {item.quantity}</Text><Text style={styles.amount}>{formatUgx(item.sellingPrice * item.quantity)}</Text></View>)
        : details.lines.map(({ product, quantity, lineTotal }) => <View key={product.id} style={styles.summaryLine}><Text style={styles.itemName}>{product.name} × {quantity}</Text><Text style={styles.amount}>{formatUgx(lineTotal)}</Text></View>)}
      <SummaryRow label="Subtotal" value={formatUgx(orderToRetry?.subtotal ?? details.subtotal)} />
      <SummaryRow label="Delivery" value={formatUgx(orderToRetry?.deliveryFee ?? details.deliveryFee)} />
      <View style={styles.divider} />
      <SummaryRow label="Total" value={formatUgx(orderToRetry?.total ?? details.total)} strong />
    </View>
    {orderToRetry ? <Text style={styles.footnote}>Order {orderToRetry.id} was created but could not be saved yet. Retry to finish saving it.</Text> : details.lines.length === 0 ? <Text style={styles.error}>Your bag is empty. Add products before checking out.</Text> : null}
    <PillButton title={submitting ? 'Saving your order…' : orderToRetry ? 'Retry saving order' : 'Place order'} onPress={submit} disabled={!ready || submitting || (!orderToRetry && (!details.ready || details.lines.length === 0))} />
    <Text style={styles.footnote}>Your payment details are not collected or processed in this version.</Text>
  </ScrollView>;
}

function Field(props: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; multiline?: boolean; keyboardType?: 'default' | 'phone-pad' }) {
  return <><Text style={pageStyles.label}>{props.label}</Text><TextInput value={props.value} onChangeText={props.onChangeText} placeholder={props.placeholder} placeholderTextColor={colors.muted} multiline={props.multiline} keyboardType={props.keyboardType} style={[pageStyles.field, props.multiline && styles.multiline]} /></>;
}

function PaymentOption({ title, detail, selected, onPress }: { title: string; detail: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.payment, selected && styles.paymentSelected]}><View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioDot} /> : null}</View><View style={{ flex: 1 }}><Text style={styles.paymentTitle}>{title}</Text><Text style={styles.paymentDetail}>{detail}</Text></View></Pressable>;
}

function SummaryRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <View style={styles.summaryLine}><Text style={[styles.summaryLabel, strong && styles.total]}>{label}</Text><Text style={[styles.amount, strong && styles.total]}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 42 },
  multiline: { minHeight: 82, textAlignVertical: 'top' },
  areas: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 9 },
  area: { paddingHorizontal: 11, paddingVertical: 8, backgroundColor: colors.surface, borderRadius: radii.pill },
  selectedArea: { backgroundColor: colors.blushSoft },
  areaText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  selectedText: { color: colors.blushDark },
  heading: { color: colors.ink, fontSize: 17, fontWeight: '700', marginTop: spacing.xl, marginBottom: 10 },
  payment: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 9, borderRadius: radii.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  paymentSelected: { borderColor: colors.blush, backgroundColor: '#FFFAFA' },
  radio: { width: 19, height: 19, borderWidth: 1.5, borderColor: colors.muted, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: colors.blush },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.blush },
  paymentTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  paymentDetail: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  summary: { backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.lg, marginVertical: spacing.lg },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginVertical: 7 },
  itemName: { flex: 1, color: colors.muted, fontSize: 12 },
  amount: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  summaryLabel: { color: colors.muted, fontSize: 13 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 5 },
  total: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  error: { color: colors.danger, textAlign: 'center', marginBottom: 10 },
  footnote: { color: colors.muted, textAlign: 'center', fontSize: 10, marginTop: 10 },
  savedAddresses: { marginTop: spacing.md },
  addressHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addressUnavailable: { color: colors.muted, fontSize: 11, lineHeight: 17, backgroundColor: colors.surface, borderRadius: radii.md, padding: 12, marginTop: 8 },
  manageAddresses: { color: colors.blushDark, fontSize: 11, fontWeight: '700', paddingTop: 12 },
  savedAddress: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: radii.md, padding: 12, marginTop: 8 },
  savedAddressSelected: { borderColor: colors.blush, backgroundColor: '#FFFAFA' },
  savedAddressTitle: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  savedAddressText: { color: colors.muted, fontSize: 11, marginTop: 4 },
});
