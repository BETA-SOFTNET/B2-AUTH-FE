import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  createAuthSessionManager,
  upsertAccountInStorage,
} from './authSession.js';
import {
  LOGIN_REQUEST_TIMEOUT_MS,
  buildAccountUserDataFromLogin,
  formatAccountSwitchError,
  formatLoginRequestError,
  hasCompleteLoginProfile,
  needsProfileFetchForSwitch,
  performDeduplicatedFetch,
  runAccountSwitchFlow,
  runDirectDashboardLoginCompletion,
  shouldShowBusinessOnboarding,
} from './loginFlow.js';
import { syncPrimaryStatusInAccounts } from './primaryAccounts.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const createMemoryStorage = (initial = {}) => {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  };
};

const makeJwt = ({ sub, userId, expOffsetSec = 900 }) => {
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

test('hasCompleteLoginProfile and buildAccountUserDataFromLogin extract full identity without /users/me', () => {
  const loginData = {
    accessToken: 'tok-1',
    refreshToken: 'ref-1',
    userId: 42,
    username: 'alex',
    firstName: 'Alex',
    lastName: 'Roy',
    email: 'alex@bnxmail.com',
    accountType: 'PERSONAL',
    isPrimary: true,
    role: 'PUBLIC_USER',
    onboarded: true,
    mailboxes: [{ emailId: 10, email: 'alex@bnxmail.com', isPrimary: true }],
    profilePictureUrl: 'https://api.bnxmail.com/uploads/profiles/a.png',
  };

  assert.equal(hasCompleteLoginProfile(loginData), true);
  assert.equal(hasCompleteLoginProfile({ accessToken: 'tok-only' }), false);

  const built = buildAccountUserDataFromLogin(loginData);
  assert.equal(built.userId, 42);
  assert.equal(built.email, 'alex@bnxmail.com');
  assert.equal(built.fullName, 'Alex Roy');
  assert.equal(built.accountType, 'PERSONAL');
  assert.equal(built.isPrimary, true);
  assert.equal(built.onboarded, true);
});

test('runDirectDashboardLoginCompletion navigates promptly without blocking on /users/me and defers secondary fetches', async () => {
  const events = [];
  const authData = {
    accessToken: 'tok-fast',
    userId: 7,
    firstName: 'Sam',
    lastName: 'Lee',
    email: 'sam@bnxmail.com',
    accountType: 'PERSONAL',
    isPrimary: true,
    onboarded: true,
    mailboxes: [{ emailId: 1, email: 'sam@bnxmail.com', isPrimary: true }],
  };
  const initialProfile = buildAccountUserDataFromLogin(authData);

  const simulatedLoginMs = 120;
  const simulatedUsersMeMs = 180;
  const tBeforeStart = performance.now();
  await delay(simulatedLoginMs);
  await delay(simulatedUsersMeMs);
  const baselineMs = performance.now() - tBeforeStart;

  let verifyMeCalls = 0;
  const tAfterStart = performance.now();
  await delay(simulatedLoginMs);
  const result = await runDirectDashboardLoginCompletion({
    authData,
    initialToken: authData.accessToken,
    initialProfile,
    isRecoveryFallback: false,
    verifyWithMe: async () => {
      verifyMeCalls += 1;
      await delay(simulatedUsersMeMs);
      return { ok: true, token: authData.accessToken, profile: initialProfile };
    },
    isSessionActive: () => true,
    commitSession: () => {
      events.push('commitSession');
    },
    navigateAfterLogin: () => {
      events.push('navigateAfterLogin');
    },
    fetchEssentialEmails: async () => {
      events.push('emails:start');
      await delay(30);
      events.push('emails:done');
    },
    hydrateSecondaryDashboard: async () => {
      events.push('secondary:start');
      await delay(20);
      events.push('secondary:done');
    },
  });
  const optimizedMs = performance.now() - tAfterStart;

  assert.equal(result, true);
  assert.equal(verifyMeCalls, 0);
  assert.deepEqual(events.slice(0, 3), ['commitSession', 'navigateAfterLogin', 'emails:start']);
  assert.ok(
    optimizedMs < baselineMs - 100,
    `Expected optimized flow (${optimizedMs.toFixed(1)}ms) faster than baseline (${baselineMs.toFixed(1)}ms)`
  );

  await delay(80);
  assert.deepEqual(events, [
    'commitSession',
    'navigateAfterLogin',
    'emails:start',
    'emails:done',
    'secondary:start',
    'secondary:done',
  ]);
});

test('runAccountSwitchFlow switches across Personal, Business, and Child accounts without /users/me or page reload', async () => {
  const localStorage = createMemoryStorage();
  const apiBase = 'https://api.bnxmail.com/api';

  const personal = {
    userId: 101,
    email: 'person@bnxmail.com',
    username: 'person',
    firstName: 'Pat',
    lastName: 'User',
    accountType: 'PERSONAL',
    onboarded: true,
    isPrimary: true,
  };
  const business = {
    userId: 202,
    email: 'owner@acmecorp.com',
    username: 'owner',
    firstName: 'Boss',
    lastName: 'Corp',
    accountType: 'BUSINESS',
    onboarded: true,
    isPrimary: true,
  };
  const child = {
    userId: 303,
    email: 'kid@bnxmail.com',
    username: 'kid',
    firstName: 'Junior',
    lastName: 'User',
    accountType: 'CHILD',
    onboarded: true,
    isPrimary: false,
  };

  const personalToken = makeJwt({ sub: personal.email, userId: personal.userId, expOffsetSec: 900 });
  const businessExpiredToken = makeJwt({ sub: business.email, userId: business.userId, expOffsetSec: -60 });
  const businessFreshToken = makeJwt({ sub: business.email, userId: business.userId, expOffsetSec: 900 });
  const businessRefresh = makeJwt({ sub: business.email, userId: business.userId, expOffsetSec: 86400 });
  const childToken = makeJwt({ sub: child.email, userId: child.userId, expOffsetSec: 900 });
  const childRefresh = makeJwt({ sub: child.email, userId: child.userId, expOffsetSec: 86400 });

  upsertAccountInStorage(localStorage, { token: childToken, refreshToken: childRefresh, userData: child });
  upsertAccountInStorage(localStorage, {
    token: businessExpiredToken,
    refreshToken: businessRefresh,
    userData: business,
  });
  upsertAccountInStorage(localStorage, { token: personalToken, refreshToken: 'ref-p', userData: personal });

  let usersMeCalls = 0;
  let refreshCalls = 0;
  const client = axios.create({
    adapter: async (config) => {
      if (config.url === `${apiBase}/users/me`) {
        usersMeCalls += 1;
        const err = new Error('Simulated slow/broken /users/me for business/child');
        err.response = { status: 500, data: { message: 'Lazy proxy / duplicate profile failure' } };
        throw err;
      }
      if (config.url === `${apiBase}/auth/refresh`) {
        refreshCalls += 1;
        return {
          status: 200,
          data: {
            success: true,
            data: {
              ...business,
              accessToken: businessFreshToken,
              refreshToken: businessRefresh,
              accessTokenExpiresIn: 900,
            },
          },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase,
    localStorageObj: localStorage,
  });

  let activeState = { token: personalToken, user: personal };
  const switchInFlightRef = { current: false };

  const performSwitch = async (targetAccount) => {
    const entry = { token: targetAccount.token, refreshToken: targetAccount.refreshToken, userData: targetAccount.userData };
    return runAccountSwitchFlow({
      account: entry,
      switchInFlightRef,
      cancelPendingRequests: (r) => manager.cancelPendingRequests(r),
      ensureValidSession: (acc) =>
        manager.ensureValidAccessTokenForAccount(acc, { verifyWithBackend: false }),
      isSessionActive: (tok) => activeState.token === tok,
      commitSwitchedSession: (validSession, resolvedUser) => {
        manager.setActiveSessionStorage({
          token: validSession.accessToken,
          refreshToken: validSession.refreshToken,
          userData: resolvedUser,
        });
        activeState = { token: validSession.accessToken, user: resolvedUser };
      },
      navigateAfterSwitch: () => {},
      fetchEssentialEmails: () => Promise.resolve(),
      hydrateSecondaryDashboard: () => Promise.resolve(),
    });
  };

  // All 6 transitions across Personal, Business, and Child
  const transitions = [
    // Personal -> Business (refreshes expired token via /auth/refresh cleanly)
    { token: businessExpiredToken, refreshToken: businessRefresh, userData: business, expectId: 202, expectType: 'BUSINESS' },
    // Business -> Child (reuses valid child session without password/refresh)
    { token: childToken, refreshToken: childRefresh, userData: child, expectId: 303, expectType: 'CHILD' },
    // Child -> Business (reuses newly refreshed business token!)
    { token: businessFreshToken, refreshToken: businessRefresh, userData: business, expectId: 202, expectType: 'BUSINESS' },
    // Business -> Personal
    { token: personalToken, refreshToken: 'ref-p', userData: personal, expectId: 101, expectType: 'PERSONAL' },
    // Personal -> Child
    { token: childToken, refreshToken: childRefresh, userData: child, expectId: 303, expectType: 'CHILD' },
    // Child -> Personal
    { token: personalToken, refreshToken: 'ref-p', userData: personal, expectId: 101, expectType: 'PERSONAL' },
  ];

  for (const step of transitions) {
    const res = await performSwitch(step);
    assert.equal(res.ok, true);
    assert.equal(activeState.user.userId, step.expectId);
    assert.equal(activeState.user.accountType, step.expectType);
    assert.equal(manager.getActiveUserData()?.userId, step.expectId);
  }

  assert.equal(usersMeCalls, 0);
  assert.equal(refreshCalls, 1);
});

test('runAccountSwitchFlow preserves active account on failure and blocks duplicate clicks during in-flight switch', async () => {
  const switchInFlightRef = { current: false };
  let cancelCalls = 0;
  let ensureCalls = 0;
  let commitCalls = 0;
  let activeAccount = { userId: 101, email: 'person@bnxmail.com', accountType: 'PERSONAL' };

  const p1 = runAccountSwitchFlow({
    account: { token: 'tok-b', userData: { userId: 202, email: 'biz@acme.com', accountType: 'BUSINESS' } },
    switchInFlightRef,
    cancelPendingRequests: () => {
      cancelCalls += 1;
    },
    ensureValidSession: async () => {
      ensureCalls += 1;
      await delay(30);
      const err = new Error('timeout of 15000ms exceeded');
      err.code = 'ECONNABORTED';
      throw err;
    },
    commitSwitchedSession: () => {
      commitCalls += 1;
      activeAccount = { userId: 202 };
    },
    onSwitchFailed: () => {},
  });

  // Immediate duplicate click while switch is in flight must be ignored without cancelling active request
  const p2 = runAccountSwitchFlow({
    account: { token: 'tok-b', userData: { userId: 202, email: 'biz@acme.com', accountType: 'BUSINESS' } },
    switchInFlightRef,
    cancelPendingRequests: () => {
      cancelCalls += 1;
    },
    ensureValidSession: async () => {
      ensureCalls += 1;
      return {};
    },
    commitSwitchedSession: () => {
      commitCalls += 1;
    },
  });

  const [res1, res2] = await Promise.all([p1, p2]);
  assert.equal(res1.ok, false);
  assert.match(res1.error, /timed out/i);
  assert.equal(res2.inFlight, true);
  assert.equal(cancelCalls, 1);
  assert.equal(ensureCalls, 1);
  assert.equal(commitCalls, 0);
  assert.equal(activeAccount.userId, 101); // Previous active account preserved

  assert.equal(
    formatAccountSwitchError({ isSessionExpired: true, response: { status: 401 } }),
    'The selected account session has expired. Please sign in to that account again.'
  );
  assert.equal(
    formatAccountSwitchError({ response: { status: 403, data: { message: 'Account suspended' } } }),
    'Account suspended'
  );
});

test('performDeduplicatedFetch coalesces concurrent calls per token and allows new calls after completion', async () => {
  const ref = { current: { token: '', promise: null } };
  let calls = 0;

  const task = async () => {
    calls += 1;
    await delay(20);
    return calls;
  };

  const [r1, r2, r3] = await Promise.all([
    performDeduplicatedFetch(ref, 'tok-a', task),
    performDeduplicatedFetch(ref, 'tok-a', task),
    performDeduplicatedFetch(ref, 'tok-a', task),
  ]);

  assert.equal(calls, 1);
  assert.equal(r1, 1);
  assert.equal(r2, 1);
  assert.equal(r3, 1);

  const r4 = await performDeduplicatedFetch(ref, 'tok-a', task);
  assert.equal(calls, 2);
  assert.equal(r4, 2);
});

test('formatLoginRequestError classifies timeout, network, invalid credentials, and cancelled requests properly', () => {
  assert.equal(LOGIN_REQUEST_TIMEOUT_MS, 15000);
  assert.equal(
    formatLoginRequestError({ code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' }),
    'Login request timed out. Please check your connection and try again.'
  );
  assert.equal(
    formatLoginRequestError({ isAxiosError: true, code: 'ERR_NETWORK' }),
    'Unable to connect to server. Please check your connection and try again.'
  );
  assert.equal(
    formatLoginRequestError({ response: { status: 401, data: { message: 'Invalid credentials' } } }),
    'Invalid email or password. Please try again.'
  );
  assert.equal(formatLoginRequestError({ code: 'ERR_CANCELED', name: 'CanceledError' }), '');
  assert.equal(
    formatLoginRequestError({ code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' }, 'Invalid 2FA code'),
    'Login request timed out. Please check your connection and try again.'
  );
  assert.equal(
    formatLoginRequestError({ response: { status: 400, data: { message: 'Invalid 2FA code' } } }, 'Invalid 2FA code'),
    'Invalid 2FA code'
  );
});

test('shouldShowBusinessOnboarding and needsProfileFetchForSwitch never treat missing or undefined onboarded as incomplete', () => {
  assert.equal(shouldShowBusinessOnboarding(null), false);
  assert.equal(shouldShowBusinessOnboarding({ accountType: 'PERSONAL' }), false);
  assert.equal(shouldShowBusinessOnboarding({ accountType: 'CHILD' }), false);
  assert.equal(shouldShowBusinessOnboarding({ accountType: 'BUSINESS' }), false);
  assert.equal(shouldShowBusinessOnboarding({ accountType: 'BUSINESS', onboarded: undefined }), false);
  assert.equal(shouldShowBusinessOnboarding({ accountType: 'BUSINESS', onboarded: null }), false);
  assert.equal(shouldShowBusinessOnboarding({ accountType: 'BUSINESS', onboarded: true }), false);
  assert.equal(shouldShowBusinessOnboarding({ accountType: 'BUSINESS', onboarded: false }), true);

  assert.equal(needsProfileFetchForSwitch({ email: 'p@bnxmail.com', accountType: 'PERSONAL' }), false);
  assert.equal(needsProfileFetchForSwitch({ email: 'b@acme.com', accountType: 'BUSINESS', onboarded: true }), false);
  assert.equal(needsProfileFetchForSwitch({ email: 'b@acme.com', accountType: 'BUSINESS' }), true);
  assert.equal(needsProfileFetchForSwitch({ email: 'b@acme.com', accountType: 'BUSINESS', onboarded: false }), true);
  assert.equal(needsProfileFetchForSwitch({ email: 'b@acme.com' }), true);
});

test('switching to an existing Business account awaits backend profile status when uncertain and opens dashboard when onboarded', async () => {
  const localStorage = createMemoryStorage();
  const personalToken = makeJwt({ userId: 101, sub: 'personal@bnxmail.com', expOffsetSec: 3600 });
  const bizToken = makeJwt({ userId: 404, sub: 'biz@acme.com', expOffsetSec: 3600 });
  const incompleteBizToken = makeJwt({ userId: 405, sub: 'newbiz@acme.com', expOffsetSec: 3600 });

  // Active session starts on Personal Account; stored Business account has missing onboarded (undefined)
  upsertAccountInStorage(localStorage, {
    token: personalToken,
    refreshToken: 'ref-personal',
    userData: { userId: 101, email: 'personal@bnxmail.com', firstName: 'Personal', lastName: 'User', accountType: 'PUBLIC', isPrimary: true },
    setAsActive: true,
  });
  upsertAccountInStorage(localStorage, {
    token: bizToken,
    refreshToken: 'ref-biz',
    userData: { userId: 404, email: 'biz@acme.com', firstName: 'Acme', lastName: 'Corp', accountType: 'BUSINESS' },
    setAsActive: false,
  });
  upsertAccountInStorage(localStorage, {
    token: incompleteBizToken,
    refreshToken: 'ref-newbiz',
    userData: { userId: 405, email: 'newbiz@acme.com', firstName: 'New', lastName: 'Biz', accountType: 'BUSINESS', onboarded: false },
    setAsActive: false,
  });

  // Partial login payload without onboarded must NOT overwrite existing onboarded: true
  const partialBuilt = buildAccountUserDataFromLogin({
    userId: 404,
    email: 'biz@acme.com',
    accountType: 'BUSINESS',
  });
  assert.equal(Object.prototype.hasOwnProperty.call(partialBuilt, 'onboarded'), false);

  const routedViews = [];
  let profileFetchCount = 0;
  let activeProfileState = { userId: 101, email: 'personal@bnxmail.com', accountType: 'PUBLIC' };

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/users/me')) {
        profileFetchCount += 1;
        const auth = config.headers?.Authorization;
        if (auth === `Bearer ${bizToken}`) {
          return {
            status: 200,
            data: {
              success: true,
              data: { userId: 404, email: 'biz@acme.com', firstName: 'Acme', lastName: 'Corp', accountType: 'BUSINESS', onboarded: true, isPrimary: true },
            },
            headers: {},
            config,
          };
        }
        return {
          status: 200,
          data: {
            success: true,
            data: { userId: 405, email: 'newbiz@acme.com', firstName: 'New', lastName: 'Biz', accountType: 'BUSINESS', onboarded: false },
          },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'https://api.bnxmail.com/api',
    localStorageObj: localStorage,
  });
  const switchInFlightRef = { current: false };

  const resolveBeforeNav = async (validSession, resolvedUser) => {
    if (!needsProfileFetchForSwitch(resolvedUser)) return resolvedUser;
    const res = await client.get('https://api.bnxmail.com/api/users/me', {
      headers: { Authorization: `Bearer ${validSession.accessToken}` },
    });
    const merged = { ...resolvedUser, ...res.data.data };
    upsertAccountInStorage(localStorage, {
      token: validSession.accessToken,
      refreshToken: validSession.refreshToken,
      userData: merged,
      setAsActive: false,
    });
    return merged;
  };

  const commitSwitch = (validSession, resolvedUser) => {
    upsertAccountInStorage(localStorage, {
      token: validSession.accessToken,
      refreshToken: validSession.refreshToken || '',
      userData: resolvedUser,
      setAsActive: true,
      preserveExistingRefreshToken: true,
    });
    activeProfileState = resolvedUser;
  };

  // 1. Personal -> existing Business (missing onboarded in storage): uses real active-token guard after commit,
  // awaits /users/me, commits Business active session, and opens dashboard
  const r1EpochRef = { value: manager.getSessionEpoch() };
  const r1 = await runAccountSwitchFlow({
    account: { token: bizToken, refreshToken: 'ref-biz', userData: { userId: 404, email: 'biz@acme.com', accountType: 'BUSINESS' } },
    switchInFlightRef,
    cancelPendingRequests: (reason) => {
      manager.cancelPendingRequests(reason);
      r1EpochRef.value = manager.getSessionEpoch();
    },
    ensureValidSession: (acc) => manager.ensureValidAccessTokenForAccount(acc, { verifyWithBackend: false }),
    resolveProfileBeforeNavigation: resolveBeforeNav,
    isSwitchCurrent: () => r1EpochRef.value === manager.getSessionEpoch(),
    isSessionActive: (tok) => r1EpochRef.value === manager.getSessionEpoch() && manager.getActiveAccessToken() === tok,
    commitSwitchedSession: commitSwitch,
    navigateAfterSwitch: (u) => routedViews.push(shouldShowBusinessOnboarding(u) ? 'signup-business-onboarding' : 'dashboard'),
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.userData.onboarded, true);
  assert.equal(activeProfileState.userId, 404);
  assert.equal(activeProfileState.accountType, 'BUSINESS');
  assert.equal(manager.getActiveAccessToken(), bizToken);
  assert.equal(routedViews[0], 'dashboard');
  assert.equal(profileFetchCount, 1);

  // 2. Switching to the same Business account again after onboarded: true was persisted skips redundant /users/me call
  const r2EpochRef = { value: manager.getSessionEpoch() };
  const r2 = await runAccountSwitchFlow({
    account: { token: bizToken, refreshToken: 'ref-biz', userData: r1.userData },
    switchInFlightRef,
    cancelPendingRequests: (reason) => {
      manager.cancelPendingRequests(reason);
      r2EpochRef.value = manager.getSessionEpoch();
    },
    ensureValidSession: (acc) => manager.ensureValidAccessTokenForAccount(acc, { verifyWithBackend: false }),
    resolveProfileBeforeNavigation: resolveBeforeNav,
    isSwitchCurrent: () => r2EpochRef.value === manager.getSessionEpoch(),
    isSessionActive: (tok) => r2EpochRef.value === manager.getSessionEpoch() && manager.getActiveAccessToken() === tok,
    commitSwitchedSession: commitSwitch,
    navigateAfterSwitch: (u) => routedViews.push(shouldShowBusinessOnboarding(u) ? 'signup-business-onboarding' : 'dashboard'),
  });
  assert.equal(r2.ok, true);
  assert.equal(routedViews[1], 'dashboard');
  assert.equal(profileFetchCount, 1);

  // 3. Switching to genuinely incomplete Business account still shows onboarding when backend confirms onboarded: false
  const r3EpochRef = { value: manager.getSessionEpoch() };
  const r3 = await runAccountSwitchFlow({
    account: { token: incompleteBizToken, refreshToken: 'ref-newbiz', userData: { userId: 405, email: 'newbiz@acme.com', accountType: 'BUSINESS', onboarded: false } },
    switchInFlightRef,
    cancelPendingRequests: (reason) => {
      manager.cancelPendingRequests(reason);
      r3EpochRef.value = manager.getSessionEpoch();
    },
    ensureValidSession: (acc) => manager.ensureValidAccessTokenForAccount(acc, { verifyWithBackend: false }),
    resolveProfileBeforeNavigation: resolveBeforeNav,
    isSwitchCurrent: () => r3EpochRef.value === manager.getSessionEpoch(),
    isSessionActive: (tok) => r3EpochRef.value === manager.getSessionEpoch() && manager.getActiveAccessToken() === tok,
    commitSwitchedSession: commitSwitch,
    navigateAfterSwitch: (u) => routedViews.push(shouldShowBusinessOnboarding(u) ? 'signup-business-onboarding' : 'dashboard'),
  });
  assert.equal(r3.ok, true);
  assert.equal(routedViews[2], 'signup-business-onboarding');
  assert.equal(profileFetchCount, 2);

  // 4. syncPrimaryStatusInAccounts propagates backend-confirmed onboarded: true to stored account metadata
  const synced = syncPrimaryStatusInAccounts(
    [{ token: incompleteBizToken, userData: { userId: 405, email: 'newbiz@acme.com', accountType: 'BUSINESS', onboarded: false } }],
    { userId: 405, email: 'newbiz@acme.com', isPrimary: true, profile: { userId: 405, email: 'newbiz@acme.com', accountType: 'BUSINESS', onboarded: true } }
  );
  assert.equal(synced.changed, true);
  assert.equal(synced.accounts[0].userData.onboarded, true);
});

test('account switch aborts cleanly when refresh times out, preserves active session, and resets guard for retry', async () => {
  const localStorage = createMemoryStorage();
  const personalToken = makeJwt({ userId: 101, sub: 'personal@bnxmail.com', expOffsetSec: 3600 });
  const personalRefreshToken = makeJwt({ userId: 101, sub: 'personal@bnxmail.com', expOffsetSec: 86400 });
  const bizExpiredToken = makeJwt({ userId: 202, sub: 'biz@acme.com', expOffsetSec: -120 });
  const bizRefreshToken = makeJwt({ userId: 202, sub: 'biz@acme.com', expOffsetSec: 86400 });
  const bizFreshToken = makeJwt({ userId: 202, sub: 'biz@acme.com', expOffsetSec: 3600 });
  const bizFreshRefreshToken = makeJwt({ userId: 202, sub: 'biz@acme.com', expOffsetSec: 86400 });

  upsertAccountInStorage(localStorage, {
    token: personalToken,
    refreshToken: personalRefreshToken,
    userData: { userId: 101, email: 'personal@bnxmail.com', accountType: 'PUBLIC', isPrimary: true },
    setAsActive: true,
  });
  upsertAccountInStorage(localStorage, {
    token: bizExpiredToken,
    refreshToken: bizRefreshToken,
    userData: { userId: 202, email: 'biz@acme.com', accountType: 'BUSINESS', onboarded: true },
    setAsActive: false,
  });

  let refreshAttempt = 0;
  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/auth/refresh')) {
        refreshAttempt += 1;
        if (refreshAttempt === 1) {
          const timeoutErr = new Error('timeout of 15000ms exceeded');
          timeoutErr.code = 'ECONNABORTED';
          throw timeoutErr;
        }
        return {
          status: 200,
          data: {
            success: true,
            data: {
              accessToken: bizFreshToken,
              refreshToken: bizFreshRefreshToken,
              userId: 202,
              email: 'biz@acme.com',
              accountType: 'BUSINESS',
              onboarded: true,
            },
          },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const manager = createAuthSessionManager({
    axiosInstance: client,
    apiBase: 'https://api.bnxmail.com/api',
    localStorageObj: localStorage,
  });
  const switchInFlightRef = { current: false };
  let activeProfile = { userId: 101, email: 'personal@bnxmail.com', accountType: 'PUBLIC' };
  let switchedViews = [];
  let switchErrors = [];

  const attemptSwitch = () => {
    const epochRef = { value: manager.getSessionEpoch() };
    return runAccountSwitchFlow({
      account: {
        token: bizExpiredToken,
        refreshToken: bizRefreshToken,
        userData: { userId: 202, email: 'biz@acme.com', accountType: 'BUSINESS', onboarded: true },
      },
      switchInFlightRef,
      cancelPendingRequests: (reason) => {
        manager.cancelPendingRequests(reason);
        epochRef.value = manager.getSessionEpoch();
      },
      ensureValidSession: (acc) => manager.ensureValidAccessTokenForAccount(acc, { verifyWithBackend: false }),
      isSwitchCurrent: () => epochRef.value === manager.getSessionEpoch(),
      isSessionActive: (tok) => epochRef.value === manager.getSessionEpoch() && manager.getActiveAccessToken() === tok,
      commitSwitchedSession: (validSession, resolvedUser) => {
        upsertAccountInStorage(localStorage, {
          token: validSession.accessToken,
          refreshToken: validSession.refreshToken,
          userData: resolvedUser,
          setAsActive: true,
        });
        activeProfile = resolvedUser;
      },
      navigateAfterSwitch: (u) => switchedViews.push(shouldShowBusinessOnboarding(u) ? 'signup-business-onboarding' : 'dashboard'),
      onSwitchFailed: (_err, _user, msg) => switchErrors.push(msg),
    });
  };

  // First attempt hits backend /auth/refresh timeout -> keeps Personal session active and resets guard
  const firstResult = await attemptSwitch();
  assert.equal(firstResult.ok, false);
  assert.equal(switchErrors[0], 'Switching accounts timed out. Your current account remains active—please try again.');
  assert.equal(switchInFlightRef.current, false);
  assert.equal(activeProfile.userId, 101);
  assert.equal(manager.getActiveAccessToken(), personalToken);

  // Subsequent attempt succeeds cleanly without reload
  const secondResult = await attemptSwitch();
  assert.equal(secondResult.ok, true);
  assert.equal(switchInFlightRef.current, false);
  assert.equal(activeProfile.userId, 202);
  assert.equal(manager.getActiveAccessToken(), bizFreshToken);
  assert.deepEqual(switchedViews, ['dashboard']);
});
