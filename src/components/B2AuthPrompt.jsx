import React, { useEffect, useState } from 'react';
import { pollB2AuthStatus } from '../services/b2authPush';

export default function B2AuthPrompt({ apiBaseUrl, challenge, onApproved, onDenied, onExpired }) {
  const [status, setStatus] = useState(challenge?.status || 'PENDING');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!challenge?.challengeId || status !== 'PENDING') return;
    const timer = setInterval(async () => {
      try {
        const data = await pollB2AuthStatus(apiBaseUrl, challenge.challengeId);
        setStatus(data.status);
        if (data.status === 'APPROVED') {
          clearInterval(timer);
          onApproved?.(data);
        } else if (data.status === 'DENIED') {
          clearInterval(timer);
          onDenied?.(data);
        } else if (data.status === 'EXPIRED') {
          clearInterval(timer);
          onExpired?.(data);
        }
      } catch (err) {
        setError(err.message);
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [apiBaseUrl, challenge?.challengeId, status, onApproved, onDenied, onExpired]);

  if (!challenge) return null;

  return (
    <div style={{ padding: 24, borderRadius: 12, border: '1px solid #dadce0', textAlign: 'center', maxWidth: 400, margin: '0 auto' }}>
      <h3>Verify it&apos;s you</h3>
      <p>Open your trusted device, tap <strong>Yes</strong>, and select:</p>
      <div style={{ fontSize: 40, fontWeight: 700, margin: '16px 0', color: '#1a73e8' }}>
        {challenge.targetNumber}
      </div>
      <p style={{ fontSize: 13, color: '#5f6368' }}>Status: {status}</p>
      {error && <p style={{ color: '#d93025', fontSize: 13 }}>{error}</p>}
    </div>
  );
}
