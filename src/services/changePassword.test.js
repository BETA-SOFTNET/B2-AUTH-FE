import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  evaluateChangePasswordRequirements,
  isChangePasswordFormSubmittable,
  shouldSubmitChangePassword,
  submitChangePasswordRequest,
  validateChangePasswordForm,
} from './changePassword.js';

test('enforces all password requirements: length, uppercase, lowercase, number, special char, old password, and confirmation match', () => {
  const validPwd = 'ValidPass1!';
  const reqs = evaluateChangePasswordRequirements(validPwd);
  assert.equal(reqs.minLength, true);
  assert.equal(reqs.hasUpper, true);
  assert.equal(reqs.hasLower, true);
  assert.equal(reqs.hasNumber, true);
  assert.equal(reqs.hasSpecial, true);
  assert.equal(reqs.upperLowerMet, true);
  assert.equal(reqs.isPasswordValid, true);

  // Missing lowercase
  assert.equal(evaluateChangePasswordRequirements('UPPERCASE1!').hasLower, false);
  assert.equal(
    isChangePasswordFormSubmittable({
      oldPassword: 'OldPassword1!',
      newPassword: 'UPPERCASE1!',
      confirmPassword: 'UPPERCASE1!',
    }),
    false
  );

  // Missing uppercase
  assert.equal(evaluateChangePasswordRequirements('lowercase1!').hasUpper, false);
  assert.equal(
    isChangePasswordFormSubmittable({
      oldPassword: 'OldPassword1!',
      newPassword: 'lowercase1!',
      confirmPassword: 'lowercase1!',
    }),
    false
  );

  // Missing special character
  assert.equal(evaluateChangePasswordRequirements('NoSpecial1').hasSpecial, false);
  assert.equal(
    isChangePasswordFormSubmittable({
      oldPassword: 'OldPassword1!',
      newPassword: 'NoSpecial1',
      confirmPassword: 'NoSpecial1',
    }),
    false
  );

  // Missing number
  assert.equal(evaluateChangePasswordRequirements('NoNumber!').hasNumber, false);
  assert.equal(
    isChangePasswordFormSubmittable({
      oldPassword: 'OldPassword1!',
      newPassword: 'NoNumber!',
      confirmPassword: 'NoNumber!',
    }),
    false
  );

  // Shorter than 8 characters
  assert.equal(evaluateChangePasswordRequirements('Sh0rt!').minLength, false);
  assert.equal(
    isChangePasswordFormSubmittable({
      oldPassword: 'OldPassword1!',
      newPassword: 'Sh0rt!',
      confirmPassword: 'Sh0rt!',
    }),
    false
  );

  // Empty current password
  assert.equal(
    isChangePasswordFormSubmittable({
      oldPassword: '',
      newPassword: validPwd,
      confirmPassword: validPwd,
    }),
    false
  );
  assert.equal(
    isChangePasswordFormSubmittable({
      oldPassword: '   ',
      newPassword: validPwd,
      confirmPassword: validPwd,
    }),
    false
  );

  // Mismatched confirm password
  const mismatch = validateChangePasswordForm({
    oldPassword: 'OldPassword1!',
    newPassword: validPwd,
    confirmPassword: 'OtherPassword1!',
  });
  assert.equal(mismatch.valid, false);
  assert.match(mismatch.error, /do not match/i);

  // All valid
  const ok = validateChangePasswordForm({
    oldPassword: 'OldPassword1!',
    newPassword: validPwd,
    confirmPassword: validPwd,
  });
  assert.equal(ok.valid, true);
});

