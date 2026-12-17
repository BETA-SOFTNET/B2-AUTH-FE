const normalizeEmail = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

export function resolveProfileAvatarUrl(rawUrl, apiBase = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || /^(null|undefined|none|n\/a)$/i.test(trimmed)) return '';
  if (/^https?:\/\/\S+$/i.test(trimmed)) return trimmed;
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const cleanBase = typeof apiBase === 'string' ? apiBase.trim().replace(/\/+$/, '') : '';
    const origin = cleanBase.replace(/\/api$/i, '');
    return origin ? `${origin}${trimmed}` : trimmed;
  }
  return '';
}

export function getAvatarInitial({ firstName, fullName, name, email, username } = {}) {
  const candidates = [firstName, fullName, name, email, username];
  for (const value of candidates) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) {
        return trimmed[0].toUpperCase();
      }
    }
  }
  return 'U';
}

export function resolveActiveHeaderAvatar({
  profileData = null,
  accounts = [],
  accessToken = '',
  activeIdentity = null,
  apiBase = '',
} = {}) {
  const hasProfilePictureField = Boolean(
    profileData && Object.prototype.hasOwnProperty.call(profileData, 'profilePictureUrl')
  );
  let rawUrl = hasProfilePictureField ? profileData.profilePictureUrl : undefined;

  if (!hasProfilePictureField && Array.isArray(accounts)) {
    const matched = accounts.find((acc) => {
      if (!acc) return false;
      if (accessToken && acc.token === accessToken) return true;
      if (!activeIdentity) return false;
      const accId = acc.userData?.userId ?? acc.userData?.id ?? null;
      const activeId = activeIdentity.userId ?? activeIdentity.id ?? null;
      if (accId != null && activeId != null) {
        return Number(accId) === Number(activeId);
      }
      const accEmail = normalizeEmail(acc.userData?.email);
      const activeEmail = normalizeEmail(activeIdentity.email);
      return Boolean(accEmail && activeEmail && accEmail === activeEmail);
    });
    rawUrl = matched?.userData?.profilePictureUrl;
  }

  return resolveProfileAvatarUrl(rawUrl, apiBase);
}

export function resolvePrimaryStatusFromApi(userOrProfile = null, emailsList = []) {
  return userOrProfile?.isPrimary === true;
}

