import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppContext } from '../../context/AppContext';
import {
  COUNTRY_PHONE_RULES,
  parseStoredRecoveryPhone,
  validateRecoveryEmail,
  validateRecoveryMobile,
  validateRecoveryForm,
} from '../../services/recoveryValidation';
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

const SettingsTab = () => {
  const {
    userEmails, loading, handleMakePrimary,
    profileData, sessions, handleSignOutAll, expandedSessionId,
    setExpandedSessionId, handleRevokeSession, externalSessions,
    expandedExternalSessionId, setExpandedExternalSessionId, handleRevokeExternalSession,
    showSetup2FAModal, setShowSetup2FAModal, setup2FAData, setSetup2FACode,
    setup2FACode, error, setError, handleVerifyAndEnable2FA,
    show2faRecovery, setShow2faRecovery, handleSend2faRecoveryOtp,
    handleVerify2faRecoveryOtp, mobileOtpStep, setMobileOtpStep,
    code, setCode, timeLeft, handleDisable2FA, authenticatorAccounts,
    setShowAddAuthModal, handleFetchGstins, fetchingGstins, fetchedGstins,
    setShowPanModal, setShowGstModal, handleDeleteAuthenticatorAccount,
    showAddAuthModal, addAuthMode, setAddAuthMode, manualAuthData,
    handleInputChange, setManualAuthData, handleAddAuthenticatorAccount,
    showChangePasswordModal, setShowChangePasswordModal, passwordForm,
    handleChangePassword, language, setLanguage, recoveryInfo,
    isEditingRecovery, setIsEditingRecovery, handleUpdateRecovery,
    PasswordRequirements, handleProcessQR, onScanSuccess, onScanError,
    // Add any other destructured state from AppContext here,
    AuthenticatorCode, accessToken, accounts, businessSignupType, businessTypeData, calculateAge, clientId, customAlert, dashboardTab, fetchAuthenticatorAccounts, fetchEmails, fetchExternalSessions, fetchFullProfile, fetchRecoveryInfo, fetchSessions, fetchingSignupGstins, formData, gstData, handleAddAccount, handleBusinessTypeSelect, handleCreateAccountClick, handleCreateMailbox, handleEnable2FA, handleFileChange, handleFinalSignupSubmit, handleForgotInModal, handleForgotPasswordClick, handleForgotPasswordClickWithEmail, handleForgotPasswordIdentifierSubmit, handleGoToMailSignup, handleLogin, handleLogout, handleMailFormSubmit, handleOnboardingSubmit, handleProfileClick, handleRegisterProfile, handleResetPassword, handleSelectAccount, handleSendMobileOtp, handleSendOtp, handleSendParentOtp, handleSwitchAccount, handleVerificationCallback, handleVerifyGst, handleVerifyLogin2fa, handleVerifyMobileOtp, handleVerifyOtp, handleVerifyPan, handleVerifyParentOtp, leaveLegalPage, normalizeIdentifier, onboardingData, onboardingStep, panData, parentOtpSent, parseUserAgent, primaryBusinessData, primaryBusinessStep, recoveryOptions, redirectUri, registrationMode, resetSignupForm, saveAccount, selectedRecoveryMethod, setAccessToken, setAccounts, setAuthenticatorAccounts, setBusinessSignupType, setBusinessTypeData, setClientId, setCustomAlert, setDashboardTab, setExternalSessions, setFetchedGstins, setFetchingGstins, setFetchingSignupGstins, setFormData, setGstData, setLoading, setOnboardingData, setOnboardingStep, setPanData, setParentOtpSent, setPasswordForm, setPrimaryBusinessData, setPrimaryBusinessStep, setProfileData, setRecoveryInfo, setRecoveryOptions, setRedirectUri, setRegistrationMode, setSelectedRecoveryMethod, setSessions, setSettingsData, setSetup2FAData, setShowAccountSwitcher, setShowBusinessTypeModal, setSidebarCategory, setSignupFetchedGstins, setSignupType, setState, setSuccessMessage, setTempToken, setUseSavedAccount, setUserEmails, setUsernameSuggestions, setVerificationStatus, setVerifyPanResult, setView, setVkycUrl, settingsData, showAccountSwitcher, showAlert, showBusinessTypeModal, showGstModal, showLegalPage, showPanModal, sidebarCategory, signupFetchedGstins, signupType, successMessage, tempToken, useSavedAccount, usernameSuggestions, validatePassword, verificationStatus, verifyPanResult, view, vkycUrl, authLogo, cliksBusinessLogo, cliksLogo, bitToolLogo,} = useAppContext();

  const parsedSavedPhone = React.useMemo(
    () => parseStoredRecoveryPhone(recoveryInfo?.phoneNumber, recoveryInfo?.countryCode),
    [recoveryInfo?.phoneNumber, recoveryInfo?.countryCode]
  );

  const currentAccountEmails = React.useMemo(() => {
    const list = [];
    if (profileData?.email) list.push(profileData.email);
    if (Array.isArray(userEmails)) {
      userEmails.forEach((item) => {
        if (item?.emailAddress) list.push(item.emailAddress);
        else if (item?.email) list.push(item.email);
      });
    }
    return list;
  }, [profileData, userEmails]);

  const [draftEmail, setDraftEmail] = React.useState(recoveryInfo?.recoveryEmail || '');
  const [draftCountryCode, setDraftCountryCode] = React.useState(parsedSavedPhone.countryCode);
  const [draftPhone, setDraftPhone] = React.useState(parsedSavedPhone.nationalNumber);
  const [fieldErrors, setFieldErrors] = React.useState({ recoveryEmail: '', phoneNumber: '' });
  const [saveFeedback, setSaveFeedback] = React.useState({ type: '', message: '' });

  const formValidation = React.useMemo(
    () =>
      validateRecoveryForm({
        recoveryEmail: draftEmail,
        phoneNumber: draftPhone,
        countryCode: draftCountryCode,
        currentAccountEmails,
      }),
    [draftEmail, draftPhone, draftCountryCode, currentAccountEmails]
  );

  const handleStartEdit = () => {
    const savedEmail = recoveryInfo?.recoveryEmail || '';
    const { countryCode, nationalNumber } = parsedSavedPhone;
    const initialValidation = validateRecoveryForm({
      recoveryEmail: savedEmail,
      phoneNumber: nationalNumber,
      countryCode,
      currentAccountEmails,
    });
    setDraftEmail(savedEmail);
    setDraftCountryCode(countryCode);
    setDraftPhone(nationalNumber);
    setFieldErrors({
      recoveryEmail: savedEmail ? initialValidation.errors.recoveryEmail : '',
      phoneNumber: nationalNumber ? initialValidation.errors.phoneNumber : '',
    });
    setSaveFeedback({ type: '', message: '' });
    setIsEditingRecovery(true);
  };

  const handleCancelEdit = () => {
    setDraftEmail(recoveryInfo?.recoveryEmail || '');
    setDraftCountryCode(parsedSavedPhone.countryCode);
    setDraftPhone(parsedSavedPhone.nationalNumber);
    setFieldErrors({ recoveryEmail: '', phoneNumber: '' });
    setSaveFeedback({ type: '', message: '' });
    setIsEditingRecovery(false);
  };

  const handleDraftEmailChange = (value) => {
    setDraftEmail(value);
    const result = validateRecoveryEmail(value, currentAccountEmails);
    setFieldErrors((prev) => ({ ...prev, recoveryEmail: result.error }));
    if (saveFeedback.message) {
      setSaveFeedback({ type: '', message: '' });
    }
  };

  const handleDraftPhoneChange = (value) => {
    setDraftPhone(value);
    const result = validateRecoveryMobile(value, draftCountryCode);
    setFieldErrors((prev) => ({ ...prev, phoneNumber: result.error }));
    if (saveFeedback.message) {
      setSaveFeedback({ type: '', message: '' });
    }
  };

  const handleCountryCodeChange = (nextCode) => {
    setDraftCountryCode(nextCode);
    const result = validateRecoveryMobile(draftPhone, nextCode);
    setFieldErrors((prev) => ({ ...prev, phoneNumber: result.error }));
    if (saveFeedback.message) {
      setSaveFeedback({ type: '', message: '' });
    }
  };

  const handleSaveRecoverySubmit = async (e) => {
    e.preventDefault();
    const validation = validateRecoveryForm({
      recoveryEmail: draftEmail,
      phoneNumber: draftPhone,
      countryCode: draftCountryCode,
      currentAccountEmails,
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setSaveFeedback({ type: '', message: '' });

    const result = await handleUpdateRecovery(e, {
      recoveryEmail: draftEmail,
      phoneNumber: draftPhone,
      countryCode: draftCountryCode,
    });

    if (result?.success) {
      setFieldErrors({ recoveryEmail: '', phoneNumber: '' });
      setSaveFeedback({
        type: 'success',
        message: result.message || 'Recovery information updated successfully.',
      });
    } else if (result?.errors) {
      setFieldErrors(result.errors);
    } else if (result?.serverError) {
      setSaveFeedback({
        type: 'error',
        message: result.serverError,
      });
    }
  };

  return (
    <>
      
              <motion.div
                key="settings"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="content-section"
              >
                <header className="section-header">
                  <h2>Account Settings</h2>
                  <p>Manage your recovery information and security preferences.</p>
                </header>

                <div className="account-settings-grid">
                  {/* Left: Recovery Information Card */}
                  <div className="account-settings-card">
                    <div className="account-settings-card-header recovery-header">
                      <div className="account-settings-header-icon-box shield-badge">
                        <ShieldCheck size={20} />
                      </div>
                      <div className="account-settings-header-text">
                        <h3>Recovery Information</h3>
                        <p>Keep your recovery details up to date to secure your account.</p>
                      </div>
                    </div>

                    <form className="account-settings-card-body" onSubmit={handleSaveRecoverySubmit} noValidate>
                      <div className="account-settings-field">
                        <label className="account-settings-label" htmlFor="recovery-email-input">Recovery Email</label>
                        <span className="account-settings-helper">Used to recover your account and receive important notifications.</span>
                        <div className={`account-settings-input-box${isEditingRecovery && fieldErrors.recoveryEmail ? ' has-error' : ''}`}>
                          <Mail size={18} className="field-icon" />
                          <input
                            id="recovery-email-input"
                            type="email"
                            value={isEditingRecovery ? draftEmail : (recoveryInfo.recoveryEmail || '')}
                            onChange={(e) => handleDraftEmailChange(e.target.value)}
                            placeholder="Add recovery email"
                            disabled={!isEditingRecovery}
                            aria-invalid={isEditingRecovery && Boolean(fieldErrors.recoveryEmail)}
                          />
                        </div>
                        {isEditingRecovery && fieldErrors.recoveryEmail && (
                          <span className="account-settings-field-error" role="alert">
                            {fieldErrors.recoveryEmail}
                          </span>
                        )}
                      </div>

                      <div className="account-settings-field">
                        <label className="account-settings-label" htmlFor="recovery-phone-input">Phone Number</label>
                        <span className="account-settings-helper">Used for account recovery and security alerts.</span>
                        <div className={`account-settings-input-box${isEditingRecovery && fieldErrors.phoneNumber ? ' has-error' : ''}`}>
                          <Phone size={18} className="field-icon" />
                          <select
                            className="recovery-country-select"
                            aria-label="Country code"
                            value={isEditingRecovery ? draftCountryCode : parsedSavedPhone.countryCode}
                            onChange={(e) => handleCountryCodeChange(e.target.value)}
                            disabled={!isEditingRecovery}
                          >
                            {COUNTRY_PHONE_RULES.map((country) => (
                              <option key={country.code} value={country.code}>
                                {country.label}
                              </option>
                            ))}
                          </select>
                          <input
                            id="recovery-phone-input"
                            type="tel"
                            inputMode="numeric"
                            value={isEditingRecovery ? draftPhone : parsedSavedPhone.nationalNumber}
                            onChange={(e) => handleDraftPhoneChange(e.target.value)}
                            placeholder="Add phone number"
                            disabled={!isEditingRecovery}
                            aria-invalid={isEditingRecovery && Boolean(fieldErrors.phoneNumber)}
                          />
                        </div>
                        {isEditingRecovery && fieldErrors.phoneNumber && (
                          <span className="account-settings-field-error" role="alert">
                            {fieldErrors.phoneNumber}
                          </span>
                        )}
                      </div>

                      {saveFeedback.message && (
                        <div
                          className={`account-settings-feedback ${saveFeedback.type}`}
                          role={saveFeedback.type === 'error' ? 'alert' : 'status'}
                        >
                          {saveFeedback.type === 'success' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                          <span>{saveFeedback.message}</span>
                        </div>
                      )}

                      <div className="account-settings-actions">
                        {isEditingRecovery ? (
                          <>
                            <button
                              type="button"
                              className="btn-account-settings-cancel"
                              onClick={handleCancelEdit}
                              disabled={loading}
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="btn-account-settings-primary"
                              disabled={loading || !formValidation.valid}
                            >
                              <Save size={15} /> Save Changes
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn-account-settings-primary"
                            onClick={handleStartEdit}
                          >
                            <Edit3 size={15} /> Edit Details
                          </button>
                        )}
                      </div>
                    </form>
                  </div>

                  {/* Right: Preferences Card */}
                  <div className="account-settings-card">
                    <div className="account-settings-card-header preferences-header">
                      <div className="account-settings-header-icon-box gear-badge">
                        <Settings size={20} />
                      </div>
                      <div className="account-settings-header-text">
                        <h3>Preferences</h3>
                        <p>Customize your account experience and security preferences.</p>
                      </div>
                    </div>

                    <div className="account-settings-card-body preferences-body">
                      <div className="preferences-empty-state">
                        <div className="preferences-empty-illustration">
                          <div className="preferences-empty-circle">
                            <Settings size={34} className="preferences-gear-icon" />
                          </div>
                          <span className="pref-sparkle p1"></span>
                          <span className="pref-sparkle p2"></span>
                          <span className="pref-sparkle p3"></span>
                          <span className="pref-sparkle p4"></span>
                        </div>
                        <h4>Additional settings coming soon</h4>
                        <p>We're working on new features to give you more control over your account.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            
    </>
  );
};

export default SettingsTab;
