import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { useShop } from '../../data/store';
import { cartDetails } from '../../domain/cart';
import { formatUgx } from '../../domain/format';
import { colors, radii, spacing } from '../../theme/tokens';
import { PillButton, SafeAreaScrollView, pageStyles } from '../../components/ui';

export default function CartScreen() {
  const { state, setCartQuantity, removeCartItem } = useShop();
  const details = cartDetails(state.products, state.cart);
  return <SafeAreaScrollView contentContainerStyle={pageStyles.content}>
    <Text style={pageStyles.eyebrow}>YOUR PICKS</Text><Text style={pageStyles.title}>Shopping bag</Text>
    {details.lines.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>Your bag is taking a breather.</Text><Text style={pageStyles.body}>Find something lovely for your routine.</Text><Link href="/categories" style={styles.shopLink}>Explore the collection</Link></View> : <>
      {details.lines.map(({ product, quantity, lineTotal, issue }) => <View key={product.id} style={styles.line}>
        <Image source={{ uri: product.imageUrl }} style={styles.image} />
        <View style={styles.productInfo}><Text style={styles.name} numberOfLines={2}>{product.name}</Text><Text style={styles.unit}>{formatUgx(product.sellingPrice)}</Text>{issue ? <Text style={styles.issue}>{issue}</Text> : null}
          <View style={styles.actions}><View style={styles.stepper}><Text onPress={() => setCartQuantity(product.id, quantity - 1)} style={styles.step}>−</Text><Text style={styles.quantity}>{quantity}</Text><Text onPress={() => setCartQuantity(product.id, quantity + 1)} style={styles.step}>＋</Text></View><Text onPress={() => removeCartItem(product.id)} style={styles.remove}>Remove</Text></View>
        </View><Text style={styles.lineTotal}>{formatUgx(lineTotal)}</Text>
      </View>)}
      <View style={styles.summary}><Row label="Subtotal" value={formatUgx(details.subtotal)} /><Row label="Delivery" value={formatUgx(details.deliveryFee)} /><View style={styles.divider} /><Row label="Total" value={formatUgx(details.total)} strong />
        <Text style={styles.deliveryNote}>Delivery fee is a flat UGX 5,000 for this development version.</Text>
        <PillButton title="Continue to checkout" disabled={!details.ready} onPress={() => router.push('/checkout')} />
        {!details.ready ? <Text style={styles.issue}>Please adjust unavailable items before checkout.</Text> : null}
      </View>
    </>}
  </SafeAreaScrollView>;
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <View style={styles.summaryRow}><Text style={[styles.summaryLabel, strong && styles.strong]}>{label}</Text><Text style={[styles.summaryValue, strong && styles.strong]}>{value}</Text></View>;
}

const styles = StyleSheet.create({ empty: { alignItems: 'center', paddingVertical: 60, gap: 12 }, emptyTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' }, shopLink: { color: colors.blushDark, fontWeight: '700', marginTop: 8 }, line: { flexDirection: 'row', gap: 12, backgroundColor: colors.surface, padding: 10, borderRadius: radii.md, marginTop: 14 }, image: { width: 84, height: 100, borderRadius: radii.sm, backgroundColor: colors.blushSoft }, productInfo: { flex: 1 }, name: { color: colors.ink, fontSize: 13, fontWeight: '700' }, unit: { color: colors.blushDark, fontWeight: '600', fontSize: 12, marginTop: 5 }, actions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }, stepper: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.background, borderRadius: radii.pill, paddingHorizontal: 9, paddingVertical: 4 }, step: { color: colors.blushDark, fontSize: 18 }, quantity: { color: colors.ink, fontWeight: '700', fontSize: 12 }, remove: { color: colors.muted, fontSize: 11 }, lineTotal: { color: colors.ink, fontSize: 11, fontWeight: '700', alignSelf: 'flex-start', maxWidth: 78, textAlign: 'right' }, issue: { color: colors.danger, fontSize: 11, marginTop: 4 }, summary: { backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.lg, marginTop: spacing.xl, gap: 13 }, summaryRow: { flexDirection: 'row', justifyContent: 'space-between' }, summaryLabel: { color: colors.muted, fontSize: 13 }, summaryValue: { color: colors.ink, fontSize: 13, fontWeight: '600' }, strong: { color: colors.ink, fontWeight: '700', fontSize: 16 }, divider: { height: 1, backgroundColor: colors.line }, deliveryNote: { color: colors.muted, fontSize: 11, lineHeight: 17 } });
