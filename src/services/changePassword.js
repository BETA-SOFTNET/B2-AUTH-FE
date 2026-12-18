import axios from 'axios';

export const CHANGE_PASSWORD_SPECIAL_CHAR_REGEX = /[!@#$%^&*(),.?":{}|<>]/;

export const INITIAL_PASSWORD_FORM = {
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
};

export function evaluateChangePasswordRequirements(password = '') {
  const value = typeof password === 'string' ? password : '';
  const minLength = value.length >= 8;
  const hasUpper = /[A-Z]/.test(value);
  const hasLower = /[a-z]/.test(value);
  const hasNumber = /[0-9]/.test(value);
  const hasSpecial = CHANGE_PASSWORD_SPECIAL_CHAR_REGEX.test(value);
  const upperLowerMet = hasUpper && hasLower;

  return {
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    upperLowerMet,
    isPasswordValid: minLength && hasUpper && hasLower && hasNumber && hasSpecial,
  };
}

export function validateChangePasswordForm({
  oldPassword = '',
  newPassword = '',
  confirmPassword = '',
} = {}) {
  const current = typeof oldPassword === 'string' ? oldPassword : '';
  const next = typeof newPassword === 'string' ? newPassword : '';
  const confirm = typeof confirmPassword === 'string' ? confirmPassword : '';
  const requirements = evaluateChangePasswordRequirements(next);

  if (!current || current.trim().length === 0) {
    return {
      valid: false,
      error: 'Please enter your current password.',
      requirements,
    };
  }

  if (!requirements.isPasswordValid) {
    return {
      valid: false,
      error:
        'New password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.',
      requirements,
    };
  }

  if (next !== confirm) {
    return {
      valid: false,
      error: 'New password and confirm new password do not match.',
      requirements,
    };
  }

  return {
    valid: true,
    error: '',
    requirements,
  };
}

export function isChangePasswordFormSubmittable(passwordForm) {
  return validateChangePasswordForm(passwordForm).valid;
}

/**
 * Gate password update execution so it runs only on explicit Update button click
 * when no submission is already in flight and all password rules pass.
 */
export function shouldSubmitChangePassword({
  eventType = 'click',
  isSubmitting = false,
  passwordForm,
} = {}) {
  const validation = validateChangePasswordForm(passwordForm);
  if (eventType !== 'click' || isSubmitting || !validation.valid) {
    return {
      allowed: false,
      validation,
    };
  }
  return {
    allowed: true,
    validation,
  };
}

export async function submitChangePasswordRequest({
  axiosInstance = axios,
  apiBase,
  accessToken,
  oldPassword,
  newPassword,
  confirmPassword,
}) {
  const validation = validateChangePasswordForm({
    oldPassword,
    newPassword,
    confirmPassword,
  });
  if (!validation.valid) {
    const validationErr = new Error(validation.error);
    validationErr.isValidationError = true;
    throw validationErr;
  }

  const cleanToken = typeof accessToken === 'string' ? accessToken.trim() : '';
  if (!cleanToken) {
    const authErr = new Error('Your session has expired. Please sign in again.');
    authErr.status = 401;
    throw authErr;
  }

  const response = await axiosInstance.post(
    `${apiBase}/auth/change-password`,
    {
      oldPassword,
      newPassword,
    },
    {
      headers: { Authorization: `Bearer ${cleanToken}` },
    }
  );

  if (response?.data?.success === false) {
    const backendErr = new Error(response.data?.message || 'Failed to change password');
    backendErr.isBackendFailure = true;
    throw backendErr;
  }

  return response.data;
}
