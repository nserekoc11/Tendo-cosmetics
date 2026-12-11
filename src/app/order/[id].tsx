import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { OrderDetails } from '../../components/order-details';
import { pageStyles } from '../../components/ui';
import { useShop } from '../../data/store';
import { colors, spacing } from '../../theme/tokens';

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, ready, user, error } = useShop();
  const order = state.orders.find((item) => item.id === id && item.customerId === user?.id);
  if (!ready) return <View style={[pageStyles.page, pageStyles.content]}><Text style={pageStyles.body}>Loading order…</Text></View>;
  if (!order) return <View style={[pageStyles.page, pageStyles.content]}><Text style={pageStyles.title}>Order not found</Text><Text style={[pageStyles.body, { marginTop: spacing.sm }]}>{error ?? 'This order is not available to this account.'}</Text></View>;
  return <ScrollView style={pageStyles.page} contentContainerStyle={pageStyles.content}><Text style={pageStyles.eyebrow}>ORDER DETAILS</Text><Text style={[pageStyles.title, { marginBottom: spacing.lg }]}>{order.id}</Text><View style={{ backgroundColor: colors.surface, padding: spacing.lg, borderRadius: 18 }}><OrderDetails order={order} /></View></ScrollView>;
}
