import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  SESSION_EXPIRED_MESSAGE,
  STORAGE_KEYS,
  buildAuthorizeRedirectUrl,
  buildOAuthSearchString,
  classifyAuthRequestError,
  clearExpiredAccountInStorage,
  compactStoredUserData,
  createAuthSessionManager,
  doesTokenMatchAccount,
  formatSessionExpiredMessage,
  hasValidOrRefreshableSession,
  isCancelledError,
  isSameAccountEntry,
  isTokenExpiredOrExpiringSoon,
  isTransientNetworkOrServerError,
  parseOAuthParams,
  pruneExpiredSessionsInStorage,
  readStoredAccounts,
  resolveClientAccountRestriction,
  saveOAuthParamsToSession,
  upsertAccountInStorage,
  validateAuthenticatedIdentity,
  writeStoredAccounts,
} from './authSession.js';

const createMemoryStorage = (initial = {}) => {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  };
};

const makeJwt = ({ sub, userId, expOffsetSec }) => {
  const header = globalThis.Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = globalThis.Buffer.from(
    JSON.stringify({
      sub,
      userId,
      exp: Math.floor(Date.now() / 1000) + expOffsetSec,
    })
  ).toString('base64url');
  return `${header}.${payload}.sig`;
};

test('preserves client_id, redirect_uri, state, and PKCE params across OAuth flow', () => {
  const sessionStorage = createMemoryStorage();
  const search =
    '?client_id=cliks-business&redirect_uri=https%3A%2F%2Fcliksbusiness.com%2Fauth&state=xyz123&mode=business&code_challenge=abc_challenge&code_challenge_method=S256&prompt=login';

  const parsed = parseOAuthParams(search, '/', sessionStorage);
  assert.equal(parsed.clientId, 'cliks-business');
  assert.equal(parsed.redirectUri, 'https://cliksbusiness.com/auth');
  assert.equal(parsed.state, 'xyz123');
  assert.equal(parsed.registrationMode, 'business');
  assert.equal(parsed.codeChallenge, 'abc_challenge');
  assert.equal(parsed.codeChallengeMethod, 'S256');
  assert.equal(parsed.prompt, 'login');

  // Visiting legal page restores saved OAuth params from sessionStorage
  const legalParsed = parseOAuthParams('', '/privacy-policy', sessionStorage);
  assert.equal(legalParsed.clientId, 'cliks-business');
  assert.equal(legalParsed.codeChallenge, 'abc_challenge');
  assert.equal(legalParsed.codeChallengeMethod, 'S256');

  const rebuilt = buildOAuthSearchString(legalParsed);
  const rebuiltParams = new URLSearchParams(rebuilt);
  assert.equal(rebuiltParams.get('client_id'), 'cliks-business');
  assert.equal(rebuiltParams.get('redirect_uri'), 'https://cliksbusiness.com/auth');
  assert.equal(rebuiltParams.get('state'), 'xyz123');
  assert.equal(rebuiltParams.get('code_challenge'), 'abc_challenge');
  assert.equal(rebuiltParams.get('code_challenge_method'), 'S256');

  assert.equal(
    buildAuthorizeRedirectUrl('https://cliksbusiness.com/auth?src=portal', 'auth-code-1', 'xyz123'),
    'https://cliksbusiness.com/auth?src=portal&code=auth-code-1&state=xyz123'
  );
});

