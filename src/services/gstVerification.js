import axios from 'axios';

export const GSTIN_FORMAT_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_FORMAT_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export const GST_ERROR_MESSAGES = {
  INVALID_GSTIN: 'Please enter a valid GSTIN.',
  INVALID_PAN: 'Please enter a valid 10-character PAN number.',
  SERVICE_UNAVAILABLE: 'GSTIN verification is temporarily unavailable. Please try again later.',
  AUTH_FAILURE: 'Unable to verify your session. Please try again.',
};

export function normalizePan(rawPan) {
  return typeof rawPan === 'string' ? rawPan.trim().toUpperCase() : '';
}

export function validatePanFormat(rawPan) {
  const normalized = normalizePan(rawPan);
  if (!normalized || normalized.length !== 10 || !PAN_FORMAT_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: GST_ERROR_MESSAGES.INVALID_PAN,
    };
  }
  return {
    valid: true,
    normalized,
    error: '',
  };
}

export function normalizeGstin(rawGstin) {
  return typeof rawGstin === 'string' ? rawGstin.trim().toUpperCase() : '';
}

export function validateGstinFormat(rawGstin) {
  const normalized = normalizeGstin(rawGstin);
  if (!normalized || normalized.length !== 15 || !GSTIN_FORMAT_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: GST_ERROR_MESSAGES.INVALID_GSTIN,
    };
  }
  return {
    valid: true,
    normalized,
    error: '',
  };
}

const isTechnicalOrInternalErrorText = (msg) => {
  if (!msg || typeof msg !== 'string') return false;
  return (
    /masters india|cashfree|verification_failed|internal_error|please use test data|test environment|cannot invoke|nullpointerexception|restclientexception|httpservererrorexception|httpclienterrorexception|resourceaccessexception|failed to fetch access token|stacktrace|org\.springframework|com\.btctech|java\.lang\.|java\.net\.|at com\.|at org\.|at java\./i.test(
      msg
    ) || /\bexception\b/i.test(msg)
  );
};

export function formatGstinVerificationError(errOrMessage) {
  if (!errOrMessage) {
    return GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE;
  }

  if (
    typeof errOrMessage === 'object' &&
    (axios.isCancel(errOrMessage) ||
      errOrMessage.code === 'ERR_CANCELED' ||
      errOrMessage.name === 'CanceledError' ||
      errOrMessage.name === 'AbortError')
  ) {
    return '';
  }

  const status = typeof errOrMessage === 'object' ? errOrMessage.response?.status : undefined;
  const rawMessage =
    typeof errOrMessage === 'string'
      ? errOrMessage.trim()
      : String(errOrMessage.response?.data?.message || errOrMessage.message || '').trim();

  if (
    (typeof errOrMessage === 'object' && errOrMessage.isSessionExpired) ||
    status === 401 ||
    /user not found from token|missing or invalid authorization|session expired|session invalidated|refresh token|token is invalid|unauthorized/i.test(
      rawMessage
    )
  ) {
    return GST_ERROR_MESSAGES.AUTH_FAILURE;
  }

  if (
    /gstin is required|not active or invalid|invalid gstin|gstin verification failed\s*$|gstin.*invalid/i.test(
      rawMessage
    )
  ) {
    return GST_ERROR_MESSAGES.INVALID_GSTIN;
  }

  if (
    (typeof status === 'number' && status >= 500) ||
    (typeof errOrMessage === 'object' &&
      !errOrMessage.response &&
      (errOrMessage.isAxiosError ||
        axios.isAxiosError?.(errOrMessage) ||
        errOrMessage.isTransient ||
        errOrMessage.code === 'ERR_NETWORK' ||
        errOrMessage.code === 'ECONNABORTED' ||
        errOrMessage.code === 'ETIMEDOUT')) ||
    isTechnicalOrInternalErrorText(rawMessage) ||
    /network error|timeout/i.test(rawMessage)
  ) {
    return GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE;
  }

  if (rawMessage && rawMessage.length <= 200) {
    return rawMessage;
  }

  return GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE;
}

export function formatPanGstVerificationError(errOrMessage) {
  const formatted = formatGstinVerificationError(errOrMessage);
  if (!formatted) return '';
  if (typeof errOrMessage === 'object' && errOrMessage?.response?.data?.errorCode === 'INVALID_PAN') {
    return GST_ERROR_MESSAGES.INVALID_PAN;
  }
  return formatted;
}

export async function verifyGstinRequest({
  axiosInstance = axios,
  apiBase,
  emailId,
  gstin,
  accessToken,
}) {
  const validation = validateGstinFormat(gstin);
  if (!validation.valid) {
    const validationErr = new Error(validation.error);
    validationErr.isValidationError = true;
    throw validationErr;
  }

  const cleanEmailId = emailId != null ? String(emailId).trim() : '';
  if (!cleanEmailId) {
    const missingAccountErr = new Error(GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE);
    missingAccountErr.isValidationError = true;
    throw missingAccountErr;
  }

  const cleanToken = typeof accessToken === 'string' ? accessToken.trim() : '';
  if (!cleanToken) {
    const authErr = new Error(GST_ERROR_MESSAGES.AUTH_FAILURE);
    authErr.isSessionExpired = true;
    authErr.status = 401;
    throw authErr;
  }

  const response = await axiosInstance.post(
    `${apiBase}/verification/verify-gst/${encodeURIComponent(cleanEmailId)}`,
    { gstin: validation.normalized },
    {
      headers: { Authorization: `Bearer ${cleanToken}` },
      _suppressSessionExpiredCallback: true,
    }
  );

  if (!response?.data?.success) {
    const failureErr = new Error(formatGstinVerificationError(response?.data?.message || ''));
    failureErr.isBackendFailure = true;
    throw failureErr;
  }

  return response.data;
}
