export const CLIKS_APP_CLIENT_ID = 'cliks-app';

/**
 * Return true when the active OAuth account selection flow is for the normal Cliks App.
 * Other OAuth clients (such as cliks-business) and standalone B2Auth keep existing behavior.
 */
export function isCliksAppAccountSelection({ oauthClientConfig, clientId } = {}) {
  const effectiveClientId = String(oauthClientConfig?.clientId || clientId || '')
    .trim()
    .toLowerCase();
  return effectiveClientId === CLIKS_APP_CLIENT_ID;
}

/**
 * Determine whether an account card on the Choose an Account screen should display
 * the "SIGNED IN" badge.
 *
 * For Cliks App ("Add Another Account" / OAuth selection), stored sessions must NOT
 * pre-mark accounts as signed in on load: only the account selected and successfully
 * authenticated during the active selection flow displays "SIGNED IN".
 */
export function shouldShowAccountSignedInBadge({
  account,
  accountKey,
  confirmedSignedInKeys,
  oauthClientConfig,
  clientId,
  cliksAppSignedInKey,
  isTokenStrictlyExpired,
} = {}) {
  if (!account || !account.token || !accountKey) {
    return false;
  }

  if (typeof isTokenStrictlyExpired === 'function' && isTokenStrictlyExpired(account.token)) {
    return false;
  }

  if (isCliksAppAccountSelection({ oauthClientConfig, clientId })) {
    return Boolean(cliksAppSignedInKey) && cliksAppSignedInKey === accountKey;
  }

  return Array.isArray(confirmedSignedInKeys) && confirmedSignedInKeys.includes(accountKey);
}
