import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, shadow, spacing } from '../theme/tokens';

const TOAST_DURATION_MS = 2200;

export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timeout.current) clearTimeout(timeout.current);
  }, []);

  const showToast = useCallback((nextMessage: string) => {
    if (timeout.current) clearTimeout(timeout.current);
    setMessage(nextMessage);
    timeout.current = setTimeout(() => {
      setMessage(null);
      timeout.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  return { message, showToast };
}

export function ToastNotice({ message }: { message: string | null }) {
  const insets = useSafeAreaInsets();
  if (!message) return null;

  return (
    <View pointerEvents="none" style={[styles.host, { bottom: insets.bottom + spacing.md }]}>
      <View style={styles.notice}>
        <Text accessibilityRole="alert" style={styles.text}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center', zIndex: 1000 },
  notice: { maxWidth: '100%', backgroundColor: colors.ink, borderRadius: radii.pill, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, ...shadow.card },
  text: { color: colors.white, fontSize: 13, fontWeight: '600', textAlign: 'center' },
});
