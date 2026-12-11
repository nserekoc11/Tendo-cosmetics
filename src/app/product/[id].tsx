import React, { useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useShop } from '../../data/store';
import { formatUgx } from '../../domain/format';
import { availability, availabilityLabel } from '../../domain/products';
import { colors, radii, spacing } from '../../theme/tokens';
import { PillButton, ProductFavoriteButton, pageStyles } from '../../components/ui';
import { ToastNotice, useToast } from '../../components/toast';

export default function ProductDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, categories, addToCart, recordProductView } = useShop();
  const { message, showToast } = useToast();
  const product = state.products.find((item) => item.id === id);
  const [quantity, setQuantity] = useState(1);
  const [recentlyViewedError, setRecentlyViewedError] = useState<string | null>(null);
  useEffect(() => {
    if (!product) return;
    let active = true;
    void recordProductView(product.id).then((error) => { if (active) setRecentlyViewedError(error); });
    return () => { active = false; };
  }, [product, recordProductView]);
  if (!product) return <View style={[pageStyles.page, pageStyles.content]}><Text style={pageStyles.title}>Product not found</Text></View>;
  const availabilityText = availabilityLabel(product);
  const canAdd = availability(product).available && quantity <= product.stockQuantity;
  const handleAdd = () => {
    const error = addToCart(product.id, quantity);
    if (error) Alert.alert('Could not add item', error);
    else showToast('Added to cart');
  };
  return <View style={pageStyles.page}>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <Image source={{ uri: product.imageUrl }} style={styles.image} />
      <Text style={pageStyles.eyebrow}>{categories.find((category) => category.id === product.categoryId)?.name ?? product.categoryId.replaceAll('-', ' ')}</Text>
      <View style={styles.titleRow}><Text style={[pageStyles.title, styles.productTitle]}>{product.name}</Text><ProductFavoriteButton productId={product.id} /></View>
      {recentlyViewedError ? <Text style={styles.storageMessage}>{recentlyViewedError}</Text> : null}
      <Text style={styles.price}>{formatUgx(product.sellingPrice)}</Text>
      <Text style={pageStyles.body}>{product.description}</Text>
      <Text style={[styles.stock, { color: product.stockQuantity <= 0 ? colors.danger : colors.success }]}>{availabilityText}{product.stockQuantity > 0 ? ` · ${product.stockQuantity} available` : ''}</Text>
      <View style={styles.quantityRow}><Text style={styles.quantityLabel}>Quantity</Text><View style={styles.stepper}><Text onPress={() => setQuantity((value) => Math.max(1, value - 1))} style={styles.step}>−</Text><Text style={styles.quantity}>{quantity}</Text><Text onPress={() => setQuantity((value) => Math.min(product.stockQuantity, value + 1))} style={styles.step}>＋</Text></View></View>
      <PillButton title="Add to bag" onPress={handleAdd} disabled={!canAdd} />
    </ScrollView>
    <ToastNotice message={message} />
  </View>;
}
const styles = StyleSheet.create({ scroll: { flex: 1 }, content: { padding: spacing.lg, paddingBottom: 112 }, image: { height: 340, width: '100%', borderRadius: radii.lg, backgroundColor: colors.blushSoft, marginBottom: spacing.xl }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, productTitle: { flex: 1 }, storageMessage: { color: colors.warning, fontSize: 11, marginTop: 6 }, price: { color: colors.blushDark, fontSize: 21, fontWeight: '700', marginVertical: 9 }, stock: { fontSize: 13, fontWeight: '600', marginTop: 16 }, quantityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 22 }, quantityLabel: { color: colors.ink, fontSize: 14, fontWeight: '600' }, stepper: { flexDirection: 'row', alignItems: 'center', gap: 20, backgroundColor: colors.surface, borderRadius: radii.pill, paddingHorizontal: 14, paddingVertical: 8 }, step: { color: colors.blushDark, fontSize: 22, paddingHorizontal: 3 }, quantity: { color: colors.ink, fontSize: 16, fontWeight: '700' } });
