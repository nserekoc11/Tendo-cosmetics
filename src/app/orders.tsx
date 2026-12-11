import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { useShop } from '../data/store';
import { formatUgx } from '../domain/format';
import { orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from '../domain/orders';
import { colors, radii, spacing } from '../theme/tokens';
import { pageStyles, SafeAreaScrollView } from '../components/ui';
import { ToastNotice, useToast } from '../components/toast';

export default function OrdersScreen() {
  const { state, ready, error, user, addToCart } = useShop();
  const { message, showToast } = useToast();
  const orders = user ? state.orders.filter((order) => order.customerId === user.id) : [];
  const reorderProduct = (productId: string, fallbackName: string, quantity: number) => {
    const product = state.products.find((item) => item.id === productId);
    if (!product) {
      Alert.alert('Could not reorder item', `${fallbackName} is no longer available in the shop.`);
      return;
    }
    const addError = addToCart(productId, quantity);
    if (addError) {
      Alert.alert('Could not reorder item', addError);
      return;
    }
    showToast('Added to cart');
  };
  const content = !user
    ? <View style={styles.empty}><Text style={styles.emptyTitle}>Sign in to your account</Text><Link href={{ pathname: '/auth', params: { returnTo: '/orders' } }} style={styles.link}>Sign in or create account</Link></View>
    : !ready ? <Text style={pageStyles.body}>Loading your orders…</Text>
    : <>
      {error ? <Text style={styles.error}>{error} Showing any orders saved on this device.</Text> : null}
      {orders.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>No orders yet</Text><Text style={pageStyles.body}>{error ? 'Reconnect to Supabase to refresh your order history.' : 'Your next favourite is waiting in the shop.'}</Text>{!error ? <Link href="/categories" style={styles.link}>Browse cosmetics</Link> : null}</View>
        : orders.map((order) => <View key={order.id} style={styles.card}>
          <Link href={{ pathname: '/order/[id]', params: { id: order.id } }} asChild>
            <Pressable style={styles.summary}><View style={styles.top}><Text style={styles.orderId}>{order.id}</Text><Text style={styles.status}>{orderStatusLabel(order.status)}</Text></View><Text style={styles.date}>{new Date(order.createdAt).toLocaleDateString()}</Text><View style={styles.bottom}><Text style={styles.payment}>{paymentMethodLabel(order.paymentMethod)} · {paymentStatusLabel(order.paymentStatus)}</Text><Text style={styles.total}>{formatUgx(order.total)}</Text></View></Pressable>
          </Link>
          {order.items.map((item, index) => {
            const product = state.products.find((entry) => entry.id === item.productId);
            return <View key={`${item.productId}-${index}`} style={styles.orderItem}>
              <View style={styles.itemDetails}>
                <Text style={styles.itemName} numberOfLines={2}>{product?.name ?? item.name}</Text>
                <Text style={styles.itemMeta}>{product ? `${formatUgx(product.sellingPrice)} · ${item.quantity} ordered` : `${item.quantity} ordered · No longer available`}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Reorder ${product?.name ?? item.name}`} onPress={() => reorderProduct(item.productId, item.name, item.quantity)} style={styles.reorderButton}>
                <Text style={styles.reorderText}>Reorder</Text>
              </Pressable>
            </View>;
          })}
        </View>)}
    </>;
  return <View style={pageStyles.page}>
    <SafeAreaScrollView contentContainerStyle={[pageStyles.content, styles.scrollContent]}>
      <Text style={styles.eyebrow}>YOUR TENDO ACCOUNT</Text><Text style={pageStyles.title}>Your orders</Text>
      <Text style={[pageStyles.body, { marginTop: 5, marginBottom: spacing.lg }]}>{user ? `Orders for ${user.email}` : 'Sign in to view your order history across devices.'}</Text>
      {content}
      {user ? <Link href="/auth" style={styles.account}>Account and sign out</Link> : null}
    </SafeAreaScrollView>
    <ToastNotice message={message} />
  </View>;
}

const styles = StyleSheet.create({ scrollContent: { paddingBottom: 112 }, eyebrow: { color: colors.blushDark, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 5 }, empty: { alignItems: 'center', paddingVertical: 55, gap: 12 }, emptyTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' }, link: { color: colors.blushDark, fontWeight: '700' }, account: { color: colors.blushDark, textAlign: 'center', fontSize: 12, fontWeight: '700', marginTop: 14 }, error: { color: colors.danger, fontSize: 12, lineHeight: 18 }, card: { backgroundColor: colors.surface, borderRadius: radii.md, marginBottom: 11 }, summary: { padding: 15 }, top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, orderId: { color: colors.ink, fontSize: 13, fontWeight: '700' }, status: { color: colors.blushDark, backgroundColor: colors.blushSoft, borderRadius: radii.pill, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5, fontSize: 10, fontWeight: '700' }, date: { color: colors.muted, fontSize: 11, marginTop: 7 }, bottom: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 14 }, payment: { color: colors.muted, fontSize: 10, flex: 1 }, total: { color: colors.ink, fontSize: 12, fontWeight: '700' }, orderItem: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 15, paddingVertical: 11 }, itemDetails: { flex: 1 }, itemName: { color: colors.ink, fontSize: 12, fontWeight: '600' }, itemMeta: { color: colors.muted, fontSize: 10, marginTop: 4 }, reorderButton: { backgroundColor: colors.blushSoft, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 8 }, reorderText: { color: colors.blushDark, fontSize: 11, fontWeight: '700' } });
