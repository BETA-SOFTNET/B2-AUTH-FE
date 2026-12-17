import axios from 'axios';
import {
  doesTokenMatchAccount,
  isCancelledError,
  isTokenStrictlyExpired,
  isTransientNetworkOrServerError,
  normalizeAccountEmail,
} from './authSession.js';

const EMAIL_PATTERN = /^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export const INELIGIBLE_PARENT_ACCOUNT_MESSAGE =
  'Only Personal Accounts are eligible to create a Child Account.';
export const PARENT_ELIGIBILITY_UNCONFIRMED_MESSAGE =
  'Unable to verify parent account eligibility. Please sign in with a valid Personal Account or try again.';

export const normalizeParentEmail = (email) => {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase();
};

export const isValidParentEmail = (email) => {
  const normalized = normalizeParentEmail(email);
  return Boolean(normalized && EMAIL_PATTERN.test(normalized));
};

export const normalizeParentPhone = (phone) => {
  if (typeof phone !== 'string') return '';
  return phone.trim();
};

export const isValidParentPhone = (phone) => {
  const clean = normalizeParentPhone(phone);
  if (!clean) return false;
  const digitsOnly = clean.replace(/[^0-9]/g, '');
  return digitsOnly.length >= 7 && digitsOnly.length <= 15;
};

export const validateParentDetails = ({ parentName, parentEmail, parentPhone }) => {
  const cleanName = typeof parentName === 'string' ? parentName.trim() : '';
  const cleanEmail = normalizeParentEmail(parentEmail);
  const cleanPhone = normalizeParentPhone(parentPhone);

  if (!cleanName) {
    return { valid: false, error: 'Parent name is required' };
  }
  if (!cleanEmail) {
    return { valid: false, error: 'Parent email is required' };
  }
  if (!isValidParentEmail(cleanEmail)) {
    return { valid: false, error: 'Please enter a valid parent email address' };
  }
  if (!cleanPhone) {
    return { valid: false, error: 'Parent phone number is required' };
  }
  if (!isValidParentPhone(cleanPhone)) {
    return { valid: false, error: 'Please enter a valid parent phone number' };
  }

  return {
    valid: true,
    parentName: cleanName,
    parentEmail: cleanEmail,
    parentPhone: cleanPhone,
  };
};

export const formatParentOtpError = (err, stage = 'send') => {
  if (isCancelledError(err)) return '';
  if (err?.isValidationError && err.message) {
    return err.message;
  }
  if (isTransientNetworkOrServerError(err)) {
    return 'Unable to connect to server. Please check your connection and try again.';
  }

  const backendMsg = typeof err?.response?.data?.message === 'string'
    ? err.response.data.message.trim()
    : '';
  if (backendMsg) {
    return backendMsg;
  }

  const rawMsg = typeof err?.message === 'string' ? err.message.trim() : '';
  if (rawMsg && !/^Request failed with status code \d+$/i.test(rawMsg)) {
    return rawMsg;
  }

  return stage === 'verify'
    ? 'Invalid or expired OTP'
    : 'Failed to send OTP to parent';
};

export const isEligiblePersonalAccountProfile = (profile) => {
  if (!profile || typeof profile !== 'object') return false;
  const accountType = typeof profile.accountType === 'string'
    ? profile.accountType.trim().toUpperCase()
    : '';
  return (accountType === 'PUBLIC' || accountType === 'PERSONAL') && profile.active === true;
};

const doesProfileMatchEmail = (profile, cleanEmail) => {
  if (!profile || typeof profile !== 'object' || !cleanEmail) return false;
  if (normalizeAccountEmail(profile.email) === cleanEmail) return true;
  if (Array.isArray(profile.mailboxes)) {
    return profile.mailboxes.some((mb) => normalizeAccountEmail(mb?.email) === cleanEmail);
  }
  return false;
};

const resolveAuthorizedParentToken = ({ parentEmail, accessToken = '', accounts = [], activeProfile = null }) => {
  const cleanEmail = normalizeParentEmail(parentEmail);
  if (!cleanEmail) return '';

  if (
    accessToken &&
    !isTokenStrictlyExpired(accessToken) &&
    activeProfile &&
    doesProfileMatchEmail(activeProfile, cleanEmail) &&
    doesTokenMatchAccount(accessToken, activeProfile, accounts)
  ) {
    return accessToken;
  }

  if (Array.isArray(accounts)) {
    const matched = accounts.find(
      (acc) =>
        acc?.token &&
        !isTokenStrictlyExpired(acc.token) &&
        acc?.userData &&
        doesProfileMatchEmail(acc.userData, cleanEmail) &&
        doesTokenMatchAccount(acc.token, acc.userData, accounts)
    );
    if (matched?.token) {
      return matched.token;
    }
  }

  return '';
};

