import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  INELIGIBLE_PARENT_ACCOUNT_MESSAGE,
  PARENT_ELIGIBILITY_UNCONFIRMED_MESSAGE,
  formatParentOtpError,
  isEligiblePersonalAccountProfile,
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

test('normalizes and validates parent contact fields and Personal Account eligibility predicate', () => {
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

  // Primary, Secondary, isPrimary=false, and omitted isPrimary Personal Accounts are ALL eligible when active
  assert.equal(isEligiblePersonalAccountProfile({ accountType: 'PUBLIC', isPrimary: true, active: true }), true);
  assert.equal(isEligiblePersonalAccountProfile({ accountType: 'PUBLIC', isPrimary: false, active: true }), true);
  assert.equal(isEligiblePersonalAccountProfile({ accountType: 'PERSONAL', isPrimary: false, active: true }), true);
  assert.equal(isEligiblePersonalAccountProfile({ accountType: 'PUBLIC', active: true }), true);
  assert.equal(isEligiblePersonalAccountProfile({ accountType: 'PERSONAL', active: true }), true);

  // Business, Child, and inactive accounts are ineligible
  assert.equal(isEligiblePersonalAccountProfile({ accountType: 'BUSINESS', isPrimary: true, active: true }), false);
  assert.equal(isEligiblePersonalAccountProfile({ accountType: 'CHILD', isPrimary: true, active: true }), false);
  assert.equal(isEligiblePersonalAccountProfile({ accountType: 'PUBLIC', isPrimary: true, active: false }), false);
});

