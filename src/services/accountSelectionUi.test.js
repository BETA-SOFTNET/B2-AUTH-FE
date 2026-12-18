import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIKS_APP_CLIENT_ID,
  isCliksAppAccountSelection,
  shouldShowAccountSignedInBadge,
} from './accountSelectionUi.js';

const neverExpired = () => false;
const alwaysExpired = () => true;

test('isCliksAppAccountSelection matches cliks-app regardless of whitespace or casing', () => {
  assert.equal(isCliksAppAccountSelection({ clientId: CLIKS_APP_CLIENT_ID }), true);
  assert.equal(
    isCliksAppAccountSelection({
      oauthClientConfig: { clientId: ' CLIKS-APP ' },
      clientId: 'other',
    }),
    true
  );
  assert.equal(isCliksAppAccountSelection({ clientId: 'cliks-business' }), false);
  assert.equal(isCliksAppAccountSelection({ clientId: '' }), false);
});

test('Cliks App hides SIGNED IN badge on initial load even when stored accounts are confirmedSignedInKeys', () => {
  const accounts = [
    { key: 'id:101', token: 'tok-1' },
    { key: 'id:102', token: 'tok-2' },
  ];
  const confirmedSignedInKeys = ['id:101', 'id:102'];

  for (const acc of accounts) {
    assert.equal(
      shouldShowAccountSignedInBadge({
        account: acc,
        accountKey: acc.key,
        confirmedSignedInKeys,
        clientId: 'cliks-app',
        cliksAppSignedInKey: '',
        isTokenStrictlyExpired: neverExpired,
      }),
      false
    );
  }
});

test('Cliks App shows SIGNED IN only for the selected and authenticated account, leaving others hidden', () => {
  const acc1 = { key: 'id:101', token: 'tok-1' };
  const acc2 = { key: 'id:102', token: 'tok-2' };
  const confirmedSignedInKeys = ['id:101', 'id:102'];

  assert.equal(
    shouldShowAccountSignedInBadge({
      account: acc1,
      accountKey: acc1.key,
      confirmedSignedInKeys,
      oauthClientConfig: { clientId: 'cliks-app' },
      clientId: 'cliks-app',
      cliksAppSignedInKey: 'id:102',
      isTokenStrictlyExpired: neverExpired,
    }),
    false
  );

  assert.equal(
    shouldShowAccountSignedInBadge({
      account: acc2,
      accountKey: acc2.key,
      confirmedSignedInKeys,
      oauthClientConfig: { clientId: 'cliks-app' },
      clientId: 'cliks-app',
      cliksAppSignedInKey: 'id:102',
      isTokenStrictlyExpired: neverExpired,
    }),
    true
  );
});

test('Cliks App keeps SIGNED IN hidden when auth fails or token is expired or Add Another Account resets state', () => {
  const acc = { key: 'id:101', token: 'tok-1' };

  assert.equal(
    shouldShowAccountSignedInBadge({
      account: acc,
      accountKey: acc.key,
      confirmedSignedInKeys: ['id:101'],
      clientId: 'cliks-app',
      cliksAppSignedInKey: 'id:101',
      isTokenStrictlyExpired: alwaysExpired,
    }),
    false
  );

  // After starting a new Add Another Account flow or auth failure/cancellation, selection resets to ''
  assert.equal(
    shouldShowAccountSignedInBadge({
      account: acc,
      accountKey: acc.key,
      confirmedSignedInKeys: ['id:101'],
      clientId: 'cliks-app',
      cliksAppSignedInKey: '',
      isTokenStrictlyExpired: neverExpired,
    }),
    false
  );
});

test('Non-cliks-app clients (such as cliks-business) preserve existing confirmedSignedInKeys behavior', () => {
  const acc1 = { key: 'id:201', token: 'tok-1' };
  const acc2 = { key: 'id:202', token: 'tok-2' };

  assert.equal(
    shouldShowAccountSignedInBadge({
      account: acc1,
      accountKey: acc1.key,
      confirmedSignedInKeys: ['id:201'],
      oauthClientConfig: { clientId: 'cliks-business' },
      clientId: 'cliks-business',
      cliksAppSignedInKey: '',
      isTokenStrictlyExpired: neverExpired,
    }),
    true
  );

  assert.equal(
    shouldShowAccountSignedInBadge({
      account: acc2,
      accountKey: acc2.key,
      confirmedSignedInKeys: ['id:201'],
      oauthClientConfig: { clientId: 'cliks-business' },
      clientId: 'cliks-business',
      cliksAppSignedInKey: '',
      isTokenStrictlyExpired: neverExpired,
    }),
    false
  );
});
