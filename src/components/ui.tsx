import React from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import type { Product } from '../types/commerce';
import { useShop } from '../data/store';
import { colors, radii, shadow, spacing } from '../theme/tokens';
import { formatUgx } from '../domain/format';

export function ProductCard({ product }: { product: Product }) {
  const { categories } = useShop();
  const category = categories.find((item) => item.id === product.categoryId);
  return (
    <View style={styles.card}>
      <Link href={{ pathname: '/product/[id]', params: { id: product.id } }} asChild>
        <Pressable style={styles.productLink} accessibilityRole="button" accessibilityLabel={`View ${product.name}`}>
        <Image source={{ uri: product.imageUrl }} style={styles.image} />
        <Text style={styles.category}>{category?.name ?? product.categoryId.replaceAll('-', ' ')}</Text>
        <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
        <Text style={styles.price}>{formatUgx(product.sellingPrice)}</Text>
        </Pressable>
      </Link>
      <ProductFavoriteButton productId={product.id} style={styles.productFavorite} />
    </View>
  );
}

export function ProductFavoriteButton({ productId, style }: { productId: string; style?: StyleProp<ViewStyle> }) {
  const { wishlistIds, customerDataReady, toggleWishlist } = useShop();
  const saved = wishlistIds.includes(productId);
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={saved ? 'Remove from wishlist' : 'Add to wishlist'}
    accessibilityState={{ selected: saved, disabled: !customerDataReady }}
    disabled={!customerDataReady}
    hitSlop={7}
    onPress={() => { void toggleWishlist(productId).then((error) => { if (error) Alert.alert('Wishlist not updated', error); }); }}
    style={[styles.favoriteButton, !customerDataReady && styles.favoriteDisabled, style]}
  ><Text style={[styles.favoriteHeart, saved && styles.favoriteHeartSaved]}>{saved ? '♥' : '♡'}</Text></Pressable>;
}

export function SectionTitle({ title, action }: { title: string; action?: string }) {
  return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text>{action ? <Text style={styles.action}>{action}</Text> : null}</View>;
}

export function PillButton({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} style={[styles.button, secondary && styles.secondaryButton, disabled && styles.disabled]}><Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text></Pressable>;
}

export function SafeAreaScrollView({ style, edges = ['top'], ...props }: ScrollViewProps & { edges?: Edge[] }) {
  return <SafeAreaView edges={edges} style={[pageStyles.page, style as ViewStyle]}><ScrollView {...props} style={styles.scroll} /></SafeAreaView>;
}

export type ShopIconName = 'home' | 'categories' | 'cart' | 'wishlist' | 'account' | 'chevron-down' | 'chevron-up';

export function ShopIcon({ name, color, size = 22 }: { name: ShopIconName; color: string; size?: number }) {
  const scale = size / 22;
  if (name === 'chevron-down' || name === 'chevron-up') return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: size * 0.34, height: size * 0.34, borderRightWidth: 1.8 * scale, borderBottomWidth: 1.8 * scale, borderColor: color, transform: [{ rotate: name === 'chevron-down' ? '45deg' : '225deg' }] }} /></View>;
  if (name === 'categories') return <View style={[styles.iconGrid, { width: size, height: size, gap: 3 * scale }]}>{[0, 1, 2, 3].map((item) => <View key={item} style={{ width: 8 * scale, height: 8 * scale, borderWidth: 1.6 * scale, borderColor: color, borderRadius: 2 * scale }} />)}</View>;
  if (name === 'cart') return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><View style={[styles.bagHandle, { borderColor: color, width: 9 * scale, height: 7 * scale, top: 1 * scale }]} /><View style={[styles.bagBody, { borderColor: color, width: 17 * scale, height: 14 * scale, top: 6 * scale }]} /></View>;
  if (name === 'wishlist') return <Text style={{ color, fontSize: size + 3 * scale, lineHeight: size + 5 * scale, fontWeight: '400' }}>♡</Text>;
  if (name === 'account') return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><View style={[styles.personHead, { borderColor: color, width: 7 * scale, height: 7 * scale, borderRadius: 4 * scale }]} /><View style={[styles.personBody, { borderColor: color, width: 16 * scale, height: 8 * scale, borderBottomWidth: 0, borderTopLeftRadius: 10 * scale, borderTopRightRadius: 10 * scale }]} /></View>;
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: size * 0.7, height: size * 0.58, borderColor: color, borderWidth: 1.7 * scale, borderTopWidth: 0, borderBottomLeftRadius: 3 * scale, borderBottomRightRadius: 3 * scale, marginTop: size * 0.23 }} /><View style={[styles.roof, { borderColor: color, width: size * 0.48, height: size * 0.48, borderTopWidth: 1.7 * scale, borderLeftWidth: 1.7 * scale, top: size * 0.02 }]} /></View>;
}

export const pageStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 40 },
  eyebrow: { color: colors.blushDark, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  title: { color: colors.ink, fontSize: 27, lineHeight: 34, fontWeight: '700', marginTop: 5 },
  body: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  field: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: radii.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.ink, fontSize: 15, marginTop: 8 },
  label: { color: colors.ink, fontSize: 13, fontWeight: '600', marginTop: 14 },
});

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  productLink: { width: '100%' },
  productFavorite: { position: 'absolute', top: 13, right: 13 },
  favoriteButton: { minWidth: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 },
  favoriteDisabled: { opacity: 0.45 },
  favoriteHeart: { color: colors.blushDark, fontSize: 21, lineHeight: 24 },
  favoriteHeartSaved: { color: colors.blush },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  bagHandle: { position: 'absolute', borderWidth: 1.6, borderBottomWidth: 0, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  bagBody: { position: 'absolute', borderWidth: 1.6, borderRadius: 3 },
  personHead: { borderWidth: 1.6, marginBottom: 2 },
  personBody: { borderWidth: 1.6 },
  roof: { position: 'absolute', transform: [{ rotate: '45deg' }], borderRightWidth: 0, borderBottomWidth: 0 },
  card: { position: 'relative', width: 168, backgroundColor: colors.surface, borderRadius: radii.md, padding: 9, marginRight: 12, marginBottom: 12, ...shadow.card },
  image: { width: '100%', height: 145, backgroundColor: colors.blushSoft, borderRadius: radii.sm },
  category: { color: colors.muted, fontSize: 10, textTransform: 'uppercase', marginTop: 10, letterSpacing: 0.7 },
  name: { color: colors.ink, fontSize: 14, fontWeight: '600', marginTop: 4, minHeight: 36 },
  price: { color: colors.blushDark, fontSize: 14, fontWeight: '700', marginTop: 5 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.md },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  action: { color: colors.blushDark, fontSize: 12, fontWeight: '600' },
  button: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: radii.pill, paddingHorizontal: 20, backgroundColor: colors.blush },
  buttonText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  secondaryButton: { backgroundColor: colors.blushSoft },
  secondaryText: { color: colors.blushDark },
  disabled: { opacity: 0.45 },
});
