/**
 * Fetches available account types and registration guidance for a mobile number
 * from the backend source of truth (/api/auth/mobile-availability).
 */
export async function checkMobileAvailability(apiBaseUrl, mobile) {
  const res = await fetch(
    `${apiBaseUrl}/api/auth/mobile-availability?mobile=${encodeURIComponent(mobile)}`
  );
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || 'Unable to check mobile availability');
  }
  return json.data;
}

/**
 * Validates Standard ID format (at least 7 letters and 3 numbers).
 */
export function validateStandardUsername(username) {
  if (!username) return 'Username is required.';
  const letters = (username.match(/[a-zA-Z]/g) || []).length;
  const digits = (username.match(/[0-9]/g) || []).length;
  if (letters < 7 || digits < 3) {
    return 'Standard ID must contain at least 7 letters and 3 numbers (e.g., rahulkm123).';
  }
  return null;
}

/**
 * Maps backend quota, username, and OTP rate-limit error codes to user-facing messages.
 */
export function formatBackendPolicyError(errorCode, fallbackMessage) {
  switch (errorCode) {
    case 'OTP_DAILY_LIMIT_EXCEEDED':
      return 'Daily OTP limit reached. Please try again tomorrow.';
    case 'OTP_COOLDOWN':
      return fallbackMessage || 'Please wait before requesting a new OTP.';
    case 'NUMBER_ALREADY_REGISTERED':
    case 'QUOTA_EXCEEDED':
      return fallbackMessage || 'Number already registered. Please choose an available account type.';
    case 'GST_ALREADY_REGISTERED':
      return 'This GST number is already registered to another Business Primary account.';
    case 'CHILD_REQUIRES_PARENT':
      return 'Child ID requires a linked Parent account.';
    case 'SECONDARY_NOT_ALLOWED':
      return 'Child ID can only be a Primary account.';
    case 'SUBID_NOT_ALLOWED':
      return 'Sub-IDs are not allowed for this account type.';
    case 'TRIAL_EXPIRED':
      return 'Your 4-day Secondary trial has expired. Please verify and upgrade to Primary.';
    case 'INVALID_USERNAME_FORMAT':
      return 'Standard ID must contain at least 7 letters and 3 numbers (e.g., rahulkm123).';
    case 'INVALID_BUSINESS_HANDLE':
      return 'Generic or short business handles are not allowed. Use your company PAN name.';
    default:
      return fallbackMessage || 'Something went wrong. Please try again.';
  }
}
