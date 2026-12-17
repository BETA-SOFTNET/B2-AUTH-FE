import axios from 'axios';

export const STORAGE_KEYS = {
  ACCESS_TOKEN: 'bnx_accessToken',
  REFRESH_TOKEN: 'bnx_refreshToken',
  USER_DATA: 'bnx_userData',
  ACCOUNTS: 'bnx_accounts',
  LAST_IDENTIFIER: 'bnx_last_identifier',
  OAUTH_PARAMS: 'bnx_oauth_flow',
};

export const SESSION_EXPIRED_MESSAGE = 'Your session has expired. Please sign in again.';

const PUBLIC_AUTH_PATH_PREFIXES = [
  '/auth/login',
  '/auth/refresh',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/child/',
  '/auth/send-mobile-otp',
  '/auth/verify-mobile-otp',
  '/auth/verify-business',
  '/auth/username-suggestions',
  '/auth/fetch-gstins',
  '/auth/system-status',
  '/auth/appeal',
  '/oauth/client/',
  '/verification/status/',
];

const LEGAL_PATHS = new Set(['/privacy-policy', '/terms-and-conditions']);

const safeJsonParse = (raw, fallback) => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const extractPathname = (url = '') => {
  if (!url) return '';
  try {
    const parsed = url.startsWith('http://') || url.startsWith('https://')
      ? new URL(url)
      : new URL(url, 'http://localhost');
    return parsed.pathname.replace(/^\/api(?=\/|$)/, '') || '/';
  } catch {
    const clean = url.split('?')[0].split('#')[0];
    return clean.replace(/^.*\/api(?=\/|$)/, '');
  }
};

export const isPublicAuthEndpoint = (url) => {
  const path = extractPathname(url);
  return PUBLIC_AUTH_PATH_PREFIXES.some((prefix) => path.startsWith(prefix));
};

export const isLogoutEndpoint = (url) => {
  const path = extractPathname(url);
  return path === '/auth/logout' || path.startsWith('/auth/logout/');
};

export const parseJwtClaims = (token) => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    let jsonStr;
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      jsonStr = new TextDecoder().decode(bytes);
    } else if (typeof globalThis !== 'undefined' && globalThis.Buffer) {
      jsonStr = globalThis.Buffer.from(padded, 'base64').toString('utf8');
    } else {
      return null;
    }
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
};

export const getJwtExpirationMs = (token) => {
  const claims = parseJwtClaims(token);
  if (!claims || typeof claims.exp !== 'number') return null;
  return claims.exp * 1000;
};

export const isTokenExpiredOrExpiringSoon = (token, bufferMs = 30000) => {
  if (!token || typeof token !== 'string') return true;
  const claims = parseJwtClaims(token);
  if (!claims) return true;
  if (typeof claims.exp !== 'number') return false;
  return Date.now() >= claims.exp * 1000 - bufferMs;
};

export const isTokenStrictlyExpired = (token) => {
  return isTokenExpiredOrExpiringSoon(token, 0);
};

export const normalizeAccountEmail = (value) => {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
};

export const getAccountKey = (accountOrUser) => {
  if (!accountOrUser) return '';
  const userData = accountOrUser.userData || accountOrUser;
  if (userData.userId !== undefined && userData.userId !== null) {
    return `id:${userData.userId}`;
  }
  const email = normalizeAccountEmail(userData.email || userData.username);
  return email ? `email:${email}` : '';
};

export const doesTokenMatchAccount = (token, userData, allAccounts = []) => {
  const claims = parseJwtClaims(token);
  if (!claims || !userData) return false;

  if (userData.userId !== undefined && userData.userId !== null && claims.userId !== undefined && claims.userId !== null) {
    return Number(userData.userId) === Number(claims.userId);
  }

  const sub = normalizeAccountEmail(claims.sub);
  if (!sub) return true;

  const knownIdentifiers = new Set(
    [
      userData.email,
      userData.username,
      ...(Array.isArray(userData.mailboxes) ? userData.mailboxes.map((m) => m?.email) : []),
    ]
      .map(normalizeAccountEmail)
      .filter(Boolean)
  );

  if (knownIdentifiers.has(sub)) {
    return true;
  }

  // For legacy saved accounts without userId/mailboxes, reject if sub clearly belongs to another saved account.
  const belongsToOtherAccount = (allAccounts || []).some((other) => {
    const otherUser = other?.userData || other;
    if (!otherUser) return false;
    const otherEmail = normalizeAccountEmail(otherUser.email);
    const otherUsername = normalizeAccountEmail(otherUser.username);
    const isSame =
      (userData.email && otherEmail === normalizeAccountEmail(userData.email)) ||
      (userData.username && otherUsername === normalizeAccountEmail(userData.username));
    if (isSame) return false;
    return otherEmail === sub || otherUsername === sub;
  });

  return !belongsToOtherAccount;
};

export const isCancelledError = (err) => {
  if (!err) return false;
  return (
    axios.isCancel(err) ||
    err.code === 'ERR_CANCELED' ||
    err.name === 'CanceledError' ||
    err.name === 'AbortError'
  );
};

export const isTransientNetworkOrServerError = (err) => {
  if (!err || isCancelledError(err)) return false;
  const status = err.response?.status;
  if (status >= 500) return true;
  if (err.response?.data?.data === 'REFRESH_TEMPORARY_ERROR') return true;
  if (err.response) return false;
  // Distinguish real network/timeout errors from synchronous JS/validation Errors without err.response
  return Boolean(
    err.isAxiosError ||
    axios.isAxiosError?.(err) ||
    err.code === 'ERR_NETWORK' ||
    err.code === 'ECONNABORTED' ||
    err.code === 'ETIMEDOUT' ||
    err.isTransient
  );
};

export const isGenuineAuthFailure = (err) => {
  if (!err || isCancelledError(err)) return false;
  if (err.isSessionExpired) return true;
  const status = err.response?.status;
  return status === 401;
};

export const classifyAuthRequestError = (err) => {
  if (!err || isCancelledError(err)) {
    return { kind: 'cancelled', message: '' };
  }

  const status = err.response?.status;
  if (status === 400) {
    const msg = getSafeErrorMessage(err, 'Invalid OAuth authorization request.');
    return { kind: 'bad_request', status: 400, message: `SSO Error: ${msg}` };
  }

  if (status === 403) {
    return {
      kind: 'forbidden',
      status: 403,
      message: getSafeErrorMessage(err, 'Access is restricted for this account.'),
    };
  }

  if (status === 429) {
    const retryAfter = err.response?.headers?.['retry-after'] ?? err.response?.headers?.['Retry-After'];
    const waitSec = retryAfter && !Number.isNaN(Number(retryAfter)) ? Number(retryAfter) : null;
    return {
      kind: 'rate_limit',
      status: 429,
      retryAfter: waitSec,
      message: waitSec
        ? `Too many requests. Please wait ${waitSec} seconds and try again.`
        : 'Too many requests. Please wait a moment and try again.',
    };
  }

  if (status === 401 || err.isSessionExpired) {
    return {
      kind: 'unauthorized',
      status: 401,
      message: formatSessionExpiredMessage(err, SESSION_EXPIRED_MESSAGE),
    };
  }

  if (
    (typeof status === 'number' && status >= 500) ||
    err.response?.data?.data === 'REFRESH_TEMPORARY_ERROR'
  ) {
    return {
      kind: 'server_error',
      status: status || 500,
      message: 'Authentication server is temporarily unavailable. Please try again.',
    };
  }

  const isTimeout =
    err.code === 'ECONNABORTED' ||
    err.code === 'ETIMEDOUT' ||
    (typeof err.message === 'string' && /timeout/i.test(err.message));

  if (isTimeout) {
    return {
      kind: 'timeout',
      status: 0,
      message: 'Request timed out. Please check your connection and try again.',
    };
  }

  if (isTransientNetworkOrServerError(err)) {
    return {
      kind: 'network',
      status: 0,
      message: 'Unable to reach the authentication server. Please check your connection and try again.',
    };
  }

  return {
    kind: 'error',
    status: status || 0,
    message: getSafeErrorMessage(err, 'Unable to complete sign-in. Please try again.'),
  };
};

