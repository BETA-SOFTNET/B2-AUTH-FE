import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppContext } from '../../context/AppContext';
import { getAccountKey, isSameAccountEntry, isTokenStrictlyExpired, writeStoredAccounts } from '../../services/authSession';
import { getAccountSelectionRowState, shouldShowAccountSignedInBadge } from '../../services/accountSelectionUi';
import authLogo from '../../assets/auth2.png';
import betaLogo from '../../assets/beta2.png';
import cliksBusinessLogo from '../../assets/cliks-business.png';
import cliksLogo from '../../assets/cliks.png';
import bitToolLogo from '../../assets/BIT-TOOL-2.png';
import {
  LayoutDashboard, Mail, ShieldCheck, Settings, Activity, LogOut,
  Smartphone, Monitor, Tablet, CheckCircle, AlertCircle, XCircle, Search, Building,
  Minus, FileText, Download, Briefcase, FileSignature, UploadCloud, UserPlus, Info,
  Trash2, Edit3, Save, Plus, ChevronRight, ChevronDown, User, Phone,
  Globe, Clock, MapPin,
  LockIcon,
  LockOpenIcon,
  Check,
  Circle,
  X,
  RefreshCw,
  ChevronLeft
} from 'lucide-react';

const AccountSelection = () => {

  const {
    view, setView, customAlert, setCustomAlert, accounts, setAccounts, confirmedSignedInKeys, cliksAppSignedInKey, selectingAccountKey,
    handleLogin, handleLogout, loading, handleAddAccount, handleRemoveAccount,
    formData, setFormData, handleInputChange, passwordForm, setPasswordForm,
    handleSelectAccount, useSavedAccount, setUseSavedAccount, handleSwitchAccount,
    handleUseAnotherAccount, handleSwitchAccountSelection, handleBackToDashboard,
    showAccountSwitcher, setShowAccountSwitcher, handleCreateAccountClick,
    handleGoToMailSignup, handleForgotInModal, handleVerifyLogin2fa,
    manualAuthData, setManualAuthData, handleVerifyOtp, timeLeft,
    handleSendOtp, handleForgotPasswordIdentifierSubmit,
    handleForgotPasswordClickWithEmail, handleVerifyPan, verifyPanResult,
    panData, setPanData, handleMakePrimary, selectedRecoveryMethod,
    setSelectedRecoveryMethod, recoveryOptions, handleSend2faRecoveryOtp,
    handleVerify2faRecoveryOtp, show2faRecovery, setShow2faRecovery,
    signupType, setSignupType, handleFileChange, handleProcessQR,
    registrationMode, setRegistrationMode, resetSignupForm,
    handleRegisterProfile, handleVerifyParentOtp, handleSendParentOtp,
    parentOtpSent, setParentOtpSent, handleSendMobileOtp, handleVerifyMobileOtp,
    mobileOtpStep, setMobileOtpStep, handleVerifyGst, gstData, setGstData,
    handleFetchGstins, fetchingGstins, fetchedGstins, handleSelectGstin,
    signupFetchedGstins, setSignupFetchedGstins, fetchingSignupGstins, setFetchingSignupGstins,
    primaryBusinessData, setPrimaryBusinessData, primaryBusinessStep, setPrimaryBusinessStep,
    handleOnboardingSubmit, handleFinalSignupSubmit, handleCreateMailbox,
    userEmails, usernameSuggestions, setUsernameSuggestions, 
    handleResetPassword, handleUpdateRecovery, language, setLanguage,
    PasswordRequirements, validatePassword, AuthenticatorCode,
    setup2FAData, setSetup2FACode, handleVerifyAndEnable2FA,
    cliksBusinessLogo, cliksLogo, authLogo, bitToolLogo,
    clientId, accessToken, oauthClientConfig, oauthParams,
    // Note: add more here if needed,
    addAuthMode, authenticatorAccounts, businessSignupType, businessTypeData, calculateAge, dashboardTab, error, expandedExternalSessionId, expandedSessionId, externalSessions, fetchAuthenticatorAccounts, fetchEmails, fetchExternalSessions, fetchFullProfile, fetchRecoveryInfo, fetchSessions, handleAddAuthenticatorAccount, handleBusinessTypeSelect, handleChangePassword, handleDeleteAuthenticatorAccount, handleDisable2FA, handleEnable2FA, handleForgotPasswordClick, handleMailFormSubmit, handleProfileClick, handleRevokeExternalSession, handleRevokeSession, handleSignOutAll, handleVerificationCallback, isEditingRecovery, leaveLegalPage, normalizeIdentifier, onboardingData, onboardingStep, parseUserAgent, profileData, recoveryInfo, redirectUri, saveAccount, sessions, setAccessToken, setAddAuthMode, setAuthenticatorAccounts, setBusinessSignupType, setBusinessTypeData, setClientId, setDashboardTab, setError, setExpandedExternalSessionId, setExpandedSessionId, setExternalSessions, setFetchedGstins, setFetchingGstins, setIsEditingRecovery, setLoading, setOnboardingData, setOnboardingStep, setProfileData, setRecoveryInfo, setRecoveryOptions, setRedirectUri, setSessions, setSettingsData, setSetup2FAData, setShowAddAuthModal, setShowBusinessTypeModal, setShowChangePasswordModal, setShowGstModal, setShowPanModal, setShowSetup2FAModal, setSidebarCategory, setState, setSuccessMessage, setTempToken, setUserEmails, setVerificationStatus, setVerifyPanResult, setVkycUrl, settingsData, setup2FACode, showAddAuthModal, showAlert, showBusinessTypeModal, showChangePasswordModal, showGstModal, showLegalPage, showPanModal, showSetup2FAModal, sidebarCategory, state, successMessage, tempToken, verificationStatus, vkycUrl,} = useAppContext();


  return (
    <>
      <div className="account-switcher-container">
              <header className="switcher-header" style={{ textAlign: 'center', marginBottom: '24px' }}>
                <img src={betaLogo} alt="b2auth" className="auth-logo" style={{ height: '48px', marginBottom: '16px' }} />
                <h2 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '8px' }}>Choose an account</h2>
                <p style={{ fontSize: '14px', color: '#64748b' }}>to continue to {(oauthClientConfig?.clientId || clientId) ? (oauthClientConfig?.clientId || clientId).replace(/-/g, ' ') : 'B2Auth'}</p>
                {error && (
                  <div className="b2auth-inline-error" role="alert" style={{ textAlign: 'center' }}>
                    {error}
                  </div>
                )}
              </header>

              <div className="account-list-premium">
                {accounts.map((acc, index) => {
                  const accKey = getAccountKey(acc);
                  const rowKey = accKey || acc.userData?.email || String(index);
                  const rowState = getAccountSelectionRowState({
                    rowKey,
                    selectingAccountKey,
                  });
                  const isSignedIn = shouldShowAccountSignedInBadge({
                    account: acc,
                    accountKey: accKey,
                    confirmedSignedInKeys,
                    oauthClientConfig,
                    oauthParams,
                    clientId,
                    state,
                    cliksAppSignedInKey,
                    isTokenStrictlyExpired,
                  });
                  return (
                  <div
                    key={acc.userData?.userId || acc.userData?.email || index}
                    className="account-item-card"
                    style={{ opacity: rowState.opacity, pointerEvents: rowState.pointerEvents }}
                  >
                    <div className="account-clickable" onClick={() => rowState.clickable && handleSelectAccount(acc)}>
                      <div className="account-avatar">
                        {acc.userData.firstName?.[0] || acc.userData.name?.[0] || acc.userData.email?.[0]?.toUpperCase() || 'U'}
                      </div>
                      <div className="account-info">
                        <div className="account-name">
                          {[acc.userData.firstName, acc.userData.lastName].filter(Boolean).join(' ').trim() || acc.userData.fullName || acc.userData.name || acc.userData.email}
                        </div>
                        <div className="account-email">{acc.userData.email}</div>
                        {isSignedIn && <span className="signed-in-tag">Signed in</span>}
                      </div>
                    </div>
                    <button type="button" className="remove-account-btn" title="Remove account" disabled={rowState.isBusy} onClick={(e) => {
                      e.stopPropagation();
                      if (handleRemoveAccount) {
                        handleRemoveAccount(acc);
                      } else {
                        const updated = accounts.filter(a => !isSameAccountEntry(a, acc));
                        const persisted = writeStoredAccounts(localStorage, updated);
                        setAccounts(persisted);
                        if (accessToken && accessToken === acc.token) {
                          localStorage.removeItem('bnx_accessToken');
                          localStorage.removeItem('bnx_refreshToken');
                          localStorage.removeItem('bnx_userData');
                          setAccessToken('');
                        }
                      }
                    }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  );
                })}

                <button
                  type="button"
                  className="add-account-action"
                  disabled={Boolean(selectingAccountKey)}
                  onClick={handleUseAnotherAccount}
                >
                  <div className="add-icon-circle"><Plus size={18} /></div>
                  <span>Use another account</span>
                </button>
              </div>

              {(!clientId) && (
                <button className="back-to-dash-btn" onClick={() => (handleBackToDashboard ? handleBackToDashboard() : setView('dashboard'))}>
                  Back to Dashboard
                </button>
              )}
            </div>
    </>
  );
};

export default AccountSelection;
