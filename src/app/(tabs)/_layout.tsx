import { Tabs } from 'expo-router';
import { useShop } from '../../data/store';
import { ShopIcon } from '../../components/ui';
import { colors } from '../../theme/tokens';

export default function TabLayout() {
  const { state } = useShop();
  const count = state.cart.reduce((total, item) => total + item.quantity, 0);
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.blushDark, tabBarInactiveTintColor: colors.muted, tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, height: 62, paddingTop: 6, paddingBottom: 7 }, tabBarLabelStyle: { fontSize: 10, fontWeight: '600' } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <ShopIcon name="home" color={(color ?? colors.muted) as string} /> }} />
      <Tabs.Screen name="categories" options={{ title: 'Categories', tabBarIcon: ({ color }) => <ShopIcon name="categories" color={(color ?? colors.muted) as string} /> }} />
      <Tabs.Screen name="cart" options={{ title: 'Cart', tabBarBadge: count ? count : undefined, tabBarBadgeStyle: { backgroundColor: colors.blushDark, color: colors.white, fontSize: 9 }, tabBarIcon: ({ color }) => <ShopIcon name="cart" color={(color ?? colors.muted) as string} /> }} />
      <Tabs.Screen name="wishlist" options={{ title: 'Wishlist', tabBarIcon: ({ color }) => <ShopIcon name="wishlist" color={(color ?? colors.muted) as string} /> }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: ({ color }) => <ShopIcon name="account" color={(color ?? colors.muted) as string} /> }} />
    </Tabs>
  );
}