export const getSafeErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  if (!err) return fallback;
  if (err.response?.data?.message) return err.response.data.message;
  if (err.message && !/bearer\s+[a-z0-9\-_.]+/i.test(err.message)) {
    return err.message;
  }
  return fallback;
};

export const isExplicitRevocationError = (err) => {
  const errorCode = String(err?.response?.data?.errorCode || err?.response?.data?.error || '').trim().toUpperCase();
  const message = String(err?.response?.data?.message || err?.message || '').trim().toLowerCase();
  return errorCode === 'SESSION_REVOKED' || message.includes('revoked');
};

export const formatSessionExpiredMessage = (err, fallback = SESSION_EXPIRED_MESSAGE) => {
  if (!err) return fallback;
  const errorCode = String(err?.response?.data?.errorCode || err?.response?.data?.error || '').trim().toUpperCase();
  const status = err?.response?.status;
  if (isExplicitRevocationError(err) && err?.response?.data?.message) {
    return err.response.data.message;
  }
  if (status === 403 && err?.response?.data?.message) {
    return err.response.data.message;
  }
  if (
    err?.isSessionExpired ||
    status === 401 ||
    errorCode === 'TOKEN_EXPIRED' ||
    errorCode === 'TOKEN_INVALID' ||
    errorCode === 'SESSION_INVALIDATED' ||
    errorCode === 'REFRESH_TOKEN_INVALID'
  ) {
    return SESSION_EXPIRED_MESSAGE;
  }
  return getSafeErrorMessage(err, fallback);
};

const safeDecodeUriComponent = (raw) => {
  if (!raw || typeof raw !== 'string') return '';
  let value = raw.trim();
  try {
    if (value.includes('%3A') || value.includes('%3a') || value.includes('%2F') || value.includes('%2f')) {
      value = decodeURIComponent(value);
    }
  } catch {
    // Keep raw value if malformed encoding
  }
  return value;
};

export const emptyOAuthParams = () => ({
  clientId: '',
  redirectUri: '',
  state: '',
  registrationMode: '',
  codeChallenge: '',
  codeChallengeMethod: '',
  responseType: '',
  scope: '',
  nonce: '',
  prompt: '',
});

export const resolveClientAccountRestriction = ({
  clientConfig = null,
  clientId = '',
  urlRegistrationMode = '',
} = {}) => {
  const cleanClientId = typeof clientId === 'string' ? clientId.trim() : '';
  if (clientConfig && (!cleanClientId || clientConfig.clientId === cleanClientId)) {
    const required = typeof clientConfig.requiredAccountType === 'string'
      ? clientConfig.requiredAccountType.trim().toLowerCase()
      : '';
    if (required === 'business' || clientConfig.requiresBusinessAccount === true) {
      return 'business';
    }
    if (required === 'child') {
      return 'child';
    }
    return '';
  }

  // Never trust untrusted URL query parameters (e.g. ?mode=business) for OAuth clients
  if (cleanClientId) {
    return cleanClientId === 'cliks-business' ? 'business' : '';
  }

  const normalizedMode = typeof urlRegistrationMode === 'string'
    ? urlRegistrationMode.trim().toLowerCase()
    : '';
  return normalizedMode === 'business' || normalizedMode === 'child' || normalizedMode === 'public'
    ? normalizedMode
    : '';
};

export const saveOAuthParamsToSession = (params, sessionStorageObj = typeof window !== 'undefined' ? window.sessionStorage : null) => {
  if (!sessionStorageObj) return;
  try {
    if (params?.clientId) {
      sessionStorageObj.setItem(STORAGE_KEYS.OAUTH_PARAMS, JSON.stringify(params));
    } else {
      sessionStorageObj.removeItem(STORAGE_KEYS.OAUTH_PARAMS);
    }
  } catch {
    // Ignore storage quota errors
  }
};

export const clearOAuthParamsFromSession = (sessionStorageObj = typeof window !== 'undefined' ? window.sessionStorage : null) => {
  if (!sessionStorageObj) return;
  try {
    sessionStorageObj.removeItem(STORAGE_KEYS.OAUTH_PARAMS);
  } catch {
    // Ignore
  }
};

export const parseOAuthParams = (
  search = typeof window !== 'undefined' ? window.location.search : '',
  pathname = typeof window !== 'undefined' ? window.location.pathname : '/',
  sessionStorageObj = typeof window !== 'undefined' ? window.sessionStorage : null
) => {
  const params = new URLSearchParams(search || '');
  const cid = params.get('client_id') || params.get('clientId') || '';

  if (cid) {
    const parsed = {
      clientId: cid.trim(),
      redirectUri: safeDecodeUriComponent(
        params.get('redirect_uri') || params.get('redirectUri') || params.get('redirect_url') || ''
      ),
      state: params.get('state') || '',
      registrationMode: params.get('mode') || '',
      codeChallenge: params.get('code_challenge') || '',
      codeChallengeMethod: params.get('code_challenge_method') || '',
      responseType: params.get('response_type') || '',
      scope: params.get('scope') || '',
      nonce: params.get('nonce') || '',
      prompt: params.get('prompt') || '',
    };
    saveOAuthParamsToSession(parsed, sessionStorageObj);
    return parsed;
  }

  if (LEGAL_PATHS.has(pathname) && sessionStorageObj) {
    const saved = safeJsonParse(sessionStorageObj.getItem(STORAGE_KEYS.OAUTH_PARAMS), null);
    if (saved?.clientId) return saved;
  }

  // On normal non-OAuth entry (e.g. `/` without client_id), clear any stale OAuth params
  if (!LEGAL_PATHS.has(pathname)) {
    clearOAuthParamsFromSession(sessionStorageObj);
  }
  return emptyOAuthParams();
};

export const buildOAuthSearchString = (oauthParams) => {
  if (!oauthParams?.clientId) return '';
  const sp = new URLSearchParams();
  sp.set('client_id', oauthParams.clientId);
  if (oauthParams.redirectUri) sp.set('redirect_uri', oauthParams.redirectUri);
  if (oauthParams.state) sp.set('state', oauthParams.state);
  if (oauthParams.registrationMode) sp.set('mode', oauthParams.registrationMode);
  if (oauthParams.codeChallenge) sp.set('code_challenge', oauthParams.codeChallenge);
  if (oauthParams.codeChallengeMethod) sp.set('code_challenge_method', oauthParams.codeChallengeMethod);
  if (oauthParams.responseType) sp.set('response_type', oauthParams.responseType);
  if (oauthParams.scope) sp.set('scope', oauthParams.scope);
  if (oauthParams.nonce) sp.set('nonce', oauthParams.nonce);
  if (oauthParams.prompt) sp.set('prompt', oauthParams.prompt);
  const str = sp.toString();
  return str ? `?${str}` : '';
};

export const buildAuthorizeRedirectUrl = (redirectUri, code, state) => {
  try {
    const url = new URL(redirectUri);
    url.searchParams.set('code', code);
    if (state !== undefined && state !== null && state !== '') {
      url.searchParams.set('state', state);
    }
    return url.toString();
  } catch {
    const sep = redirectUri.includes('?') ? '&' : '?';
    const statePart = state !== undefined && state !== null && state !== ''
      ? `&state=${encodeURIComponent(state)}`
      : '';
    return `${redirectUri}${sep}code=${encodeURIComponent(code)}${statePart}`;
  }
};

export const buildAccountTokenRedirectUrl = (redirectUri, token) => {
  try {
    const url = new URL(redirectUri);
    url.searchParams.set('token', token);
    return url.toString();
  } catch {
    const sep = redirectUri.includes('?') ? '&' : '?';
    return `${redirectUri}${sep}token=${encodeURIComponent(token)}`;
  }
};

const resolveEntryUserId = (entryOrUser) => {
  if (!entryOrUser) return null;
  const userData = entryOrUser.userData || entryOrUser;
  const direct = userData?.userId ?? userData?.id ?? null;
  if (direct !== undefined && direct !== null && direct !== '') {
    return Number(direct);
  }
  if (entryOrUser.token) {
    const claims = parseJwtClaims(entryOrUser.token);
    if (claims?.userId !== undefined && claims?.userId !== null) {
      return Number(claims.userId);
    }
  }
  return null;
};

