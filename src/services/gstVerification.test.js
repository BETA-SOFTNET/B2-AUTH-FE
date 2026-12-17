import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  GST_ERROR_MESSAGES,
  formatGstinVerificationError,
  formatPanGstVerificationError,
  normalizeGstin,
  validateGstinFormat,
  validatePanFormat,
  verifyGstinRequest,
} from './gstVerification.js';
import { createAuthSessionManager } from './authSession.js';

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

test('normalizes whitespace/case and validates 15-character GSTIN format', () => {
  assert.equal(normalizeGstin('  22aaaaa0000a1z5  '), '22AAAAA0000A1Z5');

  const valid = validateGstinFormat('  22aaaaa0000a1z5 ');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, '22AAAAA0000A1Z5');
  assert.equal(valid.error, '');

  for (const invalidInput of ['', '   ', '22AAAAA0000A1Z', 'INVALID12345678', '22AAAAA0000A1X5', null]) {
    const result = validateGstinFormat(invalidInput);
    assert.equal(result.valid, false);
    assert.equal(result.error, GST_ERROR_MESSAGES.INVALID_GSTIN);
  }
});

test('sanitizes raw Masters India Java exceptions, 401 auth errors, and domain validation errors', () => {
  // Raw Java NPE from MastersIndiaGstService
  assert.equal(
    formatGstinVerificationError({
      response: {
        status: 400,
        data: {
          message:
            'Masters India GST API Error: Masters India Auth API Error: Cannot invoke "java.lang.Long.longValue()" because the return value of "com.btctech.mailapp.dto.mastersindia.MastersIndiaAuthResponse.getExpiresIn()" is null',
        },
      },
    }),
    GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE
  );

  // HTTP 5xx and network timeout errors
  assert.equal(
    formatGstinVerificationError({ response: { status: 503, data: { message: 'Upstream failure' } } }),
    GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE
  );
  assert.equal(
    formatGstinVerificationError({ isAxiosError: true, code: 'ETIMEDOUT', message: 'timeout of 15000ms exceeded' }),
    GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE
  );

  // Authentication 401 errors
  assert.equal(
    formatGstinVerificationError({ response: { status: 401, data: { message: 'User not found from token' } } }),
    GST_ERROR_MESSAGES.AUTH_FAILURE
  );
  assert.equal(
    formatGstinVerificationError({ isSessionExpired: true, message: 'Your session has expired.' }),
    GST_ERROR_MESSAGES.AUTH_FAILURE
  );

  // Backend invalid GSTIN response
  assert.equal(
    formatGstinVerificationError({
      response: { status: 400, data: { message: 'The provided GSTIN is not active or invalid.' } },
    }),
    GST_ERROR_MESSAGES.INVALID_GSTIN
  );

  // Safe user-facing business validation errors remain intact
  assert.equal(
    formatGstinVerificationError({
      response: { status: 400, data: { message: 'This GSTIN is already registered to another account.' } },
    }),
    'This GSTIN is already registered to another account.'
  );
});