test('never triggers session-expired logout on public login 401 and never calls authorize without auth', async () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  let expiredCalled = false;
  const calls = [];

  const client = axios.create({
    adapter: async (config) => {
      calls.push({ url: config.url, auth: config.headers?.Authorization });
      if (config.url.endsWith('/auth/login')) {
        const err = new Error('Unauthorized');
        err.config = config;
        err.response = { status: 401, data: { success: false, message: 'Invalid credentials' } };
        throw err;
      }
      throw new Error(`Unexpected call: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    sessionStorageObj: sessionStorage,
    onSessionExpired: () => {
      expiredCalled = true;
    },
  });
  const eject = manager.installInterceptors();

  try {
    await assert.rejects(
      () => client.post('http://localhost:8080/api/auth/login', { email: 'a@bnxmail.com', password: 'wrong' }),
      (err) => err.response?.status === 401
    );
    assert.equal(expiredCalled, false);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].auth, undefined);

    await assert.rejects(
      () =>
        manager.authorizeOAuth({
          clientId: 'cliks-business',
          redirectUri: 'https://cliksbusiness.com/auth',
          state: 's1',
          account: null,
        }),
      (err) => err.isSessionExpired === true
    );
    // /oauth/authorize was NEVER called without authentication
    assert.equal(calls.length, 1);
  } finally {
    eject();
  }
});

test('proactively refreshes expired access token before /api/oauth/authorize', async () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const expiredAccess = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: -120 });
  const freshAccess = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 3600 });
  const validRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 86400 });

  const alice = { userId: 10, email: 'alice@bnxmail.com', username: 'alice', accountType: 'BUSINESS' };
  upsertAccountInStorage(localStorage, {
    token: expiredAccess,
    refreshToken: validRefresh,
    userData: alice,
  });

  const calls = [];
  const client = axios.create({
    adapter: async (config) => {
      calls.push({ url: config.url, auth: config.headers?.Authorization });
      if (config.url.endsWith('/auth/refresh')) {
        return {
          status: 200,
          data: {
            success: true,
            data: { ...alice, accessToken: freshAccess, refreshToken: validRefresh },
          },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/oauth/authorize')) {
        assert.equal(config.headers.Authorization, `Bearer ${freshAccess}`);
        return {
          status: 200,
          data: { success: true, data: { code: 'code-123', state: 'st-1' } },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    sessionStorageObj: sessionStorage,
  });
  const eject = manager.installInterceptors();

  try {
    const result = await manager.authorizeOAuth({
      clientId: 'cliks-business',
      redirectUri: 'https://cliksbusiness.com/auth',
      state: 'st-1',
      account: { token: expiredAccess, refreshToken: validRefresh, userData: alice },
    });
    assert.equal(result.code, 'code-123');
    assert.equal(result.redirectUrl, 'https://cliksbusiness.com/auth?code=code-123&state=st-1');
    assert.deepEqual(
      calls.map((c) => c.url),
      ['http://localhost:8080/api/auth/refresh', 'http://localhost:8080/api/oauth/authorize']
    );
    assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), freshAccess);
  } finally {
    eject();
  }
});

test('shares one refresh for concurrent 401s and retries /api/oauth/authorize only once', async () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const staleValidLookingAccess = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 600 });
  const freshAccess = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 3600 });
  const validRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 86400 });

  const alice = { userId: 10, email: 'alice@bnxmail.com', username: 'alice', accountType: 'BUSINESS' };
  upsertAccountInStorage(localStorage, {
    token: staleValidLookingAccess,
    refreshToken: validRefresh,
    userData: alice,
  });

  let refreshCount = 0;
  let authorizeCalls = 0;
  let failAllAuthorize = false;

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        await new Promise((r) => setTimeout(r, 10));
        return {
          status: 200,
          data: { success: true, data: { ...alice, accessToken: freshAccess, refreshToken: validRefresh } },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/emails/list') || config.url.endsWith('/users/me')) {
        if (config.headers.Authorization === `Bearer ${staleValidLookingAccess}`) {
          const err = new Error('401');
          err.config = config;
          err.response = { status: 401, data: { message: 'Token expired' } };
          throw err;
        }
        return { status: 200, data: { success: true, data: {} }, headers: {}, config };
      }
      if (config.url.endsWith('/oauth/authorize')) {
        authorizeCalls += 1;
        if (failAllAuthorize || config.headers.Authorization === `Bearer ${staleValidLookingAccess}`) {
          const err = new Error('401');
          err.config = config;
          err.response = { status: 401, data: { message: 'Unauthorized' } };
          throw err;
        }
        return {
          status: 200,
          data: { success: true, data: { code: 'retried-code', state: 's2' } },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    sessionStorageObj: sessionStorage,
  });
  const eject = manager.installInterceptors();

  try {
    // Concurrent 401s share a single /auth/refresh
    await Promise.all([
      client.get('http://localhost:8080/api/emails/list', {
        headers: { Authorization: `Bearer ${staleValidLookingAccess}` },
      }),
      client.get('http://localhost:8080/api/users/me', {
        headers: { Authorization: `Bearer ${staleValidLookingAccess}` },
      }),
    ]);
    assert.equal(refreshCount, 1);

    // Force an always-401 authorize to verify max 1 retry (no infinite loop)
    failAllAuthorize = true;
    await assert.rejects(
      () =>
        manager.authorizeOAuth({
          clientId: 'cliks-business',
          redirectUri: 'https://cliksbusiness.com/auth',
          state: 's2',
          account: { token: freshAccess, refreshToken: validRefresh, userData: alice },
        }),
      (err) => err.response?.status === 401
    );
    // 1 initial attempt + 1 retry after refresh = 2 total
    assert.equal(authorizeCalls, 2);
    assert.equal(refreshCount, 2);
  } finally {
    eject();
  }
});

test('does not log out or clear tokens on temporary network/server failure during refresh', async () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const expiredAccess = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: -60 });
  const freshAccess = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 3600 });
  const validRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 86400 });

  const alice = { userId: 10, email: 'alice@bnxmail.com', username: 'alice', accountType: 'BUSINESS' };
  upsertAccountInStorage(localStorage, {
    token: expiredAccess,
    refreshToken: validRefresh,
    userData: alice,
  });

  let expiredCallbackFired = false;
  let networkDown = true;

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/auth/refresh')) {
        if (networkDown) {
          const err = new Error('Network Error');
          err.config = config;
          err.code = 'ERR_NETWORK';
          throw err;
        }
        return {
          status: 200,
          data: { success: true, data: { ...alice, accessToken: freshAccess, refreshToken: validRefresh } },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/oauth/authorize')) {
        return {
          status: 200,
          data: { success: true, data: { code: 'recovered-code', state: 's3' } },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    sessionStorageObj: sessionStorage,
    onSessionExpired: () => {
      expiredCallbackFired = true;
    },
  });
  const eject = manager.installInterceptors();

  try {
    await assert.rejects(
      () =>
        manager.authorizeOAuth({
          clientId: 'cliks-business',
          redirectUri: 'https://cliksbusiness.com/auth',
          state: 's3',
          account: { token: expiredAccess, refreshToken: validRefresh, userData: alice },
        }),
      (err) => isTransientNetworkOrServerError(err)
    );
    assert.equal(expiredCallbackFired, false);
    assert.equal(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN), validRefresh);

    // Network recovers -> retry succeeds
    networkDown = false;
    const recovered = await manager.authorizeOAuth({
      clientId: 'cliks-business',
      redirectUri: 'https://cliksbusiness.com/auth',
      state: 's3',
      account: { token: expiredAccess, refreshToken: validRefresh, userData: alice },
    });
    assert.equal(recovered.code, 'recovered-code');
  } finally {
    eject();
  }
});

test('handles expired/revoked refresh token cleanly and isolates multi-account tokens', async () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const aliceToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 3600 });
  const bobToken = makeJwt({ sub: 'bob@bnxmail.com', userId: 20, expOffsetSec: -30 });
  const bobRevokedRefresh = makeJwt({ sub: 'bob@bnxmail.com', userId: 20, expOffsetSec: 86400 });

  const alice = { userId: 10, email: 'alice@bnxmail.com', username: 'alice' };
  const bob = { userId: 20, email: 'bob@bnxmail.com', username: 'bob' };

  upsertAccountInStorage(localStorage, { token: aliceToken, refreshToken: aliceToken, userData: alice });
  upsertAccountInStorage(localStorage, { token: bobToken, refreshToken: bobRevokedRefresh, userData: bob });

  assert.equal(doesTokenMatchAccount(aliceToken, bob), false);
  assert.equal(doesTokenMatchAccount(aliceToken, alice), true);
  assert.equal(isTokenExpiredOrExpiringSoon(bobToken), true);

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/auth/refresh')) {
        const err = new Error('Refresh token revoked');
        err.config = config;
        err.response = { status: 401, data: { success: false, message: 'Refresh token was expired or revoked.' } };
        throw err;
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    sessionStorageObj: sessionStorage,
  });
  const eject = manager.installInterceptors();

  try {
    // Rejects cross-account token reuse
    await assert.rejects(
      () =>
        manager.authorizeOAuth({
          clientId: 'cliks-business',
          redirectUri: 'https://cliksbusiness.com/auth',
          state: 's4',
          account: { token: aliceToken, refreshToken: '', userData: bob },
        }),
      (err) => err.isSessionExpired === true
    );

    // Revoked refresh token removes Bob's expired entry while preserving Alice's account
    await assert.rejects(
      () =>
        manager.authorizeOAuth({
          clientId: 'cliks-business',
          redirectUri: 'https://cliksbusiness.com/auth',
          state: 's4',
          account: { token: bobToken, refreshToken: bobRevokedRefresh, userData: bob },
        }),
      (err) => err.isSessionExpired === true
    );

    const remaining = JSON.parse(localStorage.getItem(STORAGE_KEYS.ACCOUNTS));
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].userData.email, 'alice@bnxmail.com');
  } finally {
    eject();
  }
});

test('cancels previous account pending requests on account switch', async () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const aliceToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 3600 });
  const alice = { userId: 10, email: 'alice@bnxmail.com', username: 'alice' };
  upsertAccountInStorage(localStorage, { token: aliceToken, refreshToken: aliceToken, userData: alice });

  const client = axios.create({
    adapter: async (config) => {
      await new Promise((r) => setTimeout(r, 30));
      if (config.signal?.aborted) {
        throw new axios.CanceledError('Aborted');
      }
      return { status: 200, data: { success: true, data: { code: 'late-alice-code' } }, headers: {}, config };
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    sessionStorageObj: sessionStorage,
  });
  const eject = manager.installInterceptors();

  try {
    const pendingAlice = manager.authorizeOAuth({
      clientId: 'cliks-business',
      redirectUri: 'https://cliksbusiness.com/auth',
      state: 's5',
      account: { token: aliceToken, refreshToken: aliceToken, userData: alice },
    });

    // User immediately switches account
    manager.cancelPendingRequests('Switched to another account');

    await assert.rejects(() => pendingAlice, (err) => isCancelledError(err));
  } finally {
    eject();
  }
});

test('prevents duplicate concurrent /api/oauth/authorize requests and reuses cross-tab refreshed tokens', async () => {
  const sharedLocalStorage = createMemoryStorage();
  const tab1SessionStorage = createMemoryStorage();
  const tab2SessionStorage = createMemoryStorage();

  const oldToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 300 });
  const tab1FreshToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 3600 });
  const refreshToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 10, expOffsetSec: 86400 });
  const alice = { userId: 10, email: 'alice@bnxmail.com', username: 'alice' };

  upsertAccountInStorage(sharedLocalStorage, {
    token: oldToken,
    refreshToken,
    userData: alice,
  });

  let authorizeCount = 0;
  let refreshCount = 0;

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/oauth/authorize')) {
        authorizeCount += 1;
        await new Promise((r) => setTimeout(r, 15));
        return {
          status: 200,
          data: { success: true, data: { code: 'single-code', state: 'st' } },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/emails/list')) {
        if (config.headers.Authorization === `Bearer ${oldToken}`) {
          const err = new Error('401');
          err.config = config;
          err.response = { status: 401, data: { message: 'Token expired' } };
          throw err;
        }
        return {
          status: 200,
          data: { success: true, data: { emails: [] } },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        return {
          status: 200,
          data: { success: true, data: { ...alice, accessToken: tab1FreshToken, refreshToken } },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const tab2Manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: sharedLocalStorage,
    sessionStorageObj: tab2SessionStorage,
  });
  const eject = tab2Manager.installInterceptors();

  try {
    // Rapid double click triggers only 1 /oauth/authorize request
    const [res1, res2] = await Promise.all([
      tab2Manager.authorizeOAuth({
        clientId: 'cliks-business',
        redirectUri: 'https://cliksbusiness.com/auth',
        state: 'st',
        account: { token: oldToken, refreshToken, userData: alice },
      }),
      tab2Manager.authorizeOAuth({
        clientId: 'cliks-business',
        redirectUri: 'https://cliksbusiness.com/auth',
        state: 'st',
        account: { token: oldToken, refreshToken, userData: alice },
      }),
    ]);
    assert.equal(authorizeCount, 1);
    assert.equal(res1.code, 'single-code');
    assert.equal(res2.code, 'single-code');

    // Simulate Tab 1 already refreshed token into shared localStorage
    upsertAccountInStorage(sharedLocalStorage, {
      token: tab1FreshToken,
      refreshToken,
      userData: alice,
    });
    // Tab 2's sessionStorage remains isolated from Tab 1
    parseOAuthParams('?client_id=cliks-business&redirect_uri=https://cliksbusiness.com/auth', '/', tab1SessionStorage);
    assert.equal(tab2SessionStorage.getItem(STORAGE_KEYS.OAUTH_PARAMS), null);

    // Tab 2 sends a request with oldToken -> gets 401 -> sees Tab 1 already stored tab1FreshToken -> retries without extra /auth/refresh
    const emailsRes = await client.get('http://localhost:8080/api/emails/list', {
      headers: { Authorization: `Bearer ${oldToken}` },
    });
    assert.equal(emailsRes.data.success, true);
    assert.equal(refreshCount, 0);
  } finally {
    eject();
  }
});

test('verifyWithBackend catches backend-invalidated token, refreshes once, and never forwards stale token', async () => {
  const localStorage = createMemoryStorage();
  const alice = { userId: 77, email: 'alice@bnxmail.com', username: 'alice' };
  const invalidatedJwt = makeJwt({ sub: 'alice@bnxmail.com', userId: 77, expOffsetSec: 600 });
  const freshJwt = makeJwt({ sub: 'alice@bnxmail.com', userId: 77, expOffsetSec: 3600 });
  const validRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 77, expOffsetSec: 86400 });

  upsertAccountInStorage(localStorage, { token: invalidatedJwt, refreshToken: validRefresh, userData: alice });

  const calls = [];
  const client = axios.create({
    adapter: async (config) => {
      calls.push({ url: config.url, auth: config.headers?.Authorization });
      if (config.url.endsWith('/users/me')) {
        if (config.headers?.Authorization === `Bearer ${invalidatedJwt}`) {
          const err = new Error('Unauthorized');
          err.config = config;
          err.response = {
            status: 401,
            data: { success: false, errorCode: 'SESSION_INVALIDATED', message: 'Session invalidated. Please login again.' },
          };
          throw err;
        }
        if (config.headers?.Authorization === `Bearer ${freshJwt}`) {
          return {
            status: 200,
            data: { success: true, data: { ...alice, firstName: 'Alice' } },
            headers: {},
            config,
          };
        }
      }
      if (config.url.endsWith('/auth/refresh')) {
        return {
          status: 200,
          data: { success: true, data: { ...alice, accessToken: freshJwt, refreshToken: validRefresh } },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected call: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
  });
  const eject = manager.installInterceptors();

  try {
    const valid = await manager.ensureValidAccessTokenForAccount(
      { token: invalidatedJwt, refreshToken: validRefresh, userData: alice },
      { verifyWithBackend: true }
    );
    assert.equal(valid.accessToken, freshJwt);
    assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), freshJwt);
    assert.equal(calls.filter((c) => c.url.endsWith('/auth/refresh')).length, 1);
  } finally {
    eject();
  }
});

test('clears expired tokens when refresh fails, surfaces standard session-expired message, and preserves revocation notice', async () => {
  const localStorage = createMemoryStorage();
  const alice = { userId: 88, email: 'alice@bnxmail.com', username: 'alice' };
  const expiredToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 88, expOffsetSec: -600 });
  const expiredRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 88, expOffsetSec: -120 });
  upsertAccountInStorage(localStorage, { token: expiredToken, refreshToken: expiredRefresh, userData: alice });

  assert.equal(hasValidOrRefreshableSession({ token: expiredToken, refreshToken: expiredRefresh }), false);

  let expiredCallbackMsg = '';
  let networkCalls = 0;
  const client = axios.create({
    adapter: async () => {
      networkCalls += 1;
      throw new Error('Should not send request with expired access and expired refresh token');
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    onSessionExpired: ({ error }) => {
      expiredCallbackMsg = formatSessionExpiredMessage(error);
    },
  });
  const eject = manager.installInterceptors();

  try {
    await assert.rejects(
      () => client.get('http://localhost:8080/api/emails/list', { headers: { Authorization: `Bearer ${expiredToken}` } }),
      (err) => err?.isSessionExpired === true && err.message === SESSION_EXPIRED_MESSAGE
    );
    assert.equal(networkCalls, 0);
    assert.equal(expiredCallbackMsg, SESSION_EXPIRED_MESSAGE);
    assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), null);
  } finally {
    eject();
  }

  // Pruning removes expired-only accounts before OAuth account-selection renders
  const bob = { userId: 89, email: 'bob@bnxmail.com', username: 'bob' };
  const validToken = makeJwt({ sub: 'bob@bnxmail.com', userId: 89, expOffsetSec: 3600 });
  upsertAccountInStorage(localStorage, { token: expiredToken, refreshToken: expiredRefresh, userData: alice });
  upsertAccountInStorage(localStorage, { token: validToken, refreshToken: '', userData: bob }, );
  const pruned = pruneExpiredSessionsInStorage(localStorage);
  assert.equal(pruned.removedCount, 1);
  assert.equal(pruned.hadExpiredSession, true);
  assert.equal(pruned.accounts.length, 1);
  assert.equal(pruned.accounts[0].userData.email, 'bob@bnxmail.com');

  // Explicit revocation message is preserved by formatSessionExpiredMessage
  const revokedErr = {
    response: {
      status: 401,
      data: {
        errorCode: 'SESSION_REVOKED',
        message: 'Your application access has been revoked. Please sign in again to continue.',
      },
    },
  };
  assert.equal(
    formatSessionExpiredMessage(revokedErr),
    'Your application access has been revoked. Please sign in again to continue.'
  );
});

test('classifies 400, 401, 403, 429, 5xx, timeout, network, and JS validation errors distinctly', () => {
  assert.equal(isTransientNetworkOrServerError(new Error('Missing OAuth client_id or redirect_uri.')), false);
  const badReq = classifyAuthRequestError({ response: { status: 400, data: { message: 'Invalid redirect_uri' } } });
  assert.equal(badReq.kind, 'bad_request');
  assert.equal(badReq.message, 'SSO Error: Invalid redirect_uri');

  const unauth = classifyAuthRequestError({ response: { status: 401, data: { errorCode: 'TOKEN_EXPIRED' } } });
  assert.equal(unauth.kind, 'unauthorized');
  assert.equal(unauth.message, SESSION_EXPIRED_MESSAGE);

  const forbidden = classifyAuthRequestError({
    response: { status: 403, data: { message: 'Account is suspended by administrator.' } },
  });
  assert.equal(forbidden.kind, 'forbidden');
  assert.equal(forbidden.message, 'Account is suspended by administrator.');

  const rateLimited = classifyAuthRequestError({
    response: { status: 429, headers: { 'retry-after': '30' }, data: {} },
  });
  assert.equal(rateLimited.kind, 'rate_limit');
  assert.ok(rateLimited.message.includes('30 seconds'));

  const gatewayErr = classifyAuthRequestError({ response: { status: 503, data: {} } });
  assert.equal(gatewayErr.kind, 'server_error');

  const timeoutErr = classifyAuthRequestError({ isAxiosError: true, code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' });
  assert.equal(timeoutErr.kind, 'timeout');

  const netErr = classifyAuthRequestError({ isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' });
  assert.equal(netErr.kind, 'network');
});

test('account selection clears cancelled refresh epoch, retries transient /users/me once, and completes repeated SSO logins', async () => {
  const localStorage = createMemoryStorage();
  const alice = { userId: 301, email: 'alice@bnxmail.com', username: 'alice' };
  const bob = { userId: 302, email: 'bob@bnxmail.com', username: 'bob' };

  const aliceExpired = makeJwt({ sub: 'alice@bnxmail.com', userId: 301, expOffsetSec: -60 });
  const aliceRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 301, expOffsetSec: 86400 });
  const aliceFresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 301, expOffsetSec: 3600 });

  const bobToken1 = makeJwt({ sub: 'bob@bnxmail.com', userId: 302, expOffsetSec: 3600 });
  const bobToken2 = makeJwt({ sub: 'bob@bnxmail.com', userId: 302, expOffsetSec: 3600 });
  const bobRefresh = makeJwt({ sub: 'bob@bnxmail.com', userId: 302, expOffsetSec: 86400 });

  upsertAccountInStorage(localStorage, { token: aliceExpired, refreshToken: aliceRefresh, userData: alice });
  upsertAccountInStorage(localStorage, { token: bobToken1, refreshToken: bobRefresh, userData: bob });

  let meAttemptsForAlice = 0;
  let markFirstRefreshStarted;
  const firstRefreshStarted = new Promise((resolve) => {
    markFirstRefreshStarted = resolve;
  });
  let releaseFirstRefresh;
  let refreshCalls = 0;
  const authorizeTokens = [];

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        if (refreshCalls === 1) {
          markFirstRefreshStarted?.();
          await new Promise((resolve) => {
            releaseFirstRefresh = resolve;
          });
          if (config.signal?.aborted) {
            throw new axios.CanceledError('aborted');
          }
        }
        return {
          status: 200,
          data: { success: true, data: { ...alice, accessToken: aliceFresh, refreshToken: aliceRefresh } },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/users/me')) {
        const auth = config.headers?.Authorization;
        if (auth === `Bearer ${aliceFresh}`) {
          meAttemptsForAlice += 1;
          if (meAttemptsForAlice === 1) {
            const err = new Error('Bad Gateway');
            err.config = config;
            err.response = { status: 503, data: {} };
            throw err;
          }
          return { status: 200, data: { success: true, data: alice }, headers: {}, config };
        }
        if (auth === `Bearer ${bobToken1}` || auth === `Bearer ${bobToken2}`) {
          return { status: 200, data: { success: true, data: bob }, headers: {}, config };
        }
      }
      if (config.url.endsWith('/oauth/authorize')) {
        const body = JSON.parse(config.data);
        authorizeTokens.push({ clientId: body.clientId, auth: config.headers?.Authorization });
        return {
          status: 200,
          data: { success: true, data: { code: `code-${body.clientId}-${authorizeTokens.length}`, state: body.state } },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
  });
  const eject = manager.installInterceptors();

  try {
    // Trigger an epoch-1 refresh for Alice, then immediately cancel and switch to Alice via new epoch
    const stalled = manager.refreshAccountSession('id:301', { refreshToken: aliceRefresh, userData: alice });
    await firstRefreshStarted;
    manager.cancelPendingRequests('Switching to selected account');
    releaseFirstRefresh?.();
    await stalled.catch(() => {});

    // Account selection validates Alice via /users/me (recovers from one 503) and authorizes Cliks Business
    const verifiedAlice = await manager.ensureValidAccessTokenForAccount(
      { token: aliceExpired, refreshToken: aliceRefresh, userData: alice },
      { verifyWithBackend: true }
    );
    assert.equal(verifiedAlice.accessToken, aliceFresh);
    assert.equal(meAttemptsForAlice, 2);

    const cliksAuth = await manager.authorizeOAuth({
      clientId: 'cliks-business',
      redirectUri: 'https://cliksbusiness.com/auth',
      state: 'c1',
      token: verifiedAlice.accessToken,
      refreshToken: aliceRefresh,
      userData: alice,
    });
    assert.equal(cliksAuth.code, 'code-cliks-business-1');

    // Repeated login / switching to Bob across Bit Tool, Beta Website, and Beta Storage uses Bob's token only
    for (const [cid, uri, tok] of [
      ['bit-tool', 'https://bit-tool.com/auth', bobToken1],
      ['beta_website', 'https://www.beta-softnet.com/', bobToken2],
      ['beta-storage', 'https://storage.beta-softnet.com/', bobToken2],
    ]) {
      const verifiedBob = await manager.ensureValidAccessTokenForAccount(
        { token: tok, refreshToken: bobRefresh, userData: bob },
        { verifyWithBackend: true }
      );
      const auth = await manager.authorizeOAuth({
        clientId: cid,
        redirectUri: uri,
        state: 's',
        token: verifiedBob.accessToken,
        refreshToken: bobRefresh,
        userData: bob,
      });
      assert.ok(auth.code.startsWith(`code-${cid}-`));
    }

    assert.equal(authorizeTokens[0].auth, `Bearer ${aliceFresh}`);
    assert.equal(authorizeTokens[1].auth, `Bearer ${bobToken1}`);
    assert.equal(authorizeTokens[2].auth, `Bearer ${bobToken2}`);
    assert.equal(authorizeTokens[3].auth, `Bearer ${bobToken2}`);
  } finally {
    eject();
  }
});

test('Add Another Account keeps A/B/C isolated, switches active session, validates identity, and isolates single-account logout', async () => {
  const localStorage = createMemoryStorage();

  const alice = { userId: 101, email: 'alice@bnxmail.com', username: 'alice', firstName: 'Alice', accountType: 'PERSONAL' };
  const bob = { userId: 202, email: 'bob@bnxmail.com', username: 'bob', firstName: 'Bob', accountType: 'BUSINESS' };
  const charlie = { userId: 303, email: 'alice@acme.com', username: 'alice', firstName: 'Charlie', accountType: 'BUSINESS' };

  const tokenA = makeJwt({ sub: 'alice@bnxmail.com', userId: 101, expOffsetSec: 3600 });
  const refreshA = makeJwt({ sub: 'alice@bnxmail.com', userId: 101, expOffsetSec: 86400 });
  const tokenB = makeJwt({ sub: 'bob@bnxmail.com', userId: 202, expOffsetSec: 3600 });
  const refreshB = makeJwt({ sub: 'bob@bnxmail.com', userId: 202, expOffsetSec: 86400 });
  const tokenC = makeJwt({ sub: 'alice@acme.com', userId: 303, expOffsetSec: 3600 });
  const refreshC = makeJwt({ sub: 'alice@acme.com', userId: 303, expOffsetSec: 86400 });

  // 1. Login Account A
  upsertAccountInStorage(localStorage, { token: tokenA, refreshToken: refreshA, userData: alice, setAsActive: true });
  localStorage.setItem(STORAGE_KEYS.LAST_IDENTIFIER, alice.email);
  assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), tokenA);

  // 2. Identity validation catches mismatched userId vs JWT claims immediately
  const claimMismatch = validateAuthenticatedIdentity(
    { userId: 202, email: 'bob@bnxmail.com', username: 'bob', accessToken: tokenA },
    { expectedIdentifier: 'bob@bnxmail.com', allAccounts: readStoredAccounts(localStorage) }
  );
  assert.equal(claimMismatch.valid, false);

  // 3. Add Account B (preserves Account A without overwriting it)
  const validB = validateAuthenticatedIdentity(
    { userId: 202, email: 'bob@bnxmail.com', username: 'bob', accessToken: tokenB },
    { expectedIdentifier: 'bob@bnxmail.com', allAccounts: readStoredAccounts(localStorage) }
  );
  assert.equal(validB.valid, true);
  upsertAccountInStorage(localStorage, { token: tokenB, refreshToken: refreshB, userData: bob, setAsActive: true });
  localStorage.setItem(STORAGE_KEYS.LAST_IDENTIFIER, bob.email);

  let saved = readStoredAccounts(localStorage);
  assert.equal(saved.length, 2);
  assert.equal(saved[0].userData.email, bob.email);
  assert.equal(saved[1].userData.email, alice.email);
  assert.equal(saved[1].token, tokenA);
  assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), tokenB);
  assert.equal(JSON.parse(localStorage.getItem(STORAGE_KEYS.USER_DATA)).userId, 202);

  // If Account B is requested again, stale Account A response MUST be rejected
  const crossAccountConflict = validateAuthenticatedIdentity(
    { userId: 101, email: 'alice@bnxmail.com', username: 'alice', accessToken: tokenA },
    { expectedIdentifier: 'bob@bnxmail.com', allAccounts: saved }
  );
  assert.equal(crossAccountConflict.valid, false);

  // 4. Add Account C (shares username 'alice' with Account A on another domain/userId — must NOT collide)
  assert.equal(isSameAccountEntry({ userData: { email: 'alice@bnxmail.com', username: 'alice' } }, { email: 'alice@acme.com', username: 'alice' }), false);
  upsertAccountInStorage(localStorage, { token: tokenC, refreshToken: refreshC, userData: charlie, setAsActive: true });
  saved = readStoredAccounts(localStorage);
  assert.equal(saved.length, 3);
  assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), tokenC);

  // 5. Switch between C -> A -> B and verify SSO authorization uses the selected account's token only
  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/users/me')) {
        const tok = config.headers.Authorization.replace('Bearer ', '');
        const u = tok === tokenA ? alice : tok === tokenB ? bob : charlie;
        return { status: 200, data: { success: true, data: u }, headers: {}, config };
      }
      if (config.url.endsWith('/oauth/authorize')) {
        return {
          status: 200,
          data: { success: true, data: { code: `code-${config.headers.Authorization.slice(-8)}`, state: 'st' } },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/auth/refresh')) {
        // Return a fresh Account A token while active user is cleared (simulating Add Another Account in progress)
        const nextA = makeJwt({ sub: 'alice@bnxmail.com', userId: 101, expOffsetSec: 7200 });
        return {
          status: 200,
          data: { success: true, data: { ...alice, accessToken: nextA, refreshToken: refreshA } },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
  });
  const eject = manager.installInterceptors();

  try {
    for (const [acc, expectedToken] of [
      [{ token: tokenA, refreshToken: refreshA, userData: alice }, tokenA],
      [{ token: tokenB, refreshToken: refreshB, userData: bob }, tokenB],
      [{ token: tokenC, refreshToken: refreshC, userData: charlie }, tokenC],
    ]) {
      const verified = await manager.ensureValidAccessTokenForAccount(acc, { verifyWithBackend: true });
      assert.equal(verified.accessToken, expectedToken);
      const oauthRes = await manager.authorizeOAuth({
        clientId: 'cliks-business',
        redirectUri: 'https://cliks.beta-softnet.com/',
        state: 's',
        token: verified.accessToken,
        refreshToken: acc.refreshToken,
        userData: acc.userData,
      });
      assert.equal(oauthRes.code, `code-${expectedToken.slice(-8)}`);
    }

    // Clearing active session during Add Another Account must NOT let background refresh of A hijack active storage
    manager.clearActiveSessionStorage();
    await manager.refreshAccountSession('id:101', { failedToken: tokenA, refreshToken: refreshA, userData: alice });
    assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), null);
    assert.equal(localStorage.getItem(STORAGE_KEYS.USER_DATA), null);

    // 6. Logging out of Account B removes only Account B, leaving Account A and Account C intact
    const remaining = clearExpiredAccountInStorage(localStorage, { token: tokenB, userData: bob }, { removeAccountEntry: true });
    assert.equal(remaining.length, 2);
    assert.ok(remaining.some((a) => a.userData.userId === 101));
    assert.ok(remaining.some((a) => a.userData.userId === 303));
    assert.equal(remaining.some((a) => a.userData.userId === 202), false);
    assert.notEqual(localStorage.getItem(STORAGE_KEYS.LAST_IDENTIFIER), bob.email);
  } finally {
    eject();
  }
});

test('first-attempt SSO recovers when /users/me returns 401 and initial /auth/refresh transiently returns 500', async () => {
  const localStorage = createMemoryStorage();
  const alice = { userId: 401, email: 'alice@bnxmail.com', username: 'alice', accountType: 'BUSINESS' };
  // Stale access token still looks valid locally (>30s), but backend rejects it with 401 TOKEN_EXPIRED
  const staleServerExpiredToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 401, expOffsetSec: 600 });
  const freshToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 401, expOffsetSec: 3600 });
  const validRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 401, expOffsetSec: 86400 });

  upsertAccountInStorage(localStorage, {
    token: staleServerExpiredToken,
    refreshToken: validRefresh,
    userData: alice,
  });

  let meCalls = 0;
  let refreshCalls = 0;
  let authorizeAuthHeader = '';

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/users/me')) {
        meCalls += 1;
        const authHeader = config.headers?.Authorization || config.headers?.authorization;
        if (authHeader === `Bearer ${staleServerExpiredToken}`) {
          const err = new Error('Unauthorized');
          err.config = config;
          err.response = {
            status: 401,
            data: { success: false, errorCode: 'TOKEN_EXPIRED', message: 'Access token expired' },
          };
          throw err;
        }
        assert.equal(authHeader, `Bearer ${freshToken}`);
        assert.equal(config.headers?.authorization, undefined);
        return { status: 200, data: { success: true, data: alice }, headers: {}, config };
      }

      if (config.url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        if (refreshCalls === 1) {
          const err = new Error('Temporary server error during token refresh');
          err.config = config;
          err.response = {
            status: 500,
            data: {
              success: false,
              data: 'REFRESH_TEMPORARY_ERROR',
              message: 'Temporary server error during token refresh. Please try again.',
            },
          };
          throw err;
        }
        return {
          status: 200,
          data: { success: true, data: { ...alice, accessToken: freshToken, refreshToken: validRefresh } },
          headers: {},
          config,
        };
      }

      if (config.url.endsWith('/oauth/authorize')) {
        authorizeAuthHeader = config.headers?.Authorization || config.headers?.authorization || '';
        return {
          status: 200,
          data: { success: true, data: { code: 'first-attempt-code', state: 'st-cliks' } },
          headers: {},
          config,
        };
      }

      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    refreshRetryDelayMs: 0,
  });
  const eject = manager.installInterceptors();

  try {
    // Run two concurrent session checks for Alice -> must share single-flight refresh & bounded 1 retry
    const [session1, session2] = await Promise.all([
      manager.ensureValidAccessTokenForAccount(
        { token: staleServerExpiredToken, refreshToken: validRefresh, userData: alice },
        { verifyWithBackend: true }
      ),
      manager.ensureValidAccessTokenForAccount(
        { token: staleServerExpiredToken, refreshToken: validRefresh, userData: alice },
        { verifyWithBackend: true }
      ),
    ]);

    assert.equal(session1.accessToken, freshToken);
    assert.equal(session2.accessToken, freshToken);
    assert.equal(refreshCalls, 2); // 1 initial 500 + 1 single-flight retry
    assert.equal(meCalls, 4); // 2 initial 401s + 2 retries with freshToken

    const authResult = await manager.authorizeOAuth({
      clientId: 'cliks-business',
      redirectUri: 'https://cliks.beta-softnet.com/',
      state: 'st-cliks',
      token: session1.accessToken,
      refreshToken: session1.refreshToken,
      userData: session1.userData,
    });
    assert.equal(authResult.code, 'first-attempt-code');
    assert.equal(authorizeAuthHeader, `Bearer ${freshToken}`);
    assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), freshToken);
  } finally {
    eject();
  }
});

test('fresh login does not reuse stale refresh tokens and stale 401s never invalidate a newer session', async () => {
  const localStorage = createMemoryStorage();
  const alice = { userId: 501, email: 'alice@bnxmail.com', username: 'alice', accountType: 'PERSONAL' };
  const oldExpiredRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 501, expOffsetSec: -600 });
  const staleToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 501, expOffsetSec: 600 });
  const freshToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 501, expOffsetSec: 3600 });

  upsertAccountInStorage(localStorage, {
    token: staleToken,
    refreshToken: oldExpiredRefresh,
    userData: alice,
  });

  // Fresh login passing empty refreshToken with preserveExistingRefreshToken: false must NOT keep oldExpiredRefresh
  const updatedAccounts = upsertAccountInStorage(localStorage, {
    token: freshToken,
    refreshToken: '',
    userData: alice,
    preserveExistingRefreshToken: false,
  });
  assert.equal(updatedAccounts[0].refreshToken, '');
  assert.equal(localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN), null);
  assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), freshToken);

  let expiredCallbackCount = 0;
  const expiredTokens = [];

  const client = axios.create({
    adapter: async (config) => {
      const authHeader = config.headers?.Authorization || config.headers?.authorization || '';
      if (config.url.endsWith('/ok-with-fresh') && authHeader === `Bearer ${freshToken}`) {
        return { status: 200, data: { success: true }, headers: {}, config };
      }
      const err = new Error('Unauthorized');
      err.config = config;
      err.response = {
        status: 401,
        data: { success: false, errorCode: 'TOKEN_INVALID', message: 'Invalid token' },
      };
      throw err;
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    onSessionExpired: ({ token }) => {
      expiredCallbackCount += 1;
      expiredTokens.push(token);
    },
  });
  const eject = manager.installInterceptors();

  try {
    // Request carrying staleToken recovers via newly active freshToken without firing onSessionExpired
    const recovered = await client.get('http://localhost:8080/api/ok-with-fresh', {
      headers: { Authorization: `Bearer ${staleToken}` },
    });
    assert.equal(recovered.status, 200);
    assert.equal(expiredCallbackCount, 0);

    // Delayed retried 401 still carrying staleToken when freshToken is active must NOT fire onSessionExpired
    await assert.rejects(
      () =>
        client.get('http://localhost:8080/api/emails/list', {
          headers: { Authorization: `Bearer ${staleToken}` },
          _retry: true,
        }),
      (err) => err?.response?.status === 401
    );
    assert.equal(expiredCallbackCount, 0);

    // Secondary hydration request with _suppressSessionExpiredCallback must NOT fire onSessionExpired
    await assert.rejects(
      () =>
        client.get('http://localhost:8080/api/users/2fa/accounts', {
          headers: { Authorization: `Bearer ${freshToken}` },
          _suppressSessionExpiredCallback: true,
        }),
      (err) => err?.isSessionExpired === true
    );
    assert.equal(expiredCallbackCount, 0);

    // Unsuppressed request with active freshToken DOES trigger onSessionExpired once
    await assert.rejects(
      () => client.get('http://localhost:8080/api/emails/list', { headers: { Authorization: `Bearer ${freshToken}` } }),
      (err) => err?.isSessionExpired === true
    );
    assert.equal(expiredCallbackCount, 1);
    assert.equal(expiredTokens[0], freshToken);
  } finally {
    eject();
  }
});

test('trusted backend client config isolates cliks-app personal accounts from cliks-business restrictions and updates selected account profile', async () => {
  // 1. Trusted backend config for cliks-app overrides untrusted ?mode=business URL parameter
  assert.equal(
    resolveClientAccountRestriction({
      clientConfig: { clientId: 'cliks-app', appName: 'Cliks', requiredAccountType: null, requiresBusinessAccount: false },
      clientId: 'cliks-app',
      urlRegistrationMode: 'business',
    }),
    ''
  );
  // 2. Trusted backend config for cliks-business enforces business even if URL omits mode
  assert.equal(
    resolveClientAccountRestriction({
      clientConfig: { clientId: 'cliks-business', appName: 'Cliks Business', requiredAccountType: 'BUSINESS', requiresBusinessAccount: true },
      clientId: 'cliks-business',
      urlRegistrationMode: '',
    }),
    'business'
  );
  // 3. Even before async client config resolves, cliks-app never inherits untrusted business mode
  assert.equal(
    resolveClientAccountRestriction({
      clientConfig: null,
      clientId: 'cliks-app',
      urlRegistrationMode: 'business',
    }),
    ''
  );

  const localStorage = createMemoryStorage();
  const accountA = { userId: 201, email: 'alice@bnxmail.com', username: 'alice', firstName: 'Alice', accountType: 'PUBLIC' };
  const partialAccountB = { userId: 202, email: 'bob@bnxmail.com', username: 'bob', accountType: 'PUBLIC' };
  const fullProfileB = {
    userId: 202,
    id: 202,
    email: 'bob@bnxmail.com',
    username: 'bob',
    firstName: 'Bob',
    lastName: 'Kapoor',
    name: 'Bob Kapoor',
    fullName: 'Bob Kapoor',
    accountType: 'PUBLIC',
  };

  const tokenA = makeJwt({ sub: 'alice@bnxmail.com', userId: 201, expOffsetSec: 3600 });
  const tokenB = makeJwt({ sub: 'bob@bnxmail.com', userId: 202, expOffsetSec: 3600 });
  const refreshA = makeJwt({ sub: 'alice@bnxmail.com', userId: 201, expOffsetSec: 86400 });
  const refreshB = makeJwt({ sub: 'bob@bnxmail.com', userId: 202, expOffsetSec: 86400 });

  upsertAccountInStorage(localStorage, { token: tokenA, refreshToken: refreshA, userData: accountA, setAsActive: true });
  upsertAccountInStorage(localStorage, { token: tokenB, refreshToken: refreshB, userData: partialAccountB, setAsActive: false });

  let authorizeBody = null;
  let authorizeAuth = '';

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/oauth/client/cliks-app')) {
        return {
          status: 200,
          data: {
            success: true,
            data: { clientId: 'cliks-app', appName: 'Cliks', requiredAccountType: null, requiresBusinessAccount: false },
          },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/users/me')) {
        assert.equal(config.headers?.Authorization, `Bearer ${tokenB}`);
        return { status: 200, data: { success: true, data: fullProfileB }, headers: {}, config };
      }
      if (config.url.endsWith('/oauth/authorize')) {
        authorizeAuth = config.headers?.Authorization || '';
        authorizeBody = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
        if (authorizeBody.clientId === 'cliks-business') {
          const err = new Error('Forbidden');
          err.config = config;
          err.response = {
            status: 403,
            data: { success: false, errorCode: 'ACCOUNT_TYPE_REQUIRED', message: 'This application requires a Business account.' },
          };
          throw err;
        }
        return {
          status: 200,
          data: { success: true, data: { code: 'cliks-code-bob', state: authorizeBody.state } },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
  });
  const eject = manager.installInterceptors();

  try {
    const trustedCfg = await manager.fetchOAuthClientConfig('cliks-app');
    assert.equal(trustedCfg.appName, 'Cliks');
    assert.equal(resolveClientAccountRestriction({ clientConfig: trustedCfg, clientId: 'cliks-app', urlRegistrationMode: 'business' }), '');

    const validB = await manager.ensureValidAccessTokenForAccount(
      { token: tokenB, refreshToken: refreshB, userData: partialAccountB },
      { verifyWithBackend: true }
    );
    assert.equal(validB.userData.name, 'Bob Kapoor');
    assert.equal(validB.userData.email, 'bob@bnxmail.com');

    // Persisted account B in storage now has full profile details while Account A stays untouched
    const storedAfter = readStoredAccounts(localStorage);
    const storedB = storedAfter.find((a) => a.userData.userId === 202);
    const storedA = storedAfter.find((a) => a.userData.userId === 201);
    assert.equal(storedB.userData.fullName, 'Bob Kapoor');
    assert.equal(storedA.userData.email, 'alice@bnxmail.com');
    assert.equal(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN), tokenA);

    const authRes = await manager.authorizeOAuth({
      clientId: 'cliks-app',
      redirectUri: 'https://cliks.beta-softnet.com/auth',
      state: 'add-account-bob',
      token: validB.accessToken,
      refreshToken: validB.refreshToken,
      userData: validB.userData,
    });
    assert.equal(authorizeAuth, `Bearer ${tokenB}`);
    assert.equal(authorizeBody.expectedUserId, 202);
    assert.equal(authorizeBody.expectedEmail, 'bob@bnxmail.com');
    assert.equal(authRes.code, 'cliks-code-bob');

    // Selecting Cliks Business for Personal Account B rejects 403 cleanly without wiping stored accounts
    await assert.rejects(
      () =>
        manager.authorizeOAuth({
          clientId: 'cliks-business',
          redirectUri: 'https://cliksbusiness.com/',
          state: 'biz-check',
          token: validB.accessToken,
          refreshToken: validB.refreshToken,
          userData: validB.userData,
        }),
      (err) => err?.response?.status === 403
    );
    assert.equal(readStoredAccounts(localStorage).length, 2);
  } finally {
    eject();
  }
});

test('cliks-app and cliks-business keep isolated OAuth search params and sessionStorage across logout/tabs', () => {
  const appTabSession = createMemoryStorage();
  const bizTabSession = createMemoryStorage();

  const cliksAppParams = parseOAuthParams(
    '?client_id=cliks-app&redirect_uri=https%3A%2F%2Fcliks.beta-softnet.com%2Fauth&state=fresh-app-state-1&prompt=login',
    '/',
    appTabSession
  );
  const cliksAppSearch = buildOAuthSearchString({
    ...cliksAppParams,
    registrationMode: resolveClientAccountRestriction({
      clientId: cliksAppParams.clientId,
      urlRegistrationMode: cliksAppParams.registrationMode,
    }),
  });
  const rebuiltApp = new URLSearchParams(cliksAppSearch);
  assert.equal(rebuiltApp.get('client_id'), 'cliks-app');
  assert.equal(rebuiltApp.get('redirect_uri'), 'https://cliks.beta-softnet.com/auth');
  assert.equal(rebuiltApp.get('state'), 'fresh-app-state-1');
  assert.equal(rebuiltApp.get('mode'), null);

  const cliksBizParams = parseOAuthParams(
    '?client_id=cliks-business&redirect_uri=https%3A%2F%2Fcliksbusiness.com%2Fauth&state=fresh-biz-state-2&mode=business&prompt=login',
    '/',
    bizTabSession
  );
  const cliksBizSearch = buildOAuthSearchString({
    ...cliksBizParams,
    registrationMode: resolveClientAccountRestriction({
      clientId: cliksBizParams.clientId,
      urlRegistrationMode: cliksBizParams.registrationMode,
    }),
  });
  const rebuiltBiz = new URLSearchParams(cliksBizSearch);
  assert.equal(rebuiltBiz.get('client_id'), 'cliks-business');
  assert.equal(rebuiltBiz.get('redirect_uri'), 'https://cliksbusiness.com/auth');
  assert.equal(rebuiltBiz.get('state'), 'fresh-biz-state-2');
  assert.equal(rebuiltBiz.get('mode'), 'business');

  // Clearing clientId removes sessionStorage OAuth state so stale cliks-business cannot leak on non-OAuth entry
  saveOAuthParamsToSession({ ...cliksBizParams, clientId: '' }, bizTabSession);
  assert.equal(bizTabSession.getItem(STORAGE_KEYS.OAUTH_PARAMS), null);
  assert.equal(JSON.parse(appTabSession.getItem(STORAGE_KEYS.OAUTH_PARAMS)).clientId, 'cliks-app');
});

test('does not blindly retry timed-out /auth/refresh or /users/me calls', async () => {
  const localStorage = createMemoryStorage();
  const alice = { userId: 701, email: 'alice@bnxmail.com', username: 'alice', accountType: 'PUBLIC' };
  const expiredToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 701, expOffsetSec: -60 });
  const validToken = makeJwt({ sub: 'alice@bnxmail.com', userId: 701, expOffsetSec: 3600 });
  const validRefresh = makeJwt({ sub: 'alice@bnxmail.com', userId: 701, expOffsetSec: 86400 });

  upsertAccountInStorage(localStorage, { token: expiredToken, refreshToken: validRefresh, userData: alice });

  let refreshAttempts = 0;
  let meAttempts = 0;
  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/auth/refresh')) {
        refreshAttempts += 1;
        const err = new Error('timeout of 15000ms exceeded');
        err.code = 'ECONNABORTED';
        err.config = config;
        throw err;
      }
      if (config.url.endsWith('/users/me')) {
        meAttempts += 1;
        const err = new Error('timeout of 15000ms exceeded');
        err.code = 'ECONNABORTED';
        err.config = config;
        throw err;
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'http://localhost:8080/api',
    localStorageObj: localStorage,
    refreshRetryDelayMs: 0,
  });
  const eject = manager.installInterceptors();

  try {
    await assert.rejects(
      () =>
        manager.ensureValidAccessTokenForAccount(
          { token: expiredToken, refreshToken: validRefresh, userData: alice },
          { verifyWithBackend: true }
        ),
      (err) => err?.code === 'ECONNABORTED' && classifyAuthRequestError(err).kind === 'timeout'
    );
    assert.equal(refreshAttempts, 1);

    upsertAccountInStorage(localStorage, { token: validToken, refreshToken: validRefresh, userData: alice });
    await assert.rejects(
      () =>
        manager.ensureValidAccessTokenForAccount(
          { token: validToken, refreshToken: validRefresh, userData: alice },
          { verifyWithBackend: true }
        ),
      (err) => err?.code === 'ECONNABORTED'
    );
    assert.equal(meAttempts, 1);
  } finally {
    eject();
  }
});

test('refreshAccountSession coalesces canonical account key aliases into a single refresh request and skips 504 double-retry on /users/me', async () => {
  const localStorage = createMemoryStorage();
  const apiBase = 'https://api.bnxmail.com/api';
  const biz = { userId: 505, email: 'biz@acme.com', username: 'biz', accountType: 'BUSINESS' };
  const expiredToken = makeJwt({ sub: biz.email, userId: biz.userId, expOffsetSec: -60 });
  const freshToken = makeJwt({ sub: biz.email, userId: biz.userId, expOffsetSec: 900 });
  const validRefresh = makeJwt({ sub: biz.email, userId: biz.userId, expOffsetSec: 86400 });

  upsertAccountInStorage(localStorage, { token: expiredToken, refreshToken: validRefresh, userData: biz });

  let refreshCount = 0;
  let meCount = 0;
  const client = axios.create({
    adapter: async (config) => {
      if (config.url === `${apiBase}/auth/refresh`) {
        refreshCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 25));
        return {
          status: 200,
          data: { success: true, data: { ...biz, accessToken: freshToken, refreshToken: validRefresh } },
          headers: {},
          config,
        };
      }
      if (config.url === `${apiBase}/users/me`) {
        meCount += 1;
        const err = new Error('Gateway Timeout');
        err.response = { status: 504, data: { message: 'Gateway Timeout' } };
        throw err;
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase,
    localStorageObj: localStorage,
  });
  const eject = manager.installInterceptors();

  try {
    // Concurrent refreshes requested via __active__, email key, and id key coalesce to 1 network request
    const [r1, r2, r3] = await Promise.all([
      manager.refreshAccountSession('__active__'),
      manager.refreshAccountSession('email:biz@acme.com'),
      manager.refreshAccountSession('id:505'),
    ]);
    assert.equal(refreshCount, 1);
    assert.equal(r1.accessToken, freshToken);
    assert.equal(r2.accessToken, freshToken);
    assert.equal(r3.accessToken, freshToken);

    // 504 Gateway Timeout on /users/me must NOT double-retry into a ~30s wait
    await assert.rejects(
      () =>
        manager.ensureValidAccessTokenForAccount(
          { token: freshToken, refreshToken: validRefresh, userData: biz },
          { verifyWithBackend: true }
        ),
      (err) => err?.response?.status === 504
    );
    assert.equal(meCount, 1);
  } finally {
    eject();
  }
});

test('compactStoredUserData strips oversized inline base64 images while keeping valid URLs and essential fields', () => {
  const hugeDataUrl = `data:image/png;base64,${'A'.repeat(12000)}`;
  const compacted = compactStoredUserData({
    userId: 77,
    email: 'alice@bnxmail.com',
    firstName: 'Alice',
    profilePictureUrl: hugeDataUrl,
    profilePhoto: hugeDataUrl,
    companyLogo: hugeDataUrl,
    mailboxes: [
      { id: 1, email: 'alice@bnxmail.com', isPrimary: true, signatureHtml: '<b>Long</b>'.repeat(500) },
    ],
  });

  assert.equal(compacted.userId, 77);
  assert.equal(compacted.email, 'alice@bnxmail.com');
  assert.equal(compacted.profilePictureUrl, undefined);
  assert.equal(compacted.profilePhoto, undefined);
  assert.equal(compacted.companyLogo, undefined);
  assert.deepEqual(compacted.mailboxes, [{ id: 1, email: 'alice@bnxmail.com', isPrimary: true }]);

  const normalUrlUser = compactStoredUserData({
    userId: 78,
    email: 'bob@bnxmail.com',
    profilePictureUrl: 'https://api.bnxmail.com/api/users/profile-picture/bob',
  });
  assert.equal(normalUrlUser.profilePictureUrl, 'https://api.bnxmail.com/api/users/profile-picture/bob');
});

test('writeStoredAccounts and upsertAccountInStorage recover cleanly from QuotaExceededError without throwing', () => {
  const createQuotaStorage = (maxBytes) => {
    const store = new Map();
    return {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, val) => {
        const str = String(val);
        let total = str.length;
        for (const [k, v] of store.entries()) {
          if (k !== key) total += String(v).length;
        }
        if (total > maxBytes) {
          const err = new Error(`Failed to execute 'setItem' on 'Storage': Setting the value of '${key}' exceeded the quota.`);
          err.name = 'QuotaExceededError';
          throw err;
        }
        store.set(key, str);
      },
      removeItem: (key) => store.delete(key),
      clear: () => store.clear(),
    };
  };

  const activeToken = makeJwt({ userId: 1, sub: 'active@bnxmail.com', expOffsetSec: 3600 });
  const staleToken = makeJwt({ userId: 2, sub: 'stale@bnxmail.com', expOffsetSec: -600 });
  const thirdToken = makeJwt({ userId: 3, sub: 'third@bnxmail.com', expOffsetSec: 3600 });

  const bloatedBoxes = Array.from({ length: 15 }, (_, idx) => ({
    id: idx + 1,
    email: `alias${idx}@bnxmail.com`,
    isPrimary: idx === 0,
  }));

  // Budget of 700 fits minimal active + third accounts after pruning stale/mailboxes
  const mediumStorage = createQuotaStorage(700);
  const accountsInput = [
    {
      token: thirdToken,
      refreshToken: '',
      userData: { userId: 3, email: 'third@bnxmail.com', mailboxes: bloatedBoxes },
    },
    {
      token: staleToken,
      refreshToken: '',
      userData: { userId: 2, email: 'stale@bnxmail.com', mailboxes: bloatedBoxes },
    },
    {
      token: activeToken,
      refreshToken: '',
      userData: {
        userId: 1,
        email: 'active@bnxmail.com',
        profilePictureUrl: 'data:image/png;base64,small',
        mailboxes: bloatedBoxes,
      },
    },
  ];

  const mediumResult = writeStoredAccounts(mediumStorage, accountsInput, {
    activeToken,
    activeUserData: { userId: 1, email: 'active@bnxmail.com' },
  });
  assert.ok(mediumResult.some((a) => a.token === activeToken));
  const mediumPersisted = readStoredAccounts(mediumStorage);
  assert.equal(mediumPersisted.length, 2);
  assert.ok(mediumPersisted.some((a) => a.userData.email === 'active@bnxmail.com'));

  // Tight budget of 260 forces trimming oldest non-active accounts while prioritizing the active account
  const tightStorage = createQuotaStorage(260);
  const tightResult = writeStoredAccounts(tightStorage, accountsInput, {
    activeToken,
    activeUserData: { userId: 1, email: 'active@bnxmail.com' },
  });
  assert.equal(tightResult.length, 1);
  assert.equal(tightResult[0].userData.email, 'active@bnxmail.com');
  const tightPersisted = readStoredAccounts(tightStorage);
  assert.equal(tightPersisted.length, 1);
  assert.equal(tightPersisted[0].userData.email, 'active@bnxmail.com');

  // Calling upsertAccountInStorage on a 0-byte full storage never throws uncaught QuotaExceededError
  const zeroStorage = createQuotaStorage(10);
  assert.doesNotThrow(() =>
    upsertAccountInStorage(zeroStorage, {
      token: activeToken,
      refreshToken: '',
      userData: { userId: 1, email: 'active@bnxmail.com' },
      setAsActive: true,
    })
  );
});
