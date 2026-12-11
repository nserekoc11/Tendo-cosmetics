import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { useShop } from '../../data/store';
import { supabase } from '../../data/supabase';
import { safeAuthReturnPath } from '../../domain/auth';
import { PillButton, pageStyles } from '../../components/ui';
import { spacing } from '../../theme/tokens';

type CallbackState = 'working' | 'success' | 'expired' | 'error' | 'cancelled';
const CALLBACK_TIMEOUT_MS = 30000;

function paramsFromUrl(url: string) {
  const parsed = new URL(url);
  const values = new URLSearchParams(parsed.search);
  const hash = parsed.hash.replace(/^#/, '');
  new URLSearchParams(hash).forEach((value, key) => values.set(key, value));
  return values;
}

function safeDiagnosticCode(value: string | null | undefined) {
  if (!value) return null;
  return /^[a-z][a-z0-9_.-]{0,47}$/i.test(value) ? value : 'unrecognized';
}

function safeDiagnosticMessage(value: string | null | undefined) {
  if (!value) return 'No error message provided.';
  const message = value.toLowerCase();
  if (/redirect_uri|redirect url|redirect uri/.test(message)) return 'Redirect URL was rejected.';
  if (/access_denied|cancelled|user_cancelled/.test(message)) return 'Authorization was denied or cancelled.';
  if (/invalid_grant|invalid.*code|expired/.test(message)) return 'Authorization code was invalid or expired.';
  if (/network|fetch|timeout|connection/.test(message)) return 'Network request failed.';
  if (/not enabled|provider.*disabled|unsupported provider/.test(message)) return 'Provider configuration was rejected.';
  return 'Authentication failed; details withheld.';
}

console.warn('[GOOGLE-AUTH-DEBUG] callback-runtime-marker-20261211', { route: 'auth/callback' });

export default function AuthCallbackScreen() {
  const url = Linking.useURL();
  const { authReady, ownerAccess, user } = useShop();
  const routeParams = useLocalSearchParams<{ returnTo?: string; authProvider?: string; code?: string; token_hash?: string; token?: string; type?: string; email?: string; access_token?: string; refresh_token?: string; error?: string; error_code?: string; error_description?: string }>();
  const { returnTo: routeReturnTo, authProvider: routeAuthProvider, code: routeCode, token_hash: routeTokenHash, token: routeToken, type: routeType, email: routeEmail, access_token: routeAccessToken, refresh_token: routeRefreshToken, error: routeError, error_code: routeErrorCode, error_description: routeErrorDescription } = routeParams;
  const destination = safeAuthReturnPath(routeReturnTo);
  const [status, setStatus] = useState<CallbackState>('working');
  const [returnTo, setReturnTo] = useState(destination);
  const [googleFlow, setGoogleFlow] = useState(routeAuthProvider === 'google');
  const processedCredential = useRef<string | null>(null);
  const mounted = useRef(false);
  const redirected = useRef(false);
  const callbackInstanceId = useId();

  useLayoutEffect(() => {
    mounted.current = true;
    console.warn('[GOOGLE-AUTH-DEBUG] callback route mounted', { route: 'auth/callback' });
    return () => { mounted.current = false; };
  }, []);

  useLayoutEffect(() => {
    if (status === 'error') {
      console.warn('[GOOGLE-AUTH-DEBUG] Google callback error screen rendered', {
        state: status,
        googleFlow,
      });
    }
  }, [googleFlow, status]);

  useLayoutEffect(() => {
    let hasCallbackCode = Boolean(routeCode);
    let hasOAuthError = Boolean(routeError || routeErrorCode);
    if (url) {
      try {
        const parsedParams = paramsFromUrl(url);
        hasCallbackCode ||= Boolean(parsedParams.get('code') || parsedParams.get('token_hash') || parsedParams.get('token') || parsedParams.get('access_token'));
        hasOAuthError ||= Boolean(parsedParams.get('error') || parsedParams.get('error_code'));
      } catch {}
    }
    console.warn('[GOOGLE-AUTH-DEBUG] callback render state', {
      googleFlow,
      hasCallbackCode,
      hasOAuthError,
      status,
    });
  }, [googleFlow, routeCode, routeError, routeErrorCode, status, url]);

  useEffect(() => {
    if (status !== 'working') return;
    console.warn('[GOOGLE-AUTH-DEBUG] callback watchdog armed');
    const timer = setTimeout(() => {
      console.warn('[GOOGLE-AUTH-DEBUG] callback watchdog expired', { reason: 'callback_timeout' });
      setStatus('error');
    }, CALLBACK_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    console.warn('[GOOGLE-AUTH-DEBUG] callback parameters received', {
      hasUrl: Boolean(url),
      hasRouteCode: Boolean(routeCode),
      hasRouteTokenHash: Boolean(routeTokenHash),
      hasRouteToken: Boolean(routeToken),
      hasRouteAccessToken: Boolean(routeAccessToken),
      hasRouteOAuthError: Boolean(routeError || routeErrorCode),
      hasRouteOAuthErrorDescription: Boolean(routeErrorDescription),
      routeOAuthErrorCode: safeDiagnosticCode(routeErrorCode ?? routeError),
      routeOAuthErrorMessage: safeDiagnosticMessage(routeErrorDescription),
      hasGoogleMarker: routeAuthProvider === 'google',
    });
    const callbackParams = { returnTo: routeReturnTo, authProvider: routeAuthProvider, code: routeCode, token_hash: routeTokenHash, token: routeToken, type: routeType, email: routeEmail, access_token: routeAccessToken, refresh_token: routeRefreshToken, error: routeError, error_code: routeErrorCode, error_description: routeErrorDescription };
    const hasRouteCredential = Boolean(routeCode || routeTokenHash || routeToken || routeAccessToken);
    const sourceUrl = hasRouteCredential
      ? `tendocosmetics://auth/callback?${new URLSearchParams(Object.entries(callbackParams).filter((entry): entry is [string, string] => typeof entry[1] === 'string')).toString()}`
      : url;
    if (!sourceUrl) {
      console.warn('[GOOGLE-AUTH-DEBUG] no callback URL or route credential available yet', {
        hasRouteOAuthError: Boolean(routeError || routeErrorCode),
        hasRouteOAuthErrorDescription: Boolean(routeErrorDescription),
      });
      return;
    }

    let params: URLSearchParams;
    try {
      params = paramsFromUrl(sourceUrl);
    } catch (error) {
      console.warn('[GOOGLE-AUTH-DEBUG] callback URL parsing failed', {
        errorName: error instanceof Error ? error.name : 'unknown',
      });
      console.warn('[GOOGLE-AUTH-DEBUG] callback state transition to error', { reason: 'url_parse_failed' });
      if (mounted.current) setStatus('error');
      return;
    }

    const authCode = params.get('code');
    const tokenHash = params.get('token_hash');
    const token = params.get('token');
    const accessToken = params.get('access_token');
    const oauthErrorCode = params.get('error_code') ?? params.get('error');
    const oauthErrorDescription = params.get('error_description');
    const credential = authCode ?? tokenHash ?? token ?? accessToken ?? sourceUrl;
    const credentialType = authCode ? 'authorization_code' : tokenHash ? 'token_hash' : token ? 'token' : accessToken ? 'access_token' : 'none';
    console.warn('[GOOGLE-AUTH-DEBUG] callback credentials and OAuth errors inspected', {
      hasAuthorizationCode: Boolean(authCode),
      credentialType,
      hasOAuthError: Boolean(oauthErrorCode),
      hasOAuthErrorDescription: Boolean(oauthErrorDescription),
      oauthErrorCode: safeDiagnosticCode(oauthErrorCode),
      oauthErrorMessage: safeDiagnosticMessage(oauthErrorDescription),
    });
    if (processedCredential.current === credential) {
      console.warn('[GOOGLE-AUTH-DEBUG] duplicate callback credential ignored');
      return;
    }
    processedCredential.current = credential;

    const process = async () => {
      let timeout: ReturnType<typeof setTimeout> | null = null;
      try {
        console.warn('[GOOGLE-AUTH-DEBUG] callback processing started');
        const target = safeAuthReturnPath(params.get('returnTo') ?? routeReturnTo);
        setReturnTo(target);
        const isGoogleFlow = params.get('authProvider') === 'google' || routeAuthProvider === 'google';
        setGoogleFlow(isGoogleFlow);
        setStatus('working');
        if (oauthErrorCode) {
          console.warn('[GOOGLE-AUTH-DEBUG] provider returned an OAuth error', {
            oauthErrorCode: safeDiagnosticCode(oauthErrorCode),
            oauthErrorMessage: safeDiagnosticMessage(oauthErrorDescription),
          });
          if (!/access_denied|cancelled|user_cancelled/i.test(oauthErrorCode) && !/expired|otp_expired|link_expired|invalid/i.test(oauthErrorCode)) {
            console.warn('[GOOGLE-AUTH-DEBUG] callback state transition to error', { reason: 'provider_oauth_error' });
          }
          if (mounted.current) setStatus(isGoogleFlow && /access_denied|cancelled|user_cancelled/i.test(oauthErrorCode) ? 'cancelled' : /expired|otp_expired|link_expired|invalid/i.test(oauthErrorCode) ? 'expired' : 'error');
          return;
        }
        if (!supabase) {
          console.warn('[GOOGLE-AUTH-DEBUG] Supabase client unavailable');
          console.warn('[GOOGLE-AUTH-DEBUG] callback state transition to error', { reason: 'supabase_client_unavailable' });
          if (mounted.current) setStatus('error');
          return;
        }

        const otpType = params.get('type');
        const refreshToken = params.get('refresh_token');
        if (!authCode && !(tokenHash && otpType) && !(token && otpType && params.get('email')) && !(accessToken && refreshToken)) {
          console.warn('[GOOGLE-AUTH-DEBUG] callback credential is missing or incomplete');
          console.warn('[GOOGLE-AUTH-DEBUG] callback state transition to error', { reason: 'missing_or_incomplete_credential' });
          if (mounted.current) setStatus('error');
          return;
        }
        timeout = setTimeout(() => {
          console.warn('[GOOGLE-AUTH-DEBUG] session exchange watchdog expired', { reason: 'session_exchange_timeout' });
          console.warn('[GOOGLE-AUTH-DEBUG] callback state transition to error', { reason: 'session_exchange_timeout' });
          if (mounted.current) setStatus('error');
        }, CALLBACK_TIMEOUT_MS);
        console.warn('[GOOGLE-AUTH-DEBUG] session exchange watchdog armed');
        if (authCode) console.warn('[GOOGLE-AUTH-DEBUG] exchangeCodeForSession started');
        const result = authCode
          ? await supabase.auth.exchangeCodeForSession(authCode)
          : tokenHash && otpType
            ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType })
            : token && otpType
              ? params.get('email')
                ? await supabase.auth.verifyOtp({ token, type: otpType, email: params.get('email')! })
                : null
          : accessToken && refreshToken
            ? await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
            : null;
        if (!result || result.error) {
          console.warn('[GOOGLE-AUTH-DEBUG] credential exchange failed', {
            hasResult: Boolean(result),
            errorName: result?.error?.name ?? null,
            errorCode: safeDiagnosticCode(result?.error?.code),
            errorStatus: typeof result?.error?.status === 'number' ? result.error.status : null,
            errorMessage: safeDiagnosticMessage(result?.error?.message),
          });
          if (result?.error?.name === 'AuthRetryableFetchError') {
            console.warn('[GOOGLE-AUTH-DEBUG] callback state transition to error', { reason: 'credential_exchange_retryable_error' });
          }
          if (mounted.current) setStatus(result?.error?.name === 'AuthRetryableFetchError' ? 'error' : 'expired');
          return;
        }
        if (authCode) console.warn('[GOOGLE-AUTH-DEBUG] exchangeCodeForSession succeeded');
        console.warn('[GOOGLE-AUTH-DEBUG] Supabase session result', {
          hasSession: Boolean(result.data.session),
          hasUser: Boolean(result.data.user),
        });
        const verifiedUser = result.data.user;
        if (!verifiedUser?.email_confirmed_at && !verifiedUser?.confirmed_at) {
          console.warn('[GOOGLE-AUTH-DEBUG] authenticated user did not meet confirmation requirement');
          await supabase.auth.signOut();
          console.warn('[GOOGLE-AUTH-DEBUG] callback state transition to error', { reason: 'user_confirmation_requirement_not_met' });
          if (mounted.current) setStatus('error');
          return;
        }
        console.warn('[GOOGLE-AUTH-DEBUG] callback processing completed successfully');
        if (mounted.current) setStatus('success');
      } catch (error) {
        console.warn('[GOOGLE-AUTH-DEBUG] callback processing threw an error', {
          errorName: error instanceof Error ? error.name : 'unknown',
          errorMessage: safeDiagnosticMessage(error instanceof Error ? error.message : null),
        });
        console.warn('[GOOGLE-AUTH-DEBUG] callback state transition to error', { reason: 'callback_processing_threw' });
        if (mounted.current) setStatus('error');
      } finally {
        if (timeout) clearTimeout(timeout);
      }
    };
    void process();
  }, [url, routeReturnTo, routeAuthProvider, routeCode, routeTokenHash, routeToken, routeType, routeEmail, routeAccessToken, routeRefreshToken, routeError, routeErrorCode, routeErrorDescription]);

  useEffect(() => {
    if (status !== 'success') return;
    console.warn('[GOOGLE-AUTH-DEBUG] waiting for store authentication state', {
      authReady,
      hasUser: Boolean(user),
      ownerAccess,
    });
    if (!authReady || !user || ownerAccess === 'loading' || redirected.current) return;
    redirected.current = true;
    console.warn('[GOOGLE-AUTH-DEBUG] final navigation started');
    router.replace(returnTo);
  }, [authReady, ownerAccess, returnTo, status, user]);

  const title = googleFlow
    ? status === 'working' ? 'Completing Google sign-in' : status === 'success' ? 'Signed in with Google' : status === 'cancelled' ? 'Google sign-in cancelled' : status === 'expired' ? 'Google sign-in link expired' : 'Could not sign in with Google'
    : status === 'working' ? 'Verifying your email' : status === 'success' ? 'Email verified' : status === 'expired' ? 'This link has expired' : 'Could not verify your email';
  if (title === 'Could not sign in with Google') {
    let hasAuthorizationCode = Boolean(routeCode);
    let hasOAuthError = Boolean(routeError || routeErrorCode);
    if (url) {
      try {
        const renderParams = paramsFromUrl(url);
        hasAuthorizationCode ||= Boolean(renderParams.get('code') || renderParams.get('token_hash') || renderParams.get('token') || renderParams.get('access_token'));
        hasOAuthError ||= Boolean(renderParams.get('error') || renderParams.get('error_code'));
      } catch {}
    }
    console.warn('[GOOGLE-AUTH-DEBUG] callback-error-title-render-20261211', {
      status,
      googleFlow,
      hasAuthorizationCode,
      hasOAuthError,
      componentInstance: callbackInstanceId,
    });
  }
  const body = googleFlow
    ? status === 'working'
      ? 'Please wait while we securely complete your sign-in.'
      : status === 'success'
        ? 'Your Google account is signed in. Returning you to the shop.'
        : status === 'cancelled'
          ? 'Google sign-in was cancelled. You can return to sign in and try again.'
          : status === 'expired'
            ? 'This Google sign-in link has expired. Return to sign in and try again.'
            : 'We could not complete Google sign-in. Check your connection, then try again.'
    : status === 'working'
    ? 'Please wait while we confirm your email address securely.'
    : status === 'success'
      ? 'Your email is confirmed. Signing you in and returning you to the shop.'
      : status === 'expired'
        ? 'This confirmation link is invalid or has expired. Return to sign in and request a new confirmation email.'
        : 'We could not complete email verification. Check your connection, then try again or request a new confirmation email.';

  return <ScrollView style={pageStyles.page} contentContainerStyle={{ padding: spacing.lg, gap: 12 }}>
    <Text style={pageStyles.eyebrow}>YOUR TENDO ACCOUNT</Text>
    <Text style={pageStyles.title}>{title}</Text>
    <Text style={[pageStyles.body, { marginTop: 8 }]}>{body}</Text>
    {status === 'success' && (!authReady || !user || ownerAccess === 'loading') ? <Text style={[pageStyles.body, { marginTop: 8 }]}>Restoring your account access…</Text> : null}
    {status === 'expired' || status === 'error' || status === 'cancelled' ? <PillButton title="Return to sign in" onPress={() => router.replace({ pathname: '/auth', params: { returnTo } })} /> : null}
  </ScrollView>;
}