test('verifyGstinRequest validates client format first, passes dynamic emailId, and recovers expired access token via refresh', async () => {
  const apiBase = 'https://api.bnxmail.com/api';
  const expiredToken = makeJwt({ sub: 'biz@bnxmail.com', userId: 77, expOffsetSec: -60 });
  const freshToken = makeJwt({ sub: 'biz@bnxmail.com', userId: 77, expOffsetSec: 3600 });
  const refreshToken = makeJwt({ sub: 'biz@bnxmail.com', userId: 77, expOffsetSec: 86400 });

  const localStorage = createMemoryStorage({
    bnx_accessToken: expiredToken,
    bnx_refreshToken: refreshToken,
    bnx_userData: JSON.stringify({ userId: 77, email: 'biz@bnxmail.com', accountType: 'BUSINESS' }),
    bnx_accounts: JSON.stringify([
      {
        token: expiredToken,
        refreshToken,
        userData: { userId: 77, email: 'biz@bnxmail.com', accountType: 'BUSINESS' },
      },
    ]),
  });

  const calls = [];
  const client = axios.create({
    adapter: async (config) => {
      calls.push({ url: config.url, auth: config.headers?.Authorization, data: config.data });
      if (config.url.endsWith('/auth/refresh')) {
        return {
          status: 200,
          data: {
            success: true,
            data: {
              userId: 77,
              email: 'biz@bnxmail.com',
              accessToken: freshToken,
              refreshToken,
            },
          },
          headers: {},
          config,
        };
      }
      if (config.url === `${apiBase}/verification/verify-gst/912`) {
        assert.equal(config.headers?.Authorization, `Bearer ${freshToken}`);
        return {
          status: 200,
          data: { success: true, data: 'Success', message: 'GSTIN verified successfully. Email is now primary.' },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const authManager = createAuthSessionManager({
    axiosInstance: client,
    apiBase,
    localStorageObj: localStorage,
    sessionStorageObj: createMemoryStorage(),
  });
  const eject = authManager.installInterceptors();

  try {
    // Invalid GSTIN is rejected client-side before any HTTP call
    await assert.rejects(
      () =>
        verifyGstinRequest({
          axiosInstance: client,
          apiBase,
          emailId: 912,
          gstin: 'bad-gst',
          accessToken: expiredToken,
        }),
      (err) => err.message === GST_ERROR_MESSAGES.INVALID_GSTIN
    );
    assert.equal(calls.length, 0);

    // Valid GSTIN refreshes expired access token cleanly and calls dynamic emailId 912
    const res = await verifyGstinRequest({
      axiosInstance: client,
      apiBase,
      emailId: 912,
      gstin: '  27aaacm0224h1z5 ',
      accessToken: expiredToken,
    });
    assert.equal(res.success, true);
    assert.equal(calls.length, 2);
    assert.ok(calls[0].url.endsWith('/auth/refresh'));
    assert.equal(calls[1].url, `${apiBase}/verification/verify-gst/912`);
    assert.equal(JSON.parse(calls[1].data).gstin, '27AAACM0224H1Z5');
  } finally {
    eject();
  }
});

test('retries 401 at most once on refresh and maps persistent 401 without infinite loop or global logout', async () => {
  const apiBase = 'https://api.bnxmail.com/api';
  const activeToken = makeJwt({ sub: 'biz@bnxmail.com', userId: 77, expOffsetSec: 3600 });
  const freshToken = makeJwt({ sub: 'biz@bnxmail.com', userId: 77, expOffsetSec: 3600 });
  const refreshToken = makeJwt({ sub: 'biz@bnxmail.com', userId: 77, expOffsetSec: 86400 });

  let sessionExpiredTriggered = false;
  let verifyCalls = 0;
  let refreshCalls = 0;

  const localStorage = createMemoryStorage({
    bnx_accessToken: activeToken,
    bnx_refreshToken: refreshToken,
    bnx_userData: JSON.stringify({ userId: 77, email: 'biz@bnxmail.com', accountType: 'BUSINESS' }),
    bnx_accounts: JSON.stringify([
      {
        token: activeToken,
        refreshToken,
        userData: { userId: 77, email: 'biz@bnxmail.com', accountType: 'BUSINESS' },
      },
    ]),
  });

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return {
          status: 200,
          data: {
            success: true,
            data: { userId: 77, email: 'biz@bnxmail.com', accessToken: freshToken, refreshToken },
          },
          headers: {},
          config,
        };
      }
      if (config.url.includes('/verification/verify-gst/')) {
        verifyCalls += 1;
        const err = new Error('Unauthorized');
        err.config = config;
        err.response = { status: 401, data: { success: false, message: 'User not found from token' } };
        throw err;
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const authManager = createAuthSessionManager({
    axiosInstance: client,
    apiBase,
    localStorageObj: localStorage,
    sessionStorageObj: createMemoryStorage(),
    onSessionExpired: () => {
      sessionExpiredTriggered = true;
    },
  });
  const eject = authManager.installInterceptors();

  try {
    await assert.rejects(
      () =>
        verifyGstinRequest({
          axiosInstance: client,
          apiBase,
          emailId: 707,
          gstin: '27AAACM0224H1Z5',
          accessToken: activeToken,
        }),
      (err) => formatGstinVerificationError(err) === GST_ERROR_MESSAGES.AUTH_FAILURE
    );

    assert.equal(refreshCalls, 1);
    assert.equal(verifyCalls, 2); // Initial + single retry after refresh; never loops
    assert.equal(sessionExpiredTriggered, false);
  } finally {
    eject();
  }
});

test('validatePanFormat and formatPanGstVerificationError guard PAN format and sanitize Cashfree upstream errors', () => {
  const validPan = validatePanFormat('  abcde1234f ');
  assert.equal(validPan.valid, true);
  assert.equal(validPan.normalized, 'ABCDE1234F');

  for (const invalid of ['', 'BADPAN', '1234567890', 'ABCDE12345']) {
    const res = validatePanFormat(invalid);
    assert.equal(res.valid, false);
    assert.equal(res.error, GST_ERROR_MESSAGES.INVALID_PAN);
  }

  assert.equal(
    formatPanGstVerificationError({
      response: {
        status: 400,
        data: {
          message:
            'Cashfree API Error: 500 Internal Server Error: {"type":"internal_error","code":"verification_failed","message":"Please use test data in the test environment."}',
        },
      },
    }),
    GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE
  );

  assert.equal(
    formatPanGstVerificationError({
      response: {
        status: 503,
        data: {
          errorCode: 'VERIFICATION_FAILED',
          message: 'GST verification service is temporarily unavailable. Please try again later.',
        },
      },
    }),
    GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE
  );

  assert.equal(
    formatPanGstVerificationError({
      response: {
        status: 400,
        data: {
          errorCode: 'INVALID_PAN',
          message: 'Please enter a valid 10-character PAN number.',
        },
      },
    }),
    GST_ERROR_MESSAGES.INVALID_PAN
  );
});
