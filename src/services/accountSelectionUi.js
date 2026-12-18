export const CLIKS_APP_CLIENT_ID = 'cliks-app';
export const CLIKS_APP_ADD_ACCOUNT_STATE = 'cliks-app-add-account';

export function createSelectionFlowState(flowId = 1) {
  return {
    flowId,
    signedInAccountKey: '',
  };
}

export function advanceSelectionFlowState(prev) {
  const nextFlowId = (Number.isFinite(prev?.flowId) ? prev.flowId : 0) + 1;
  return createSelectionFlowState(nextFlowId);
}

export function markSelectionFlowSignedIn(prev, { flowId, accountKey } = {}) {
  const currentFlowId = Number.isFinite(prev?.flowId) ? prev.flowId : 1;
  const cleanKey = typeof accountKey === 'string' ? accountKey : '';
  if (!cleanKey || flowId !== currentFlowId) {
    return prev || createSelectionFlowState(currentFlowId);
  }
  return {
    flowId: currentFlowId,
    signedInAccountKey: cleanKey,
  };
}

/**
 * Return true when the active OAuth account selection flow is for the normal Cliks App.
 * Other OAuth clients (such as cliks-business) and standalone B2Auth keep existing behavior.
 */
export function isCliksAppAccountSelection({ oauthClientConfig, oauthParams, clientId, state } = {}) {
  const effectiveClientId = String(
    oauthClientConfig?.clientId || oauthParams?.clientId || clientId || ''
  )
    .trim()
    .toLowerCase();
  if (effectiveClientId === CLIKS_APP_CLIENT_ID) {
    return true;
  }
  const effectiveState = String(oauthParams?.state || state || '')
    .trim()
    .toLowerCase();
  return !effectiveClientId && effectiveState === CLIKS_APP_ADD_ACCOUNT_STATE;
}

/**
 * Determine whether an account card on the Choose an Account screen should display
 * the "SIGNED IN" badge.
 *
 * For Cliks App ("Add Another Account" / OAuth selection), stored sessions must NOT
 * pre-mark accounts as signed in on load or across repeated Add Another Account flows:
 * only the account selected and successfully authenticated during the active flow displays "SIGNED IN".
 */
export function shouldShowAccountSignedInBadge({
  account,
  accountKey,
  confirmedSignedInKeys,
  oauthClientConfig,
  oauthParams,
  clientId,
  state,
  cliksAppSignedInKey,
  selectionFlowState,
  isTokenStrictlyExpired,
} = {}) {
  if (!account || !account.token || !accountKey) {
    return false;
  }

  if (typeof isTokenStrictlyExpired === 'function' && isTokenStrictlyExpired(account.token)) {
    return false;
  }

  if (isCliksAppAccountSelection({ oauthClientConfig, oauthParams, clientId, state })) {
    const activeSignedInKey =
      typeof selectionFlowState?.signedInAccountKey === 'string'
        ? selectionFlowState.signedInAccountKey
        : cliksAppSignedInKey;
    return Boolean(activeSignedInKey) && activeSignedInKey === accountKey;
  }

  return Array.isArray(confirmedSignedInKeys) && confirmedSignedInKeys.includes(accountKey);
}

/**
 * Compute per-row clickability and busy styling separately from visual "SIGNED IN" badges
 * and global loading state so account rows are never disabled on page open or stuck faded.
 */
export function getAccountSelectionRowState({ rowKey, selectingAccountKey } = {}) {
  const activeKey = typeof selectingAccountKey === 'string' ? selectingAccountKey : '';
  const isBusy = Boolean(activeKey);
  const isSelected = Boolean(rowKey && activeKey && activeKey === rowKey);
  return {
    isBusy,
    isSelected,
    clickable: !isBusy,
    opacity: isSelected ? 0.7 : 1,
    pointerEvents: isBusy ? 'none' : 'auto',
  };
}