export function syncPrimaryStatusInAccounts(
  accounts = [],
  { userId = null, email = '', isPrimary = false, mailboxes = null, profile = null, apiBase = '' } = {}
) {
  if (!Array.isArray(accounts) || accounts.length === 0) {
    return { accounts: Array.isArray(accounts) ? accounts : [], changed: false, updatedActiveUserData: null };
  }

  const targetEmail = normalizeEmail(email || profile?.email);
  const targetUserId = userId ?? profile?.userId ?? profile?.id ?? null;
  const knownMailboxEmails = new Set(
    [
      targetEmail,
      ...(Array.isArray(mailboxes) ? mailboxes.map((m) => normalizeEmail(m?.email)) : []),
      ...(Array.isArray(profile?.mailboxes) ? profile.mailboxes.map((m) => normalizeEmail(m?.email)) : []),
    ].filter(Boolean)
  );

  let changed = false;
  let updatedActiveUserData = null;

  const nextAccounts = accounts.map((account) => {
    const userData = account?.userData || {};
    const accUserId = userData.userId ?? userData.id ?? null;
    const accEmail = normalizeEmail(userData.email);

    const idMatch = targetUserId != null && accUserId != null && Number(targetUserId) === Number(accUserId);
    const emailMatch =
      accEmail &&
      (accEmail === targetEmail || (targetUserId == null && knownMailboxEmails.has(accEmail)) || (accUserId == null && knownMailboxEmails.has(accEmail)));

    if (!idMatch && !emailMatch) {
      return account;
    }

    const nextIsPrimary = Boolean(isPrimary);
    const nextFirstName = profile?.firstName ?? userData.firstName;
    const nextLastName = profile?.lastName ?? userData.lastName;
    const nextAccountType = profile?.accountType ?? userData.accountType;
    const nextOnboarded = typeof profile?.onboarded === 'boolean' ? profile.onboarded : userData.onboarded;
    const hasProfilePictureField = Boolean(
      profile && Object.prototype.hasOwnProperty.call(profile, 'profilePictureUrl')
    );
    const rawPictureUrl = hasProfilePictureField ? profile.profilePictureUrl : userData.profilePictureUrl;
    const nextPictureUrl = rawPictureUrl
      ? (apiBase ? resolveProfileAvatarUrl(rawPictureUrl, apiBase) : rawPictureUrl)
      : (hasProfilePictureField ? null : userData.profilePictureUrl);
    const nextMailboxes = Array.isArray(mailboxes)
      ? mailboxes
      : Array.isArray(profile?.mailboxes)
        ? profile.mailboxes
        : userData.mailboxes;

    const didChange =
      userData.isPrimary !== nextIsPrimary ||
      nextFirstName !== userData.firstName ||
      nextLastName !== userData.lastName ||
      nextAccountType !== userData.accountType ||
      nextOnboarded !== userData.onboarded ||
      nextPictureUrl !== userData.profilePictureUrl ||
      (Array.isArray(nextMailboxes) && JSON.stringify(nextMailboxes) !== JSON.stringify(userData.mailboxes));

    if (!didChange) {
      return account;
    }

    changed = true;
    const nextUserData = {
      ...userData,
      ...(targetUserId != null && accUserId == null ? { userId: targetUserId } : {}),
      isPrimary: nextIsPrimary,
      firstName: nextFirstName,
      lastName: nextLastName,
      accountType: nextAccountType,
      ...(typeof nextOnboarded === 'boolean' ? { onboarded: nextOnboarded } : {}),
      ...(nextPictureUrl !== undefined ? { profilePictureUrl: nextPictureUrl } : {}),
      ...(nextMailboxes !== undefined ? { mailboxes: nextMailboxes } : {}),
    };
    updatedActiveUserData = nextUserData;
    return {
      ...account,
      userData: nextUserData,
    };
  });

  return {
    accounts: changed ? nextAccounts : accounts,
    changed,
    updatedActiveUserData,
  };
}

function doesAccountBelongToAuthenticatedUser(account, { authUserId, knownAuthEmails, accessToken }) {
  const userData = account?.userData;
  if (!userData) return false;

  const accUserId = userData.userId ?? userData.id ?? null;
  if (authUserId != null && accUserId != null) {
    return Number(authUserId) === Number(accUserId);
  }

  const accEmail = normalizeEmail(userData.email);
  if (accEmail && knownAuthEmails.has(accEmail)) {
    return true;
  }

  if (accessToken && account?.token && account.token === accessToken && accUserId == null && authUserId == null) {
    return true;
  }

  return false;
}

function buildDisplayName({ profileData, userData, emailName, email }) {
  const fromProfile = [profileData?.firstName, profileData?.lastName].filter(Boolean).join(' ').trim();
  if (fromProfile) return fromProfile;
  if (typeof profileData?.fullName === 'string' && profileData.fullName.trim()) return profileData.fullName.trim();
  if (typeof profileData?.displayName === 'string' && profileData.displayName.trim()) return profileData.displayName.trim();

  const fromAccount = [userData?.firstName, userData?.lastName].filter(Boolean).join(' ').trim();
  if (fromAccount) return fromAccount;

  if (typeof emailName === 'string' && emailName.trim()) return emailName.trim();
  if (typeof profileData?.username === 'string' && profileData.username.trim()) return profileData.username.trim();
  if (typeof userData?.username === 'string' && userData.username.trim()) return userData.username.trim();
  return email;
}

