import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECOVERY_EMAIL_ERROR,
  RECOVERY_PHONE_ERROR,
  buildRecoveryUpdatePayload,
  validateRecoveryEmail,
  validateRecoveryMobile,
  parseStoredRecoveryPhone,
  validateRecoveryForm,
  verifySavedRecoveryPhone,
} from './recoveryValidation.js';

test('validateRecoveryEmail accepts trimmed valid emails and rejects malformed or same-account emails', () => {
  const ok = validateRecoveryEmail('  backup.user+1@external.org  ', ['primary@bnxmail.com']);
  assert.equal(ok.valid, true);
  assert.equal(ok.trimmed, 'backup.user+1@external.org');
  assert.equal(ok.error, '');

  const invalidEmails = [
    'incomplete',
    'user@',
    '@example.com',
    'user@localhost',
    'user@domain',
    'user@domain..com',
    'user@.domain.com',
    'user@domain.com.',
    'user@domain.c',
    'user@domain.123',
    'a@b@c.com',
    'user name@example.com',
    'user@exa mple.com',
    '.user@example.com',
    'user.@example.com',
    '   ',
    'primary@bnxmail.com',
    '  PRIMARY@BNXMAIL.COM ',
  ];

  for (const candidate of invalidEmails) {
    const res = validateRecoveryEmail(candidate, ['primary@bnxmail.com']);
    assert.equal(res.valid, false, `Expected invalid email: "${candidate}"`);
    assert.equal(res.error, RECOVERY_EMAIL_ERROR);
  }
});

test('validateRecoveryMobile validates Indian (+91) numbers strictly', () => {
  for (const valid of ['9876543210', '6123456789', '7012345678', '8987654321', ' 98765 43210 ', '98765-43210']) {
    const res = validateRecoveryMobile(valid, 'IN');
    assert.equal(res.valid, true, `Expected valid IN mobile: "${valid}"`);
    assert.equal(res.error, '');
    assert.equal(res.digits.length, 10);
  }

  const invalidPhones = [
    '0000000000',
    '1111111111',
    '1234567890',
    '9999999999',
    '5876543210',
    '0987654321',
    '987654321',
    '98765432101',
    '98765abc10',
    '98765@4321',
    '+919876543210',
    '-987654321',
    '98765--432',
    '   ',
  ];

  for (const candidate of invalidPhones) {
    const res = validateRecoveryMobile(candidate, 'IN');
    assert.equal(res.valid, false, `Expected invalid IN mobile: "${candidate}"`);
    assert.equal(res.error, RECOVERY_PHONE_ERROR);
  }
});

test('validateRecoveryMobile enforces rules per selected country code', () => {
  assert.equal(validateRecoveryMobile('4155552671', 'US').valid, true);
  assert.equal(validateRecoveryMobile('1155552671', 'US').valid, false);
  assert.equal(validateRecoveryMobile('7700900123', 'GB').valid, true);
  assert.equal(validateRecoveryMobile('5700900123', 'GB').valid, false);
  assert.equal(validateRecoveryMobile('501234567', 'AE').valid, true);
  assert.equal(validateRecoveryMobile('5012345678', 'AE').valid, false);
  assert.equal(validateRecoveryMobile('81234567', 'SG').valid, true);
  assert.equal(validateRecoveryMobile('9876543210', 'SG').valid, false);
});

test('parseStoredRecoveryPhone and validateRecoveryForm preserve defaults and block invalid save states', () => {
  assert.deepEqual(parseStoredRecoveryPhone('9876543210'), { countryCode: 'IN', nationalNumber: '9876543210' });
  assert.deepEqual(parseStoredRecoveryPhone('+919876543210'), { countryCode: 'IN', nationalNumber: '9876543210' });
  assert.deepEqual(parseStoredRecoveryPhone('+14155552671'), { countryCode: 'US', nationalNumber: '4155552671' });

  // Both empty -> disabled
  assert.equal(validateRecoveryForm({ recoveryEmail: '', phoneNumber: '', countryCode: 'IN' }).valid, false);

  // One valid, one empty -> allowed
  const emailOnly = validateRecoveryForm({
    recoveryEmail: '  recovery@example.com  ',
    phoneNumber: '',
    countryCode: 'IN',
    currentAccountEmails: ['me@bnxmail.com'],
  });
  assert.equal(emailOnly.valid, true);
  assert.equal(emailOnly.sanitized.recoveryEmail, 'recovery@example.com');

  // One valid, one invalid -> blocked
  const mixedInvalid = validateRecoveryForm({
    recoveryEmail: 'recovery@example.com',
    phoneNumber: '1234567890',
    countryCode: 'IN',
    currentAccountEmails: ['me@bnxmail.com'],
  });
  assert.equal(mixedInvalid.valid, false);
  assert.equal(mixedInvalid.errors.recoveryEmail, '');
  assert.equal(mixedInvalid.errors.phoneNumber, RECOVERY_PHONE_ERROR);
});

