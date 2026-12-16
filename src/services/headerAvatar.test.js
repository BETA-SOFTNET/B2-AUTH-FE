import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAvatarInitial,
  resolveActiveHeaderAvatar,
  resolveProfileAvatarUrl,
  syncPrimaryStatusInAccounts,
} from './primaryAccounts.js';

test('resolveProfileAvatarUrl resolves relative API paths against API_BASE and accepts valid image URLs', () => {
  assert.equal(
    resolveProfileAvatarUrl('/api/users/profile-picture/john.doe', 'https://api.bnxmail.com/api'),
    'https://api.bnxmail.com/api/users/profile-picture/john.doe'
  );
  assert.equal(
    resolveProfileAvatarUrl('/api/users/profile-picture/john.doe?v=abc123', 'http://localhost:8080/api/'),
    'http://localhost:8080/api/users/profile-picture/john.doe?v=abc123'
  );
  assert.equal(
    resolveProfileAvatarUrl('https://cdn.example.com/avatar.png', 'https://api.bnxmail.com/api'),
    'https://cdn.example.com/avatar.png'
  );
  assert.equal(
    resolveProfileAvatarUrl('data:image/png;base64,iVBORw0KGgo=', 'https://api.bnxmail.com/api'),
    'data:image/png;base64,iVBORw0KGgo='
  );
});

test('resolveProfileAvatarUrl rejects empty, nullish, and invalid URLs so fallback letter renders without broken requests', () => {
  assert.equal(resolveProfileAvatarUrl(null, 'https://api.bnxmail.com/api'), '');
  assert.equal(resolveProfileAvatarUrl(undefined, 'https://api.bnxmail.com/api'), '');
  assert.equal(resolveProfileAvatarUrl('   ', 'https://api.bnxmail.com/api'), '');
  assert.equal(resolveProfileAvatarUrl('null', 'https://api.bnxmail.com/api'), '');
  assert.equal(resolveProfileAvatarUrl('undefined', 'https://api.bnxmail.com/api'), '');
  assert.equal(resolveProfileAvatarUrl('invalid-url', 'https://api.bnxmail.com/api'), '');
  assert.equal(resolveProfileAvatarUrl('javascript:alert(1)', 'https://api.bnxmail.com/api'), '');
  assert.equal(resolveProfileAvatarUrl('//evil.example.com/pic.png', 'https://api.bnxmail.com/api'), '');
});

test('getAvatarInitial derives uppercase initial from name or email and defaults to U', () => {
  assert.equal(getAvatarInitial({ firstName: 'alice', email: 'bob@bnxmail.com' }), 'A');
  assert.equal(getAvatarInitial({ fullName: 'sarah Connor', email: 's@bnxmail.com' }), 'S');
  assert.equal(getAvatarInitial({ email: 'dilliprasath@gmail.com' }), 'D');
  assert.equal(getAvatarInitial({ username: 'zara' }), 'Z');
  assert.equal(getAvatarInitial({}), 'U');
});

test('resolveActiveHeaderAvatar prevents mixing profile pictures across accounts and supports refresh/switch', () => {
  const accounts = [
    {
      token: 'tok-a',
      userData: {
        userId: 1,
        email: 'alice@bnxmail.com',
        profilePictureUrl: '/api/users/profile-picture/alice',
      },
    },
    {
      token: 'tok-b',
      userData: {
        userId: 2,
        email: 'bob@bnxmail.com',
        profilePictureUrl: null,
      },
    },
  ];

  // Active Account A (before /users/me completes on refresh, falls back only to matching Account A)
  assert.equal(
    resolveActiveHeaderAvatar({
      profileData: null,
      accounts,
      accessToken: 'tok-a',
      activeIdentity: { userId: 1, email: 'alice@bnxmail.com' },
      apiBase: 'https://api.bnxmail.com/api',
    }),
    'https://api.bnxmail.com/api/users/profile-picture/alice'
  );

  // Switch to Account B without picture -> never leaks Account A picture
  assert.equal(
    resolveActiveHeaderAvatar({
      profileData: { userId: 2, email: 'bob@bnxmail.com', profilePictureUrl: null },
      accounts,
      accessToken: 'tok-b',
      activeIdentity: { userId: 2, email: 'bob@bnxmail.com' },
      apiBase: 'https://api.bnxmail.com/api',
    }),
    ''
  );

  // Before /users/me resolves for Account B, saved Account B null does not pick Account A
  assert.equal(
    resolveActiveHeaderAvatar({
      profileData: null,
      accounts,
      accessToken: 'tok-b',
      activeIdentity: { userId: 2, email: 'bob@bnxmail.com' },
      apiBase: 'https://api.bnxmail.com/api',
    }),
    ''
  );
});

test('syncPrimaryStatusInAccounts updates and clears profilePictureUrl without affecting other accounts', () => {
  const initialAccounts = [
    {
      token: 'tok-a',
      userData: {
        userId: 1,
        email: 'alice@bnxmail.com',
        profilePictureUrl: 'https://api.bnxmail.com/api/users/profile-picture/alice',
        isPrimary: true,
      },
    },
    {
      token: 'tok-b',
      userData: {
        userId: 2,
        email: 'bob@bnxmail.com',
        profilePictureUrl: '/api/users/profile-picture/bob',
        isPrimary: false,
      },
    },
  ];

  // Removing Alice's profile picture (API returns profilePictureUrl: null) clears stale cached URL
  const afterRemove = syncPrimaryStatusInAccounts(initialAccounts, {
    userId: 1,
    email: 'alice@bnxmail.com',
    isPrimary: true,
    profile: { userId: 1, email: 'alice@bnxmail.com', profilePictureUrl: null },
    apiBase: 'https://api.bnxmail.com/api',
  });
  assert.equal(afterRemove.changed, true);
  assert.equal(afterRemove.accounts[0].userData.profilePictureUrl, null);
  assert.equal(afterRemove.accounts[1].userData.profilePictureUrl, '/api/users/profile-picture/bob');

  // Partial metadata update without profilePictureUrl preserves existing picture
  const partialSync = syncPrimaryStatusInAccounts(initialAccounts, {
    userId: 1,
    email: 'alice@bnxmail.com',
    isPrimary: true,
    profile: { isPrimary: true },
    apiBase: 'https://api.bnxmail.com/api',
  });
  assert.equal(partialSync.accounts[0].userData.profilePictureUrl, 'https://api.bnxmail.com/api/users/profile-picture/alice');

  // Uploading a new picture resolves relative URL using apiBase
  const afterUpload = syncPrimaryStatusInAccounts(afterRemove.accounts, {
    userId: 1,
    email: 'alice@bnxmail.com',
    isPrimary: true,
    profile: { userId: 1, email: 'alice@bnxmail.com', profilePictureUrl: '/api/users/profile-picture/alice?v=new1' },
    apiBase: 'http://localhost:8080/api',
  });
  assert.equal(afterUpload.changed, true);
  assert.equal(afterUpload.accounts[0].userData.profilePictureUrl, 'http://localhost:8080/api/users/profile-picture/alice?v=new1');
});
