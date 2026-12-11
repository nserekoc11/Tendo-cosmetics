import React, { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Link, router } from "expo-router";
import { useShop } from "../../data/store";
import { formatUgx } from "../../domain/format";
import { colors, radii, spacing } from "../../theme/tokens";
import {
  PillButton,
  SafeAreaScrollView,
  pageStyles,
} from "../../components/ui";

export default function AccountScreen() {
  const {
    state,
    ready: catalogReady,
    user,
    authReady,
    isOwner,
    ownerAccess,
    signOut,
    retryOwnerAccess,
    customerDataReady,
    recentlyViewedIds,
    customerDataError,
  } = useShop();
  const [retryingAccess, setRetryingAccess] = useState(false);
  const [accessMessage, setAccessMessage] = useState<string | null>(null);
  const customerOrders = user
    ? state.orders.filter((order) => order.customerId === user.id)
    : [];
  const profileName =
    typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : "";

  const handleSignOut = async () => {
    const error = await signOut();
    if (error) {
      Alert.alert("Could not sign out", error);
      return;
    }
  };
  const retryAccess = async () => {
    setRetryingAccess(true);
    setAccessMessage(null);
    const error = await retryOwnerAccess();
    setRetryingAccess(false);
    if (error) setAccessMessage(error);
  };

  return (
    <SafeAreaScrollView contentContainerStyle={styles.content}>
      <Text style={pageStyles.eyebrow}>YOUR TENDO ACCOUNT</Text>
      <Text style={pageStyles.title}>Account</Text>

      {!authReady ? (
        <View style={styles.profileCard}>
          <Text style={styles.muted}>Checking your saved account…</Text>
        </View>
      ) : user ? (
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profileName || user.email || "T").slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>
              {profileName || "Tendo customer"}
            </Text>
            <Text style={styles.muted}>{user.email}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.guestCard}>
          <Text style={styles.guestTitle}>Welcome to Tendo</Text>
          <Text style={styles.muted}>
            Sign in to see your orders and account details, or create an account
            to get started.
          </Text>
          <PillButton
            title="Sign in / Sign up"
            onPress={() =>
              router.push({
                pathname: "/auth",
                params: { returnTo: "/(tabs)/account" },
              })
            }
          />
        </View>
      )}

      <Text style={styles.sectionTitle}>Your account</Text>
      <AccountRow
        title="My Orders / Recent Orders"
        detail={
          user
            ? `${customerOrders.length} orders`
            : "Sign in to view order history"
        }
        onPress={() => router.push("/orders")}
      />
      <AccountRow
        title="Wishlist"
        detail="Your saved products"
        onPress={() => router.push("/wishlist")}
      />
      <AccountRow
        title="Address Book"
        detail="Manage delivery addresses"
        onPress={() => router.push("/addresses")}
        last
      />

      <Text style={styles.sectionTitle}>Recently Viewed</Text>
      {customerDataError ? (
        <Text style={styles.storageMessage}>{customerDataError}</Text>
      ) : null}
      {!customerDataReady || !catalogReady ? (
        <Text style={styles.muted}>Loading your recently viewed products…</Text>
      ) : recentlyViewedIds.length === 0 ? (
        <View style={styles.emptyRecent}>
          <Text style={styles.muted}>
            Products you open will appear here so you can find them again.
          </Text>
        </View>
      ) : (
        recentlyViewedIds.map((id) => {
          const product = state.products.find((item) => item.id === id);
          const available = Boolean(
            product && product.isActive && !product.isArchived,
          );
          return available && product ? (
            <Link
              key={id}
              href={{ pathname: "/product/[id]", params: { id } }}
              asChild
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open recently viewed ${product.name}`}
                style={styles.recentItem}
              >
                <Image
                  source={{ uri: product.imageUrl }}
                  style={styles.recentImage}
                />
                <View style={styles.recentCopy}>
                  <Text style={styles.rowTitle} numberOfLines={2}>
                    {product.name}
                  </Text>
                  <Text style={styles.rowDetail}>
                    {formatUgx(product.sellingPrice)}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            </Link>
          ) : (
            <View key={id} style={[styles.recentItem, styles.unavailableItem]}>
              <View style={[styles.recentImage, styles.missingImage]}>
                <Text style={styles.missingMark}>♡</Text>
              </View>
              <View style={styles.recentCopy}>
                <Text style={styles.rowTitle}>Product no longer available</Text>
                <Text style={styles.rowDetail}>
                  It may have been removed from the shop.
                </Text>
              </View>
            </View>
          );
        })
      )}

      {user ? (
        <>
          {isOwner && ownerAccess === "owner" ? (
            <View style={styles.ownerCard}>
              <Text style={styles.ownerTitle}>Store management</Text>
              <Text style={styles.muted}>
                Manage products, stock, orders, and payment confirmations.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open owner dashboard"
                onPress={() => router.push("/owner")}
                style={styles.ownerLink}
              >
                <Text style={styles.ownerLinkText}>Open owner dashboard</Text>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            </View>
          ) : null}
          {ownerAccess === "unavailable" ? (
            <View style={styles.ownerCard}>
              <Text style={styles.ownerTitle}>
                Store access check needs a retry
              </Text>
              <Text style={styles.muted}>
                Your account is signed in, but the database role could not be
                checked. Retry when your connection is available.
              </Text>
              {accessMessage ? (
                <Text style={styles.storageMessage}>{accessMessage}</Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry store access check"
                disabled={retryingAccess}
                onPress={() => void retryAccess()}
                style={styles.ownerLink}
              >
                <Text style={styles.ownerLinkText}>
                  {retryingAccess ? "Checking access…" : "Retry access check"}
                </Text>
              </Pressable>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleSignOut()}
            style={styles.signOut}
          >
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </>
      ) : null}
    </SafeAreaScrollView>
  );
}

function AccountRow({
  title,
  detail,
  onPress,
  last = false,
}: {
  title: string;
  detail: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, last && styles.lastRow]}
    >
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 42 },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: 16,
    marginTop: spacing.lg,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.blushSoft,
  },
  avatarText: { color: colors.blushDark, fontSize: 20, fontWeight: "700" },
  profileCopy: { flex: 1 },
  profileName: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  guestCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: 16,
    gap: 10,
    marginTop: spacing.lg,
  },
  guestTitle: { color: colors.ink, fontSize: 17, fontWeight: "700" },
  sectionTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "700",
    marginTop: spacing.xl,
    marginBottom: 9,
  },
  row: {
    minHeight: 65,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  lastRow: {
    borderBottomWidth: 0,
    borderBottomLeftRadius: radii.md,
    borderBottomRightRadius: radii.md,
  },
  rowCopy: { flex: 1 },
  rowTitle: { color: colors.ink, fontSize: 13, fontWeight: "600" },
  rowDetail: { color: colors.muted, fontSize: 11, marginTop: 4 },
  storageMessage: {
    color: colors.warning,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 8,
  },
  emptyRecent: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: 15,
  },
  recentItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: 10,
    marginTop: 8,
  },
  unavailableItem: { opacity: 0.7 },
  recentImage: {
    width: 55,
    height: 62,
    borderRadius: radii.sm,
    backgroundColor: colors.blushSoft,
  },
  missingImage: { alignItems: "center", justifyContent: "center" },
  missingMark: { color: colors.blushDark, fontSize: 21 },
  recentCopy: { flex: 1 },
  chevron: {
    color: colors.blushDark,
    fontSize: 25,
    lineHeight: 27,
    paddingHorizontal: 3,
  },
  ownerCard: {
    backgroundColor: colors.blushSoft,
    borderRadius: radii.md,
    padding: 15,
    marginTop: spacing.xl,
  },
  ownerTitle: {
    color: colors.blushDark,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 5,
  },
  ownerLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
  },
  ownerLinkText: { color: colors.blushDark, fontSize: 12, fontWeight: "700" },
  signOut: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.pill,
    marginTop: spacing.xl,
  },
  signOutText: { color: colors.blushDark, fontSize: 13, fontWeight: "700" },
});
