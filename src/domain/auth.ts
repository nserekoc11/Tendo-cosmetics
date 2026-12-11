export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string) {
  const email = normalizeEmail(value);
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

const allowedReturnPaths = ['/checkout', '/orders', '/owner', '/(tabs)/account', '/addresses'] as const;
export type AuthReturnPath = (typeof allowedReturnPaths)[number] | '/(tabs)';

export function safeAuthReturnPath(value: unknown) {
  return typeof value === 'string' && allowedReturnPaths.some((path) => path === value) ? value as AuthReturnPath : '/(tabs)';
}
