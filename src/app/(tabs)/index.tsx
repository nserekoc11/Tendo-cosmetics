import React, { useMemo, useState } from 'react';
import { ImageBackground, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import { useShop } from '../../data/store';
import { colors, radii, spacing } from '../../theme/tokens';
import { ProductCard, SafeAreaScrollView, SectionTitle, pageStyles } from '../../components/ui';

export default function HomeScreen() {
  const { state, ready, error, catalogMessage, categories, categoryManagementError } = useShop();
  const [query, setQuery] = useState('');
  const active = state.products.filter((product) => product.isActive && !product.isArchived);
  const results = useMemo(() => active.filter((product) => product.name.toLowerCase().includes(query.toLowerCase()) || (categories.find((category) => category.id === product.categoryId)?.name ?? '').toLowerCase().includes(query.toLowerCase())), [active, categories, query]);
  return (
    <SafeAreaScrollView contentContainerStyle={pageStyles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.brandRow}><View><Text style={pageStyles.eyebrow}>YOUR BEAUTY, YOUR WAY</Text><Text style={styles.brand}>Tendo Cosmetics</Text></View></View>
      <TextInput value={query} onChangeText={setQuery} placeholder="Search skincare, makeup..." placeholderTextColor={colors.muted} style={styles.search} accessibilityLabel="Search products" />
      {catalogMessage ? <Text style={styles.error}>{catalogMessage}</Text> : null}
      {ready && categoryManagementError ? <Text style={styles.error}>{categoryManagementError}</Text> : null}
      {!ready ? <Text style={pageStyles.body}>Loading the shared shop…</Text> : error ? <Text style={styles.error}>{error}</Text> : null}
      <ImageBackground source={{ uri: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=1200&q=85' }} imageStyle={styles.bannerImage} style={styles.banner}>
        <View style={styles.bannerShade}><Text style={styles.bannerEyebrow}>A LITTLE RITUAL, A LOT OF GLOW</Text><Text style={styles.bannerTitle}>Feel beautiful{ '\n' }in your own skin.</Text><Text style={styles.bannerFoot}>Thoughtful beauty picks, delivered with care.</Text></View>
      </ImageBackground>
      <SectionTitle title="Shop by category" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
        {categories.map((category) => <Link key={category.id} href={{ pathname: '/categories', params: { category: category.id } }} style={styles.categoryChip}>{category.name}</Link>)}
      </ScrollView>
      <SectionTitle title={query ? 'Search results' : 'Featured for you'} action={`${results.length} products`} />
      {ready && !error && !catalogMessage && results.length === 0 ? <Text style={pageStyles.body}>No products are available yet.</Text> : null}
      <View style={styles.grid}>{results.slice(0, 6).map((product) => <ProductCard key={product.id} product={product} />)}</View>
      <SectionTitle title="New arrivals" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>{active.slice(0, 5).map((product) => <ProductCard key={`new-${product.id}`} product={product} />)}</ScrollView>
      <Text style={styles.note}>Locally curated beauty · Prices in UGX</Text>
    </SafeAreaScrollView>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  brand: { color: colors.ink, fontSize: 23, fontWeight: '700', marginTop: 3 },
  search: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: radii.pill, height: 48, paddingHorizontal: 18, color: colors.ink, marginBottom: 18 },
  banner: { height: 205, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.blushDark },
  bannerImage: { borderRadius: radii.lg },
  bannerShade: { flex: 1, justifyContent: 'center', padding: 22, backgroundColor: 'rgba(50,28,30,0.43)' },
  bannerEyebrow: { color: '#F8E4E5', fontSize: 9, fontWeight: '700', letterSpacing: 1.6 },
  bannerTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '700', lineHeight: 30, marginTop: 7 },
  bannerFoot: { color: '#FFF5F3', fontSize: 11, marginTop: 7 },
  categories: { paddingBottom: 2, gap: 8 },
  categoryChip: { color: colors.blushDark, backgroundColor: colors.blushSoft, borderRadius: 20, paddingHorizontal: 13, paddingVertical: 9, overflow: 'hidden', fontSize: 12, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  note: { textAlign: 'center', color: colors.muted, fontSize: 11, marginTop: spacing.lg },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 12 },
});
