import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBusinessRegistrationPayload } from './businessSignup.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SIGNUP_BUSINESS_PATH = path.resolve(__dirname, '../pages/signup/SignupBusiness.jsx');

test('Secondary Business registration payload omits registrationNumber and preserves owner & business names', () => {
  const basePayload = {
    username: 'secondarybiz123',
    password: 'StrongPassword!1',
    mode: 'BUSINESS',
    firstName: 'Asha',
    lastName: 'Rao',
    phoneNumber: '+919876543210',
    dob: '',
  };

  const payload = buildBusinessRegistrationPayload(basePayload, {
    businessFlow: 'secondary',
    formData: {
      firstName: 'Asha',
      lastName: 'Rao',
      businessName: 'Northstar Studios',
      registrationNumber: 'STALE-ID-123',
    },
  });

  assert.equal(payload.accountType, 'BUSINESS');
  assert.equal(payload.businessFlow, 'secondary');
  assert.equal(payload.ownerFirstName, 'Asha');
  assert.equal(payload.ownerLastName, 'Rao');
  assert.equal(payload.businessName, 'Northstar Studios');
  assert.equal(payload.domain, 'bnxmail.com');
  assert.equal(Object.prototype.hasOwnProperty.call(payload, 'registrationNumber'), false);
});

test('Primary Business registration payload preserves optional registrationNumber and primary fields', () => {
  const payload = buildBusinessRegistrationPayload(
    { username: 'primarybiz123', mode: 'BUSINESS' },
    {
      businessFlow: 'primary',
      formData: {
        firstName: 'Kiran',
        lastName: 'Menon',
        businessName: 'Menon Exports',
        registrationNumber: 'REG-9988',
      },
      primaryBusinessData: { size: 'small', gstin: '22AAAAA0000A1Z5' },
      onboardingData: {
        businessType: 'Sole Proprietorship',
        industry: 'Retail',
        companySize: '1-10',
        businessWebsite: 'https://example.com',
        businessAddress: 'Bengaluru',
      },
    }
  );

  assert.equal(payload.businessFlow, 'primary');
  assert.equal(payload.registrationNumber, 'REG-9988');
  assert.equal(payload.gstin, '22AAAAA0000A1Z5');
  assert.equal(payload.businessSize, 'small');
  assert.equal(payload.businessType, 'Sole Proprietorship');
});

test('SignupBusiness Secondary branch removes Business ID Number while preserving First Name, Last Name, Business Name, and Primary branch', () => {
  const source = fs.readFileSync(SIGNUP_BUSINESS_PATH, 'utf8');

  const secondaryMarker = ') : (\n                <>';
  const markerAlt = ') : (\r\n                <>';
  const idx = source.indexOf(secondaryMarker) !== -1 ? source.indexOf(secondaryMarker) : source.indexOf(markerAlt);
  assert.notEqual(idx, -1, 'Secondary business JSX branch must exist');

  const primaryPart = source.slice(0, idx);
  const secondaryPart = source.slice(idx);

  assert.equal(secondaryPart.includes('Business ID Number'), false);
  assert.equal(secondaryPart.includes('registrationNumber'), false);
  assert.equal(secondaryPart.includes('<label>First Name</label>'), true);
  assert.equal(secondaryPart.includes('<label>Last Name</label>'), true);
  assert.equal(secondaryPart.includes('<label>Business Name</label>'), true);

  assert.equal(primaryPart.includes('Registration Number (Optional)'), true);
  assert.equal(primaryPart.includes('name="registrationNumber"'), true);
});
