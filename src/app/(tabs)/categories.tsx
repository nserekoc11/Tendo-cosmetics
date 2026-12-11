import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, Link } from 'expo-router';
import { useShop } from '../../data/store';
import { colors, radii, spacing } from '../../theme/tokens';
import { ProductCard, SafeAreaScrollView, pageStyles } from '../../components/ui';

export default function CategoriesScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const categoryId = params.category;
  const { state, ready, error, catalogMessage, categories, categoryManagementError } = useShop();
  const selected = categories.find((item) => item.id === categoryId);
  const products = state.products.filter((item) => item.isActive && !item.isArchived && (!categoryId || item.categoryId === categoryId));
  return <SafeAreaScrollView contentContainerStyle={pageStyles.content}>
    <Text style={pageStyles.eyebrow}>THE TENDO EDIT</Text><Text style={pageStyles.title}>{selected?.name ?? 'Shop all'}</Text><Text style={[pageStyles.body, { marginTop: 6 }]}>{selected?.blurb ?? 'Find the little things that make you feel like you.'}</Text>
    {!ready ? <Text style={pageStyles.body}>Loading the shared catalog...</Text> : catalogMessage ? <Text style={pageStyles.body}>{catalogMessage}</Text> : error ? <Text style={pageStyles.body}>{error}</Text> : null}
    {ready && categoryManagementError ? <Text style={pageStyles.body}>{categoryManagementError}</Text> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      <Link href="/categories" style={styles.chip}>All</Link>{categories.map((category) => <Link key={category.id} href={{ pathname: '/categories', params: { category: category.id } }} style={[styles.chip, categoryId === category.id && styles.selected]}>{category.name}</Link>)}
    </ScrollView>
    <View style={styles.grid}>{products.map((product) => <ProductCard key={product.id} product={product} />)}</View>
    {ready && !catalogMessage && !error && products.length === 0 && <Text style={pageStyles.body}>No products here yet. Check back soon.</Text>}
  </SafeAreaScrollView>;
}
const styles = StyleSheet.create({ chips: { gap: 8, marginVertical: spacing.lg }, chip: { color: colors.blushDark, backgroundColor: colors.blushSoft, paddingHorizontal: 13, paddingVertical: 9, borderRadius: radii.pill, overflow: 'hidden', fontSize: 12, fontWeight: '600' }, selected: { backgroundColor: '#E8C9CD' }, grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' } });