test('submitChangePasswordRequest rejects invalid forms before calling backend and sends exact payload when valid', async () => {
  const calls = [];
  const client = axios.create({
    adapter: async (config) => {
      calls.push({
        url: config.url,
        method: config.method,
        auth: config.headers?.Authorization,
        body: JSON.parse(config.data),
      });
      if (JSON.parse(config.data).oldPassword === 'WrongOld1!') {
        const err = new Error('Request failed');
        err.config = config;
        err.response = { status: 400, data: { success: false, message: 'Incorrect old password' } };
        throw err;
      }
      return {
        status: 200,
        data: { success: true, message: 'Password changed successfully' },
        headers: {},
        config,
      };
    },
  });

  // Invalid password does not invoke API
  await assert.rejects(
    () =>
      submitChangePasswordRequest({
        axiosInstance: client,
        apiBase: 'https://api.bnxmail.com/api',
        accessToken: 'jwt-token',
        oldPassword: 'OldPassword1!',
        newPassword: 'weak',
        confirmPassword: 'weak',
      }),
    (err) => err.isValidationError === true
  );
  assert.equal(calls.length, 0);

  // Valid password sends oldPassword and newPassword with Bearer token
  const res = await submitChangePasswordRequest({
    axiosInstance: client,
    apiBase: 'https://api.bnxmail.com/api',
    accessToken: 'jwt-token',
    oldPassword: 'OldPassword1!',
    newPassword: 'NewStrongPassword1!',
    confirmPassword: 'NewStrongPassword1!',
  });
  assert.equal(res.success, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.bnxmail.com/api/auth/change-password');
  assert.equal(calls[0].method, 'post');
  assert.equal(calls[0].auth, 'Bearer jwt-token');
  assert.deepEqual(calls[0].body, {
    oldPassword: 'OldPassword1!',
    newPassword: 'NewStrongPassword1!',
  });

  // Backend rejection propagates error cleanly instead of fake success
  await assert.rejects(
    () =>
      submitChangePasswordRequest({
        axiosInstance: client,
        apiBase: 'https://api.bnxmail.com/api',
        accessToken: 'jwt-token',
        oldPassword: 'WrongOld1!',
        newPassword: 'NewStrongPassword1!',
        confirmPassword: 'NewStrongPassword1!',
      }),
    (err) => err?.response?.data?.message === 'Incorrect old password'
  );
});

test('entering only Current Password ("NOTE") and leaving New/Confirm empty blocks submission and API calls', async () => {
  const partialForm = {
    oldPassword: 'NOTE',
    newPassword: '',
    confirmPassword: '',
  };

  assert.equal(isChangePasswordFormSubmittable(partialForm), false);
  const gateClick = shouldSubmitChangePassword({
    eventType: 'click',
    isSubmitting: false,
    passwordForm: partialForm,
  });
  assert.equal(gateClick.allowed, false);

  let apiCalled = false;
  const mockClient = {
    post: async () => {
      apiCalled = true;
      return { data: { success: true } };
    },
  };

  await assert.rejects(
    () =>
      submitChangePasswordRequest({
        axiosInstance: mockClient,
        apiBase: 'https://api.bnxmail.com/api',
        accessToken: 'jwt-token',
        ...partialForm,
      }),
    (err) => err.isValidationError === true
  );
  assert.equal(apiCalled, false);
});

test('shouldSubmitChangePassword blocks implicit form submit, keydown, blur, unmount, and in-flight duplicate clicks', () => {
  const validForm = {
    oldPassword: 'OldPassword1!',
    newPassword: 'NewStrongPassword1!',
    confirmPassword: 'NewStrongPassword1!',
  };

  for (const eventType of ['submit', 'keydown', 'change', 'blur', 'unmount']) {
    assert.equal(
      shouldSubmitChangePassword({
        eventType,
        isSubmitting: false,
        passwordForm: validForm,
      }).allowed,
      false
    );
  }

  assert.equal(
    shouldSubmitChangePassword({
      eventType: 'click',
      isSubmitting: true,
      passwordForm: validForm,
    }).allowed,
    false
  );

  assert.equal(
    shouldSubmitChangePassword({
      eventType: 'click',
      isSubmitting: false,
      passwordForm: validForm,
    }).allowed,
    true
  );
});
