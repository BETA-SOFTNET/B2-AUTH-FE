import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  formatParentOtpError,
  isValidParentEmail,
  isValidParentPhone,
  normalizeParentEmail,
  sendParentOtp,
  validateParentDetails,
  verifyParentOtp,
} from './parentOtp.js';

test('normalizes and validates parent emails across personal, business custom domains, and external providers', () => {
  assert.equal(normalizeParentEmail('  Parent.User@BNXMAIL.COM '), 'parent.user@bnxmail.com');
  assert.equal(isValidParentEmail('parent@bnxmail.com'), true);
  assert.equal(isValidParentEmail('owner@acmecorp.com'), true);
  assert.equal(isValidParentEmail('parent.user@gmail.com'), true);
  assert.equal(isValidParentEmail('invalid-email'), false);
  assert.equal(isValidParentEmail(''), false);

  assert.equal(isValidParentPhone('+91 9876543210'), true);
  assert.equal(isValidParentPhone('12345'), false);

  const missingName = validateParentDetails({
    parentName: '   ',
    parentEmail: 'parent@bnxmail.com',
    parentPhone: '9876543210',
  });
  assert.equal(missingName.valid, false);
  assert.equal(missingName.error, 'Parent name is required');
});

test('sendParentOtp sends trimmed parent details to entered email and skips auth interceptor', async () => {
  const calls = [];
  const client = axios.create({
    adapter: async (config) => {
      calls.push({
        url: config.url,
        method: config.method,
        data: JSON.parse(config.data),
        skipAuthInterceptor: Boolean(config._skipAuthInterceptor),
      });
      return {
        status: 200,
        data: { success: true, message: 'OTP sent to parent email', data: null },
        headers: {},
        config,
      };
    },
  });

  const result = await sendParentOtp({
    axiosInstance: client,
    apiBase: 'https://api.bnxmail.com/api',
    parentName: '  Anita Sharma  ',
    parentEmail: '  Parent.Account@Company.COM  ',
    parentPhone: ' +919876543210 ',
  });

  assert.equal(result.parentEmail, 'parent.account@company.com');
  assert.equal(result.parentName, 'Anita Sharma');
  assert.equal(result.parentPhone, '+919876543210');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.bnxmail.com/api/auth/child/send-parent-otp');
  assert.equal(calls[0].skipAuthInterceptor, true);
  assert.deepEqual(calls[0].data, {
    parentEmail: 'parent.account@company.com',
    parentName: 'Anita Sharma',
    parentPhone: '+919876543210',
  });
});

test('sendParentOtp surfaces Business, Child, eligibility, cooldown, and 503 delivery errors without requiring login or /users/me', async () => {
  const client = axios.create({
    adapter: async (config) => {
      assert.equal(config.url.endsWith('/users/me'), false);
      const body = JSON.parse(config.data);
      if (body.parentEmail === 'biz@acmecorp.com') {
        const err = new Error('Request failed with status code 400');
        err.response = {
          status: 400,
          data: {
            success: false,
            message: 'This is a Business Account. You cannot create a Child Account using this account.',
          },
        };
        throw err;
      }
      if (body.parentEmail === 'child@bnxmail.com') {
        const err = new Error('Request failed with status code 400');
        err.response = {
          status: 400,
          data: { success: false, message: 'A child account cannot be used as a parent email address.' },
        };
        throw err;
      }
      if (body.parentEmail === 'smtp-outage@bnxmail.com') {
        const err = new Error('Request failed with status code 503');
        err.response = {
          status: 503,
          data: {
            success: false,
            data: 'EMAIL_DELIVERY_UNAVAILABLE',
            message: 'Unable to send the verification code. Please try again later.',
          },
        };
        throw err;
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
        parentName: 'Biz Owner',
        parentEmail: 'biz@acmecorp.com',
        parentPhone: '9876543210',
      }),
    (err) => {
      assert.equal(
        formatParentOtpError(err, 'send'),
        'This is a Business Account. You cannot create a Child Account using this account.'
      );
      return true;
    }
  );

  await assert.rejects(
    () =>
      sendParentOtp({
        axiosInstance: client,
        apiBase: 'https://api.bnxmail.com/api',
        parentName: 'Child User',
        parentEmail: 'child@bnxmail.com',
        parentPhone: '9876543210',
      }),
    (err) => {
      assert.equal(
        formatParentOtpError(err, 'send'),
        'A child account cannot be used as a parent email address.'
      );
      return true;
    }
  );

  await assert.rejects(
    () =>
      sendParentOtp({
        axiosInstance: client,
        apiBase: 'https://api.bnxmail.com/api',
        parentName: 'Personal User',
        parentEmail: 'smtp-outage@bnxmail.com',
        parentPhone: '9876543210',
      }),
    (err) => {
      assert.equal(
        formatParentOtpError(err, 'send'),
        'Unable to send the verification code. Please try again later.'
      );
      return true;
    }
  );

  // Unstructured network error falls back cleanly
  assert.equal(
    formatParentOtpError(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }), 'send'),
    'Unable to connect to server. Please check your connection and try again.'
  );

  await assert.rejects(
    () =>
      sendParentOtp({
        axiosInstance: client,
        apiBase: 'https://api.bnxmail.com/api',
        parentName: 'Parent User',
        parentEmail: 'other.parent@bnxmail.com',
        parentPhone: '9876543210',
      }),
    (err) => {
      assert.equal(
        formatParentOtpError(err, 'send'),
        'Please wait 45 seconds before requesting a new verification code.'
      );
      return true;
    }
  );
});

test('verifyParentOtp trims OTP and normalized email before verification', async () => {
  const calls = [];
  const client = axios.create({
    adapter: async (config) => {
      calls.push({
        url: config.url,
        data: JSON.parse(config.data),
        skipAuthInterceptor: Boolean(config._skipAuthInterceptor),
      });
      return {
        status: 200,
        data: { success: true, message: 'OTP verified successfully', data: null },
        headers: {},
        config,
      };
    },
  });

  const result = await verifyParentOtp({
    axiosInstance: client,
    apiBase: 'https://api.bnxmail.com/api',
    parentEmail: '  Parent@Bnxmail.COM ',
    otp: '  123456  ',
  });

  assert.equal(result.verified, true);
  assert.equal(result.parentEmail, 'parent@bnxmail.com');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].skipAuthInterceptor, true);
  assert.deepEqual(calls[0].data, {
    parentEmail: 'parent@bnxmail.com',
    otp: '123456',
  });
});