test('validateRecoveryForm and buildRecoveryUpdatePayload include selected country dial code across supported countries', () => {
  const cases = [
    { countryCode: 'SA', nationalNumber: '512345678', expectedInternational: '+966512345678' },
    { countryCode: 'US', nationalNumber: '4155552671', expectedInternational: '+14155552671' },
    { countryCode: 'CA', nationalNumber: '4165550123', expectedInternational: '+14165550123' },
    { countryCode: 'GB', nationalNumber: '7700900123', expectedInternational: '+447700900123' },
    { countryCode: 'AE', nationalNumber: '501234567', expectedInternational: '+971501234567' },
    { countryCode: 'IN', nationalNumber: '9876543210', expectedInternational: '+919876543210' },
  ];

  for (const item of cases) {
    const validation = validateRecoveryForm({
      recoveryEmail: 'backup@example.com',
      phoneNumber: item.nationalNumber,
      countryCode: item.countryCode,
      currentAccountEmails: ['me@bnxmail.com'],
    });
    assert.equal(validation.valid, true, `Expected ${item.countryCode} to be valid`);
    assert.equal(validation.sanitized.phoneNumber, item.expectedInternational);
    assert.equal(validation.sanitized.nationalNumber, item.nationalNumber);
    assert.equal(validation.sanitized.countryCode, item.countryCode);

    const payload = buildRecoveryUpdatePayload(validation);
    assert.deepEqual(payload, {
      recoveryEmail: 'backup@example.com',
      phoneNumber: item.expectedInternational,
      countryCode: item.countryCode,
    });
  }

  const emailOnlyValidation = validateRecoveryForm({
    recoveryEmail: 'backup@example.com',
    phoneNumber: '',
    countryCode: 'SA',
    currentAccountEmails: ['me@bnxmail.com'],
  });
  assert.deepEqual(buildRecoveryUpdatePayload(emailOnlyValidation), {
    recoveryEmail: 'backup@example.com',
    phoneNumber: '',
  });
});

test('parseStoredRecoveryPhone extracts country codes from prefixed and unprefixed international numbers without overriding defaults', () => {
  assert.deepEqual(parseStoredRecoveryPhone('+966512345678'), { countryCode: 'SA', nationalNumber: '512345678' });
  assert.deepEqual(parseStoredRecoveryPhone('966512345678'), { countryCode: 'SA', nationalNumber: '512345678' });
  assert.deepEqual(parseStoredRecoveryPhone('+447700900123'), { countryCode: 'GB', nationalNumber: '7700900123' });
  assert.deepEqual(parseStoredRecoveryPhone('447700900123'), { countryCode: 'GB', nationalNumber: '7700900123' });
  assert.deepEqual(parseStoredRecoveryPhone('+971501234567'), { countryCode: 'AE', nationalNumber: '501234567' });
  assert.deepEqual(parseStoredRecoveryPhone('971501234567'), { countryCode: 'AE', nationalNumber: '501234567' });
  assert.deepEqual(parseStoredRecoveryPhone('919876543210'), { countryCode: 'IN', nationalNumber: '9876543210' });
  assert.deepEqual(parseStoredRecoveryPhone('+14165550123', 'CA'), { countryCode: 'CA', nationalNumber: '4165550123' });
  assert.deepEqual(parseStoredRecoveryPhone('', 'SA'), { countryCode: 'SA', nationalNumber: '' });
  assert.deepEqual(parseStoredRecoveryPhone(''), { countryCode: 'IN', nationalNumber: '' });
});

test('verifySavedRecoveryPhone confirms persisted international country codes and rejects backend-truncated responses', () => {
  assert.equal(
    verifySavedRecoveryPhone({
      savedPhoneNumber: '+966512345678',
      expectedCountryCode: 'SA',
      expectedNationalNumber: '512345678',
    }).valid,
    true
  );

  assert.equal(
    verifySavedRecoveryPhone({
      savedPhoneNumber: '966512345678',
      expectedCountryCode: 'SA',
      expectedNationalNumber: '512345678',
    }).valid,
    true
  );

  assert.equal(
    verifySavedRecoveryPhone({
      savedPhoneNumber: '+14165550123',
      expectedCountryCode: 'CA',
      expectedNationalNumber: '4165550123',
    }).valid,
    true
  );

  assert.equal(
    verifySavedRecoveryPhone({
      savedPhoneNumber: '9876543210',
      expectedCountryCode: 'IN',
      expectedNationalNumber: '9876543210',
    }).valid,
    true
  );

  // Simulates backend stripping +966 and truncating to 10 digits ("6512345678")
  const truncatedSa = verifySavedRecoveryPhone({
    savedPhoneNumber: '6512345678',
    expectedCountryCode: 'SA',
    expectedNationalNumber: '512345678',
  });
  assert.equal(truncatedSa.valid, false);
  assert.match(truncatedSa.error, /SA \+966/);

  // Simulates backend stripping +1 from US number ("4155552671" without +1 or countryCode)
  const strippedUs = verifySavedRecoveryPhone({
    savedPhoneNumber: '4155552671',
    expectedCountryCode: 'US',
    expectedNationalNumber: '4155552671',
  });
  assert.equal(strippedUs.valid, false);
  assert.match(strippedUs.error, /US \+1/);

  // Simulates backend stripping +44 and truncating UK number ("7700900123")
  const strippedGb = verifySavedRecoveryPhone({
    savedPhoneNumber: '7700900123',
    expectedCountryCode: 'GB',
    expectedNationalNumber: '7700900123',
  });
  assert.equal(strippedGb.valid, false);
  assert.match(strippedGb.error, /GB \+44/);
});
