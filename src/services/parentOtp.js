import axios from 'axios';
import { isCancelledError, isTransientNetworkOrServerError } from './authSession.js';

const EMAIL_PATTERN = /^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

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

  const backendMsg = typeof err?.response?.data?.message === 'string'
    ? err.response.data.message.trim()
    : '';
  if (backendMsg) {
    return backendMsg;
  }

  if (isTransientNetworkOrServerError(err)) {
    return 'Unable to connect to server. Please check your connection and try again.';
  }

  const rawMsg = typeof err?.message === 'string' ? err.message.trim() : '';
  if (rawMsg && !/^Request failed with status code \d+$/i.test(rawMsg)) {
    return rawMsg;
  }

  return stage === 'verify'
    ? 'Invalid or expired OTP'
    : 'Failed to send OTP to parent';
};

export const sendParentOtp = async ({
  axiosInstance = axios,
  apiBase,
  parentName,
  parentEmail,
  parentPhone,
}) => {
  const validation = validateParentDetails({ parentName, parentEmail, parentPhone });
  if (!validation.valid) {
    const err = new Error(validation.error);
    err.isValidationError = true;
    throw err;
  }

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
