import axios from 'axios';
import {
  doesTokenMatchAccount,
  isCancelledError,
  isGenuineAuthFailure,
  isSameAccountEntry,
  isTransientNetworkOrServerError,
} from './authSession.js';
import { resolvePrimaryStatusFromApi } from './primaryAccounts.js';

export const LOGIN_REQUEST_TIMEOUT_MS = 15000;

export function hasCompleteLoginProfile(authData) {
  if (!authData || typeof authData !== 'object') return false;
  const hasUserId = authData.userId != null || authData.id != null;
  const hasEmail = typeof authData.email === 'string' && authData.email.trim().length > 0;
  const hasAccountType = typeof authData.accountType === 'string' && authData.accountType.trim().length > 0;
  return Boolean(authData.accessToken && hasUserId && hasEmail && hasAccountType);
}

export function shouldShowBusinessOnboarding(profile) {
  return Boolean(profile?.accountType === 'BUSINESS' && profile?.onboarded === false);
}

export function needsProfileFetchForSwitch(profile) {
  if (!profile || typeof profile !== 'object') return true;
  if (!profile.accountType || !profile.email) return true;
  return profile.accountType === 'BUSINESS' && profile.onboarded !== true;
}

export function buildAccountUserDataFromLogin(authData, identityClaims = null) {
  const displayName =
    [authData?.firstName, authData?.lastName].filter(Boolean).join(' ').trim() ||
    authData?.fullName ||
    authData?.name ||
    authData?.username ||
    '';

  return {
    userId: authData?.userId ?? authData?.id ?? identityClaims?.userId ?? null,
    email: authData?.email,
    username: authData?.username,
    firstName: authData?.firstName,
    lastName: authData?.lastName,
    fullName: authData?.fullName || displayName,
    name: authData?.name || displayName,
    accountType: authData?.accountType,
    isPrimary: resolvePrimaryStatusFromApi(authData, []),
    role: authData?.role,
    ...(typeof authData?.onboarded === 'boolean' ? { onboarded: authData.onboarded } : {}),
    mailboxes: authData?.mailboxes,
    profilePicture: authData?.profilePicture,
    profilePictureUrl: authData?.profilePictureUrl,
  };
}

export function performDeduplicatedFetch(inFlightRef, token, task) {
  if (!token) return Promise.resolve();
  if (inFlightRef.current?.token === token && inFlightRef.current?.promise) {
    return inFlightRef.current.promise;
  }

  const requestPromise = Promise.resolve()
    .then(() => task())
    .finally(() => {
      if (inFlightRef.current?.promise === requestPromise) {
        inFlightRef.current = { token: '', promise: null };
      }
    });

  inFlightRef.current = { token, promise: requestPromise };
  return requestPromise;
}

export function formatLoginRequestError(err, defaultMessage = 'Invalid email or password. Please try again.') {
  if (!err || isCancelledError(err)) {
    return '';
  }

  const isTimeout =
    err.code === 'ECONNABORTED' ||
    err.code === 'ETIMEDOUT' ||
    (typeof err.message === 'string' && /timeout/i.test(err.message));

  if (isTimeout) {
    return 'Login request timed out. Please check your connection and try again.';
  }

  if (isTransientNetworkOrServerError(err)) {
    return 'Unable to connect to server. Please check your connection and try again.';
  }

  const rawMsg = err.response?.data?.message || '';
  const status = err.response?.status;
  const isInvalidCredentials =
    status === 401 ||
    (status === 400 && /invalid|credentials|incorrect|not found|password|email/i.test(rawMsg)) ||
    /invalid credentials/i.test(rawMsg) ||
    /invalid email or password/i.test(rawMsg) ||
    /incorrect password/i.test(rawMsg) ||
    /user not found/i.test(rawMsg) ||
    rawMsg === 'Invalid credentials' ||
    !rawMsg;

  return isInvalidCredentials ? defaultMessage : rawMsg || defaultMessage;
}

export function formatAccountSwitchError(err) {
  if (!err || isCancelledError(err)) return '';

  if (isGenuineAuthFailure(err)) {
    return 'The selected account session has expired. Please sign in to that account again.';
  }

  const status = err?.response?.status;
  if (status === 403) {
    return err?.response?.data?.message || 'The selected account cannot be accessed right now.';
  }

  const isTimeout =
    err?.code === 'ECONNABORTED' ||
    err?.code === 'ETIMEDOUT' ||
    (typeof err?.message === 'string' && /timeout/i.test(err.message));

  if (isTimeout) {
    return 'Switching accounts timed out. Your current account remains active—please try again.';
  }

  if (isTransientNetworkOrServerError(err)) {
    return 'Unable to switch accounts right now. Please try again.';
  }

  return err?.response?.data?.message || err?.message || 'Unable to switch accounts right now. Please try again.';
}

