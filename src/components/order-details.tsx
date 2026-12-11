import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { Order } from '../types/commerce';
import { paymentMethodLabel, paymentStatusLabel, orderStatusLabel } from '../domain/orders';
import { formatUgx } from '../domain/format';
import { colors, radii, spacing } from '../theme/tokens';

export function OrderDetails({ order, showCustomer = true }: { order: Order; showCustomer?: boolean }) {
  return <View>
    <View style={styles.statusRow}><View style={styles.badge}><Text style={styles.badgeText}>{orderStatusLabel(order.status)}</Text></View><Text style={styles.orderDate}>{new Date(order.createdAt).toLocaleString()}</Text></View>
    {showCustomer ? <View style={styles.customer}><Text style={styles.sectionTitle}>Delivery details</Text><Info label="Customer" value={order.customerName} /><Info label="Phone" value={order.phone} /><Info label="Address" value={order.address} /><Info label="Area" value={order.area} /><Info label="Instructions" value={order.instructions || 'None'} /></View> : null}
    <Text style={styles.sectionTitle}>Items</Text>
    {order.items.map((item, index) => <View key={`${item.productId}-${index}`} style={styles.item}>
      <Image source={{ uri: item.imageUrl }} style={styles.image} />
      <View style={styles.itemText}><Text style={styles.itemName}>{item.name}</Text><Text style={styles.muted}>{formatUgx(item.sellingPrice)} × {item.quantity}</Text></View>
      <Text style={styles.itemTotal}>{formatUgx(item.sellingPrice * item.quantity)}</Text>
    </View>)}
    <View style={styles.totals}><Info label="Subtotal" value={formatUgx(order.subtotal)} /><Info label="Delivery" value={formatUgx(order.deliveryFee)} /><Info label="Total" value={formatUgx(order.total)} strong /></View>
    <View style={styles.payment}><Text style={styles.sectionTitle}>Payment</Text><Info label="Method" value={paymentMethodLabel(order.paymentMethod)} /><Info label="Status" value={paymentStatusLabel(order.paymentStatus)} /></View>
    <Info label="Order number" value={order.id} />
  </View>;
}

export function Info({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <View style={styles.info}><Text style={styles.muted}>{label}</Text><Text style={[styles.infoValue, strong && styles.strong]}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  badge: { backgroundColor: colors.blushSoft, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 7 },
  badgeText: { color: colors.blushDark, fontSize: 12, fontWeight: '700' },
  orderDate: { color: colors.muted, fontSize: 11 },
  customer: { backgroundColor: colors.background, padding: 13, borderRadius: radii.md, marginBottom: 19 },
  sectionTitle: { color: colors.ink, fontSize: 14, fontWeight: '700', marginBottom: 9 },
  info: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 },
  muted: { color: colors.muted, fontSize: 12 },
  infoValue: { color: colors.ink, fontSize: 12, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  strong: { fontSize: 15, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 11 },
  image: { width: 50, height: 55, backgroundColor: colors.blushSoft, borderRadius: radii.sm },
  itemText: { flex: 1 },
  itemName: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  itemTotal: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  totals: { paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line, borderBottomWidth: 1, borderBottomColor: colors.line, marginVertical: 8 },
  payment: { paddingTop: 12, paddingBottom: 10 },
});
