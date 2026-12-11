import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useShop } from '../data/store';
import { supabase } from '../data/supabase';
import { isValidEmail, normalizeEmail, safeAuthReturnPath } from '../domain/auth';
import { colors, radii, spacing } from '../theme/tokens';
import { PillButton, pageStyles } from '../components/ui';

export default function AuthScreen() {
  const { user, authReady, ownerAccess, configured, signIn, signUp, resendConfirmation, signOut } = useShop();
  const params = useLocalSearchParams<{ returnTo?: string }>();
  const returnTo = safeAuthReturnPath(params.returnTo);
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const googleAttemptRef = useRef(false);
  const googleLinkingDiagnosticRef = useRef<{ remove: () => void } | null>(null);
  const googleAppStateDiagnosticRef = useRef<{ remove: () => void } | null>(null);
  const googlePendingDiagnosticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const googleBrowserPendingRef = useRef(false);

  const setNotice = (text: string, isError = false) => { setMessage(text); setMessageIsError(isError); };

  useEffect(() => () => {
    googleLinkingDiagnosticRef.current?.remove();
    googleLinkingDiagnosticRef.current = null;
    googleAppStateDiagnosticRef.current?.remove();
    googleAppStateDiagnosticRef.current = null;
    if (googlePendingDiagnosticTimerRef.current) {
      clearTimeout(googlePendingDiagnosticTimerRef.current);
      googlePendingDiagnosticTimerRef.current = null;
    }
  }, []);

  const submit = async () => {
    if (busy || googleAttemptRef.current) return;
    const normalizedEmail = normalizeEmail(email);
    if (!configured) { setNotice('Account services are not available right now. Please try again later.', true); return; }
    if (registering && !name.trim()) { setNotice('Enter your name to create an account.', true); return; }
    if (!isValidEmail(normalizedEmail)) { setNotice('Enter a valid email address, such as name@example.com.', true); return; }
    if (password.length < 8) { setNotice('Your password must be at least 8 characters.', true); return; }

    setBusy(true);
    setNotice('');
    try {
      const result = registering
        ? await signUp(name, normalizedEmail, password, returnTo)
        : await signIn(normalizedEmail, password);
      if (result.status === 'error') {
        if (result.reason === 'already_exists') {
          setRegistering(false);
          setPassword('');
          setNotice('An account may already exist for this email. Try signing in or use another email.', true);
        } else if (result.reason === 'credentials') setNotice('Email or password is incorrect. If you have not verified your email, check your inbox or resend the confirmation.', true);
        else if (result.reason === 'network') setNotice('Could not reach the account service. Check your connection and try again.', true);
        else setNotice(registering ? 'We could not create your account. Check your details and try again.' : 'We could not sign you in. Please try again.', true);
      } else if (result.status === 'pending') {
        setPendingEmail(normalizedEmail);
        setPassword('');
      } else {
        setPendingEmail(null);
        router.replace(returnTo);
      }
    } catch {
      setNotice('Something went wrong while contacting the account service. Please try again.', true);
    } finally { setBusy(false); }
  };

  const signInWithGoogle = async () => {
    if (busy || googleAttemptRef.current) return;
    if (!configured || !supabase) {
      setNotice('Account services are not available right now. Please try again later.', true);
      return;
    }
    const client = supabase;

    googleAttemptRef.current = true;
    setGoogleBusy(true);
    setNotice('');
    try {
      const redirectTo = Linking.createURL('auth/callback', { queryParams: { returnTo, authProvider: 'google' } });
      console.warn('[GOOGLE-AUTH-DEBUG] Supabase OAuth request started');
      const { data, error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error || !data.url) {
        console.warn('[GOOGLE-AUTH-DEBUG] Supabase OAuth request failed', {
          errorName: error?.name ?? null,
          hasAuthorizationUrl: Boolean(data.url),
        });
        googleAttemptRef.current = false;
        setGoogleBusy(false);
        setNotice('Google sign-in could not be started. Check your connection and try again.', true);
        return;
      }

      try {
        const authorizationUrl = new URL(data.url);
        const returnedRedirect = authorizationUrl.searchParams.get('redirect_to');
        const redirectUrl = returnedRedirect ? new URL(returnedRedirect) : null;
        console.warn('[GOOGLE-AUTH-DEBUG] Supabase authorization URL inspected', {
          host: authorizationUrl.host,
          path: authorizationUrl.pathname,
          provider: authorizationUrl.searchParams.get('provider'),
          redirectScheme: redirectUrl?.protocol ?? null,
          redirectHost: redirectUrl?.host ?? null,
          redirectPath: redirectUrl?.pathname ?? null,
          redirectMatchesRequest: returnedRedirect === redirectTo,
        });
      } catch {
        console.warn('[GOOGLE-AUTH-DEBUG] Supabase authorization URL could not be parsed');
      }

      googleLinkingDiagnosticRef.current?.remove();
      googleAppStateDiagnosticRef.current?.remove();
      if (googlePendingDiagnosticTimerRef.current) clearTimeout(googlePendingDiagnosticTimerRef.current);

      googleLinkingDiagnosticRef.current = Linking.addEventListener('url', ({ url }) => {
        let usesTendoScheme = false;
        let callbackPathMatches = false;
        let hasAuthorizationCode = false;
        let hasOAuthError = false;
        try {
          const receivedUrl = new URL(url);
          usesTendoScheme = receivedUrl.protocol === 'tendocosmetics:';
          callbackPathMatches = receivedUrl.pathname === '/auth/callback';
          const receivedParams = new URLSearchParams(receivedUrl.search);
          new URLSearchParams(receivedUrl.hash.replace(/^#/, '')).forEach((value, key) => receivedParams.set(key, value));
          hasAuthorizationCode = receivedParams.has('code') || receivedParams.has('token_hash') || receivedParams.has('token') || receivedParams.has('access_token');
          hasOAuthError = receivedParams.has('error') || receivedParams.has('error_code');
        } catch {}
        console.warn('[GOOGLE-AUTH-DEBUG] Android delivered a deep-link URL event', {
          usesTendoScheme,
          callbackPathMatches,
          matchesExpectedRedirectPrefix: url.startsWith(redirectTo),
          hasAuthorizationCode,
          hasOAuthError,
        });
      });

      googleAppStateDiagnosticRef.current = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active' || nextState === 'background' || nextState === 'inactive') {
          console.warn('[GOOGLE-AUTH-DEBUG] AppState changed during OAuth authentication session', {
            state: nextState,
          });
        }
      });

      googleBrowserPendingRef.current = true;
      googlePendingDiagnosticTimerRef.current = setTimeout(() => {
        if (!googleBrowserPendingRef.current) return;
        console.warn('[GOOGLE-AUTH-DEBUG] OAuth authentication session remains pending', {
          elapsedMs: 30000,
        });
      }, 30000);

      console.warn('[GOOGLE-AUTH-DEBUG] OAuth authentication session started');
      let result: Awaited<ReturnType<typeof WebBrowser.openAuthSessionAsync>>;
      try {
        result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      } catch (error) {
        googleBrowserPendingRef.current = false;
        googleLinkingDiagnosticRef.current?.remove();
        googleLinkingDiagnosticRef.current = null;
        googleAppStateDiagnosticRef.current?.remove();
        googleAppStateDiagnosticRef.current = null;
        if (googlePendingDiagnosticTimerRef.current) {
          clearTimeout(googlePendingDiagnosticTimerRef.current);
          googlePendingDiagnosticTimerRef.current = null;
        }
        console.warn('[GOOGLE-AUTH-DEBUG] OAuth authentication session rejected', {
          errorName: error instanceof Error ? error.name : 'unknown',
        });
        throw error;
      }
      googleBrowserPendingRef.current = false;
      googleLinkingDiagnosticRef.current?.remove();
      googleLinkingDiagnosticRef.current = null;
      googleAppStateDiagnosticRef.current?.remove();
      googleAppStateDiagnosticRef.current = null;
      if (googlePendingDiagnosticTimerRef.current) {
        clearTimeout(googlePendingDiagnosticTimerRef.current);
        googlePendingDiagnosticTimerRef.current = null;
      }
      console.warn('[GOOGLE-AUTH-DEBUG] OAuth authentication session resolved', {
        outcome: 'resolved',
        resultType: result.type,
        hasReturnedUrl: result.type === 'success' && typeof result.url === 'string',
      });
      if (result.type === 'success') {
        const returnedUrl = new URL(result.url);
        const expectedUrl = new URL(Linking.createURL('auth/callback'));
        const callbackParams = new URLSearchParams(returnedUrl.search);
        new URLSearchParams(returnedUrl.hash.replace(/^#/, '')).forEach((value, key) => callbackParams.set(key, value));
        const callbackMatches = returnedUrl.protocol === expectedUrl.protocol
          && returnedUrl.host === expectedUrl.host
          && returnedUrl.pathname === expectedUrl.pathname;
        console.warn('[GOOGLE-AUTH-DEBUG] OAuth authentication session returned', {
          callbackMatches,
          hasAuthorizationCode: callbackParams.has('code'),
          hasOAuthError: callbackParams.has('error') || callbackParams.has('error_code'),
        });
        if (!callbackMatches) {
          setNotice('Google sign-in returned an unexpected link. Please try again.', true);
        }
      } else if (result.type === 'cancel' || result.type === 'dismiss') {
        console.warn('[GOOGLE-AUTH-DEBUG] OAuth authentication session cancelled or dismissed', {
          resultType: result.type,
        });
        setNotice('Google sign-in was cancelled. You can try again whenever you are ready.');
      } else {
        console.warn('[GOOGLE-AUTH-DEBUG] OAuth authentication session did not complete', {
          resultType: result.type,
        });
        setNotice('Google sign-in could not be completed. Please try again.', true);
      }
      googleAttemptRef.current = false;
      setGoogleBusy(false);
    } catch (error) {
      googleBrowserPendingRef.current = false;
      googleLinkingDiagnosticRef.current?.remove();
      googleLinkingDiagnosticRef.current = null;
      googleAppStateDiagnosticRef.current?.remove();
      googleAppStateDiagnosticRef.current = null;
      if (googlePendingDiagnosticTimerRef.current) {
        clearTimeout(googlePendingDiagnosticTimerRef.current);
        googlePendingDiagnosticTimerRef.current = null;
      }
      console.warn('[GOOGLE-AUTH-DEBUG] OAuth authentication session failed', {
        errorName: error instanceof Error ? error.name : 'unknown',
      });
      googleAttemptRef.current = false;
      setGoogleBusy(false);
      setNotice('Google sign-in could not be completed. Check your connection and try again.', true);
    }
  };

  const resend = async () => {
    if (!pendingEmail) return;
    setBusy(true);
    setNotice('');
    const sent = await resendConfirmation(pendingEmail, returnTo);
    setBusy(false);
    setNotice(sent
      ? 'If this account can receive a confirmation email, a new link has been sent. Check your inbox and spam folder.'
      : 'We could not send a confirmation email. Check your connection and try again.');
    setMessageIsError(!sent);
  };

  const leavePending = () => { setPendingEmail(null); setRegistering(false); setNotice(''); };

  return <ScrollView style={pageStyles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={pageStyles.eyebrow}>YOUR TENDO ACCOUNT</Text>
    <Text style={pageStyles.title}>{!authReady ? 'Restoring your account' : pendingEmail ? 'Verify your email' : user ? 'You are signed in' : registering ? 'Create your account' : 'Welcome back'}</Text>
    {!authReady ? <Text style={[pageStyles.body, { marginTop: 8 }]}>Checking your saved sign-in session…</Text> : pendingEmail ? <>
      <Text style={[pageStyles.body, { marginTop: 8 }]}>We sent a confirmation link to {pendingEmail}. Open it on this device to verify your address and finish signing in.</Text>
      <Text style={styles.note}>Email format checks help catch typing mistakes. Only the confirmation link can verify that the address belongs to you.</Text>
      {message ? <Text accessibilityRole="alert" style={messageIsError ? styles.error : styles.note}>{message}</Text> : null}
      <PillButton title={busy ? 'Please wait…' : 'Resend confirmation email'} disabled={busy || !configured} onPress={resend} />
      <Pressable onPress={leavePending} style={styles.switch}><Text style={styles.switchText}>Use a different email or sign in</Text></Pressable>
    </> : user ? <>
      <Text style={[pageStyles.body, { marginTop: 8 }]}>{user.email}</Text>
      <Text style={styles.note}>Your customer or owner access is determined by the store database.</Text>
      {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
      <PillButton title="Sign out" onPress={async () => { await signOut(); router.replace('/(tabs)'); }} />
    </> : <>
      {!configured ? <Text style={styles.error}>Account services are not configured. Please try again later.</Text> : null}
      {ownerAccess === 'unavailable' ? <Text style={styles.error}>Could not restore your account access. Check your connection and try again.</Text> : null}
      {message ? <Text accessibilityRole="alert" style={messageIsError ? styles.error : styles.note}>{message}</Text> : null}
      {registering ? <Field label="Full name" value={name} onChangeText={setName} autoCapitalize="words" /> : null}
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!passwordVisible} onToggleSecureTextEntry={() => setPasswordVisible((visible) => !visible)} toggleLabel={passwordVisible ? 'Hide password' : 'Show password'} toggleText={passwordVisible ? 'Hide' : 'Show'} />
      <PillButton title={busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'} disabled={busy || googleBusy || !configured} onPress={submit} />
      {!registering ? <>
        <View style={styles.divider}><View style={styles.dividerLine} /><Text style={styles.dividerText}>OR</Text><View style={styles.dividerLine} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Continue with Google" accessibilityState={{ disabled: busy || googleBusy }} disabled={busy || googleBusy || !configured} onPress={() => void signInWithGoogle()} style={[styles.googleButton, (busy || googleBusy || !configured) && styles.googleButtonDisabled]}>
          <Text style={styles.googleMark}>G</Text>
          <Text style={styles.googleButtonText}>{googleBusy ? 'Connecting to Google…' : 'Continue with Google'}</Text>
        </Pressable>
      </> : null}
      <Pressable disabled={busy || googleBusy} onPress={() => { setRegistering((value) => !value); setNotice(''); }} style={styles.switch}>
        <Text style={styles.switchText}>{registering ? 'Already have an account? Sign in' : 'New to Tendo? Create an account'}</Text>
      </Pressable>
    </>}
  </ScrollView>;
}

function Field(props: { label: string; value: string; onChangeText: (value: string) => void; secureTextEntry?: boolean; onToggleSecureTextEntry?: () => void; toggleLabel?: string; toggleText?: string; keyboardType?: 'default' | 'email-address'; autoCapitalize?: 'none' | 'words' }) {
  return <View><Text style={pageStyles.label}>{props.label}</Text><View style={props.onToggleSecureTextEntry ? styles.passwordRow : undefined}><TextInput value={props.value} onChangeText={props.onChangeText} secureTextEntry={props.secureTextEntry} keyboardType={props.keyboardType} autoCapitalize={props.autoCapitalize} autoCorrect={false} style={[pageStyles.field, props.onToggleSecureTextEntry && styles.passwordInput]} />{props.onToggleSecureTextEntry ? <Pressable accessibilityRole="button" accessibilityLabel={props.toggleLabel} accessibilityState={{ selected: !props.secureTextEntry }} onPress={props.onToggleSecureTextEntry} style={styles.passwordToggle}><Text style={styles.passwordToggleText}>{props.toggleText}</Text></Pressable> : null}</View></View>;
}
const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: 12 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18, marginVertical: 12 },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: 12, borderRadius: radii.md, fontSize: 12, lineHeight: 18 },
  switch: { alignItems: 'center', padding: 14 },
  switchText: { color: colors.blushDark, fontSize: 12, fontWeight: '700' },
  passwordRow: { flexDirection: 'row', alignItems: 'center', position: 'relative' },
  passwordInput: { flex: 1, paddingRight: 75 },
  passwordToggle: { position: 'absolute', right: 12, minWidth: 52, alignItems: 'center', paddingVertical: 10 },
  passwordToggleText: { color: colors.blushDark, fontSize: 12, fontWeight: '700' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 1 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.line },
  dividerText: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  googleButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: radii.pill, paddingHorizontal: spacing.lg },
  googleButtonDisabled: { opacity: 0.55 },
  googleMark: { color: '#4285F4', fontSize: 20, fontWeight: '700' },
  googleButtonText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
});
