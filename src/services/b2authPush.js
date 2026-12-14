export async function startB2AuthChallenge(apiBaseUrl, userId, deviceId, deviceType = 'LAPTOP') {
  const res = await fetch(`${apiBaseUrl}/api/auth/login/b2auth-challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, deviceId, deviceType }),
  });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || 'Failed to start B2Auth push challenge');
  }
  return json.data;
}

export async function pollB2AuthStatus(apiBaseUrl, challengeId) {
  const res = await fetch(`${apiBaseUrl}/api/auth/login/b2auth-status/${encodeURIComponent(challengeId)}`);
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || 'Failed to check B2Auth status');
  }
  return json.data;
}

export async function approveB2AuthChallenge(apiBaseUrl, challengeId, approved, selectedNumber) {
  const res = await fetch(`${apiBaseUrl}/api/auth/login/b2auth-approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId, approved, selectedNumber }),
  });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || 'Failed to respond to B2Auth challenge');
  }
  return json.data;
}