export function resolvePrimaryAccountsForUser({
  userEmails = [],
  profileData = null,
  accounts = [],
  accessToken = '',
  apiBase = '',
} = {}) {
  const emailsArray = Array.isArray(userEmails) ? userEmails : [];
  if (emailsArray.length === 0 && !profileData) {
    return [];
  }

  const authUserId = profileData?.userId ?? profileData?.id ?? null;
  const knownAuthEmails = new Set(
    [
      profileData?.email,
      ...emailsArray.map((item) => item?.email),
      ...(Array.isArray(profileData?.mailboxes) ? profileData.mailboxes.map((mb) => mb?.email) : []),
    ]
      .map(normalizeEmail)
      .filter(Boolean)
  );

  const authUserAccounts = (Array.isArray(accounts) ? accounts : []).filter((account) =>
    doesAccountBelongToAuthenticatedUser(account, { authUserId, knownAuthEmails, accessToken })
  );

  const activeSavedAccount =
    authUserAccounts.find((account) => accessToken && account?.token === accessToken) ||
    authUserAccounts.find((account) => normalizeEmail(account?.userData?.email) === normalizeEmail(profileData?.email)) ||
    null;

  const findAccountByEmail = (emailKey) =>
    authUserAccounts.find((account) => normalizeEmail(account?.userData?.email) === emailKey) || null;

  const primaryMap = new Map();

  const addPrimaryEntry = ({ id, email, emailName, active }) => {
    const key = normalizeEmail(email);
    if (!key || primaryMap.has(key)) return;

    const exactAccount = findAccountByEmail(key);
    const linkedUserData = exactAccount?.userData || activeSavedAccount?.userData || null;
    const displayEmail = typeof email === 'string' && email.trim() ? email.trim() : key;
    const name = buildDisplayName({
      profileData,
      userData: linkedUserData,
      emailName,
      email: displayEmail,
    });
    const hasProfilePicField = Boolean(
      profileData && Object.prototype.hasOwnProperty.call(profileData, 'profilePictureUrl')
    );
    const avatarUrl = resolveProfileAvatarUrl(
      hasProfilePicField ? profileData.profilePictureUrl : linkedUserData?.profilePictureUrl,
      apiBase
    );
    const isCurrent = Boolean(
      (exactAccount && accessToken && exactAccount.token === accessToken) ||
        (normalizeEmail(profileData?.email) === key && Boolean(accessToken)) ||
        (activeSavedAccount &&
          accessToken &&
          activeSavedAccount.token === accessToken &&
          knownAuthEmails.has(key) &&
          authUserAccounts.length === 1)
    );
    const switchTargetAccount = !isCurrent && exactAccount && exactAccount.token ? exactAccount : null;

    primaryMap.set(key, {
      key,
      id: id ?? key,
      name,
      email: displayEmail,
      avatarInitial: (name[0] || displayEmail[0] || 'U').toUpperCase(),
      avatarUrl,
      active: active !== undefined ? Boolean(active) : profileData?.active !== undefined ? Boolean(profileData.active) : true,
      isPrimary: true,
      isCurrent,
      switchTargetAccount,
    });
  };

  if (profileData?.isPrimary !== true) {
    return [];
  }

  // 1. Primary mail account(s) from /api/emails/list (same authoritative source as Admin section)
  for (const item of emailsArray) {
    if (item?.isPrimary === true && item?.email) {
      addPrimaryEntry({
        id: item.id,
        email: item.email,
        emailName: item.emailName,
        active: item.active,
      });
    }
  }

  // 2. Primary mailbox metadata from /api/users/me -> mailboxes
  if (Array.isArray(profileData?.mailboxes)) {
    for (const mb of profileData.mailboxes) {
      if (mb?.isPrimary === true && mb?.email) {
        addPrimaryEntry({
          id: mb.emailId,
          email: mb.email,
          emailName: '',
          active: profileData?.active,
        });
      }
    }
  }

  // 3. Profile-level fallback ONLY if /api/users/me explicitly reports isPrimary === true
  if (primaryMap.size === 0 && profileData?.isPrimary === true && profileData?.email) {
    addPrimaryEntry({
      id: profileData.userId ?? profileData.id,
      email: profileData.email,
      emailName: profileData.username,
      active: profileData.active,
    });
  }

  return Array.from(primaryMap.values());
}