export async function runDirectDashboardLoginCompletion({
  authData,
  initialToken,
  initialProfile,
  isRecoveryFallback = false,
  verifyWithMe,
  isSessionActive,
  commitSession,
  fetchEssentialEmails,
  hydrateSecondaryDashboard,
  navigateAfterLogin,
}) {
  let verifiedToken = initialToken;
  let verifiedProfile = initialProfile;

  // Only block navigation on /users/me when the login/recovery payload is incomplete.
  if (isRecoveryFallback && !hasCompleteLoginProfile(authData) && typeof verifyWithMe === 'function') {
    const verificationResult = await verifyWithMe(verifiedToken, verifiedProfile);
    if (!verificationResult || verificationResult.ok === false) {
      return false;
    }
    verifiedToken = verificationResult.token || verifiedToken;
    verifiedProfile = verificationResult.profile || verifiedProfile;
  }

  if (typeof isSessionActive === 'function' && !isSessionActive(verifiedToken)) {
    return false;
  }

  commitSession(verifiedToken, verifiedProfile);

  // Navigate to the dashboard immediately while essential mailbox data loads in parallel.
  navigateAfterLogin(verifiedProfile);

  const essentialEmailsPromise =
    typeof fetchEssentialEmails === 'function'
      ? Promise.resolve(fetchEssentialEmails(verifiedToken, verifiedProfile)).catch(() => undefined)
      : Promise.resolve();

  // Defer secondary tab data (sessions, external apps, recovery info, 2FA authenticators)
  // until essential dashboard email loading settles to prevent connection-pool contention.
  if (typeof hydrateSecondaryDashboard === 'function') {
    essentialEmailsPromise.finally(() => {
      if (typeof isSessionActive === 'function' && !isSessionActive(verifiedToken)) {
        return;
      }
      Promise.resolve(hydrateSecondaryDashboard(verifiedToken, verifiedProfile)).catch(() => undefined);
    });
  }

  return true;
}

export async function runAccountSwitchFlow({
  account,
  switchInFlightRef,
  storedAccounts = [],
  cancelPendingRequests,
  ensureValidSession,
  resolveProfileBeforeNavigation,
  isSwitchCurrent,
  isSessionActive,
  commitSwitchedSession,
  navigateAfterSwitch,
  fetchEssentialEmails,
  hydrateSecondaryDashboard,
  onSwitchStart,
  onSwitchFailed,
  onSwitchFinally,
}) {
  if (!account || (!account.userData && !account.email)) {
    return { ok: false, error: 'Unable to identify the selected account.' };
  }

  if (switchInFlightRef?.current) {
    return { ok: false, inFlight: true };
  }

  if (switchInFlightRef) {
    switchInFlightRef.current = true;
  }

  onSwitchStart?.();
  cancelPendingRequests?.('Switching account');

  const targetUser = account.userData || account;

  try {
    const validSession = await ensureValidSession(account);
    if (typeof isSwitchCurrent === 'function' && !isSwitchCurrent()) {
      throw new axios.CanceledError('Account switch superseded before commit');
    }

    const nextToken = validSession?.accessToken || '';
    let resolvedUser = validSession?.userData || targetUser;
    const candidateAccounts = validSession?.accounts || storedAccounts;

    if (
      !nextToken ||
      !isSameAccountEntry({ userData: targetUser, token: account?.token }, resolvedUser) ||
      !doesTokenMatchAccount(nextToken, resolvedUser, candidateAccounts)
    ) {
      const mismatchErr = new Error('Selected account session does not match the target identity.');
      mismatchErr.isSessionExpired = true;
      mismatchErr.status = 401;
      throw mismatchErr;
    }

    if (typeof resolveProfileBeforeNavigation === 'function') {
      resolvedUser = (await resolveProfileBeforeNavigation(validSession, resolvedUser)) || resolvedUser;
      if (typeof isSwitchCurrent === 'function' && !isSwitchCurrent()) {
        throw new axios.CanceledError('Account switched during profile resolution');
      }
    }

    commitSwitchedSession(validSession, resolvedUser);
    navigateAfterSwitch?.(resolvedUser);

    const essentialEmailsPromise =
      typeof fetchEssentialEmails === 'function'
        ? Promise.resolve(fetchEssentialEmails(nextToken, resolvedUser)).catch(() => undefined)
        : Promise.resolve();

    if (typeof hydrateSecondaryDashboard === 'function') {
      essentialEmailsPromise.finally(() => {
        if (typeof isSessionActive === 'function' && !isSessionActive(nextToken)) {
          return;
        }
        Promise.resolve(hydrateSecondaryDashboard(nextToken, resolvedUser)).catch(() => undefined);
      });
    }

    return { ok: true, session: validSession, userData: resolvedUser };
  } catch (err) {
    if (isCancelledError(err)) {
      return { ok: false, cancelled: true };
    }
    const message = formatAccountSwitchError(err);
    onSwitchFailed?.(err, targetUser, message);
    return { ok: false, error: message };
  } finally {
    if (switchInFlightRef) {
      switchInFlightRef.current = false;
    }
    onSwitchFinally?.();
  }
}
