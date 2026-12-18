import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIKS_APP_ADD_ACCOUNT_STATE,
  CLIKS_APP_CLIENT_ID,
  advanceSelectionFlowState,
  createSelectionFlowState,
  getAccountSelectionRowState,
  isCliksAppAccountSelection,
  markSelectionFlowSignedIn,
  shouldShowAccountSignedInBadge,
} from './accountSelectionUi.js';

const neverExpired = () => false;
const alwaysExpired = () => true;

test('isCliksAppAccountSelection matches cliks-app and isolates cliks-business', () => {
  assert.equal(isCliksAppAccountSelection({ clientId: CLIKS_APP_CLIENT_ID }), true);
  assert.equal(
    isCliksAppAccountSelection({
      oauthClientConfig: { clientId: ' CLIKS-APP ' },
      clientId: 'other',
    }),
    true
  );
  assert.equal(
    isCliksAppAccountSelection({
      oauthParams: { clientId: 'cliks-app', prompt: 'login', state: CLIKS_APP_ADD_ACCOUNT_STATE },
      clientId: '',
    }),
    true
  );
  assert.equal(
    isCliksAppAccountSelection({
      oauthClientConfig: { clientId: 'cliks-business' },
      oauthParams: { clientId: 'cliks-business', prompt: 'login', state: 'cliks-business-add-account' },
      clientId: 'cliks-business',
      state: 'cliks-business-add-account',
    }),
    false
  );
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
        oauthParams: { clientId: 'cliks-app', state: 'cliks-app-add-account', prompt: 'login' },
        clientId: 'cliks-app',
        state: 'cliks-app-add-account',
        cliksAppSignedInKey: '',
        isTokenStrictlyExpired: neverExpired,
      }),
      false
    );
  }
});

test('Repeated Add Another Account flows (6 iterations) always reset SIGNED IN before selection and show it only after auth', () => {
  const accounts = [
    { key: 'id:101', token: 'tok-a' },
    { key: 'id:102', token: 'tok-b' },
    { key: 'id:103', token: 'tok-c' },
  ];
  const oauthParams = {
    clientId: 'cliks-app',
    state: 'cliks-app-add-account',
    prompt: 'login',
  };

  let flowState = createSelectionFlowState(1);

  for (let round = 0; round < 6; round += 1) {
    // Starting each new Add Another Account flow resets selection state
    flowState = advanceSelectionFlowState(flowState);
    assert.equal(flowState.signedInAccountKey, '');

    // Before user picks an account, every previously authenticated account stays unmarked
    for (const acc of accounts) {
      assert.equal(
        shouldShowAccountSignedInBadge({
          account: acc,
          accountKey: acc.key,
          confirmedSignedInKeys: accounts.map((item) => item.key),
          oauthClientConfig: { clientId: 'cliks-app' },
          oauthParams,
          clientId: 'cliks-app',
          state: 'cliks-app-add-account',
          selectionFlowState: flowState,
          isTokenStrictlyExpired: neverExpired,
        }),
        false
      );
    }

    // Authenticating one account marks only that account in the current flow
    const chosen = accounts[round % accounts.length];
    flowState = markSelectionFlowSignedIn(flowState, {
      flowId: flowState.flowId,
      accountKey: chosen.key,
    });

    for (const acc of accounts) {
      assert.equal(
        shouldShowAccountSignedInBadge({
          account: acc,
          accountKey: acc.key,
          confirmedSignedInKeys: accounts.map((item) => item.key),
          oauthClientConfig: { clientId: 'cliks-app' },
          oauthParams,
          clientId: 'cliks-app',
          state: 'cliks-app-add-account',
          selectionFlowState: flowState,
          isTokenStrictlyExpired: neverExpired,
        }),
        acc.key === chosen.key
      );
    }
  }
});

test('Stale async completion from a previous flow cannot restore SIGNED IN after a new Add Another Account flow begins', () => {
  const firstFlow = createSelectionFlowState(1);
  const secondFlow = advanceSelectionFlowState(firstFlow);

  const afterStaleCompletion = markSelectionFlowSignedIn(secondFlow, {
    flowId: firstFlow.flowId,
    accountKey: 'id:101',
  });
  assert.equal(afterStaleCompletion.signedInAccountKey, '');

  assert.equal(
    shouldShowAccountSignedInBadge({
      account: { key: 'id:101', token: 'tok-a' },
      accountKey: 'id:101',
      confirmedSignedInKeys: ['id:101'],
      clientId: 'cliks-app',
      selectionFlowState: afterStaleCompletion,
      isTokenStrictlyExpired: neverExpired,
    }),
    false
  );
});

test('Cliks App keeps SIGNED IN hidden when auth fails or token is expired', () => {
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
});

test('Non-cliks-app clients (such as cliks-business with prompt=login) preserve existing confirmedSignedInKeys behavior', () => {
  const acc1 = { key: 'id:201', token: 'tok-1' };
  const acc2 = { key: 'id:202', token: 'tok-2' };

  assert.equal(
    shouldShowAccountSignedInBadge({
      account: acc1,
      accountKey: acc1.key,
      confirmedSignedInKeys: ['id:201'],
      oauthClientConfig: { clientId: 'cliks-business' },
      oauthParams: { clientId: 'cliks-business', state: 'cliks-business-add-account', prompt: 'login' },
      clientId: 'cliks-business',
      state: 'cliks-business-add-account',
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
      oauthParams: { clientId: 'cliks-business', state: 'cliks-business-add-account', prompt: 'login' },
      clientId: 'cliks-business',
      state: 'cliks-business-add-account',
      cliksAppSignedInKey: '',
      isTokenStrictlyExpired: neverExpired,
    }),
    false
  );
});

test('getAccountSelectionRowState keeps rows clickable when idle, blocks duplicates while selecting, and recovers on reset', () => {
  // Initial load / Add Another Account open: both accounts are clickable even with no SIGNED IN labels
  const idleRowA = getAccountSelectionRowState({ rowKey: 'id:101', selectingAccountKey: '' });
  const idleRowB = getAccountSelectionRowState({ rowKey: 'id:102', selectingAccountKey: '' });
  assert.equal(idleRowA.clickable, true);
  assert.equal(idleRowA.opacity, 1);
  assert.equal(idleRowA.pointerEvents, 'auto');
  assert.equal(idleRowB.clickable, true);

  // While Account A is actively authenticating: duplicate clicks are prevented without permanently disabling rows
  const busyRowA = getAccountSelectionRowState({ rowKey: 'id:101', selectingAccountKey: 'id:101' });
  const busyRowB = getAccountSelectionRowState({ rowKey: 'id:102', selectingAccountKey: 'id:101' });
  assert.equal(busyRowA.isBusy, true);
  assert.equal(busyRowA.isSelected, true);
  assert.equal(busyRowA.clickable, false);
  assert.equal(busyRowA.pointerEvents, 'none');
  assert.equal(busyRowB.isBusy, true);
  assert.equal(busyRowB.isSelected, false);
  assert.equal(busyRowB.clickable, false);
  assert.equal(busyRowB.pointerEvents, 'none');

  // After failure/timeout/cancel clears selectingAccountKey, all rows immediately return to clickable
  const recoveredA = getAccountSelectionRowState({ rowKey: 'id:101', selectingAccountKey: '' });
  assert.equal(recoveredA.clickable, true);
  assert.equal(recoveredA.opacity, 1);
  assert.equal(recoveredA.pointerEvents, 'auto');
});
