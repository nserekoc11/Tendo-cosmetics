import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, useLocalSearchParams } from 'expo-router';
import { OrderDetails } from '../../components/order-details';
import { pageStyles } from '../../components/ui';
import { useShop } from '../../data/store';
import { colors, radii, spacing } from '../../theme/tokens';

export default function OrderConfirmationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, ready, user } = useShop();
  const order = state.orders.find((item) => item.id === id && item.customerId === user?.id);
  if (!ready) return <View style={[pageStyles.page, pageStyles.content]}><Text style={pageStyles.body}>Saving your order…</Text></View>;
  if (!order) return <View style={[pageStyles.page, pageStyles.content]}><Text style={pageStyles.title}>We couldn’t find that order</Text></View>;
  return <ScrollView style={pageStyles.page} contentContainerStyle={styles.content}>
    <View style={styles.success}><Text style={styles.check}>✓</Text><Text style={styles.title}>Thank you, {order.customerName.split(' ')[0]}!</Text><Text style={styles.subtitle}>Your order has been placed.</Text><Text style={styles.orderId}>{order.id}</Text></View>
    <View style={styles.details}><OrderDetails order={order} showCustomer={false} /></View>
    <Text style={styles.paymentNote}>{order.paymentMethod === 'mobile_money' ? 'Mobile Money is selected. Payment is still pending and will only be marked paid after the store confirms receipt.' : 'Cash on Delivery is selected. Payment will remain unpaid until the store records receipt.'}</Text>
    <Link href={{ pathname: '/order/[id]', params: { id: order.id } }} style={styles.ordersLink}>View this order</Link>
  </ScrollView>;
}

const styles = StyleSheet.create({ content: { padding: spacing.lg, paddingBottom: 42 }, success: { backgroundColor: colors.blushSoft, alignItems: 'center', padding: 22, borderRadius: radii.lg, marginBottom: spacing.lg }, check: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', textAlign: 'center', textAlignVertical: 'center', backgroundColor: colors.white, color: colors.success, fontSize: 23, fontWeight: '700' }, title: { color: colors.ink, fontSize: 22, fontWeight: '700', marginTop: 12 }, subtitle: { color: colors.muted, fontSize: 13, marginTop: 5 }, orderId: { color: colors.blushDark, fontSize: 12, fontWeight: '700', marginTop: 11 }, details: { backgroundColor: colors.surface, padding: spacing.lg, borderRadius: radii.md }, paymentNote: { color: colors.muted, textAlign: 'center', fontSize: 11, lineHeight: 17, marginVertical: spacing.lg }, ordersLink: { color: colors.blushDark, textAlign: 'center', fontWeight: '700', paddingVertical: 12 } });