export const isSameAccountEntry = (entry, userData) => {
  if (!entry || !userData) return false;
  const targetUser = userData.userData || userData;
  const entryUser = entry.userData || entry;
  if (!entryUser || !targetUser) return false;

  const entryId = resolveEntryUserId(entry);
  const targetId = resolveEntryUserId(userData);
  if (entryId !== null && targetId !== null && !Number.isNaN(entryId) && !Number.isNaN(targetId)) {
    return entryId === targetId;
  }

  const entryEmail = normalizeAccountEmail(entryUser.email);
  const targetEmail = normalizeAccountEmail(targetUser.email);
  if (entryEmail && targetEmail) {
    return entryEmail === targetEmail;
  }
  if (entryEmail || targetEmail) {
    return false;
  }

  const entryUsername = normalizeAccountEmail(entryUser.username);
  const targetUsername = normalizeAccountEmail(targetUser.username);
  return Boolean(entryUsername && targetUsername && entryUsername === targetUsername);
};

export const validateAuthenticatedIdentity = (
  authData,
  { expectedIdentifier = '', allAccounts = [] } = {}
) => {
  const token = authData?.accessToken || '';
  const claims = parseJwtClaims(token);
  if (!token || !claims || isTokenStrictlyExpired(token)) {
    return { valid: false, reason: 'Authentication returned an invalid or expired token.' };
  }

  const userData = {
    userId: authData?.userId ?? authData?.id ?? claims.userId ?? null,
    email: authData?.email || '',
    username: authData?.username || '',
    mailboxes: Array.isArray(authData?.mailboxes) ? authData.mailboxes : [],
  };

  if (claims.userId !== undefined && claims.userId !== null && authData?.userId !== undefined && authData?.userId !== null) {
    if (Number(claims.userId) !== Number(authData.userId)) {
      return { valid: false, reason: 'Authenticated token userId does not match the returned user profile.' };
    }
  }

  if (!doesTokenMatchAccount(token, userData, allAccounts)) {
    return { valid: false, reason: 'Authenticated token identity does not match the user profile.' };
  }

  const cleanExpected = normalizeAccountEmail(expectedIdentifier);
  if (cleanExpected && allAccounts.length > 0) {
    const conflictingOther = allAccounts.find((other) => {
      if (!other?.userData) return false;
      if (isSameAccountEntry(other, userData)) return false;
      const otherEmail = normalizeAccountEmail(other.userData.email);
      const otherBoxes = Array.isArray(other.userData.mailboxes)
        ? other.userData.mailboxes.map((m) => normalizeAccountEmail(m?.email))
        : [];
      return otherEmail === cleanExpected || otherBoxes.includes(cleanExpected);
    });
    if (conflictingOther) {
      return {
        valid: false,
        reason: 'Authentication returned a different saved account instead of the requested account.',
      };
    }
  }

  return { valid: true, claims };
};

export const computeExpiryTimestamp = (token, expiresInSecondsOrMs) => {
  const jwtExp = getJwtExpirationMs(token);
  if (jwtExp) return jwtExp;
  if (typeof expiresInSecondsOrMs === 'number' && expiresInSecondsOrMs > 0) {
    // Backend returns seconds via jwtUtil.getExpirationSeconds (e.g. 3600) or ms in older docs (3600000)
    const ms = expiresInSecondsOrMs > 100000 ? expiresInSecondsOrMs : expiresInSecondsOrMs * 1000;
    return Date.now() + ms;
  }
  return null;
};

export const readStoredAccounts = (storage = typeof window !== 'undefined' ? window.localStorage : null) => {
  if (!storage) return [];
  const parsed = safeJsonParse(storage.getItem(STORAGE_KEYS.ACCOUNTS), []);
  return Array.isArray(parsed) ? parsed : [];
};

const MAX_PERSISTED_DATA_URL_LENGTH = 2048;
const MAX_PERSISTED_STRING_LENGTH = 4096;
const BLOATED_USER_DATA_KEYS = new Set(['profilePhoto', 'companyLogo', 'logo', 'avatar', 'documents']);

const isInlineOrOversizedMediaString = (value, { minimal = false } = {}) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  const isDataOrBlob = /^(data|blob):/i.test(trimmed);
  if (minimal && isDataOrBlob) return true;
  if (isDataOrBlob && trimmed.length > MAX_PERSISTED_DATA_URL_LENGTH) return true;
  return trimmed.length > MAX_PERSISTED_STRING_LENGTH;
};

export const compactStoredUserData = (userData, { minimal = false } = {}) => {
  if (!userData || typeof userData !== 'object') return userData;

  const compacted = {};
  for (const [key, value] of Object.entries(userData)) {
    if (value === undefined) continue;
    if (BLOATED_USER_DATA_KEYS.has(key)) {
      if (!minimal && typeof value === 'string' && !isInlineOrOversizedMediaString(value)) {
        compacted[key] = value;
      }
      continue;
    }

    if (key === 'mailboxes') {
      if (!minimal && Array.isArray(value)) {
        compacted.mailboxes = value
          .filter((mb) => mb && typeof mb === 'object')
          .map((mb) => ({
            ...(mb.id !== undefined && mb.id !== null ? { id: mb.id } : {}),
            ...(typeof mb.email === 'string' && mb.email ? { email: mb.email } : {}),
            ...(typeof mb.isPrimary === 'boolean' ? { isPrimary: mb.isPrimary } : {}),
          }));
      }
      continue;
    }

    if (key === 'profilePictureUrl' || key === 'profilePicture') {
      if (value === null) {
        compacted[key] = null;
      } else if (typeof value === 'string' && !isInlineOrOversizedMediaString(value, { minimal })) {
        compacted[key] = value;
      }
      continue;
    }

    if (typeof value === 'string' && isInlineOrOversizedMediaString(value, { minimal })) {
      continue;
    }

    if (typeof value === 'object' && value !== null) {
      if (minimal) continue;
      const serialized = safeJsonParse(JSON.stringify(value), null);
      if (serialized !== null && JSON.stringify(serialized).length <= MAX_PERSISTED_STRING_LENGTH) {
        compacted[key] = serialized;
      }
      continue;
    }

    compacted[key] = value;
  }
  return compacted;
};

export const compactStoredAccounts = (accounts, { minimal = false } = {}) => {
  if (!Array.isArray(accounts)) return [];
  return accounts
    .filter((acc) => acc && typeof acc === 'object')
    .map((acc) => ({
      ...acc,
      ...(acc.userData ? { userData: compactStoredUserData(acc.userData, { minimal }) } : {}),
    }));
};

export const isQuotaExceededError = (err) => {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014 ||
    (typeof err.message === 'string' && /quota/i.test(err.message))
  );
};

const safeSetStorageItem = (storage, key, value) => {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch (err) {
    if (!isQuotaExceededError(err)) {
      throw err;
    }
    return false;
  }
};

export const writeStoredUserData = (storage, userData) => {
  if (!storage) return false;
  if (!userData) {
    storage.removeItem(STORAGE_KEYS.USER_DATA);
    return true;
  }
  const compacted = compactStoredUserData(userData);
  if (safeSetStorageItem(storage, STORAGE_KEYS.USER_DATA, JSON.stringify(compacted))) {
    return true;
  }
  const minimal = compactStoredUserData(userData, { minimal: true });
  return safeSetStorageItem(storage, STORAGE_KEYS.USER_DATA, JSON.stringify(minimal));
};