export const validateParentAccountEligibility = async ({
  axiosInstance = axios,
  apiBase,
  parentEmail,
  accessToken = '',
  accounts = [],
  activeProfile = null,
}) => {
  const cleanEmail = normalizeParentEmail(parentEmail);
  const authorizedToken = resolveAuthorizedParentToken({
    parentEmail: cleanEmail,
    accessToken,
    accounts,
    activeProfile,
  });

  if (!authorizedToken) {
    const err = new Error(PARENT_ELIGIBILITY_UNCONFIRMED_MESSAGE);
    err.isValidationError = true;
    throw err;
  }

  let meRes;
  try {
    meRes = await axiosInstance.get(`${apiBase}/users/me`, {
      headers: { Authorization: `Bearer ${authorizedToken}` },
      _skipAuthInterceptor: true,
      _suppressSessionExpiredCallback: true,
    });
  } catch (err) {
    if (isCancelledError(err) || isTransientNetworkOrServerError(err)) throw err;
    const unconfirmedErr = new Error(PARENT_ELIGIBILITY_UNCONFIRMED_MESSAGE);
    unconfirmedErr.isValidationError = true;
    throw unconfirmedErr;
  }

  const verifiedProfile = meRes?.data?.success ? meRes?.data?.data : null;
  if (
    !doesProfileMatchEmail(verifiedProfile, cleanEmail) ||
    typeof verifiedProfile?.accountType !== 'string' ||
    !verifiedProfile.accountType.trim() ||
    typeof verifiedProfile?.active !== 'boolean'
  ) {
    const err = new Error(PARENT_ELIGIBILITY_UNCONFIRMED_MESSAGE);
    err.isValidationError = true;
    throw err;
  }

  if (!isEligiblePersonalAccountProfile(verifiedProfile)) {
    const err = new Error(INELIGIBLE_PARENT_ACCOUNT_MESSAGE);
    err.isValidationError = true;
    throw err;
  }

  return verifiedProfile;
};

export const sendParentOtp = async ({
  axiosInstance = axios,
  apiBase,
  parentName,
  parentEmail,
  parentPhone,
  accessToken = '',
  accounts = [],
  activeProfile = null,
}) => {
  const validation = validateParentDetails({ parentName, parentEmail, parentPhone });
  if (!validation.valid) {
    const err = new Error(validation.error);
    err.isValidationError = true;
    throw err;
  }

  await validateParentAccountEligibility({
    axiosInstance,
    apiBase,
    parentEmail: validation.parentEmail,
    accessToken,
    accounts,
    activeProfile,
  });

  const res = await axiosInstance.post(
    `${apiBase}/auth/child/send-parent-otp`,
    {
      parentEmail: validation.parentEmail,
      parentName: validation.parentName,
      parentPhone: validation.parentPhone,
    },
    { _skipAuthInterceptor: true }
  );

  if (!res?.data?.success) {
    const err = new Error(res?.data?.message || 'Failed to send OTP to parent');
    err.response = { status: 400, data: res?.data };
    throw err;
  }

  return {
    parentEmail: validation.parentEmail,
    parentName: validation.parentName,
    parentPhone: validation.parentPhone,
    message: res?.data?.message || 'OTP sent to parent email',
  };
};

export const verifyParentOtp = async ({
  axiosInstance = axios,
  apiBase,
  parentEmail,
  otp,
  accessToken = '',
  accounts = [],
  activeProfile = null,
  validateEligibility = false,
}) => {
  const cleanEmail = normalizeParentEmail(parentEmail);
  const cleanOtp = typeof otp === 'string' ? otp.trim() : '';

  if (!cleanEmail || !isValidParentEmail(cleanEmail)) {
    const err = new Error('Please enter a valid parent email address');
    err.isValidationError = true;
    throw err;
  }
  if (!cleanOtp) {
    const err = new Error('Please enter the verification code');
    err.isValidationError = true;
    throw err;
  }

  if (validateEligibility) {
    await validateParentAccountEligibility({
      axiosInstance,
      apiBase,
      parentEmail: cleanEmail,
      accessToken,
      accounts,
      activeProfile,
    });
  }

  const res = await axiosInstance.post(
    `${apiBase}/auth/child/verify-parent-otp`,
    {
      parentEmail: cleanEmail,
      otp: cleanOtp,
    },
    { _skipAuthInterceptor: true }
  );

  if (!res?.data?.success) {
    const err = new Error(res?.data?.message || 'Invalid or expired OTP');
    err.response = { status: 400, data: res?.data };
    throw err;
  }

  return {
    parentEmail: cleanEmail,
    verified: true,
    message: res?.data?.message || 'OTP verified successfully',
  };
};
