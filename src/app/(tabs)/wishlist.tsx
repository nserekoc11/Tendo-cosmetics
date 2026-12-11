import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { ProductFavoriteButton, SafeAreaScrollView, pageStyles } from '../../components/ui';
import { formatUgx } from '../../domain/format';
import { colors, radii, spacing } from '../../theme/tokens';
import { useShop } from '../../data/store';

export default function WishlistScreen() {
  const { state, ready: catalogReady, wishlistIds, customerDataReady, customerDataError } = useShop();
  return <SafeAreaScrollView contentContainerStyle={styles.content}>
    <Text style={pageStyles.eyebrow}>YOUR SAVED PICKS</Text>
    <Text style={pageStyles.title}>Wishlist</Text>
    {customerDataError ? <Text style={styles.message}>{customerDataError}</Text> : null}
    {!customerDataReady || !catalogReady ? <Text style={[pageStyles.body, styles.loading]}>Loading your saved picks…</Text> : wishlistIds.length === 0 ? <View style={styles.empty}>
      <Text style={styles.heart}>♡</Text>
      <Text style={styles.heading}>Your wishlist is empty</Text>
      <Text style={pageStyles.body}>Tap the heart on a product to save it here for later.</Text>
      <Link href="/categories" style={styles.shopLink}>Browse the collection</Link>
    </View> : wishlistIds.map((id) => {
      const product = state.products.find((item) => item.id === id);
      const unavailable = !product || !product.isActive || product.isArchived;
      return <View key={id} style={styles.item}>
        {product && !unavailable ? <Link href={{ pathname: '/product/[id]', params: { id } }} asChild>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${product.name}`} style={styles.productLink}>
            <Image source={{ uri: product.imageUrl }} style={styles.image} />
            <View style={styles.productCopy}><Text style={styles.name} numberOfLines={2}>{product.name}</Text><Text style={styles.price}>{formatUgx(product.sellingPrice)}</Text>{product.stockQuantity <= 0 ? <Text style={styles.unavailable}>Currently out of stock</Text> : null}</View>
          </Pressable>
        </Link> : <View style={styles.productLink}>
          <View style={[styles.image, styles.missingImage]}><Text style={styles.missingMark}>♡</Text></View>
          <View style={styles.productCopy}><Text style={styles.name}>Saved product</Text><Text style={styles.unavailable}>This product is no longer available.</Text></View>
        </View>}
        <ProductFavoriteButton productId={id} />
      </View>;
    })}
  </SafeAreaScrollView>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 42 },
  loading: { marginTop: spacing.xl },
  message: { color: colors.warning, fontSize: 12, lineHeight: 18, marginTop: spacing.md },
  empty: { alignItems: 'center', gap: 11, backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.xl, marginTop: spacing.xl },
  heart: { color: colors.blushDark, fontSize: 36, lineHeight: 42 },
  heading: { color: colors.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  shopLink: { color: colors.blushDark, fontSize: 13, fontWeight: '700', padding: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radii.md, padding: 10, marginTop: spacing.md },
  productLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  image: { width: 72, height: 82, borderRadius: radii.sm, backgroundColor: colors.blushSoft },
  missingImage: { alignItems: 'center', justifyContent: 'center' },
  missingMark: { color: colors.blushDark, fontSize: 25 },
  productCopy: { flex: 1, gap: 5 },
  name: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  price: { color: colors.blushDark, fontSize: 12, fontWeight: '600' },
  unavailable: { color: colors.muted, fontSize: 11, lineHeight: 16 },
});
