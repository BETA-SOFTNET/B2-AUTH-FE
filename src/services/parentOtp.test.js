import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  INELIGIBLE_PARENT_ACCOUNT_MESSAGE,
  formatParentOtpError,
  isEligiblePrimaryPersonalProfile,
  isValidParentEmail,
  isValidParentPhone,
  normalizeParentEmail,
  sendParentOtp,
  validateParentAccountEligibility,
  validateParentDetails,
  verifyParentOtp,
} from './parentOtp.js';

const makeJwt = ({ sub, userId, expOffsetSec = 3600 }) => {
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

test('normalizes and validates parent contact fields and primary personal predicate', () => {
  assert.equal(normalizeParentEmail('  Parent.User@BNXMAIL.COM '), 'parent.user@bnxmail.com');
  assert.equal(isValidParentEmail('parent@bnxmail.com'), true);
  assert.equal(isValidParentEmail('invalid-email'), false);
  assert.equal(isValidParentPhone('+91 9876543210'), true);
  assert.equal(isValidParentPhone('12345'), false);

  const missingName = validateParentDetails({
    parentName: '   ',
    parentEmail: 'parent@bnxmail.com',
    parentPhone: '9876543210',
  });
  assert.equal(missingName.valid, false);
  assert.equal(missingName.error, 'Parent name is required');

  assert.equal(
    isEligiblePrimaryPersonalProfile({ accountType: 'PUBLIC', isPrimary: true, active: true }),
    true
  );
  assert.equal(
    isEligiblePrimaryPersonalProfile({ accountType: 'PERSONAL', isPrimary: true, active: true }),
    true
  );
  assert.equal(
    isEligiblePrimaryPersonalProfile({ accountType: 'BUSINESS', isPrimary: true, active: true }),
    false
  );
  assert.equal(
    isEligiblePrimaryPersonalProfile({ accountType: 'PUBLIC', isPrimary: false, active: true }),
    false
  );
  assert.equal(
    isEligiblePrimaryPersonalProfile({ accountType: 'CHILD', isPrimary: true, active: true }),
    false
  );
  assert.equal(
    isEligiblePrimaryPersonalProfile({ accountType: 'PUBLIC', isPrimary: true, active: false }),
    false
  );
});

test('allows sending and verifying parent OTP only for an active backend-confirmed Primary Personal Account', async () => {
  const parentEmail = 'primary.parent@bnxmail.com';
  const parentToken = makeJwt({ sub: parentEmail, userId: 101 });
  const parentProfile = {
    userId: 101,
    email: parentEmail,
    accountType: 'PUBLIC',
    isPrimary: true,
    active: true,
  };
  const calls = [];

  const client = axios.create({
    adapter: async (config) => {
      calls.push({
        url: config.url,
        method: config.method,
        auth: config.headers?.Authorization,
        data: config.data ? JSON.parse(config.data) : undefined,
        skipAuthInterceptor: Boolean(config._skipAuthInterceptor),
      });

      if (config.url.endsWith('/users/me')) {
        return {
          status: 200,
          data: { success: true, data: parentProfile },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/auth/child/send-parent-otp')) {
        return {
          status: 200,
          data: { success: true, message: 'OTP sent to parent email', data: null },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/auth/child/verify-parent-otp')) {
        return {
          status: 200,
          data: { success: true, message: 'OTP verified successfully', data: null },
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  const sendResult = await sendParentOtp({
    axiosInstance: client,
    apiBase: 'https://api.bnxmail.com/api',
    parentName: '  Anita Sharma  ',
    parentEmail: '  Primary.Parent@BNXMAIL.COM  ',
    parentPhone: ' +919876543210 ',
    accessToken: parentToken,
    accounts: [{ token: parentToken, userData: parentProfile }],
    activeProfile: parentProfile,
  });

  assert.equal(sendResult.parentEmail, parentEmail);
  assert.equal(sendResult.parentName, 'Anita Sharma');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.bnxmail.com/api/users/me');
  assert.equal(calls[0].auth, `Bearer ${parentToken}`);
  assert.equal(calls[0].skipAuthInterceptor, true);
  assert.equal(calls[1].url, 'https://api.bnxmail.com/api/auth/child/send-parent-otp');
  assert.deepEqual(calls[1].data, {
    parentEmail,
    parentName: 'Anita Sharma',
    parentPhone: '+919876543210',
  });

  const verifyResult = await verifyParentOtp({
    axiosInstance: client,
    apiBase: 'https://api.bnxmail.com/api',
    parentEmail: '  Primary.Parent@BNXMAIL.COM ',
    otp: '  123456  ',
    accessToken: parentToken,
    accounts: [{ token: parentToken, userData: parentProfile }],
    activeProfile: parentProfile,
    validateEligibility: true,
  });

  assert.equal(verifyResult.verified, true);
  assert.equal(verifyResult.parentEmail, parentEmail);
  assert.equal(calls.length, 4);
  assert.equal(calls[2].url, 'https://api.bnxmail.com/api/users/me');
  assert.deepEqual(calls[3].data, { parentEmail, otp: '123456' });
});

test('blocks Business (even primary), Secondary Personal, Child, inactive, and external emails without sending OTP', async () => {
  const bizEmail = 'owner@acmecorp.com';
  const secondaryEmail = 'secondary@bnxmail.com';
  const childEmail = 'child@bnxmail.com';
  const inactiveEmail = 'inactive@bnxmail.com';
  const externalEmail = 'parent@gmail.com';

  const profilesByToken = new Map([
    [makeJwt({ sub: bizEmail, userId: 201 }), { userId: 201, email: bizEmail, accountType: 'BUSINESS', isPrimary: true, active: true }],
    [makeJwt({ sub: secondaryEmail, userId: 202 }), { userId: 202, email: secondaryEmail, accountType: 'PUBLIC', isPrimary: false, active: true }],
    [makeJwt({ sub: childEmail, userId: 203 }), { userId: 203, email: childEmail, accountType: 'CHILD', isPrimary: true, active: true }],
    [makeJwt({ sub: inactiveEmail, userId: 204 }), { userId: 204, email: inactiveEmail, accountType: 'PUBLIC', isPrimary: true, active: false }],
  ]);

  const storedAccounts = Array.from(profilesByToken.entries()).map(([token, userData]) => ({
    token,
    userData: { ...userData, isPrimary: true }, // Stale localStorage true must never bypass backend /users/me check
  }));

  let otpSendCalls = 0;
  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/users/me')) {
        const token = String(config.headers?.Authorization || '').replace('Bearer ', '');
        const profile = profilesByToken.get(token);
        return {
          status: 200,
          data: { success: true, data: profile },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/auth/child/send-parent-otp')) {
        otpSendCalls += 1;
        throw new Error('send-parent-otp should never be called for ineligible parent accounts');
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  for (const email of [bizEmail, secondaryEmail, childEmail, inactiveEmail, externalEmail]) {
    await assert.rejects(
      () =>
        sendParentOtp({
          axiosInstance: client,
          apiBase: 'https://api.bnxmail.com/api',
          parentName: 'Test Parent',
          parentEmail: email,
          parentPhone: '9876543210',
          accounts: storedAccounts,
        }),
      (err) => {
        assert.equal(formatParentOtpError(err, 'send'), INELIGIBLE_PARENT_ACCOUNT_MESSAGE);
        return true;
      }
    );
  }

  assert.equal(otpSendCalls, 0);
});

test('revalidates eligibility and surfaces backend cooldown or rejection after eligibility succeeds', async () => {
  const email = 'primary@bnxmail.com';
  const token = makeJwt({ sub: email, userId: 301 });
  const profile = { userId: 301, email, accountType: 'PUBLIC', isPrimary: true, active: true };

  let meCalls = 0;
  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/users/me')) {
        meCalls += 1;
        return {
          status: 200,
          data: { success: true, data: profile },
          headers: {},
          config,
        };
      }
      const err = new Error('Request failed with status code 400');
      err.response = {
        status: 400,
        data: { success: false, message: 'Please wait 45 seconds before requesting a new verification code.' },
      };
      throw err;
    },
  });

  await assert.rejects(
    () =>
      sendParentOtp({
        axiosInstance: client,
        apiBase: 'https://api.bnxmail.com/api',
        parentName: 'Parent User',
        parentEmail: email,
        parentPhone: '9876543210',
        accessToken: token,
        accounts: [{ token, userData: profile }],
        activeProfile: profile,
      }),
    (err) => {
      assert.equal(
        formatParentOtpError(err, 'send'),
        'Please wait 45 seconds before requesting a new verification code.'
      );
      return true;
    }
  );
  assert.equal(meCalls, 1);

  // Fails closed if /users/me fails or returns unauthorized
  const failingClient = axios.create({
    adapter: async () => {
      const err = new Error('Request failed with status code 401');
      err.response = { status: 401, data: { message: 'Unauthorized' } };
      throw err;
    },
  });

  await assert.rejects(
    () =>
      validateParentAccountEligibility({
        axiosInstance: failingClient,
        apiBase: 'https://api.bnxmail.com/api',
        parentEmail: email,
        accessToken: token,
        accounts: [{ token, userData: profile }],
        activeProfile: profile,
      }),
    (err) => err.message === INELIGIBLE_PARENT_ACCOUNT_MESSAGE
  );
});