export const writeStoredAccounts = (
  storage,
  accounts,
  { activeToken = '', activeUserData = null } = {}
) => {
  const normalized = Array.isArray(accounts) ? accounts.filter(Boolean) : [];
  if (!storage) return normalized;

  const compacted = compactStoredAccounts(normalized);
  if (safeSetStorageItem(storage, STORAGE_KEYS.ACCOUNTS, JSON.stringify(compacted))) {
    return compacted;
  }

  // Fallback 1: prune expired sessions and strip non-essential fields (mailboxes / inline data URLs)
  const validOnly = compacted.filter(hasValidOrRefreshableSession);
  const minimalSource = validOnly.length > 0 ? validOnly : compacted;
  const minimal = compactStoredAccounts(minimalSource, { minimal: true });
  if (safeSetStorageItem(storage, STORAGE_KEYS.ACCOUNTS, JSON.stringify(minimal))) {
    return minimal;
  }

  // Fallback 2: free space from active USER_DATA copy if needed and prioritize active account
  storage.removeItem(STORAGE_KEYS.USER_DATA);
  const prioritized = [...minimal].sort((a, b) => {
    const aActive =
      (activeToken && a.token === activeToken) ||
      (activeUserData && isSameAccountEntry(a, activeUserData));
    const bActive =
      (activeToken && b.token === activeToken) ||
      (activeUserData && isSameAccountEntry(b, activeUserData));
    if (aActive && !bActive) return -1;
    if (!aActive && bActive) return 1;
    return 0;
  });

  while (prioritized.length > 0) {
    if (safeSetStorageItem(storage, STORAGE_KEYS.ACCOUNTS, JSON.stringify(prioritized))) {
      return prioritized;
    }
    prioritized.pop();
  }

  console.warn('[authSession] Unable to persist bnx_accounts due to localStorage quota exhaustion.');
  return compacted;
};

export const hasValidOrRefreshableSession = (account) => {
  if (!account) return false;
  const token = account.token || '';
  const refreshToken = account.refreshToken || '';
  if (token && !isTokenStrictlyExpired(token)) {
    return true;
  }
  if (refreshToken && !isTokenStrictlyExpired(refreshToken)) {
    return true;
  }
  return false;
};

export const pruneExpiredSessionsInStorage = (storage = typeof window !== 'undefined' ? window.localStorage : null) => {
  if (!storage) {
    return { accounts: [], removedCount: 0, hadExpiredSession: false };
  }

  const storedAccounts = readStoredAccounts(storage);
  const validAccounts = storedAccounts.filter(hasValidOrRefreshableSession);
  const removedCount = storedAccounts.length - validAccounts.length;

  const activeToken = storage.getItem(STORAGE_KEYS.ACCESS_TOKEN) || '';
  const activeRefreshToken = storage.getItem(STORAGE_KEYS.REFRESH_TOKEN) || '';
  const hasExpiredActive =
    Boolean(activeToken) &&
    isTokenStrictlyExpired(activeToken) &&
    (!activeRefreshToken || isTokenStrictlyExpired(activeRefreshToken));

  let persistedValidAccounts = validAccounts;
  if (removedCount > 0) {
    persistedValidAccounts = writeStoredAccounts(storage, validAccounts, { activeToken });
  }

  if (hasExpiredActive || (storedAccounts.length > 0 && persistedValidAccounts.length === 0)) {
    storage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    storage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    storage.removeItem(STORAGE_KEYS.USER_DATA);
  }

  return {
    accounts: persistedValidAccounts,
    removedCount,
    hadExpiredSession: removedCount > 0 || hasExpiredActive,
  };
};

export const upsertAccountInStorage = (
  storage,
  {
    token,
    refreshToken,
    userData,
    accessTokenExpiresIn,
    refreshTokenExpiresIn,
    setAsActive = true,
    preserveExistingRefreshToken = true,
  }
) => {
  if (!storage || !userData) return [];
  const storedAccounts = readStoredAccounts(storage);
  const existing = storedAccounts.find((acc) => isSameAccountEntry(acc, userData));

  const definedUserData = Object.fromEntries(
    Object.entries(userData).filter(([, value]) => value !== undefined)
  );
  const resolvedRefreshToken = refreshToken || (preserveExistingRefreshToken ? existing?.refreshToken : '') || '';
  const mergedUserData = {
    ...(existing?.userData || {}),
    ...definedUserData,
    isPrimary: userData.isPrimary || false,
  };

  const entry = {
    token,
    refreshToken: resolvedRefreshToken,
    accessTokenExpiresAt: computeExpiryTimestamp(token, accessTokenExpiresIn),
    refreshTokenExpiresAt: resolvedRefreshToken
      ? computeExpiryTimestamp(resolvedRefreshToken, refreshTokenExpiresIn)
      : null,
    userData: mergedUserData,
  };

  const filtered = storedAccounts.filter((acc) => !isSameAccountEntry(acc, mergedUserData));
  const updatedAccounts = [entry, ...filtered];

  const persistedAccounts = writeStoredAccounts(storage, updatedAccounts, {
    activeToken: setAsActive ? token : '',
    activeUserData: setAsActive ? mergedUserData : null,
  });
  if (setAsActive) {
    safeSetStorageItem(storage, STORAGE_KEYS.ACCESS_TOKEN, token);
    if (resolvedRefreshToken) {
      safeSetStorageItem(storage, STORAGE_KEYS.REFRESH_TOKEN, resolvedRefreshToken);
    } else {
      storage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    }
    writeStoredUserData(storage, mergedUserData);
  }
  return persistedAccounts;
};

export const findStoredAccount = (storage, accountOrKey) => {
  const accounts = readStoredAccounts(storage);
  if (!accountOrKey) return null;
  if (typeof accountOrKey === 'string') {
    const cleanKey = accountOrKey.trim();
    const emailCandidate = cleanKey.startsWith('email:') ? cleanKey.slice(6) : cleanKey;
    return (
      accounts.find(
        (acc) =>
          getAccountKey(acc) === cleanKey ||
          normalizeAccountEmail(acc?.userData?.email) === normalizeAccountEmail(emailCandidate)
      ) || null
    );
  }
  return accounts.find((acc) => isSameAccountEntry(acc, accountOrKey.userData || accountOrKey)) || null;
};

export const clearExpiredAccountInStorage = (storage, accountOrUser, { removeAccountEntry = false } = {}) => {
  if (!storage) return [];
  const storedAccounts = readStoredAccounts(storage);
  const userData = accountOrUser?.userData || accountOrUser;

  let updatedAccounts;
  if (removeAccountEntry) {
    updatedAccounts = storedAccounts.filter((acc) => !isSameAccountEntry(acc, userData));
  } else {
    updatedAccounts = storedAccounts.map((acc) =>
      isSameAccountEntry(acc, userData)
        ? { ...acc, token: '', refreshToken: '', accessTokenExpiresAt: null, refreshTokenExpiresAt: null }
        : acc
    );
  }
  const persistedAccounts = writeStoredAccounts(storage, updatedAccounts);

  const activeUser = safeJsonParse(storage.getItem(STORAGE_KEYS.USER_DATA), null);
  const activeToken = storage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  if (
    (activeUser && isSameAccountEntry({ userData: activeUser }, userData)) ||
    (accountOrUser?.token && activeToken === accountOrUser.token)
  ) {
    storage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    storage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    storage.removeItem(STORAGE_KEYS.USER_DATA);
  }

  const lastId = normalizeAccountEmail(storage.getItem(STORAGE_KEYS.LAST_IDENTIFIER));
  const clearedEmail = normalizeAccountEmail(userData?.email);
  if (lastId && clearedEmail && lastId === clearedEmail) {
    const nextFallbackEmail = persistedAccounts.find((acc) => acc?.userData?.email && !isSameAccountEntry(acc, userData))?.userData?.email;
    if (nextFallbackEmail) {
      safeSetStorageItem(storage, STORAGE_KEYS.LAST_IDENTIFIER, nextFallbackEmail);
    } else {
      storage.removeItem(STORAGE_KEYS.LAST_IDENTIFIER);
    }
  }

  return persistedAccounts;
};

const composeAbortSignals = (signalA, signalB) => {
  if (!signalA) return signalB;
  if (!signalB) return signalA;
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
    return AbortSignal.any([signalA, signalB]);
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signalA.aborted || signalB.aborted) {
    controller.abort();
    return controller.signal;
  }
  signalA.addEventListener('abort', onAbort, { once: true });
  signalB.addEventListener('abort', onAbort, { once: true });
  return controller.signal;
};

