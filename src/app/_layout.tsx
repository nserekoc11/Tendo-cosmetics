import { Stack } from 'expo-router';
import { StoreProvider } from '../data/store';
import { colors } from '../theme/tokens';

export default function RootLayout() {
  return (
    <StoreProvider>
      <Stack screenOptions={{ headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.ink, headerTitleStyle: { fontWeight: '700' }, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="product/[id]" options={{ title: 'Product details', presentation: 'card' }} />
        <Stack.Screen name="checkout" options={{ title: 'Checkout', presentation: 'card' }} />
        <Stack.Screen name="auth" options={{ title: 'Tendo account', presentation: 'card' }} />
        <Stack.Screen name="auth/callback" options={{ title: 'Email verification', presentation: 'card' }} />
        <Stack.Screen name="orders" options={{ title: 'Your orders', presentation: 'card' }} />
        <Stack.Screen name="addresses" options={{ title: 'Address Book', presentation: 'card' }} />
        <Stack.Screen name="owner" options={{ title: 'Store management', presentation: 'card' }} />
        <Stack.Screen name="order/[id]" options={{ title: 'Order details', presentation: 'card' }} />
        <Stack.Screen name="order-confirmation/[id]" options={{ title: 'Order confirmed', headerBackVisible: false }} />
      </Stack>
    </StoreProvider>
  );
}
