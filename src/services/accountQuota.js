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