export class SessionExpiredError extends Error {
  constructor(message = SESSION_EXPIRED_MESSAGE, status = 401) {
    super(message);
    this.name = 'SessionExpiredError';
    this.isSessionExpired = true;
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 15000;
const REFRESH_RETRY_DELAY_MS = 150;

const setAuthorizationHeader = (config, token) => {
  config.headers = config.headers || {};
  if (typeof config.headers.set === 'function') {
    config.headers.delete?.('authorization');
    config.headers.set('Authorization', `Bearer ${token}`);
  } else {
    delete config.headers.authorization;
    config.headers.Authorization = `Bearer ${token}`;
  }
};

const clearAuthorizationHeader = (config) => {
  if (!config?.headers) return;
  if (typeof config.headers.delete === 'function') {
    config.headers.delete('Authorization');
    config.headers.delete('authorization');
  } else {
    delete config.headers.Authorization;
    delete config.headers.authorization;
  }
};

const waitWithAbort = (ms, signal) => {
  if (!ms || ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new axios.CanceledError('Aborted during retry delay'));
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(new axios.CanceledError('Aborted during retry delay'));
    };
    const cleanup = () => {
      signal?.removeEventListener?.('abort', onAbort);
    };
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
};

export function createAuthSessionManager({
  axiosInstance = axios,
  apiBase,
  localStorageObj = typeof window !== 'undefined' ? window.localStorage : null,
  sessionStorageObj = typeof window !== 'undefined' ? window.sessionStorage : null,
  requestTimeoutMs = REQUEST_TIMEOUT_MS,
  refreshRetryDelayMs = REFRESH_RETRY_DELAY_MS,
  onSessionUpdated = null,
  onSessionExpired = null,
} = {}) {
  let sessionEpoch = 1;
  let abortController = new AbortController();
  const refreshPromises = new Map();
  let oauthAuthorizeInFlight = null;

  const clientConfigCache = new Map();
  const clientConfigInFlight = new Map();

  const fetchOAuthClientConfig = async (targetClientId, { force = false } = {}) => {
    const cleanId = typeof targetClientId === 'string' ? targetClientId.trim() : '';
    if (!cleanId) return null;
    if (!force && clientConfigCache.has(cleanId)) {
      return clientConfigCache.get(cleanId);
    }
    if (!force && clientConfigInFlight.has(cleanId)) {
      return clientConfigInFlight.get(cleanId);
    }
    const reqSignal = abortController.signal;
    const reqPromise = (async () => {
      try {
        const res = await axiosInstance.get(`${apiBase}/oauth/client/${encodeURIComponent(cleanId)}`, {
          _skipAuthInterceptor: true,
          timeout: requestTimeoutMs,
          signal: reqSignal,
        });
        if (res?.data?.success && res?.data?.data) {
          clientConfigCache.set(cleanId, res.data.data);
          return res.data.data;
        }
      } catch {
        // Fallback safely when client config lookup is unavailable
      } finally {
        clientConfigInFlight.delete(cleanId);
      }
      return null;
    })();
    clientConfigInFlight.set(cleanId, reqPromise);
    return reqPromise;
  };

  let onSessionUpdatedCb = onSessionUpdated;
  let onSessionExpiredCb = onSessionExpired;

  const setCallbacks = (callbacks = {}) => {
    if ('onSessionUpdated' in callbacks) onSessionUpdatedCb = callbacks.onSessionUpdated;
    if ('onSessionExpired' in callbacks) onSessionExpiredCb = callbacks.onSessionExpired;
  };

  const getSessionEpoch = () => sessionEpoch;
  const getAbortSignal = () => abortController.signal;

  const cancelPendingRequests = (reason = 'Session switched or ended') => {
    sessionEpoch += 1;
    try {
      abortController.abort(reason);
    } catch {
      // Ignore abort errors
    }
    abortController = new AbortController();
    refreshPromises.clear();
    clientConfigInFlight.clear();
    oauthAuthorizeInFlight = null;
  };

  const getActiveUserData = () => {
    if (!localStorageObj) return null;
    return safeJsonParse(localStorageObj.getItem(STORAGE_KEYS.USER_DATA), null);
  };

  const getActiveAccessToken = () => {
    return localStorageObj ? localStorageObj.getItem(STORAGE_KEYS.ACCESS_TOKEN) || '' : '';
  };

  const getActiveRefreshToken = () => {
    if (!localStorageObj) return '';
    const direct = localStorageObj.getItem(STORAGE_KEYS.REFRESH_TOKEN);
    if (direct) return direct;
    const activeUser = getActiveUserData();
    if (activeUser) {
      const matched = findStoredAccount(localStorageObj, activeUser);
      if (matched?.refreshToken) return matched.refreshToken;
    }
    return '';
  };

  const getActiveAccountKey = () => {
    const activeUser = getActiveUserData();
    const key = getAccountKey(activeUser);
    if (key) return key;
    const token = getActiveAccessToken();
    const claims = parseJwtClaims(token);
    if (claims?.userId !== undefined && claims?.userId !== null) return `id:${claims.userId}`;
    if (claims?.sub) return `email:${normalizeAccountEmail(claims.sub)}`;
    return '__active__';
  };

  const setActiveSessionStorage = ({ token, refreshToken, userData }) => {
    if (!localStorageObj) return;
    if (token) {
      safeSetStorageItem(localStorageObj, STORAGE_KEYS.ACCESS_TOKEN, token);
    } else {
      localStorageObj.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    }
    if (refreshToken) {
      safeSetStorageItem(localStorageObj, STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
    } else {
      localStorageObj.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    }
    if (userData) {
      writeStoredUserData(localStorageObj, userData);
    } else {
      localStorageObj.removeItem(STORAGE_KEYS.USER_DATA);
    }
  };

  const clearActiveSessionStorage = () => {
    if (!localStorageObj) return;
    localStorageObj.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorageObj.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    localStorageObj.removeItem(STORAGE_KEYS.USER_DATA);
  };

  const resolveAccountCredentials = (accountKey) => {
    const accounts = readStoredAccounts(localStorageObj);
    const activeUser = getActiveUserData();
    const activeKey = getAccountKey(activeUser);

    if (!accountKey || accountKey === activeKey || accountKey === '__active__') {
      const matched = activeUser ? findStoredAccount(localStorageObj, activeUser) : null;
      return {
        accountKey: activeKey || accountKey || '__active__',
        token: getActiveAccessToken() || matched?.token || '',
        refreshToken: getActiveRefreshToken() || matched?.refreshToken || '',
        userData: matched?.userData || activeUser || null,
        isActiveAccount: true,
      };
    }

    const matched = findStoredAccount(localStorageObj, accountKey);
    if (matched) {
      return {
        accountKey: getAccountKey(matched),
        token: matched.token || '',
        refreshToken: matched.refreshToken || '',
        userData: matched.userData || null,
        isActiveAccount: activeKey === getAccountKey(matched),
      };
    }

    // Fallback when accountKey came from JWT claims without saved account list entry
    const activeToken = getActiveAccessToken();
    const activeClaims = parseJwtClaims(activeToken);
    const activeClaimsKey = activeClaims?.userId != null
      ? `id:${activeClaims.userId}`
      : (activeClaims?.sub ? `email:${normalizeAccountEmail(activeClaims.sub)}` : '');
    if (activeClaimsKey === accountKey) {
      return {
        accountKey,
        token: activeToken,
        refreshToken: getActiveRefreshToken(),
        userData: activeUser,
        isActiveAccount: true,
      };
    }

    return {
      accountKey,
      token: '',
      refreshToken: '',
      userData: null,
      isActiveAccount: false,
      allAccounts: accounts,
    };
  };

  const resolveCanonicalAccountKey = (rawAccountKey, explicitUserData = null) => {
    const resolved = resolveAccountCredentials(rawAccountKey);
    const user = explicitUserData || resolved.userData;
    const derived = getAccountKey(user);
    if (derived) return derived;
    const claims = parseJwtClaims(resolved.token || '');
    if (claims?.userId !== undefined && claims?.userId !== null) return `id:${claims.userId}`;
    if (claims?.sub) return `email:${normalizeAccountEmail(claims.sub)}`;
    return rawAccountKey || getActiveAccountKey() || '__active__';
  };

  const refreshAccountSession = async (
    rawAccountKey,
    { refreshToken: explicitRefreshToken, userData: explicitUserData, failedToken = '', epoch = sessionEpoch } = {}
  ) => {
    const accountKey = resolveCanonicalAccountKey(rawAccountKey, explicitUserData);

    if (refreshPromises.has(accountKey)) {
      return refreshPromises.get(accountKey);
    }

    const refreshTask = (async () => {
      const resolved = resolveAccountCredentials(accountKey);
      const userData = explicitUserData || resolved.userData;
      const storedAccounts = readStoredAccounts(localStorageObj);

      // Multi-tab resilience: if another tab already refreshed the token for this exact account, reuse it
      if (
        resolved.token &&
        resolved.token !== failedToken &&
        !isTokenExpiredOrExpiringSoon(resolved.token, 15000) &&
        (!userData || doesTokenMatchAccount(resolved.token, userData, storedAccounts))
      ) {
        return {
          accessToken: resolved.token,
          refreshToken: resolved.refreshToken,
          userData,
          accountKey,
          accounts: storedAccounts,
        };
      }

      const refreshTokenToUse = explicitRefreshToken || resolved.refreshToken;
      if (!refreshTokenToUse) {
        if (userData) {
          clearExpiredAccountInStorage(localStorageObj, userData, { removeAccountEntry: true });
        }
        throw new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
      }

      if (isTokenStrictlyExpired(refreshTokenToUse)) {
        clearExpiredAccountInStorage(localStorageObj, userData || { email: accountKey }, { removeAccountEntry: true });
        throw new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
      }

      const performRefreshCall = () =>
        axiosInstance.post(
          `${apiBase}/auth/refresh`,
          { refreshToken: refreshTokenToUse },
          {
            _skipAuthInterceptor: true,
            _sessionEpoch: epoch,
            timeout: requestTimeoutMs,
            signal: abortController.signal,
          }
        );

      const isSafeRefreshRetryError = (err) => {
        if (!err || isCancelledError(err)) return false;
        const status = err.response?.status;
        return (
          (typeof status === 'number' && status >= 500) ||
          err.response?.data?.data === 'REFRESH_TEMPORARY_ERROR'
        );
      };

      try {
        let res;
        try {
          res = await performRefreshCall();
        } catch (firstErr) {
          if (isCancelledError(firstErr) || epoch !== sessionEpoch || !isSafeRefreshRetryError(firstErr)) {
            throw firstErr;
          }

          // Re-check if another tab already refreshed and persisted a newer valid token
          const latestAfterFirst = resolveAccountCredentials(accountKey);
          const accountsSnapshot = readStoredAccounts(localStorageObj);
          if (
            latestAfterFirst.token &&
            latestAfterFirst.token !== failedToken &&
            !isTokenExpiredOrExpiringSoon(latestAfterFirst.token, 15000) &&
            (!userData || doesTokenMatchAccount(latestAfterFirst.token, userData, accountsSnapshot))
          ) {
            return {
              accessToken: latestAfterFirst.token,
              refreshToken: latestAfterFirst.refreshToken || refreshTokenToUse,
              userData: latestAfterFirst.userData || userData,
              accountKey: latestAfterFirst.accountKey || accountKey,
              accounts: accountsSnapshot,
            };
          }

          await waitWithAbort(refreshRetryDelayMs, abortController.signal);
          if (epoch !== sessionEpoch) {
            throw new axios.CanceledError('Account changed before refresh retry');
          }
          res = await performRefreshCall();
        }

        if (epoch !== sessionEpoch) {
          throw new axios.CanceledError('Account changed during token refresh');
        }

        const data = res?.data?.data;
        if (!res?.data?.success || !data?.accessToken) {
          throw new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
        }

        const mergedUserData = {
          ...(userData || {}),
          userId: data.userId ?? userData?.userId,
          email: data.email || userData?.email,
          username: data.username || userData?.username,
          firstName: data.firstName ?? userData?.firstName,
          lastName: data.lastName ?? userData?.lastName,
          accountType: data.accountType || userData?.accountType,
          isPrimary: data.isPrimary ?? userData?.isPrimary ?? false,
          role: data.role ?? userData?.role,
          onboarded: data.onboarded ?? userData?.onboarded,
          mailboxes: data.mailboxes ?? userData?.mailboxes,
          ...('profilePictureUrl' in data ? { profilePictureUrl: data.profilePictureUrl || null } : {}),
        };

        if (userData && !doesTokenMatchAccount(data.accessToken, userData, storedAccounts)) {
          throw new SessionExpiredError('Account identity mismatch during session refresh.', 403);
        }

        const nextRefreshToken = data.refreshToken || refreshTokenToUse;
        const activeUser = getActiveUserData();
        const shouldSetActive =
          epoch === sessionEpoch &&
          Boolean(
            (activeUser && isSameAccountEntry({ userData: activeUser }, mergedUserData)) ||
              (accountKey === '__active__' && resolved.isActiveAccount && activeUser)
          );

        const updatedAccounts = upsertAccountInStorage(localStorageObj, {
          token: data.accessToken,
          refreshToken: nextRefreshToken,
          userData: mergedUserData,
          accessTokenExpiresIn: data.accessTokenExpiresIn,
          refreshTokenExpiresIn: data.refreshTokenExpiresIn,
          setAsActive: shouldSetActive,
        });

        if (typeof onSessionUpdatedCb === 'function') {
          onSessionUpdatedCb({
            accountKey: getAccountKey(mergedUserData) || accountKey,
            accessToken: data.accessToken,
            refreshToken: nextRefreshToken,
            userData: mergedUserData,
            accounts: updatedAccounts,
            isActive: shouldSetActive,
          });
        }

        return {
          accessToken: data.accessToken,
          refreshToken: nextRefreshToken,
          userData: mergedUserData,
          accountKey: getAccountKey(mergedUserData) || accountKey,
          accounts: updatedAccounts,
        };
      } catch (err) {
        if (isCancelledError(err)) {
          throw err;
        }
        if (isTransientNetworkOrServerError(err)) {
          err.isTransient = true;
          throw err;
        }
        const status = err?.response?.status;
        if (status === 401 || status === 403 || err?.isSessionExpired) {
          const msg =
            status === 403
              ? err?.response?.data?.message || 'Account suspended or unauthorized.'
              : SESSION_EXPIRED_MESSAGE;
          const targetUser = userData || (accountKey.startsWith('email:') ? { email: accountKey.slice(6) } : null);
          if (targetUser) {
            clearExpiredAccountInStorage(localStorageObj, targetUser, { removeAccountEntry: true });
          }
          throw new SessionExpiredError(msg, status || 401);
        }
        throw err;
      }
    })();

    refreshPromises.set(accountKey, refreshTask);
    try {
      return await refreshTask;
    } finally {
      if (refreshPromises.get(accountKey) === refreshTask) {
        refreshPromises.delete(accountKey);
      }
    }
  };

  const verifySessionWithBackend = async (session, { epoch = sessionEpoch } = {}) => {
    const candidateUser = session?.userData || null;
    const candidateKey = session?.accountKey || getAccountKey(candidateUser) || '__active__';
    const isRetryableVerifyFailure = (err) => {
      if (isCancelledError(err)) return false;
      const status = err?.response?.status;
      return status === 502 || status === 503;
    };

    try {
      let meRes;
      try {
        meRes = await axiosInstance.get(`${apiBase}/users/me`, {
          headers: { Authorization: `Bearer ${session.accessToken}` },
          _accountKey: candidateKey,
          _expectedUserData: candidateUser,
          _sessionEpoch: epoch,
          _suppressSessionExpiredCallback: true,
          timeout: requestTimeoutMs,
          signal: abortController.signal,
        });
      } catch (firstErr) {
        if (!isRetryableVerifyFailure(firstErr) || epoch !== sessionEpoch) {
          throw firstErr;
        }
        // Single bounded retry only for idempotent GET /users/me on transient gateway/timeout errors
        meRes = await axiosInstance.get(`${apiBase}/users/me`, {
          headers: { Authorization: `Bearer ${session.accessToken}` },
          _accountKey: candidateKey,
          _expectedUserData: candidateUser,
          _sessionEpoch: epoch,
          _suppressSessionExpiredCallback: true,
          timeout: requestTimeoutMs,
          signal: abortController.signal,
        });
      }

      if (epoch !== sessionEpoch) {
        throw new axios.CanceledError('Account changed during session validation');
      }

      if (!meRes?.data?.success) {
        if (candidateUser) {
          clearExpiredAccountInStorage(localStorageObj, candidateUser, { removeAccountEntry: true });
        }
        throw new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
      }

      const profile = meRes.data.data || {};
      if (candidateUser && (profile.userId != null || profile.id != null || profile.email)) {
        if (!isSameAccountEntry({ userData: candidateUser, token: session.accessToken }, profile)) {
          throw new SessionExpiredError('Verified session profile does not match the selected account.', 401);
        }
      }
      const mergedUser = candidateUser ? { ...candidateUser, ...profile } : profile;
      const latestAccount = findStoredAccount(localStorageObj, mergedUser);
      const latestToken =
        latestAccount?.token ||
        (getActiveAccessToken() && doesTokenMatchAccount(getActiveAccessToken(), mergedUser, readStoredAccounts(localStorageObj))
          ? getActiveAccessToken()
          : '') ||
        session.accessToken;

      if (!latestToken || isTokenStrictlyExpired(latestToken)) {
        if (candidateUser) {
          clearExpiredAccountInStorage(localStorageObj, candidateUser, { removeAccountEntry: true });
        }
        throw new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
      }

      const activeUser = getActiveUserData();
      const updatedAccounts = upsertAccountInStorage(localStorageObj, {
        token: latestToken,
        refreshToken: latestAccount?.refreshToken || session.refreshToken || '',
        userData: mergedUser,
        setAsActive: Boolean(activeUser && isSameAccountEntry({ userData: activeUser }, mergedUser)),
        preserveExistingRefreshToken: true,
      });

      return {
        ...session,
        accessToken: latestToken,
        refreshToken: latestAccount?.refreshToken || session.refreshToken || '',
        userData: mergedUser,
        accountKey: getAccountKey(mergedUser) || candidateKey,
        accounts: updatedAccounts.length > 0 ? updatedAccounts : readStoredAccounts(localStorageObj),
        verifiedWithBackend: true,
      };
    } catch (err) {
      if (isCancelledError(err)) {
        throw err;
      }
      if (isTransientNetworkOrServerError(err) || err.isTransient) {
        err.isTransient = true;
        throw err;
      }
      if (err?.response?.status === 403) {
        throw err;
      }
      if (isGenuineAuthFailure(err)) {
        if (candidateUser) {
          clearExpiredAccountInStorage(localStorageObj, candidateUser, { removeAccountEntry: true });
        }
        throw new SessionExpiredError(formatSessionExpiredMessage(err), err?.response?.status || 401);
      }
      throw err;
    }
  };

  const ensureValidAccessTokenForAccount = async (account, { forceRefresh = false, verifyWithBackend = false } = {}) => {
    if (!account) {
      throw new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
    }

    const userData = account.userData || account;
    const accountKey = getAccountKey(userData) || '__active__';
    const storedAccounts = readStoredAccounts(localStorageObj);
    const latestAccount = findStoredAccount(localStorageObj, userData) || account;
    const token = latestAccount.token || account.token || '';
    const refreshToken = latestAccount.refreshToken || account.refreshToken || '';

    if (token && !doesTokenMatchAccount(token, userData, storedAccounts)) {
      throw new SessionExpiredError('Session token does not match the selected account. Please log in again.', 401);
    }

    let validSession;
    if (!forceRefresh && token && !isTokenExpiredOrExpiringSoon(token, 30000)) {
      validSession = {
        accessToken: token,
        refreshToken,
        userData: latestAccount.userData || userData,
        accountKey,
        accounts: storedAccounts,
      };
    } else if (!refreshToken) {
      clearExpiredAccountInStorage(localStorageObj, userData, { removeAccountEntry: true });
      throw new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
    } else {
      validSession = await refreshAccountSession(accountKey, {
        refreshToken,
        userData: latestAccount.userData || userData,
        failedToken: forceRefresh ? token : '',
        epoch: sessionEpoch,
      });
    }

    if (verifyWithBackend) {
      return verifySessionWithBackend(validSession, { epoch: sessionEpoch });
    }
    return validSession;
  };

  const authorizeOAuth = async ({ clientId, redirectUri, state, account, token, refreshToken, userData }) => {
    if (!clientId || !redirectUri) {
      throw new Error('Missing OAuth client_id or redirect_uri.');
    }

    if (oauthAuthorizeInFlight) {
      return oauthAuthorizeInFlight;
    }

    const requestEpoch = sessionEpoch;

    const runAuthorize = async () => {
      const targetUser = userData || account?.userData;
      const targetAccount = targetUser
        ? {
            token: token ?? account?.token ?? '',
            refreshToken: refreshToken ?? account?.refreshToken ?? '',
            userData: targetUser,
          }
        : null;

      if (!targetAccount || (!targetAccount.token && !targetAccount.refreshToken)) {
        throw new SessionExpiredError('Please sign in before authorizing.', 401);
      }

      let validSession = await ensureValidAccessTokenForAccount(targetAccount);
      if (requestEpoch !== sessionEpoch) {
        throw new axios.CanceledError('Account switched before authorization');
      }

      if (!validSession?.accessToken || isTokenStrictlyExpired(validSession.accessToken)) {
        validSession = await ensureValidAccessTokenForAccount(targetAccount, { forceRefresh: true });
        if (requestEpoch !== sessionEpoch) {
          throw new axios.CanceledError('Account switched during authorization refresh');
        }
      }

      const storedAccounts = readStoredAccounts(localStorageObj);
      if (!doesTokenMatchAccount(validSession.accessToken, validSession.userData, storedAccounts)) {
        throw new SessionExpiredError('Token identity mismatch for selected account.', 401);
      }

      const verifiedUid = validSession.userData?.userId ?? validSession.userData?.id ?? null;
      const verifiedEmail = validSession.userData?.email || '';

      let authRes;
      try {
        authRes = await axiosInstance.post(
          `${apiBase}/oauth/authorize`,
          {
            clientId,
            redirectUri,
            state,
            ...(verifiedUid != null ? { expectedUserId: Number(verifiedUid) } : {}),
            ...(verifiedEmail ? { expectedEmail: verifiedEmail } : {}),
          },
          {
            headers: { Authorization: `Bearer ${validSession.accessToken}` },
            _accountKey: validSession.accountKey,
            _expectedUserData: validSession.userData,
            _sessionEpoch: requestEpoch,
            _suppressSessionExpiredCallback: true,
            timeout: requestTimeoutMs,
            signal: abortController.signal,
          }
        );
      } catch (authErr) {
        if (!isCancelledError(authErr) && !isTransientNetworkOrServerError(authErr) && isGenuineAuthFailure(authErr)) {
          clearExpiredAccountInStorage(localStorageObj, validSession.userData || targetUser, {
            removeAccountEntry: true,
          });
          const sessionErr = new SessionExpiredError(
            formatSessionExpiredMessage(authErr),
            authErr?.response?.status || 401
          );
          sessionErr.response = authErr.response;
          throw sessionErr;
        }
        throw authErr;
      }

      if (requestEpoch !== sessionEpoch) {
        throw new axios.CanceledError('Account switched during authorization');
      }

      if (!authRes?.data?.success || !authRes?.data?.data?.code) {
        throw new Error(authRes?.data?.message || 'SSO authorization failed');
      }

      const code = authRes.data.data.code;
      const resolvedState = authRes.data.data.state ?? state;
      return {
        code,
        state: resolvedState,
        redirectUrl: buildAuthorizeRedirectUrl(redirectUri, code, resolvedState),
        session: validSession,
      };
    };

    oauthAuthorizeInFlight = runAuthorize();
    try {
      return await oauthAuthorizeInFlight;
    } finally {
      oauthAuthorizeInFlight = null;
    }
  };

  const installInterceptors = () => {
    const reqInterceptor = axiosInstance.interceptors.request.use(
      async (config) => {
        if (config._skipAuthInterceptor) {
          return config;
        }

        const isPublic = isPublicAuthEndpoint(config.url);
        if (isPublic) {
          if (config.headers && !config._keepExplicitAuthHeader) {
            clearAuthorizationHeader(config);
          }
          config._sessionEpoch = config._sessionEpoch ?? sessionEpoch;
          config.signal = composeAbortSignals(config.signal, abortController.signal);
          return config;
        }

        config._sessionEpoch = config._sessionEpoch ?? sessionEpoch;
        config.signal = composeAbortSignals(config.signal, abortController.signal);

        const accountKey = config._accountKey || getActiveAccountKey();
        config._accountKey = accountKey;

        const rawAuth = config.headers?.Authorization || config.headers?.authorization;
        const bearerToken =
          typeof rawAuth === 'string' && rawAuth.startsWith('Bearer ')
            ? rawAuth.slice(7).trim()
            : '';

        if (
          bearerToken &&
          !isLogoutEndpoint(config.url) &&
          !config._retry &&
          !config._skipProactiveRefresh &&
          isTokenExpiredOrExpiringSoon(bearerToken, 15000)
        ) {
          const resolved = resolveAccountCredentials(accountKey);
          const storedAccounts = readStoredAccounts(localStorageObj);

          if (
            resolved.token &&
            resolved.token !== bearerToken &&
            !isTokenExpiredOrExpiringSoon(resolved.token, 15000) &&
            (!resolved.userData || doesTokenMatchAccount(resolved.token, resolved.userData, storedAccounts))
          ) {
            setAuthorizationHeader(config, resolved.token);
            return config;
          }

          if (!resolved.refreshToken || isTokenStrictlyExpired(resolved.refreshToken)) {
            if (resolved.userData) {
              clearExpiredAccountInStorage(localStorageObj, resolved.userData, { removeAccountEntry: true });
            }
            const expiredErr = new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
            if (
              !config._suppressSessionExpiredCallback &&
              typeof onSessionExpiredCb === 'function' &&
              config._sessionEpoch === sessionEpoch &&
              (!bearerToken || !getActiveAccessToken() || bearerToken === getActiveAccessToken())
            ) {
              onSessionExpiredCb({ accountKey, token: bearerToken, error: expiredErr });
            }
            return Promise.reject(expiredErr);
          }

          try {
            const refreshed = await refreshAccountSession(accountKey, {
              refreshToken: resolved.refreshToken,
              userData: config._expectedUserData || resolved.userData,
              failedToken: bearerToken,
              epoch: config._sessionEpoch,
            });
            setAuthorizationHeader(config, refreshed.accessToken);
          } catch (refreshErr) {
            if (!isCancelledError(refreshErr) && isGenuineAuthFailure(refreshErr)) {
              if (
                !config._suppressSessionExpiredCallback &&
                typeof onSessionExpiredCb === 'function' &&
                config._sessionEpoch === sessionEpoch &&
                (!bearerToken || !getActiveAccessToken() || bearerToken === getActiveAccessToken())
              ) {
                onSessionExpiredCb({ accountKey, token: bearerToken, error: refreshErr });
              }
            }
            return Promise.reject(refreshErr);
          }
        }

        return config;
      },
      (error) => Promise.reject(error)
    );

    const resInterceptor = axiosInstance.interceptors.response.use(
      (response) => {
        const reqEpoch = response?.config?._sessionEpoch;
        if (reqEpoch !== undefined && reqEpoch !== sessionEpoch) {
          return Promise.reject(new axios.CanceledError('Discarded response from previous account session'));
        }
        return response;
      },
      async (error) => {
        const config = error?.config;

        if (isCancelledError(error)) {
          return Promise.reject(error);
        }

        if (config?._sessionEpoch !== undefined && config._sessionEpoch !== sessionEpoch) {
          return Promise.reject(new axios.CanceledError('Discarded error from previous account session'));
        }

        if (!config || config._skipAuthInterceptor || isPublicAuthEndpoint(config.url) || isLogoutEndpoint(config.url)) {
          return Promise.reject(error);
        }

        if (error.response?.status === 401) {
          const accountKey = config._accountKey || getActiveAccountKey();

          if (config._retry) {
            const rawRetryAuth = config.headers?.Authorization || config.headers?.authorization;
            const retrySentToken =
              typeof rawRetryAuth === 'string' && rawRetryAuth.startsWith('Bearer ')
                ? rawRetryAuth.slice(7).trim()
                : '';
            if (
              !config._suppressSessionExpiredCallback &&
              typeof onSessionExpiredCb === 'function' &&
              config._sessionEpoch === sessionEpoch &&
              (!retrySentToken || !getActiveAccessToken() || retrySentToken === getActiveAccessToken())
            ) {
              onSessionExpiredCb({ accountKey, token: retrySentToken, error });
            }
            return Promise.reject(error);
          }

          config._retry = true;
          const rawAuth = config.headers?.Authorization || config.headers?.authorization;
          const sentToken =
            typeof rawAuth === 'string' && rawAuth.startsWith('Bearer ')
              ? rawAuth.slice(7).trim()
              : '';

          const resolved = resolveAccountCredentials(accountKey);

          // Check if a newer valid token already exists in storage (e.g., refreshed by another tab)
          if (
            resolved.token &&
            resolved.token !== sentToken &&
            !isTokenExpiredOrExpiringSoon(resolved.token, 5000) &&
            (!resolved.userData || doesTokenMatchAccount(resolved.token, resolved.userData, readStoredAccounts(localStorageObj)))
          ) {
            setAuthorizationHeader(config, resolved.token);
            return axiosInstance(config);
          }

          if (!resolved.refreshToken || isTokenStrictlyExpired(resolved.refreshToken)) {
            if (resolved.userData) {
              clearExpiredAccountInStorage(localStorageObj, resolved.userData, { removeAccountEntry: true });
            }
            const expiredErr = new SessionExpiredError(SESSION_EXPIRED_MESSAGE, 401);
            if (
              !config._suppressSessionExpiredCallback &&
              typeof onSessionExpiredCb === 'function' &&
              config._sessionEpoch === sessionEpoch &&
              (!sentToken || !getActiveAccessToken() || sentToken === getActiveAccessToken())
            ) {
              onSessionExpiredCb({ accountKey, token: sentToken, error: expiredErr });
            }
            return Promise.reject(expiredErr);
          }

          try {
            const refreshed = await refreshAccountSession(accountKey, {
              refreshToken: resolved.refreshToken,
              userData: config._expectedUserData || resolved.userData,
              failedToken: sentToken,
              epoch: config._sessionEpoch,
            });

            if (config._sessionEpoch !== sessionEpoch) {
              return Promise.reject(new axios.CanceledError('Account switched after token refresh'));
            }

            setAuthorizationHeader(config, refreshed.accessToken);
            return axiosInstance(config);
          } catch (refreshErr) {
            if (isCancelledError(refreshErr)) {
              return Promise.reject(refreshErr);
            }
            if (isTransientNetworkOrServerError(refreshErr) || refreshErr.isTransient) {
              refreshErr.isTransient = true;
              return Promise.reject(refreshErr);
            }
            if (isGenuineAuthFailure(refreshErr)) {
              if (
                !config._suppressSessionExpiredCallback &&
                typeof onSessionExpiredCb === 'function' &&
                config._sessionEpoch === sessionEpoch &&
                (!sentToken || !getActiveAccessToken() || sentToken === getActiveAccessToken())
              ) {
                onSessionExpiredCb({ accountKey, token: sentToken, error: refreshErr });
              }
            }
            return Promise.reject(refreshErr);
          }
        }

        return Promise.reject(error);
      }
    );

    return () => {
      axiosInstance.interceptors.request.eject(reqInterceptor);
      axiosInstance.interceptors.response.eject(resInterceptor);
    };
  };

  return {
    setCallbacks,
    getSessionEpoch,
    getAbortSignal,
    cancelPendingRequests,
    getActiveUserData,
    getActiveAccessToken,
    getActiveRefreshToken,
    getActiveAccountKey,
    setActiveSessionStorage,
    clearActiveSessionStorage,
    refreshAccountSession,
    ensureValidAccessTokenForAccount,
    authorizeOAuth,
    fetchOAuthClientConfig,
    installInterceptors,
    getSessionStorage: () => sessionStorageObj,
  };
}