test('allows sending and verifying parent OTP for Primary, Secondary, isPrimary=false, and omitted-isPrimary Personal Accounts', async () => {
  const accountsData = [
    { email: 'primary.personal@bnxmail.com', userId: 101, profile: { userId: 101, email: 'primary.personal@bnxmail.com', accountType: 'PUBLIC', isPrimary: true, active: true } },
    { email: 'secondary.public@bnxmail.com', userId: 102, profile: { userId: 102, email: 'secondary.public@bnxmail.com', accountType: 'PUBLIC', isPrimary: false, active: true } },
    { email: 'secondary.personal@bnxmail.com', userId: 103, profile: { userId: 103, email: 'secondary.personal@bnxmail.com', accountType: 'PERSONAL', isPrimary: false, active: true } },
    { email: 'no.primary.flag@bnxmail.com', userId: 104, profile: { userId: 104, email: 'no.primary.flag@bnxmail.com', accountType: 'PUBLIC', active: true } },
  ].map((item) => ({
    ...item,
    token: makeJwt({ sub: item.email, userId: item.userId }),
  }));

  const storedAccounts = accountsData.map((item) => ({ token: item.token, userData: item.profile }));
  const profileByToken = new Map(accountsData.map((item) => [item.token, item.profile]));
  const sendOtpCalls = [];
  const verifyOtpCalls = [];

  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/users/me')) {
        const token = String(config.headers?.Authorization || '').replace('Bearer ', '');
        return {
          status: 200,
          data: { success: true, data: profileByToken.get(token) },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/auth/child/send-parent-otp')) {
        sendOtpCalls.push(JSON.parse(config.data));
        return {
          status: 200,
          data: { success: true, message: 'OTP sent to parent email', data: null },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/auth/child/verify-parent-otp')) {
        verifyOtpCalls.push(JSON.parse(config.data));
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

  for (const item of accountsData) {
    const sendResult = await sendParentOtp({
      axiosInstance: client,
      apiBase: 'https://api.bnxmail.com/api',
      parentName: '  Anita Sharma  ',
      parentEmail: `  ${item.email.toUpperCase()}  `,
      parentPhone: ' +919876543210 ',
      accessToken: item.token,
      accounts: storedAccounts,
      activeProfile: item.profile,
    });
    assert.equal(sendResult.parentEmail, item.email);

    const verifyResult = await verifyParentOtp({
      axiosInstance: client,
      apiBase: 'https://api.bnxmail.com/api',
      parentEmail: `  ${item.email.toUpperCase()} `,
      otp: '  123456  ',
      accessToken: item.token,
      accounts: storedAccounts,
      activeProfile: item.profile,
      validateEligibility: true,
    });
    assert.equal(verifyResult.verified, true);
    assert.equal(verifyResult.parentEmail, item.email);
  }

  assert.equal(sendOtpCalls.length, 4);
  assert.equal(verifyOtpCalls.length, 4);
});

test('blocks Business (even primary), Child, and inactive accounts with Personal Account message and separates unconfirmed errors', async () => {
  const bizEmail = 'owner@acmecorp.com';
  const childEmail = 'child@bnxmail.com';
  const inactiveEmail = 'inactive@bnxmail.com';
  const externalEmail = 'parent@gmail.com';

  const profilesByToken = new Map([
    [makeJwt({ sub: bizEmail, userId: 201 }), { userId: 201, email: bizEmail, accountType: 'BUSINESS', isPrimary: true, active: true }],
    [makeJwt({ sub: childEmail, userId: 203 }), { userId: 203, email: childEmail, accountType: 'CHILD', isPrimary: true, active: true }],
    [makeJwt({ sub: inactiveEmail, userId: 204 }), { userId: 204, email: inactiveEmail, accountType: 'PUBLIC', isPrimary: true, active: false }],
  ]);

  const storedAccounts = Array.from(profilesByToken.entries()).map(([token, userData]) => ({
    token,
    userData: { ...userData, accountType: userData.accountType },
  }));

  let otpSendCalls = 0;
  const client = axios.create({
    adapter: async (config) => {
      if (config.url.endsWith('/users/me')) {
        const token = String(config.headers?.Authorization || '').replace('Bearer ', '');
        return {
          status: 200,
          data: { success: true, data: profilesByToken.get(token) },
          headers: {},
          config,
        };
      }
      if (config.url.endsWith('/auth/child/send-parent-otp')) {
        otpSendCalls += 1;
        throw new Error('send-parent-otp should never be called for ineligible or unconfirmed accounts');
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    },
  });

  // Confirmed non-Personal or inactive accounts get "Only Personal Accounts are eligible to create a Child Account."
  for (const email of [bizEmail, childEmail, inactiveEmail]) {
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

  // Unauthenticated or external emails whose eligibility cannot be confirmed get the separate verification error
  await assert.rejects(
    () =>
      sendParentOtp({
        axiosInstance: client,
        apiBase: 'https://api.bnxmail.com/api',
        parentName: 'External Parent',
        parentEmail: externalEmail,
        parentPhone: '9876543210',
        accounts: storedAccounts,
      }),
    (err) => {
      assert.equal(formatParentOtpError(err, 'send'), PARENT_ELIGIBILITY_UNCONFIRMED_MESSAGE);
      return true;
    }
  );

  assert.equal(otpSendCalls, 0);
});

test('revalidates eligibility and separates verification errors when backend lookup cannot confirm status', async () => {
  const email = 'secondary@bnxmail.com';
  const token = makeJwt({ sub: email, userId: 301 });
  const profile = { userId: 301, email, accountType: 'PUBLIC', isPrimary: false, active: true };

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

  // Fails closed with verification-unconfirmed message (not ineligible) if /users/me fails 401 or omits accountType/active
  const unauthorizedClient = axios.create({
    adapter: async () => {
      const err = new Error('Request failed with status code 401');
      err.response = { status: 401, data: { message: 'Unauthorized' } };
      throw err;
    },
  });

  await assert.rejects(
    () =>
      validateParentAccountEligibility({
        axiosInstance: unauthorizedClient,
        apiBase: 'https://api.bnxmail.com/api',
        parentEmail: email,
        accessToken: token,
        accounts: [{ token, userData: profile }],
        activeProfile: profile,
      }),
    (err) => err.message === PARENT_ELIGIBILITY_UNCONFIRMED_MESSAGE
  );

  const partialProfileClient = axios.create({
    adapter: async () => ({
      status: 200,
      data: { success: true, data: { userId: 301, email } },
      headers: {},
    }),
  });

  await assert.rejects(
    () =>
      validateParentAccountEligibility({
        axiosInstance: partialProfileClient,
        apiBase: 'https://api.bnxmail.com/api',
        parentEmail: email,
        accessToken: token,
        accounts: [{ token, userData: profile }],
        activeProfile: profile,
      }),
    (err) => err.message === PARENT_ELIGIBILITY_UNCONFIRMED_MESSAGE
  );
});
