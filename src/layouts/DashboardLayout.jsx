import { motion, AnimatePresence } from 'framer-motion';
import React, { useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { buildOAuthSearchString, isSameAccountEntry, parseJwtClaims } from '../services/authSession';
import {
  getAvatarInitial,
  resolveActiveHeaderAvatar,
  resolveProfileAvatarUrl,
} from '../services/primaryAccounts';
import {
  LayoutDashboard, Mail, ShieldCheck, LogOut,
  CheckCircle, Building, Briefcase, Plus, ChevronRight, ChevronDown, User,Check, X, RefreshCw
} from 'lucide-react';

import betaLogo from '../assets/beta2.png';
import b2authLogo from '../assets/B2Auth (1).png';


const DashboardLayout = () => {
  const {
    API_BASE,
    profileData, redirectUri, handleLogout, handleAddAccount, isAuthInitializing,
    topbarRightRef, showAccountSwitcher, setShowAccountSwitcher, accounts,
    handleSwitchAccount, handleProfileClick, sidebarCategory, setSidebarCategory,
    accessToken, fetchFullProfile, fetchAuthenticatorAccounts, fetchSessions, fetchExternalSessions,
    handleGoToMailSignup,
    AuthenticatorCode, PasswordRequirements, addAuthMode, authenticatorAccounts, businessSignupType, businessTypeData, calculateAge, clientId, customAlert, dashboardTab, error, expandedExternalSessionId, expandedSessionId, externalSessions, fetchEmails, fetchRecoveryInfo, fetchedGstins, fetchingGstins, fetchingSignupGstins, formData, gstData, handleAddAuthenticatorAccount, handleBusinessTypeSelect, handleChangePassword, handleCreateAccountClick, handleCreateMailbox, handleDeleteAuthenticatorAccount, handleDisable2FA, handleEnable2FA, handleFetchGstins, handleFileChange, handleFinalSignupSubmit, handleForgotInModal, handleForgotPasswordClick, handleForgotPasswordClickWithEmail, handleForgotPasswordIdentifierSubmit, handleInputChange, handleLogin, handleMailFormSubmit, handleMakePrimary, handleOnboardingSubmit, handleProcessQR, handleRegisterProfile, handleResetPassword, handleRevokeExternalSession, handleRevokeSession, handleSelectAccount, handleSend2faRecoveryOtp, handleSendMobileOtp, handleSendOtp, handleSendParentOtp, handleSignOutAll, handleUpdateRecovery, handleVerificationCallback, handleVerify2faRecoveryOtp, handleVerifyAndEnable2FA, handleVerifyGst, handleVerifyLogin2fa, handleVerifyMobileOtp, handleVerifyOtp, handleVerifyPan, handleVerifyParentOtp, isEditingRecovery, language, leaveLegalPage, loading, manualAuthData, mobileOtpStep, normalizeIdentifier, oauthParams, onboardingData, onboardingStep, panData, parentOtpSent, parseUserAgent, passwordForm, primaryBusinessData, primaryBusinessStep, recoveryInfo, recoveryOptions, registrationMode, resetSignupForm, saveAccount, selectedRecoveryMethod, sessions, setAccessToken, setAccounts, setAddAuthMode, setAuthenticatorAccounts, setBusinessSignupType, setBusinessTypeData, setClientId, setCustomAlert, setDashboardTab, setError, setExpandedExternalSessionId, setExpandedSessionId, setExternalSessions, setFetchedGstins, setFetchingGstins, setFetchingSignupGstins, setFormData, setGstData, setIsEditingRecovery, setLanguage, setLoading, setManualAuthData, setMobileOtpStep, setOnboardingData, setOnboardingStep, setPanData, setParentOtpSent, setPasswordForm, setPrimaryBusinessData, setPrimaryBusinessStep, setProfileData, setRecoveryInfo, setRecoveryOptions, setRedirectUri, setRegistrationMode, setSelectedRecoveryMethod, setSessions, setSettingsData, setSetup2FACode, setSetup2FAData, setShow2faRecovery, setShowAddAuthModal, setShowBusinessTypeModal, setShowChangePasswordModal, setShowGstModal, setShowPanModal, setShowSetup2FAModal, setSignupFetchedGstins, setSignupType, setState, setSuccessMessage, setTempToken, setUseSavedAccount, setUserEmails, setUsernameSuggestions, setVerificationStatus, setVerifyPanResult, setView, setVkycUrl, settingsData, setup2FACode, setup2FAData, show2faRecovery, showAddAuthModal, showAlert, showBusinessTypeModal, showChangePasswordModal, showGstModal, showLegalPage, showPanModal, showSetup2FAModal, signupFetchedGstins, signupType, state, successMessage, tempToken, useSavedAccount, userEmails, usernameSuggestions, validatePassword, verificationStatus, verifyPanResult, view, vkycUrl, authLogo, cliksBusinessLogo, cliksLogo, bitToolLogo,} = useAppContext();

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (isAuthInitializing) return;
    if (!accessToken) {
      navigate(`/login${buildOAuthSearchString(oauthParams)}`, { replace: true });
    }
  }, [accessToken, isAuthInitializing, navigate, oauthParams]);

  const currentTab = location.pathname.split('/')[1] || 'dashboard';
  const isDashboard = currentTab === 'dashboard';

  // Enable animation after initial mount so reloading on /security or /settings doesn't produce an unwanted flash
  const [hasMounted, setHasMounted] = React.useState(false);
  const [failedAvatars, setFailedAvatars] = React.useState({});
  useEffect(() => {
    const timer = setTimeout(() => {
      setHasMounted(true);
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  const markAvatarFailed = (cacheKey) => {
    if (!cacheKey) return;
    setFailedAvatars((prev) => (prev[cacheKey] ? prev : { ...prev, [cacheKey]: true }));
  };

  const renderAvatarContent = (avatarUrl, cacheKey, initial) => {
    const canShowImage = Boolean(avatarUrl && !failedAvatars[cacheKey]);
    if (!canShowImage) {
      return initial;
    }
    return (
      <img
        src={avatarUrl}
        alt=""
        className="avatar-img-cover"
        onError={() => markAvatarFailed(cacheKey)}
      />
    );
  };

  if (isAuthInitializing && !accessToken) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        <RefreshCw className="spin" size={24} color="#64748b" />
      </div>
    );
  }

  const activeClaims = accessToken ? parseJwtClaims(accessToken) : null;
  const activeIdentity = profileData || (activeClaims ? { userId: activeClaims.userId, email: activeClaims.sub } : null);
  const displayFirstName = profileData?.firstName ?? formData.firstName;
  const displayLastName = profileData?.lastName ?? formData.lastName;
  const displayEmail = profileData?.email || formData.identifier;
  const activeAccountCacheId =
    activeIdentity?.userId ?? activeIdentity?.id ?? displayEmail ?? accessToken ?? 'active';
  const activeAvatarUrl = resolveActiveHeaderAvatar({
    profileData,
    accounts,
    accessToken,
    activeIdentity,
    apiBase: API_BASE,
  });
  const activeAvatarCacheKey = `${activeAccountCacheId}::${activeAvatarUrl}`;
  const activeAvatarInitial = getAvatarInitial({
    firstName: displayFirstName,
    fullName: profileData?.fullName,
    name: profileData?.name,
    email: displayEmail,
    username: profileData?.username,
  });

  return (
      <div className={`dashboard-container ${!isDashboard ? 'no-sidebar' : ''} ${hasMounted ? 'sidebar-animated' : 'no-transition'}`}>
        {/* Top Navigation / Account Switcher */}
        <header className="dashboard-topbar">
          <div className="topbar-left">
            <div className="navbar-brand">
              <img src={b2authLogo} alt="B2Auth" className="navbar-logo-img" />
              <span className="brand-text">B2Auth</span>
            </div>
          </div>

          <div className="topbar-center">
            <div className="navbar-pill-container">
              <button
                className={`navbar-pill-item ${currentTab === 'dashboard' ? 'active' : ''}`}
                onClick={() => navigate('/dashboard')}
              >
                Dashboard
              </button>
              <button
                className={`navbar-pill-item ${currentTab === 'security' ? 'active' : ''}`}
                onClick={() => {
                  navigate('/security');
                  fetchFullProfile(accessToken);
                  fetchAuthenticatorAccounts(accessToken);
                  fetchSessions(accessToken);
                  fetchExternalSessions(accessToken);
                }}
              >
                Security
              </button>
              <button
                className={`navbar-pill-item ${currentTab === 'settings' ? 'active' : ''}`}
                onClick={() => navigate('/settings')}
              >
                Settings
              </button>
            </div>
          </div>

          <div className="topbar-right" ref={topbarRightRef}>
            <div className="account-switcher-container">
              <button
                className="profile-trigger-btn"
                onClick={() => setShowAccountSwitcher(!showAccountSwitcher)}
              >
                <div className="avatar-circle-elite">
                  {renderAvatarContent(activeAvatarUrl, activeAvatarCacheKey, activeAvatarInitial)}
                </div>
                <span className="profile-display-name">
                  {displayFirstName ? `${displayFirstName} ${displayLastName || ''}`.trim() : (displayEmail || 'User')}
                </span>
                <ChevronDown 
                  size={16} 
                  style={{ 
                    color: '#5f6368', 
                    transition: 'transform 0.2s ease',
                    transform: showAccountSwitcher ? 'rotate(180deg)' : 'rotate(0deg)'
                  }} 
                />
              </button>

              {showAccountSwitcher && (
                <>
                  <div className="switcher-overlay-fixed" onClick={() => setShowAccountSwitcher(false)} />
                  <div className="switcher-panel animate-scale-in">
                    <div className="current-account-banner">
                      <div className="banner-avatar">
                        {renderAvatarContent(activeAvatarUrl, activeAvatarCacheKey, activeAvatarInitial)}
                      </div>
                      <div className="banner-info">
                        <div className="banner-name">{displayFirstName} {displayLastName}</div>
                        <div className="banner-email">{displayEmail}</div>
                        <div className="banner-tags" style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '6px' }}>
                          <span style={{ fontSize: '10px', background: 'var(--primary-soft)', color: 'var(--primary)', padding: '3px 10px', borderRadius: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            {profileData?.accountType === 'PUBLIC' ? 'PERSONAL' : (profileData?.accountType || 'PERSONAL')}
                          </span>
                          {profileData?.accountType === 'BUSINESS' && profileData?.isPrimary && (
                            <span style={{ fontSize: '10px', background: '#f0fdf4', color: '#15803d', padding: '3px 10px', borderRadius: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', border: '1px solid #bbf7d0', display: 'flex', alignItems: 'center' }}>
                              <Check size={12} style={{ marginRight: '4px' }} />
                              Primary
                            </span>
                          )}
                        </div>
                      </div>
                      <button className="manage-link" onClick={handleProfileClick}>Manage your Account</button>
                    </div>

                    <div className="other-accounts-section">
                      {accounts.filter(a => !(a.token === accessToken || (activeIdentity && isSameAccountEntry(a, activeIdentity)))).map(account => {
                        const rowAccountId = account.userData?.userId ?? account.userData?.email ?? 'account';
                        const rowAvatarUrl = resolveProfileAvatarUrl(account.userData?.profilePictureUrl, API_BASE);
                        const rowAvatarCacheKey = `${rowAccountId}::${rowAvatarUrl}`;
                        const rowInitial = getAvatarInitial({
                          firstName: account.userData?.firstName,
                          fullName: account.userData?.fullName,
                          name: account.userData?.name,
                          email: account.userData?.email,
                          username: account.userData?.username,
                        });
                        return (
                        <div
                          key={account.userData?.userId || account.userData?.email}
                          className="account-row"
                          onClick={() => handleSwitchAccount(account)}
                        >
                          <div className="row-avatar">
                            {renderAvatarContent(rowAvatarUrl, rowAvatarCacheKey, rowInitial)}
                          </div>
                          <div className="row-info">
                            <div className="row-name">{account.userData?.firstName} {account.userData?.lastName}</div>
                            <div className="row-email">{account.userData?.email}</div>
                            <div className="row-tags" style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                              <span style={{ fontSize: '9px', background: 'var(--primary-soft)', color: 'var(--primary)', padding: '2px 8px', borderRadius: '10px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                {account.userData?.accountType === 'PUBLIC' ? 'PERSONAL' : (account.userData?.accountType || 'PERSONAL')}
                              </span>
                              {account.userData?.accountType === 'BUSINESS' && account.userData?.isPrimary && (
                                <span style={{ fontSize: '9px', background: '#f0fdf4', color: '#15803d', padding: '2px 8px', borderRadius: '10px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', border: '1px solid #bbf7d0', display: 'flex', alignItems: 'center' }}>
                                  <Check size={10} style={{ marginRight: '3px' }} />
                                  Primary
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        );
                      })}
                    </div>

                    <div className="switcher-actions-list">
                      <button className="action-item-btn" onClick={handleAddAccount}>
                        <Plus size={18} />
                        <span>Add another account</span>
                      </button>
                      <button className="action-item-btn" onClick={handleSignOutAll}>
                        <LogOut size={18} />
                        <span>Sign out of all accounts</span>
                      </button>
                    </div>

                    <footer className="switcher-legal">
                      <button onClick={() => showLegalPage('privacy')}>Privacy Policy</button>
                      <span className="dot">•</span>
                      <button onClick={() => showLegalPage('terms')}>Terms of Service</button>
                    </footer>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <aside
          className={`dashboard-sidebar ${!isDashboard ? 'sidebar-hidden' : ''}`}
          aria-hidden={!isDashboard}
          tabIndex={!isDashboard ? -1 : undefined}
        >
          <nav className="sidebar-nav">
            <div className="sidebar-group-label">
              YOUR ACCOUNTS
            </div>
            {['ALL', 'PRIMARY', 'BUSINESS', 'PERSONAL', 'CHILD'].map((category) => {
              const isActive = sidebarCategory === category;
              const typeTitle = category.charAt(0).toUpperCase() + category.slice(1).toLowerCase();
                  
              const getIcon = () => {
                if (category === 'BUSINESS') return <Building size={16} />;
                if (category === 'PERSONAL') return <User size={16} />;
                if (category === 'CHILD') return <User size={16} />;
                if (category === 'PRIMARY') return <CheckCircle size={16} />;
                return <Mail size={16} />;
              };

              return (
                <button
                  key={category}
                  className={`sidebar-item ${isActive ? 'active' : ''}`}
                  onClick={() => setSidebarCategory(category)}
                  tabIndex={!isDashboard ? -1 : undefined}
                >
                  <div className={`icon-box ${isActive ? 'active-icon' : ''}`}>
                    {getIcon()}
                  </div>
                  {category === 'ALL' ? (
                    <span className="label all-accounts-label">All Accounts</span>
                  ) : (
                    <div className="label account-split-label">
                      <span>{typeTitle}</span>
                      <span>Account</span>
                    </div>
                  )}
                </button>
              );
            })}

            <button
              className="sidebar-item add-account-sidebar-btn"
              onClick={handleAddAccount}
              tabIndex={!isDashboard ? -1 : undefined}
            >
              <div className="icon-box-plain"><Plus size={16} /></div>
              <span className="label">Add account</span>
            </button>
          </nav>

          <div className="sidebar-spacer"></div>

          <footer className="sidebar-footer">
            <button
              className="sidebar-item logout-sidebar-btn"
              onClick={handleLogout}
              tabIndex={!isDashboard ? -1 : undefined}
            >
              <div className="icon-box-plain">
                <LogOut size={16} />
              </div>
              <span className="label">Sign Out</span>
            </button>
          </footer>
        </aside>

        <main className={`dashboard-content ${!isDashboard ? 'no-sidebar' : ''}`}>
          <AnimatePresence mode="wait">
            <Outlet />
          </AnimatePresence>
        </main>

        {/* Business Type Modal */}
        {showBusinessTypeModal && (
          <div className="auth-modal-overlay">
            <div className="auth-modal-content animate-scale-in" style={{ maxWidth: "450px", padding: '32px' }}>
              <div className="auth-modal-header" style={{ flexDirection: 'column', alignItems: 'center', marginBottom: '24px' }}>
                <img src={betaLogo} alt="b2auth beta" className="auth-logo" style={{ height: '40px', marginBottom: '16px' }} />
                <h3 style={{ fontSize: '20px', fontWeight: 'bold' }}>Select Business Type</h3>
                <button className="auth-close-btn" onClick={() => { setShowBusinessTypeModal(false); setError(''); }} style={{ position: 'absolute', top: '16px', right: '16px' }}>
                  <X size={20} />
                </button>
              </div>
              <div className="auth-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '8px' }}>
                  Choose your business structure to proceed with primary account verification.
                </p>
                
                <div className="selection-card-premium" onClick={() => handleBusinessTypeSelect('Sole Proprietorship')} style={{ cursor: 'pointer' }}>
                  <div className="selection-icon-circle">
                    <User size={24} />
                  </div>
                  <div className="selection-content">
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--text-primary)' }}>Sole Proprietorship</h3>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>For individual business owners & freelancers (Requires GSTIN)</p>
                  </div>
                  <ChevronRight className="arrow-icon" size={20} color="var(--text-tertiary)" />
                </div>

                <div className="selection-card-premium" onClick={() => handleBusinessTypeSelect('Organization')} style={{ cursor: 'pointer' }}>
                  <div className="selection-icon-circle business">
                    <Building size={24} />
                  </div>
                  <div className="selection-content">
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--text-primary)' }}>Organization</h3>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>For registered companies, LLPs, etc. (Requires PAN)</p>
                  </div>
                  <ChevronRight className="arrow-icon" size={20} color="var(--text-tertiary)" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* GST Verification Modal */}
        {showGstModal && (
          <div className="auth-modal-overlay">
            <div className="auth-modal-content animate-scale-in" style={{ maxWidth: "420px", padding: '32px' }}>
              <div className="auth-modal-header" style={{ flexDirection: 'column', alignItems: 'center', marginBottom: '24px' }}>
                <img src={betaLogo} alt="b2auth beta" className="auth-logo" style={{ height: '40px', marginBottom: '16px' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
                  <ShieldCheck size={24} />
                  <h3 style={{ fontSize: '20px', fontWeight: 'bold', margin: 0 }}>Verify GSTIN</h3>
                </div>
                <button className="auth-close-btn" onClick={() => { setShowGstModal(false); setError(''); }} style={{ position: 'absolute', top: '16px', right: '16px' }}>
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleVerifyGst} className="auth-modal-body" noValidate>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px', textAlign: 'center' }}>
                  Please verify your active GSTIN to secure and upgrade this email as your primary business account.
                </p>
                <div className="auth-input-group" style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--text-secondary)' }}>Enter GSTIN</label>
                  <input
                    type="text"
                    placeholder="e.g. 22AAAAA0000A1Z5"
                    value={gstData.gstin}
                    onChange={e => {
                      setGstData({ ...gstData, gstin: e.target.value.toUpperCase() });
                      if (error) setError('');
                    }}
                    disabled={loading}
                    required
                    style={{ width: '100%', boxSizing: 'border-box', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '14px', textTransform: 'uppercase' }}
                  />
                </div>
                {error && (
                  <div
                    className="error-message gst-modal-error"
                    role="alert"
                    style={{ color: 'red', marginBottom: '16px', backgroundColor: '#fee2e2', padding: '10px', borderRadius: '4px', fontSize: '13px' }}
                  >
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  className="action-btn primary-solid"
                  disabled={loading}
                  style={{ width: '100%', padding: '12px', fontSize: '15px', fontWeight: '600' }}
                >
                  {loading ? <RefreshCw className="spin" size={18} /> : "Verify GSTIN"}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* PAN Verification Modal */}
        {/* PAN Verification Modal */}
        {showPanModal && (
          <div className="auth-modal-overlay">
            <div className="auth-modal-content animate-scale-in" style={{ maxWidth: "450px", padding: '32px' }}>
              <div className="auth-modal-header" style={{ flexDirection: 'column', alignItems: 'center', marginBottom: '24px' }}>
                <img src={betaLogo} alt="b2auth beta" className="auth-logo" style={{ height: '40px', marginBottom: '16px' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
                  <ShieldCheck size={24} />
                  <h3 style={{ fontSize: '20px', fontWeight: 'bold', margin: 0 }}>Verify Organization PAN</h3>
                </div>
                <button className="auth-close-btn" onClick={() => { setShowPanModal(false); setError(''); }} style={{ position: 'absolute', top: '16px', right: '16px' }}>
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleVerifyPan} className="auth-modal-body">
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px', textAlign: 'center' }}>
                  Please verify your organization's PAN to link this email as your primary business account.
                </p>
                
                <div className="auth-input-group" style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--text-secondary)' }}>Organization PAN Number</label>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <input
                      type="text"
                      placeholder="Enter 10-digit PAN"
                      value={panData.panNumber}
                      onChange={e => setPanData({ ...panData, panNumber: e.target.value.toUpperCase() })}
                      maxLength={10}
                      required
                      style={{ flex: 1, padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '14px', textTransform: 'uppercase' }}
                    />
                    {profileData?.accountType === 'BUSINESS' && (
                      <button
                        type="button"
                        className="action-btn outline"
                        onClick={handleFetchGstins}
                        disabled={fetchingGstins || panData.panNumber.length !== 10}
                        style={{ whiteSpace: 'nowrap', padding: '0 16px' }}
                      >
                        {fetchingGstins ? <RefreshCw className="spin" size={16} /> : "Fetch GSTINs"}
                      </button>
                    )}
                  </div>
                </div>
                
                {profileData?.accountType === 'BUSINESS' && fetchedGstins.length > 0 && (
                  <div className="auth-input-group animate-scale-in" style={{ marginBottom: '20px' }}>
                    <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--text-secondary)' }}>Select Associated GSTIN</label>
                    <div style={{ position: 'relative' }}>
                      <select
                        style={{ width: '100%', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '14px', appearance: 'none', backgroundColor: '#f8fafc', cursor: 'pointer' }}
                        value={panData.gstin}
                        onChange={e => setPanData({ ...panData, gstin: e.target.value })}
                        required
                      >
                        <option value="">-- Select a GSTIN --</option>
                        {fetchedGstins.map(g => (
                          <option key={g.gstin} value={g.gstin}>
                            {g.gstin} - {g.stateJurisdiction || g.state || 'ACTIVE'}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={16} color="var(--text-tertiary)" style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                    </div>
                  </div>
                )}

                {profileData?.accountType !== 'BUSINESS' && (
                  <div className="auth-input-group" style={{ marginBottom: '20px' }}>
                    <label style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px', display: 'block', color: 'var(--text-secondary)' }}>Name on PAN</label>
                    <input
                      type="text"
                      placeholder="Enter exact name as per PAN"
                      value={panData.panName || ''}
                      onChange={e => setPanData({ ...panData, panName: e.target.value })}
                      required
                      style={{ width: '100%', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '14px' }}
                    />
                  </div>
                )}
                
                {error && <div className="error-message" style={{ color: 'red', marginBottom: '16px', backgroundColor: '#fee2e2', padding: '10px', borderRadius: '4px', fontSize: '13px' }}>{error}</div>}
                
                <button
                  type="submit"
                  className="action-btn primary-solid"
                  disabled={loading || !panData.panNumber || (profileData?.accountType === 'BUSINESS' ? !panData.gstin : !panData.panName)}
                  style={{ width: '100%', padding: '12px', fontSize: '15px', fontWeight: '600', marginTop: '8px' }}
                >
                  {loading ? <RefreshCw className="spin" size={18} /> : "Complete Verification"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
  );
};

export default DashboardLayout;
