import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import PhoneInputLib from 'react-phone-input-2';
import 'react-phone-input-2/lib/style.css';
const PhoneInput = PhoneInputLib.default || PhoneInputLib;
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
import { motion, AnimatePresence } from 'framer-motion';
import betaLogo from './assets/beta2.png';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import EmailsTab from './pages/dashboard/EmailsTab';
import SecurityTab from './pages/dashboard/SecurityTab';
import SettingsTab from './pages/dashboard/SettingsTab';
import ActivityTab from './pages/dashboard/ActivityTab';
import AuthLayout from './layouts/AuthLayout';
import AccountSelection from './pages/auth/AccountSelection';
import LoginView from './pages/auth/LoginView';
import Login2FA from './pages/auth/Login2FA';
import ForgotPasswordIdentifier from './pages/auth/ForgotPasswordIdentifier';
import ForgotPasswordOptions from './pages/auth/ForgotPasswordOptions';
import ForgotPasswordOtp from './pages/auth/ForgotPasswordOtp';
import ForgotPasswordReset from './pages/auth/ForgotPasswordReset';
import Verifying from './pages/auth/Verifying';
import LegalPrivacy from './pages/auth/LegalPrivacy';
import LandingPage from './pages/LandingPage';

import SignupSelection from './pages/signup/SignupSelection';
import SignupProfile from './pages/signup/SignupProfile';
import SignupBusiness from './pages/signup/SignupBusiness';
import SignupBusinessOnboarding from './pages/signup/SignupBusinessOnboarding';
import SignupChild from './pages/signup/SignupChild';
import SignupParentVerify from './pages/signup/SignupParentVerify';
import SignupMail from './pages/signup/SignupMail';
import SignupMobileVerify from './pages/signup/SignupMobileVerify';
import SignupPasswordSetup from './pages/signup/SignupPasswordSetup';

import { AppContext } from './context/AppContext';

import authLogo from './assets/auth2.png';
import b2authLogo from './assets/B2Auth (1).png';
import cliksBusinessLogo from './assets/cliks-business.png';
import cliksLogo from './assets/cliks.png';
import bitToolLogo from './assets/BIT-TOOL-2.png';
import * as OTPAuth from 'otpauth';
import { QRCodeSVG } from 'qrcode.react';
import './App.css';
import {
  SESSION_EXPIRED_MESSAGE,
  STORAGE_KEYS,
  buildAccountTokenRedirectUrl,
  buildOAuthSearchString,
  classifyAuthRequestError,
  clearExpiredAccountInStorage,
  createAuthSessionManager,
  doesTokenMatchAccount,
  formatSessionExpiredMessage,
  getAccountKey,
  getSafeErrorMessage,
  hasValidOrRefreshableSession,
  isCancelledError,
  isGenuineAuthFailure,
  isSameAccountEntry,
  isTokenExpiredOrExpiringSoon,
  isTokenStrictlyExpired,
  isTransientNetworkOrServerError,
  parseJwtClaims,
  parseOAuthParams,
  pruneExpiredSessionsInStorage,
  readStoredAccounts,
  resolveClientAccountRestriction,
  saveOAuthParamsToSession,
  upsertAccountInStorage,
  validateAuthenticatedIdentity,
  writeStoredAccounts,
  writeStoredUserData,
} from './services/authSession';
import {
  buildRecoveryUpdatePayload,
  parseStoredRecoveryPhone,
  validateRecoveryForm,
  verifySavedRecoveryPhone,
} from './services/recoveryValidation';
import {
  advanceSelectionFlowState,
  createSelectionFlowState,
  isCliksAppAccountSelection,
  markSelectionFlowSignedIn,
} from './services/accountSelectionUi';
import {
  resolvePrimaryStatusFromApi,
  syncPrimaryStatusInAccounts,
} from './services/primaryAccounts';
import {
  dedupeAuthenticatorAccounts,
  filterAuthenticatorAccountsForSession,
} from './services/authenticatorAccounts';
import {
  buildDisableTwoFactorPayload,
  disableTwoFactorRequest,
} from './services/twoFactorDisable';
import {
  filterActiveExternalSessions,
  removeRevokedExternalSessionFromList,
} from './services/externalSessions';
import {
  fetchForgotPasswordOptions,
  formatRecoveryError,
  normalizeRecoveryIdentifier,
  normalizeRecoveryMethod,
  resetForgotPassword,
  sendForgotPasswordOtp,
  verifyForgotPasswordOtp,
} from './services/forgotPassword';
import {
  GST_ERROR_MESSAGES,
  formatGstinVerificationError,
  formatPanGstVerificationError,
  validateGstinFormat,
  validatePanFormat,
  verifyGstinRequest,
} from './services/gstVerification';
import {
  INITIAL_PASSWORD_FORM,
  submitChangePasswordRequest,
  validateChangePasswordForm,
} from './services/changePassword';
import {
  formatParentOtpError,
  normalizeParentEmail,
  sendParentOtp as sendParentOtpRequest,
  verifyParentOtp as verifyParentOtpRequest,
} from './services/parentOtp';
import { buildBusinessRegistrationPayload } from './services/businessSignup';
import {
  LOGIN_REQUEST_TIMEOUT_MS,
  buildAccountUserDataFromLogin,
  formatLoginRequestError,
  needsProfileFetchForSwitch,
  performDeduplicatedFetch,
  runAccountSwitchFlow,
  runDirectDashboardLoginCompletion,
  shouldShowBusinessOnboarding,
} from './services/loginFlow';

const AuthenticatorCode = ({ secret }) => {
  const [code, setCode] = useState('000000');
  const [timeLeft, setTimeLeft] = useState(30);

  useEffect(() => {
    try {
      const totp = new OTPAuth.TOTP({
        issuer: "BNX",
        label: "Account",
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(secret),
      });

      const update = () => {
        setCode(totp.generate());
        setTimeLeft(30 - (Math.floor(Date.now() / 1000) % 30));
      };

      update();
      const timer = setInterval(update, 1000);
      return () => clearInterval(timer);
    } catch (e) {
      console.error("Invalid secret", e);
    }
  }, [secret]);

  return (
    <div className="auth-code-box">
      <span className="auth-code">{code.slice(0, 3)} {code.slice(3)}</span>
      <div className="auth-timer-container">
        <div className="auth-timer-bar" style={{ width: `${(timeLeft / 30) * 100}%`, backgroundColor: timeLeft < 5 ? '#ef4444' : '#4f46e5' }}></div>
      </div>
    </div>
  );
};

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080/api';
const LEGAL_ROUTES = new Set(['/privacy', '/privacy-policy', '/terms-and-conditions']);
const DASHBOARD_ROUTES = new Set(['/dashboard', '/security', '/settings', '/activity']);

const isRootLandingPath = (pathname = window.location.pathname, search = window.location.search) => {
  if (pathname !== '/') return false;
  const params = new URLSearchParams(search);
  const refId = params.get('reference_id') || params.get('verification_id');
  const cid = params.get('client_id') || params.get('clientId');
  return !refId && !cid;
};

const safeJsonParseUser = (raw) => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const getInitialAuthInitializing = () => {
  if (LEGAL_ROUTES.has(window.location.pathname)) return false;
  if (isRootLandingPath()) return false;
  const params = new URLSearchParams(window.location.search);
  const refId = params.get('reference_id') || params.get('verification_id');
  const cid = params.get('client_id') || params.get('clientId');
  if (window.location.pathname === '/verification-complete' || refId || cid) {
    return false;
  }
  const storedToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  const storedRefresh = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
  const storedUser = localStorage.getItem(STORAGE_KEYS.USER_DATA);
  const storedAccounts = readStoredAccounts();
  if (storedToken && storedUser) return true;
  if (storedRefresh && storedUser) return true;
  if (DASHBOARD_ROUTES.has(window.location.pathname) && storedAccounts.some(hasValidOrRefreshableSession)) {
    return true;
  }
  return false;
};

const getInitialView = () => {
  if (window.location.pathname === '/privacy' || window.location.pathname === '/privacy-policy') return 'legal-privacy';
  if (window.location.pathname === '/terms-and-conditions') return 'legal-terms';
  if (isRootLandingPath()) return 'login-email';
  
  const params = new URLSearchParams(window.location.search);
  const refId = params.get('reference_id') || params.get('verification_id');
  const cid = params.get('client_id') || params.get('clientId');
  
  const storedToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  const storedUser = localStorage.getItem(STORAGE_KEYS.USER_DATA);
  const storedAccounts = readStoredAccounts();

  if (cid && storedAccounts.some(hasValidOrRefreshableSession) && !refId) return 'account-selection';
  if (storedToken && storedUser && !refId && !cid) return 'restoring';
  
  return 'login-email';
};

function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const [view, setView] = useState(getInitialView); // login-email, login-password, signup-selection, signup-profile, signup-child, signup-business, signup-mail, dashboard, verifying, signup-vkyc
  const [isAuthInitializing, setIsAuthInitializing] = useState(getInitialAuthInitializing);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [verifyPanResult, setVerifyPanResult] = useState('');
  
  // States for Business Signup GSTIN Fetch
  const [signupFetchedGstins, setSignupFetchedGstins] = useState([]);
  const [fetchingSignupGstins, setFetchingSignupGstins] = useState(false);
  const [vkycUrl, setVkycUrl] = useState('');

  // OAuth Context (preserve client_id, redirect_uri, state, mode, and PKCE parameters)
  const [oauthParams, setOauthParams] = useState(() => parseOAuthParams());
  const [clientId, setClientId] = useState(() => oauthParams.clientId || '');
  const [redirectUri, setRedirectUri] = useState(() => oauthParams.redirectUri || '');
  const [state, setState] = useState(() => oauthParams.state || '');
  const [registrationMode, setRegistrationMode] = useState(() =>
    resolveClientAccountRestriction({
      clientId: oauthParams.clientId || '',
      urlRegistrationMode: oauthParams.registrationMode || '',
    })
  ); // business, child, public
  const [oauthClientConfig, setOauthClientConfig] = useState(null);
  const oauthParamsRef = useRef(oauthParams);
  useEffect(() => {
    const next = {
      ...oauthParamsRef.current,
      ...oauthParams,
      clientId,
      redirectUri,
      state,
      registrationMode,
    };
    oauthParamsRef.current = next;
    saveOAuthParamsToSession(next);
  }, [oauthParams, clientId, redirectUri, state, registrationMode]);
  const [businessSignupType, setBusinessSignupType] = useState('secondary'); // primary, secondary
  const [primaryBusinessStep, setPrimaryBusinessStep] = useState(0);
  const [primaryBusinessData, setPrimaryBusinessData] = useState({ size: 'small', cin: '', pan: '', gstin: '', industry: '' });

  // Form Data
  const [formData, setFormData] = useState({
    identifier: localStorage.getItem('bnx_last_identifier') || '', password: '', username: '', firstName: '', lastName: '',
    emailName: '', otp: '', newPassword: '', confirmPassword: '',
    businessName: '', businessType: '', registrationNumber: '',
    ownerFirstName: '', ownerLastName: '', domain: '', dob: '',
    parentName: '', parentEmail: '', parentPhone: '', parentOtp: '',
    mobileNumber: '', mobileOtp: ''
  });

  const [mobileOtpStep, setMobileOtpStep] = useState('MOBILE');
  const [tempToken, setTempToken] = useState('');
  const [accessToken, setAccessToken] = useState(() => localStorage.getItem('bnx_accessToken') || '');
  const [userEmails, setUserEmails] = useState([]);
  const [emailsLoaded, setEmailsLoaded] = useState(false);
  const [emailsLoading, setEmailsLoading] = useState(false);
  const [recoveryOptions, setRecoveryOptions] = useState(null);
  const [selectedRecoveryMethod, setSelectedRecoveryMethod] = useState('');
  const [verificationStatus, setVerificationStatus] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [expandedSessionId, setExpandedSessionId] = useState(null);
  const [externalSessions, setExternalSessions] = useState([]);
  const [expandedExternalSessionId, setExpandedExternalSessionId] = useState(null);
  const [accounts, setAccounts] = useState(() => readStoredAccounts());
  const accountsRef = useRef(accounts);
  useEffect(() => {
    accountsRef.current = accounts;
  }, [accounts]);
  const [confirmedSignedInKeys, setConfirmedSignedInKeys] = useState([]);
  const [cliksAppSelectionFlow, setCliksAppSelectionFlow] = useState(() => createSelectionFlowState(1));
  const cliksAppFlowIdRef = useRef(1);
  const cliksAppSignedInKey = cliksAppSelectionFlow.signedInAccountKey;
  const [selectingAccountKey, setSelectingAccountKey] = useState('');
  const [showAccountSwitcher, setShowAccountSwitcher] = useState(false);

  const resetCliksAppSelectionFlow = () => {
    const nextFlowId = cliksAppFlowIdRef.current + 1;
    cliksAppFlowIdRef.current = nextFlowId;
    setCliksAppSelectionFlow((prev) => ({
      ...advanceSelectionFlowState(prev),
      flowId: nextFlowId,
    }));
    return nextFlowId;
  };

  const confirmCliksAppSelectionFlowSignedIn = (flowId, userOrKey) => {
    const key = typeof userOrKey === 'string' ? userOrKey : getAccountKey(userOrKey);
    if (!key || flowId !== cliksAppFlowIdRef.current) return;
    setCliksAppSelectionFlow((prev) => markSelectionFlowSignedIn(prev, { flowId, accountKey: key }));
  };

  const markAccountConfirmedSignedIn = (userOrKey) => {
    const key = typeof userOrKey === 'string' ? userOrKey : getAccountKey(userOrKey);
    if (!key) return;
    setConfirmedSignedInKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const unmarkAccountConfirmedSignedIn = (userOrKey) => {
    const key = typeof userOrKey === 'string' ? userOrKey : getAccountKey(userOrKey);
    if (!key) return;
    setConfirmedSignedInKeys((prev) => prev.filter((item) => item !== key));
    setCliksAppSelectionFlow((prev) =>
      prev.signedInAccountKey === key ? createSelectionFlowState(prev.flowId) : prev
    );
  };

  useEffect(() => {
    const handleBrowserHistoryRestore = () => {
      resetCliksAppSelectionFlow();
      selectAccountInFlightRef.current = false;
      setSelectingAccountKey('');
      setLoading(false);
    };
    window.addEventListener('pageshow', handleBrowserHistoryRestore);
    window.addEventListener('popstate', handleBrowserHistoryRestore);
    return () => {
      window.removeEventListener('pageshow', handleBrowserHistoryRestore);
      window.removeEventListener('popstate', handleBrowserHistoryRestore);
    };
  }, []);
  const [useSavedAccount, setUseSavedAccount] = useState(!!localStorage.getItem('bnx_last_identifier'));
  const [dashboardTab, setDashboardTab] = useState('emails'); // emails, sessions, settings, activity
  const [show2faRecovery, setShow2faRecovery] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [language, setLanguage] = useState('English (US)');
  const [recoveryInfo, setRecoveryInfo] = useState({ recoveryEmail: '', phoneNumber: '' });
  const [isEditingRecovery, setIsEditingRecovery] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [settingsData, setSettingsData] = useState(null);
  const [authenticatorAccountsState, setAuthenticatorAccountsState] = useState({
    ownerToken: '',
    ownerUserId: null,
    items: [],
  });
  const authAccountsReqSeqRef = useRef(0);
  const authAccountsInFlightRef = useRef({ token: '', promise: null });
  const emailsInFlightRef = useRef({ token: '', promise: null });
  const sessionsInFlightRef = useRef({ token: '', promise: null });
  const externalSessionsInFlightRef = useRef({ token: '', promise: null });
  const recoveryInfoInFlightRef = useRef({ token: '', promise: null });
  const switchAccountInFlightRef = useRef(false);
  const disable2FAInFlightRef = useRef(false);
  const changePasswordInFlightRef = useRef(false);
  const gstVerifyInFlightRef = useRef(false);
  const profileReqSeqRef = useRef(0);
  const revokeExternalInFlightRef = useRef(new Set());
  const externalSessionsReqSeqRef = useRef(0);
  const parentOtpInFlightRef = useRef(false);
  const [showAddAuthModal, setShowAddAuthModal] = useState(false);
  const [addAuthMode, setAddAuthMode] = useState('scan'); // 'scan' or 'manual'
  const [manualAuthData, setManualAuthData] = useState({ name: '', secret: '' });
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  const [usernameSuggestions, setUsernameSuggestions] = useState([]);
  const [signupType, setSignupType] = useState('PERSONAL');
  const [parentOtpSent, setParentOtpSent] = useState(false);
  const [parentVerifiedEmail, setParentVerifiedEmail] = useState('');
  const [onboardingData, setOnboardingData] = useState({
    username: '',
    password: '',
    firstName: '',
    lastName: '',
    recoveryEmail: '',
    phone: '',
    dob: '',
    gender: '',
    businessType: 'Private Limited',
    industry: '',
    companySize: '',
    businessWebsite: '',
    businessAddress: '',
    profilePhoto: null,
    timeZone: 'UTC',
    language: 'English (US)',
    companyLogo: null,
    acceptTerms: false
  });
  const [sidebarCategory, setSidebarCategory] = useState('ALL');
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [showSetup2FAModal, setShowSetup2FAModal] = useState(false);
  const [setup2FAData, setSetup2FAData] = useState({ secret: '', qrCodeUrl: '' });
  const [setup2FACode, setSetup2FACode] = useState('');
  const [customAlert, setCustomAlert] = useState({ show: false, message: '', type: 'success' });
  const [showPanModal, setShowPanModal] = useState(false);
  const [showBusinessTypeModal, setShowBusinessTypeModal] = useState(false);
  const [showGstModal, setShowGstModal] = useState(false);
  const [businessTypeData, setBusinessTypeData] = useState({ emailId: null });
  const [gstData, setGstData] = useState({ gstin: '', emailId: null });
  const [panData, setPanData] = useState({ panNumber: '', panName: '', gstin: '', emailId: null });
  const [fetchedGstins, setFetchedGstins] = useState([]);
  const [fetchingGstins, setFetchingGstins] = useState(false);
  const topbarRightRef = useRef(null);
  const signupSubmitRef = useRef(false);
  const loginInFlightRef = useRef(false);
  const selectAccountInFlightRef = useRef(false);
  const pendingLoginIdentifierRef = useRef('');
  const previousActiveSessionRef = useRef(null);
  const forgotOptionsInFlightRef = useRef(false);
  const forgotSendOtpInFlightRef = useRef(false);
  const forgotVerifyOtpInFlightRef = useRef(false);
  const forgotResetInFlightRef = useRef(false);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const [authManager] = useState(() =>
    createAuthSessionManager({
      axiosInstance: axios,
      apiBase: API_BASE,
    })
  );

  const showAlert = (message, type = 'success') => {
    setCustomAlert({ show: true, message, type });
    setTimeout(() => {
      setCustomAlert(prev => {
        if (prev.message === message) {
          return { show: false, message: '', type: 'success' };
        }
        return prev;
      });
    }, 3500);
  };

  const legalReturnPathRef = useRef('/login');

  const showLegalPage = (documentKey) => {
    const path = documentKey === 'privacy' ? '/privacy-policy' : '/terms-and-conditions';
    if (!LEGAL_ROUTES.has(window.location.pathname)) {
      legalReturnPathRef.current = window.location.pathname === '/' && isRootLandingPath() ? '/' : '/login';
    }
    if (oauthParamsRef.current?.clientId) {
      saveOAuthParamsToSession(oauthParamsRef.current);
    }
    navigate(path);
    setError('');
    setView(`legal-${documentKey}`);
  };

  const leaveLegalPage = () => {
    const search = buildOAuthSearchString(oauthParamsRef.current);
    if (oauthParamsRef.current?.clientId) {
      navigate(`/login${search}`);
      resetCliksAppSelectionFlow();
      const storedAccounts = readStoredAccounts();
      setView(storedAccounts.length > 0 ? 'account-selection' : 'login-email');
      return;
    }
    if (accessToken || localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)) {
      if (legalReturnPathRef.current === '/') {
        navigate('/');
        return;
      }
      navigate('/dashboard');
      setView('dashboard');
      return;
    }
    const targetPath = legalReturnPathRef.current === '/' ? '/' : `/login${search}`;
    navigate(targetPath);
    setView('login-email');
  };

  useEffect(() => {
    if (view === 'signup-vkyc' && vkycUrl && window.CFVKYC) {
      try {
        const vkyc = window.CFVKYC({
          srcUrl: vkycUrl,
          callback: (response) => {
            console.log("VKYC Response:", response);
            if (response.status === 'SUCCESS') {
              setFormData(prev => ({ ...prev, username: '', emailName: '', verificationId: response.verificationId }));
              vkyc.closeSDK();
              setView('signup-mail');
            } else if (response.status === 'CLOSE') {
              // User closed the SDK manually, go back to business form
              setView('signup-business');
            }
          },
        });
      } catch (err) {
        console.error("VKYC Init error", err);
      }
    }
  }, [view, vkycUrl]);

  useEffect(() => {
    if (!showAccountSwitcher) return;

    const handleOutsideClick = (event) => {
      if (topbarRightRef.current && !topbarRightRef.current.contains(event.target)) {
        setShowAccountSwitcher(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [showAccountSwitcher]);

  const resetInMemoryUserState = () => {
    setAccessToken('');
    setTempToken('');
    setUserEmails([]);
    setEmailsLoaded(false);
    setEmailsLoading(false);
    setSessions([]);
    setExternalSessions([]);
    setProfileData(null);
    setSettingsData(null);
    authAccountsReqSeqRef.current += 1;
    authAccountsInFlightRef.current = { token: '', promise: null };
    emailsInFlightRef.current = { token: '', promise: null };
    sessionsInFlightRef.current = { token: '', promise: null };
    externalSessionsInFlightRef.current = { token: '', promise: null };
    recoveryInfoInFlightRef.current = { token: '', promise: null };
    disable2FAInFlightRef.current = false;
    changePasswordInFlightRef.current = false;
    gstVerifyInFlightRef.current = false;
    profileReqSeqRef.current += 1;
    revokeExternalInFlightRef.current.clear();
    externalSessionsReqSeqRef.current += 1;
    setAuthenticatorAccountsState({ ownerToken: '', ownerUserId: null, items: [] });
    setRecoveryInfo({ recoveryEmail: '', phoneNumber: '' });
    setShow2faRecovery(false);
    setShowAccountSwitcher(false);
    setShowChangePasswordModal(false);
    setPasswordForm({ ...INITIAL_PASSWORD_FORM });
    resetCliksAppSelectionFlow();
    selectAccountInFlightRef.current = false;
    setSelectingAccountKey('');
    setSuccessMessage('');
  };

  const handleLogout = (options = {}) => {
    const isSyntheticEvent = Boolean(options && typeof options === 'object' && options.nativeEvent);
    const {
      errorMessage = '',
      preserveIdentifier = true,
      toAccountSelection = false,
      removeActiveAccount = isSyntheticEvent,
    } = options && typeof options === 'object' && !isSyntheticEvent ? options : {};

    const activeTokenBeforeLogout = authManager.getActiveAccessToken() || accessToken;
    const activeRefreshBeforeLogout = authManager.getActiveRefreshToken();
    const activeUserBeforeLogout = authManager.getActiveUserData() || profileData;

    authManager.cancelPendingRequests('User logged out');
    previousActiveSessionRef.current = null;
    pendingLoginIdentifierRef.current = '';

    if (removeActiveAccount && activeRefreshBeforeLogout) {
      axios
        .post(
          `${API_BASE}/auth/logout`,
          { refreshToken: activeRefreshBeforeLogout },
          { _skipAuthInterceptor: true }
        )
        .catch(() => {});
    }

    if (removeActiveAccount && (activeUserBeforeLogout || activeTokenBeforeLogout)) {
      clearExpiredAccountInStorage(
        localStorage,
        {
          token: activeTokenBeforeLogout,
          userData: activeUserBeforeLogout || undefined,
        },
        { removeAccountEntry: true }
      );
    } else {
      authManager.clearActiveSessionStorage();
    }

    resetInMemoryUserState();
    setLoading(false);
    setError(errorMessage);

    const lastId = preserveIdentifier ? (localStorage.getItem(STORAGE_KEYS.LAST_IDENTIFIER) || '') : '';
    setFormData({
      identifier: lastId, password: '', username: '', firstName: '', lastName: '',
      emailName: '', otp: '', newPassword: '', confirmPassword: '',
      businessName: '', businessType: '', registrationNumber: '',
      ownerFirstName: '', ownerLastName: '', domain: '', dob: '',
      parentName: '', parentEmail: '', parentPhone: '', parentOtp: '',
      mobileNumber: '', mobileOtp: ''
    });
    setUseSavedAccount(Boolean(lastId && !errorMessage));
    setOnboardingStep(1);

    const currentOAuth = oauthParamsRef.current;
    if (!currentOAuth?.clientId) {
      setOauthClientConfig(null);
      setRegistrationMode('');
    }
    const search = buildOAuthSearchString(currentOAuth);
    const currentAccounts = readStoredAccounts();
    setAccounts(currentAccounts);

    if (toAccountSelection && currentAccounts.length > 0) {
      setView('account-selection');
    } else {
      setView('login-email');
    }

    if (window.location.pathname !== '/login' && !LEGAL_ROUTES.has(window.location.pathname)) {
      navigate(`/login${search}`, { replace: true });
    }
  };

  const stashActiveSessionIfPresent = () => {
    const activeTok = authManager.getActiveAccessToken() || accessToken;
    const activeUsr = authManager.getActiveUserData() || profileData;
    const activeRef = authManager.getActiveRefreshToken();
    if (activeTok && activeUsr) {
      previousActiveSessionRef.current = {
        token: activeTok,
        refreshToken: activeRef,
        userData: activeUsr,
      };
    }
  };

  const handleUseAnotherAccount = () => {
    stashActiveSessionIfPresent();
    authManager.cancelPendingRequests('Use another account');
    authManager.clearActiveSessionStorage();
    resetInMemoryUserState();
    pendingLoginIdentifierRef.current = '';
    setLoading(false);
    selectAccountInFlightRef.current = false;
    setSelectingAccountKey('');
    setError('');
    setUseSavedAccount(false);
    setFormData(prev => ({ ...prev, identifier: '', password: '', otp: '' }));
    setView('login-email');
  };

  const handleSwitchAccountSelection = () => {
    stashActiveSessionIfPresent();
    authManager.cancelPendingRequests('Switch account selection');
    authManager.clearActiveSessionStorage();
    resetInMemoryUserState();
    pendingLoginIdentifierRef.current = '';
    setLoading(false);
    selectAccountInFlightRef.current = false;
    setSelectingAccountKey('');
    setError('');
    setUseSavedAccount(false);
    setFormData(prev => ({ ...prev, password: '', otp: '' }));
    setView('account-selection');
  };

  useEffect(() => {
    authManager.setCallbacks({
      onSessionUpdated: ({ accessToken: nextToken, accounts: nextAccounts, isActive }) => {
        if (Array.isArray(nextAccounts)) {
          setAccounts(nextAccounts);
        }
        if (isActive && nextToken) {
          setAccessToken(nextToken);
        }
      },
      onSessionExpired: ({ error: expiredErr, token: failedToken }) => {
        if (loginInFlightRef.current || selectAccountInFlightRef.current) {
          return;
        }
        if (failedToken && !isTokenStillActive(failedToken)) {
          return;
        }
        const currentView = viewRef.current;
        // Never show session-expired or log out during initial login/account-selection/signup/forgot-password
        if (
          currentView === 'login-email' ||
          currentView === 'login-password' ||
          currentView === 'login-2fa' ||
          currentView === 'account-selection' ||
          currentView.startsWith('signup') ||
          currentView.startsWith('forgot')
        ) {
          return;
        }
        const msg = formatSessionExpiredMessage(expiredErr, SESSION_EXPIRED_MESSAGE);
        handleLogout({ errorMessage: msg });
      },
    });

    const eject = authManager.installInterceptors();

    const handleStorageSync = (event) => {
      if (!event.key || ![STORAGE_KEYS.ACCOUNTS, STORAGE_KEYS.ACCESS_TOKEN, STORAGE_KEYS.USER_DATA].includes(event.key)) {
        return;
      }
      if (loginInFlightRef.current || selectAccountInFlightRef.current) {
        return;
      }

      const latestAccounts = readStoredAccounts();
      setAccounts(latestAccounts);

      const latestToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) || '';
      const latestUserRaw = localStorage.getItem(STORAGE_KEYS.USER_DATA);
      const isInOAuthAuthView =
        Boolean(oauthParamsRef.current?.clientId) &&
        ['account-selection', 'login-email', 'login-password', 'login-2fa'].includes(viewRef.current);

      if (isInOAuthAuthView) {
        return;
      }

      if (!latestToken || !latestUserRaw) {
        if (viewRef.current === 'dashboard' || ['/dashboard', '/security', '/settings', '/activity'].includes(window.location.pathname)) {
          authManager.cancelPendingRequests('Logged out in another tab');
          resetInMemoryUserState();
          setView('login-email');
          navigate(`/login${buildOAuthSearchString(oauthParamsRef.current)}`, { replace: true });
        }
        return;
      }

      setAccessToken(prev => (prev !== latestToken ? latestToken : prev));
    };

    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('storage', handleStorageSync);
      eject();
    };
  }, []);

  const isTokenStillActive = (token) => {
    if (!token) return false;
    const activeInManager = authManager.getActiveAccessToken();
    const activeInStorage = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) || '';
    return activeInManager === token || activeInStorage === token;
  };

  const syncAuthenticatedAccountMetadata = (token, { emails = null, profile = null, authData = null } = {}) => {
    if (token && !isTokenStillActive(token)) {
      return;
    }

    const sourceProfile = profile || authData || null;
    const emailsList = Array.isArray(emails) ? emails : userEmails;
    const isPrimary = resolvePrimaryStatusFromApi(sourceProfile, emailsList);

    const baseAccounts =
      Array.isArray(accountsRef.current) && accountsRef.current.length > 0
        ? accountsRef.current
        : readStoredAccounts(localStorage);

    const { accounts: nextAccounts, changed, updatedActiveUserData } = syncPrimaryStatusInAccounts(baseAccounts, {
      userId: sourceProfile?.userId ?? sourceProfile?.id ?? null,
      email: sourceProfile?.email || '',
      isPrimary,
      mailboxes: Array.isArray(sourceProfile?.mailboxes) ? sourceProfile.mailboxes : null,
      profile: sourceProfile,
      apiBase: API_BASE,
    });

    if (changed) {
      const persistedAccounts = writeStoredAccounts(localStorage, nextAccounts, {
        activeToken: token,
        activeUserData: updatedActiveUserData,
      });
      accountsRef.current = persistedAccounts;
      setAccounts(persistedAccounts);
      if (updatedActiveUserData && (!token || isTokenStillActive(token))) {
        writeStoredUserData(localStorage, updatedActiveUserData);
      }
    }
  };

  const navigateAfterAccountAuth = (profile, oauthContext = oauthParamsRef.current) => {
    if (shouldShowBusinessOnboarding(profile)) {
      setOnboardingStep(1);
      setView('signup-business-onboarding');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
        navigate(`/login${buildOAuthSearchString(oauthContext)}`, { replace: true });
      }
    } else {
      setView('dashboard');
      if (!DASHBOARD_ROUTES.has(window.location.pathname)) {
        navigate('/dashboard', { replace: true });
      }
    }
  };

  const resolveSelectedAccountProfile = async (validSession, resolvedUser, { sessionEpoch } = {}) => {
    if (!validSession?.accessToken || validSession?.verifiedWithBackend || !needsProfileFetchForSwitch(resolvedUser)) {
      return resolvedUser;
    }

    try {
      const meRes = await axios.get(`${API_BASE}/users/me`, {
        headers: { Authorization: `Bearer ${validSession.accessToken}` },
        _accountKey: getAccountKey(resolvedUser) || validSession.accountKey,
        _expectedUserData: resolvedUser,
        ...(sessionEpoch !== undefined ? { _sessionEpoch: sessionEpoch } : {}),
        _suppressSessionExpiredCallback: true,
        timeout: LOGIN_REQUEST_TIMEOUT_MS,
      });

      if (sessionEpoch !== undefined && sessionEpoch !== authManager.getSessionEpoch()) {
        throw new axios.CanceledError('Account changed during profile lookup');
      }

      if (meRes?.data?.success && meRes?.data?.data) {
        const freshProfile = meRes.data.data;
        if (!isSameAccountEntry({ userData: resolvedUser, token: validSession.accessToken }, freshProfile)) {
          const mismatchErr = new Error('Selected account session does not match the target identity.');
          mismatchErr.isSessionExpired = true;
          mismatchErr.status = 401;
          throw mismatchErr;
        }
        const mergedProfile = { ...resolvedUser, ...freshProfile };
        const persistedAccounts = upsertAccountInStorage(localStorage, {
          token: validSession.accessToken,
          refreshToken: validSession.refreshToken || '',
          userData: mergedProfile,
          setAsActive: false,
          preserveExistingRefreshToken: true,
        });
        accountsRef.current = persistedAccounts;
        setAccounts(persistedAccounts);
        return mergedProfile;
      }
      return {
        ...resolvedUser,
        onboarded: resolvedUser?.onboarded === true ? true : undefined,
      };
    } catch (err) {
      if (isCancelledError(err) || isGenuineAuthFailure(err) || err?.response?.status === 403 || err?.isSessionExpired) {
        throw err;
      }
      // Do not interpret temporarily missing/unfetchable profile data as incomplete onboarding.
      return {
        ...resolvedUser,
        onboarded: resolvedUser?.onboarded === true ? true : undefined,
      };
    }
  };

  const saveAccount = (token, userData, refreshToken = '', tokenMeta = {}) => {
    const updatedAccounts = upsertAccountInStorage(localStorage, {
      token,
      refreshToken,
      userData,
      accessTokenExpiresIn: tokenMeta.accessTokenExpiresIn,
      refreshTokenExpiresIn: tokenMeta.refreshTokenExpiresIn,
      setAsActive: true,
      preserveExistingRefreshToken: tokenMeta.preserveExistingRefreshToken ?? false,
    });
    setAccounts(updatedAccounts);
    return updatedAccounts;
  };

  const handleVerificationCallback = async (refId) => {
    setView('verifying');
    setLoading(true);
    let attempts = 0;
    const maxAttempts = 10;

    const poll = async () => {
      console.log("Polling for verification status...", refId);
      try {
        const res = await axios.get(`${API_BASE}/verification/status/${refId}`);
        if (res.data.success) {
          const status = res.data.data.status;
          setVerificationStatus(status);

          const upperStatus = status ? status.toUpperCase() : "";
          if (upperStatus === 'SUCCESS' || upperStatus === 'AUTHENTICATED' || upperStatus === 'VERIFIED') {
            setTimeout(() => {
              window.location.href = window.location.origin;
            }, 3000);
            setLoading(false);
          } else if (upperStatus === 'PENDING' && attempts < maxAttempts) {
            attempts++;
            setTimeout(3000);
          } else {
            setLoading(false);
            if (upperStatus !== 'PENDING') {
              setError(`Verification failed: ${status}`);
            } else {
              setError('Verification timed out. Please refresh the page to check again.');
            }
          }
        }
      } catch (err) {
        console.error("Poll error:", err);
        setError('Verification check failed');
        setLoading(false);
      }
    };
    poll();
  };

  useEffect(() => {
    let cancelled = false;
    const mountEpoch = authManager.getSessionEpoch();
    const params = new URLSearchParams(window.location.search);
    const refId = params.get('reference_id') || params.get('verification_id');
    const parsedOAuth = parseOAuthParams(window.location.search, window.location.pathname, window.sessionStorage);

    if (LEGAL_ROUTES.has(window.location.pathname)) {
      if (parsedOAuth.clientId) {
        setOauthParams(parsedOAuth);
        setClientId(parsedOAuth.clientId);
        setRedirectUri(parsedOAuth.redirectUri);
        setState(parsedOAuth.state);
        setRegistrationMode(parsedOAuth.registrationMode);
      }
      setIsAuthInitializing(false);
      return;
    }

    // MANUAL ROUTE DETECTION: Check if we are on /verification-complete
    if (window.location.pathname === '/verification-complete' || refId) {
      if (refId) {
        setIsAuthInitializing(false);
        handleVerificationCallback(refId);
        return;
      }
    }

    setOauthParams(parsedOAuth);
    setClientId(parsedOAuth.clientId);
    setRedirectUri(parsedOAuth.redirectUri);
    setState(parsedOAuth.state);
    setRegistrationMode(
      resolveClientAccountRestriction({
        clientConfig: oauthClientConfig,
        clientId: parsedOAuth.clientId,
        urlRegistrationMode: parsedOAuth.registrationMode,
      })
    );

    if (parsedOAuth.clientId) {
      authManager.fetchOAuthClientConfig(parsedOAuth.clientId).then((trustedCfg) => {
        if (cancelled) return;
        setOauthClientConfig(trustedCfg);
        setRegistrationMode(
          resolveClientAccountRestriction({
            clientConfig: trustedCfg,
            clientId: parsedOAuth.clientId,
            urlRegistrationMode: parsedOAuth.registrationMode,
          })
        );
      });
    } else {
      setOauthClientConfig(null);
    }

    // Session Restoration Logic
    const storedToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    const storedRefreshToken = authManager.getActiveRefreshToken();
    const storedUserRaw = localStorage.getItem(STORAGE_KEYS.USER_DATA);
    const storedAccounts = readStoredAccounts();

    // 1. If it's an OAuth flow (clientId present), ensure expired accounts are never presented as active
    if (parsedOAuth.clientId) {
      const isInitialCliksAppFlow = isCliksAppAccountSelection({
        oauthParams: parsedOAuth,
        clientId: parsedOAuth.clientId,
        state: parsedOAuth.state,
      });
      if (isInitialCliksAppFlow) {
        setConfirmedSignedInKeys([]);
        resetCliksAppSelectionFlow();
      }
      setIsAuthInitializing(false);
      const pruned = pruneExpiredSessionsInStorage(localStorage);
      setAccounts(pruned.accounts);

      if (pruned.accounts.length > 0) {
        if (!pruned.accounts.some((acc) => acc.token && acc.token === storedToken)) {
          setAccessToken('');
        }
        setView('account-selection');

        const prevalidateOAuthAccounts = async () => {
          const ordered = [...pruned.accounts].sort((a, b) =>
            (a.token && a.token === storedToken ? -1 : b.token && b.token === storedToken ? 1 : 0)
          );
          for (const acc of ordered) {
            if (
              cancelled ||
              mountEpoch !== authManager.getSessionEpoch() ||
              loginInFlightRef.current ||
              selectAccountInFlightRef.current
            ) {
              return;
            }
            const accKey = getAccountKey(acc);
            if (!accKey) continue;
            const needsTokenCheck = !acc.token || isTokenExpiredOrExpiringSoon(acc.token, 30000);
            if (!needsTokenCheck) {
              if (!isInitialCliksAppFlow) {
                markAccountConfirmedSignedIn(acc.userData || accKey);
              }
              continue;
            }
            try {
              const verified = await authManager.ensureValidAccessTokenForAccount(acc, {
                verifyWithBackend: false,
              });
              if (
                cancelled ||
                mountEpoch !== authManager.getSessionEpoch() ||
                loginInFlightRef.current ||
                selectAccountInFlightRef.current
              ) {
                return;
              }
              setAccounts(readStoredAccounts());
              if (verified?.accessToken && verified.accessToken === localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)) {
                setAccessToken(verified.accessToken);
              }
              if (!isInitialCliksAppFlow) {
                markAccountConfirmedSignedIn(verified?.userData || accKey);
              }
            } catch (err) {
              if (
                cancelled ||
                isCancelledError(err) ||
                mountEpoch !== authManager.getSessionEpoch() ||
                loginInFlightRef.current ||
                selectAccountInFlightRef.current
              ) {
                return;
              }
              if (isGenuineAuthFailure(err)) {
                unmarkAccountConfirmedSignedIn(accKey);
                const remaining = readStoredAccounts();
                setAccounts(remaining);
                if (remaining.length === 0 && !selectAccountInFlightRef.current && !loginInFlightRef.current) {
                  authManager.clearActiveSessionStorage();
                  setAccessToken('');
                  setUseSavedAccount(false);
                  setError(SESSION_EXPIRED_MESSAGE);
                  setView('login-email');
                  return;
                }
              }
            }
          }
        };
        if (!isInitialCliksAppFlow) {
          prevalidateOAuthAccounts();
        }
        return () => {
          cancelled = true;
        };
      }

      if (pruned.hadExpiredSession || (storedToken && storedUserRaw)) {
        authManager.clearActiveSessionStorage();
        setAccessToken('');
        setUseSavedAccount(false);
        setError(SESSION_EXPIRED_MESSAGE);
      }
      setView('login-email');
      return;
    }

    setAccounts(storedAccounts);

    const isStaleMountOrLoginActive = () =>
      cancelled ||
      mountEpoch !== authManager.getSessionEpoch() ||
      loginInFlightRef.current ||
      selectAccountInFlightRef.current;

    const restorableFallbackAccount =
      !storedToken && !storedUserRaw && DASHBOARD_ROUTES.has(window.location.pathname)
        ? storedAccounts.find(hasValidOrRefreshableSession) || null
        : null;

    const effectiveStoredUserRaw =
      storedUserRaw || (restorableFallbackAccount?.userData ? JSON.stringify(restorableFallbackAccount.userData) : '');
    const effectiveStoredToken = storedToken || restorableFallbackAccount?.token || '';
    const effectiveRefreshToken = storedRefreshToken || restorableFallbackAccount?.refreshToken || '';

    // 2. Regular Session Restoration (skip on public landing page '/')
    if ((effectiveStoredToken || effectiveRefreshToken) && effectiveStoredUserRaw && !refId && !parsedOAuth.clientId && !isRootLandingPath(window.location.pathname, window.location.search)) {
      const validateAndRestore = async () => {
        try {
          let parsedUser = null;
          try {
            parsedUser = JSON.parse(effectiveStoredUserRaw);
          } catch {
            if (!isStaleMountOrLoginActive()) {
              handleLogout({ preserveIdentifier: true });
            }
            return;
          }

          if (effectiveStoredToken && !doesTokenMatchAccount(effectiveStoredToken, parsedUser, storedAccounts)) {
            if (isStaleMountOrLoginActive()) return;
            clearExpiredAccountInStorage(localStorage, parsedUser, { removeAccountEntry: true });
            handleLogout({
              errorMessage: SESSION_EXPIRED_MESSAGE,
              preserveIdentifier: true,
            });
            return;
          }

          const hasRefreshSession = Boolean(effectiveRefreshToken && !isTokenStrictlyExpired(effectiveRefreshToken));
          if (!hasRefreshSession && (!effectiveStoredToken || isTokenExpiredOrExpiringSoon(effectiveStoredToken, 0))) {
            if (isStaleMountOrLoginActive()) return;
            clearExpiredAccountInStorage(localStorage, parsedUser, { removeAccountEntry: true });
            handleLogout({
              errorMessage: SESSION_EXPIRED_MESSAGE,
              preserveIdentifier: true,
            });
            return;
          }

          setView('restoring');
          setEmailsLoading(true);

          let activeToken = effectiveStoredToken;
          if (!activeToken || isTokenExpiredOrExpiringSoon(activeToken, 15000)) {
            const refreshed = await authManager.ensureValidAccessTokenForAccount({
              token: activeToken,
              refreshToken: effectiveRefreshToken,
              userData: parsedUser,
            });
            activeToken = refreshed.accessToken;
          }

          if (isStaleMountOrLoginActive()) return;

          // Validate session with /users/me first before firing other protected calls
          const meRes = await axios.get(`${API_BASE}/users/me`, {
            headers: { Authorization: `Bearer ${activeToken}` },
            _sessionEpoch: mountEpoch,
            _suppressSessionExpiredCallback: true,
          });

          if (isStaleMountOrLoginActive()) return;

          const latestToken = authManager.getActiveAccessToken() || activeToken;

          if (meRes.data.success) {
            const profile = meRes.data.data;
            const restoreKey = getAccountKey(profile);
            const res = await axios.get(`${API_BASE}/emails/list`, {
              headers: { Authorization: `Bearer ${latestToken}` },
              _accountKey: restoreKey,
              _sessionEpoch: mountEpoch,
              _suppressSessionExpiredCallback: true,
            });

            if (isStaleMountOrLoginActive() || !isTokenStillActive(latestToken)) return;

            const fetchedEmailsList = res.data.success ? (res.data.data.emails || []) : [];
            setAccessToken(latestToken);
            if (res.data.success) {
              setUserEmails(fetchedEmailsList);
            }
            markAccountConfirmedSignedIn(restoreKey);
            setProfileData(profile);
            syncAuthenticatedAccountMetadata(latestToken, { emails: fetchedEmailsList, profile });
            setFormData(prev => ({
              ...prev,
              identifier: profile.email || profile.username || '',
              firstName: profile.firstName || '',
              lastName: profile.lastName || ''
            }));
            // fetch others in parallel
            fetchSessions(latestToken, { accountKey: restoreKey, suppressSessionExpired: true });
            fetchExternalSessions(latestToken, { accountKey: restoreKey, suppressSessionExpired: true });
            fetchRecoveryInfo(latestToken, { accountKey: restoreKey, suppressSessionExpired: true });
            fetchAuthenticatorAccounts(latestToken, { accountKey: restoreKey, suppressSessionExpired: true });

            navigateAfterAccountAuth(profile, oauthParamsRef.current);
          } else if (!isStaleMountOrLoginActive()) {
            clearExpiredAccountInStorage(localStorage, parsedUser, { removeAccountEntry: true });
            handleLogout({
              errorMessage: SESSION_EXPIRED_MESSAGE,
            });
          }
        } catch (err) {
          if (isStaleMountOrLoginActive() || isCancelledError(err)) return;

          if (isTransientNetworkOrServerError(err) || err.isTransient) {
            // Do NOT log out users for temporary network or server errors
            const latestToken = authManager.getActiveAccessToken() || effectiveStoredToken;
            if (!latestToken) {
              handleLogout({
                errorMessage: SESSION_EXPIRED_MESSAGE,
                preserveIdentifier: true,
              });
              return;
            }
            setAccessToken(latestToken);
            const fallbackUser = safeJsonParseUser(effectiveStoredUserRaw);
            if (fallbackUser) {
              setProfileData(fallbackUser);
            }
            setFormData(prev => ({
              ...prev,
              identifier: fallbackUser?.email || fallbackUser?.username || '',
              firstName: fallbackUser?.firstName || '',
              lastName: fallbackUser?.lastName || ''
            }));
            navigateAfterAccountAuth(fallbackUser, oauthParamsRef.current);
            showAlert('Temporary connection issue. Some data may be unavailable until reconnected.', 'error');
            return;
          }

          if (isGenuineAuthFailure(err)) {
            const parsedUser = safeJsonParseUser(effectiveStoredUserRaw);
            if (parsedUser) {
              clearExpiredAccountInStorage(localStorage, parsedUser, { removeAccountEntry: true });
            }
            handleLogout({
              errorMessage: formatSessionExpiredMessage(err, SESSION_EXPIRED_MESSAGE),
            });
            return;
          }

          handleLogout({
            errorMessage: '',
          });
        } finally {
          if (!cancelled) {
            setEmailsLoading(false);
            setEmailsLoaded(true);
            setIsAuthInitializing(false);
          }
        }
      };
      validateAndRestore();
    } else {
      // Clear any orphaned access token without userData so stale tokens are never reused
      if (storedToken && !storedUserRaw) {
        authManager.clearActiveSessionStorage();
        setAccessToken('');
      }
      setIsAuthInitializing(false);
    }

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (LEGAL_ROUTES.has(location.pathname) || location.pathname === '/verification-complete') {
      return;
    }
    const parsed = parseOAuthParams(location.search, location.pathname, null);
    if (!parsed.clientId) {
      return;
    }
    const isCliksAppNavigation = isCliksAppAccountSelection({
      oauthParams: parsed,
      clientId: parsed.clientId,
      state: parsed.state,
    });
    if (isCliksAppNavigation) {
      resetCliksAppSelectionFlow();
      setConfirmedSignedInKeys([]);
      selectAccountInFlightRef.current = false;
      setSelectingAccountKey('');
      setLoading(false);
    }
    const current = oauthParamsRef.current || {};
    if (
      parsed.clientId === (current.clientId || '') &&
      parsed.state === (current.state || '') &&
      parsed.redirectUri === (current.redirectUri || '') &&
      parsed.prompt === (current.prompt || '')
    ) {
      return;
    }

    let cancelled = false;
    saveOAuthParamsToSession(parsed, window.sessionStorage);
    setOauthParams(parsed);
    setClientId(parsed.clientId);
    setRedirectUri(parsed.redirectUri);
    setState(parsed.state);
    setOauthClientConfig(null);
    resetCliksAppSelectionFlow();
    setRegistrationMode(
      resolveClientAccountRestriction({
        clientId: parsed.clientId,
        urlRegistrationMode: parsed.registrationMode,
      })
    );
    authManager.fetchOAuthClientConfig(parsed.clientId).then((trustedCfg) => {
      if (cancelled) return;
      setOauthClientConfig(trustedCfg);
      setRegistrationMode(
        resolveClientAccountRestriction({
          clientConfig: trustedCfg,
          clientId: parsed.clientId,
          urlRegistrationMode: parsed.registrationMode,
        })
      );
    });
    return () => {
      cancelled = true;
    };
  }, [location.key, location.pathname, location.search]);

  const resetSignupForm = () => {
    setFormData(prev => ({
      ...prev,
      firstName: '',
      lastName: '',
      dob: '',
      username: '',
      emailName: '',
      parentName: '',
      parentEmail: '',
      parentPhone: '',
      parentOtp: '',
      password: '',
      confirmPassword: '',
      businessName: '',
      registrationNumber: ''
    }));
    setError('');
    setParentOtpSent(false);
    setParentVerifiedEmail('');
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === 'parentEmail') {
      setFormData((prev) => ({ ...prev, parentEmail: value, parentOtp: '' }));
      setParentOtpSent(false);
      setParentVerifiedEmail('');
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
    setError('');
  };

  useEffect(() => {
    const fetchSuggestions = async () => {
      const isBusiness = signupType === 'BUSINESS';
      const hasBasicInfo = formData.firstName?.trim().length >= 2 && formData.lastName?.trim();
      const hasDobOrIsBusiness = formData.dob || isBusiness;

      if (hasBasicInfo && hasDobOrIsBusiness) {
        try {
          const res = await axios.get(`${API_BASE}/auth/username-suggestions`, {
            params: {
              firstName: formData.firstName,
              lastName: formData.lastName,
              dob: formData.dob || '2000-01-01',
              mode: signupType
            }
          });
          if (res.data.success) {
            setUsernameSuggestions(res.data.data);
          }
        } catch (err) {
          console.error("Failed to fetch username suggestions", err);
        }
      } else {
        setUsernameSuggestions([]);
      }
    };

    const timer = setTimeout(fetchSuggestions, 500);
    return () => clearTimeout(timer);
  }, [formData.firstName, formData.lastName, formData.dob, signupType]);

  const resolveTokenRequestMeta = (token, explicitAccountKey = '') => {
    const claims = parseJwtClaims(token);
    const claimKey = claims?.userId != null
      ? `id:${claims.userId}`
      : (claims?.sub ? `email:${String(claims.sub).trim().toLowerCase()}` : '');
    return {
      accountKey: explicitAccountKey || claimKey || undefined,
      claims,
    };
  };

  // API CALLS
  const fetchEmails = async (token, { fallbackProfile = null, accountKey = '', suppressSessionExpired = false } = {}) => {
    if (!token) return;
    return performDeduplicatedFetch(emailsInFlightRef, token, async () => {
      setEmailsLoading(true);
      try {
        const { accountKey: resolvedKey } = resolveTokenRequestMeta(token, accountKey);
        const res = await axios.get(`${API_BASE}/emails/list`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: LOGIN_REQUEST_TIMEOUT_MS,
          ...(resolvedKey ? { _accountKey: resolvedKey } : {}),
          ...(suppressSessionExpired ? { _suppressSessionExpiredCallback: true } : {}),
        });
        if (!isTokenStillActive(token)) return;
        if (res.data.success) {
          const emailsList = res.data.data.emails || [];
          setUserEmails(emailsList);
          const safeProfile =
            fallbackProfile ||
            (profileData && isSameAccountEntry({ userData: profileData }, { token }) ? profileData : null);
          if (safeProfile) {
            syncAuthenticatedAccountMetadata(token, { emails: emailsList, profile: safeProfile });
          }
        }
      } catch (err) {
        if (!isCancelledError(err)) {
          console.error("Failed to fetch emails", err?.response?.status || err?.message);
        }
      } finally {
        if (isTokenStillActive(token)) {
          setEmailsLoading(false);
          setEmailsLoaded(true);
        }
      }
    });
  };

  const fetchSessions = async (token, { accountKey = '', suppressSessionExpired = false } = {}) => {
    if (!token) return;
    return performDeduplicatedFetch(sessionsInFlightRef, token, async () => {
      try {
        const { accountKey: resolvedKey } = resolveTokenRequestMeta(token, accountKey);
        const res = await axios.get(`${API_BASE}/auth/sessions`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: LOGIN_REQUEST_TIMEOUT_MS,
          ...(resolvedKey ? { _accountKey: resolvedKey } : {}),
          ...(suppressSessionExpired ? { _suppressSessionExpiredCallback: true } : {}),
        });
        if (!isTokenStillActive(token)) return;
        if (res.data.success) {
          setSessions(res.data.data);
        }
      } catch (err) {
        if (!isCancelledError(err)) {
          console.error("Failed to fetch sessions", err?.response?.status || err?.message);
        }
      }
    });
  };

  const fetchExternalSessions = async (token, { accountKey = '', suppressSessionExpired = false } = {}) => {
    if (!token) return;
    return performDeduplicatedFetch(externalSessionsInFlightRef, token, async () => {
      const reqSeq = ++externalSessionsReqSeqRef.current;
      try {
        const { accountKey: resolvedKey } = resolveTokenRequestMeta(token, accountKey);
        const res = await axios.get(`${API_BASE}/auth/sessions/external`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: LOGIN_REQUEST_TIMEOUT_MS,
          ...(resolvedKey ? { _accountKey: resolvedKey } : {}),
          ...(suppressSessionExpired ? { _suppressSessionExpiredCallback: true } : {}),
        });
        if (reqSeq !== externalSessionsReqSeqRef.current || !isTokenStillActive(token)) {
          return;
        }
        if (res.data.success) {
          setExternalSessions(filterActiveExternalSessions(res.data.data));
        }
      } catch (err) {
        if (!isCancelledError(err)) {
          console.error("Failed to fetch external sessions", err?.response?.status || err?.message);
        }
      }
    });
  };

  const handleRevokeSession = async (sessionId) => {
    setLoading(true);
    try {
      const res = await axios.delete(`${API_BASE}/auth/sessions/${sessionId}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.data.success) {
        fetchSessions(accessToken);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to revoke session');
    } finally {
      setLoading(false);
    }
  };

  const handleRevokeExternalSession = async (sessionId) => {
    const idKey = String(sessionId ?? '');
    if (!idKey || revokeExternalInFlightRef.current.has(idKey)) {
      return false;
    }
    revokeExternalInFlightRef.current.add(idKey);
    setLoading(true);
    setError('');
    try {
      const res = await axios.delete(`${API_BASE}/auth/sessions/external/${sessionId}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.data.success) {
        externalSessionsReqSeqRef.current += 1;
        setExternalSessions((prev) => removeRevokedExternalSessionFromList(prev, sessionId));
        await fetchExternalSessions(accessToken);
        showAlert("Application access revoked successfully");
        return true;
      }
      setError(res.data?.message || 'Failed to revoke application access');
      return false;
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to revoke application access');
      return false;
    } finally {
      revokeExternalInFlightRef.current.delete(idKey);
      setLoading(false);
    }
  };

  const handleMakePrimary = async (emailId) => {
    if (profileData?.accountType === 'PUBLIC' || profileData?.accountType === 'PERSONAL') {
      setLoading(true);
      try {
        const res = await axios.post(
          `${API_BASE}/verification/initiate/${emailId}`,
          {},
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (res.data.success && res.data.data.redirectUrl) {
          window.location.href = res.data.data.redirectUrl;
        } else {
          setError(res.data.message || 'Verification redirect failed');
          setLoading(false);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to initiate verification');
        setLoading(false);
      }
    } else {
      setBusinessTypeData({ emailId });
      setError('');
      setShowBusinessTypeModal(true);
    }
  };

  const handleFetchGstins = async () => {
    const panValidation = validatePanFormat(panData.panNumber);
    if (!panValidation.valid) {
      setError(panValidation.error);
      setFetchedGstins([]);
      return;
    }
    setFetchingGstins(true);
    setError('');
    setPanData((prev) => ({ ...prev, panNumber: panValidation.normalized }));
    try {
      const response = await axios.get(
        `${API_BASE}/verification/fetch-gstins?pan=${encodeURIComponent(panValidation.normalized)}`,
        {
          headers: { 'Authorization': `Bearer ${accessToken}` },
          _suppressSessionExpiredCallback: true,
        }
      );

      const data = response.data;
      if (data.success && data.data && data.data.length > 0) {
        setFetchedGstins(data.data);
        if (data.data.length === 1) {
          setPanData((prev) => ({ ...prev, panNumber: panValidation.normalized, gstin: data.data[0].gstin }));
        }
      } else {
        setError(data.message || 'No active GSTINs found for this PAN.');
        setFetchedGstins([]);
      }
    } catch (err) {
      const errMsg = formatPanGstVerificationError(err);
      setError(errMsg || GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE);
      setFetchedGstins([]);
    } finally {
      setFetchingGstins(false);
    }
  };

  const handleVerifyPan = async (e) => {
    e.preventDefault();
    const panValidation = validatePanFormat(panData.panNumber);
    if (!panValidation.valid) {
      setError(panValidation.error);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const cleanGstin = typeof panData.gstin === 'string' ? panData.gstin.trim().toUpperCase() : '';
      const cleanName = typeof panData.panName === 'string' ? panData.panName.trim() : '';
      const res = await axios.post(
        `${API_BASE}/verification/verify-pan/${panData.emailId}`,
        { pan: panValidation.normalized, name: cleanName, gstin: cleanGstin },
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          _suppressSessionExpiredCallback: true,
        }
      );
      if (res.data.success) {
        setShowPanModal(false);
        showAlert("PAN verified successfully. Email is now primary.");
        await fetchEmails(accessToken);
        setProfileData((prev) => (prev ? { ...prev, isPrimary: true } : prev));
        syncAuthenticatedAccountMetadata(accessToken, {
          profile: profileData ? { ...profileData, isPrimary: true } : { isPrimary: true },
        });
      }
    } catch (err) {
      setError(formatPanGstVerificationError(err) || GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE);
    } finally {
      setLoading(false);
    }
  };

  const handleBusinessTypeSelect = (type) => {
    setShowBusinessTypeModal(false);
    setError('');
    if (type === 'Sole Proprietorship') {
      setGstData({ gstin: '', emailId: businessTypeData.emailId });
      setShowGstModal(true);
    } else {
      setPanData({ panNumber: '', panName: '', gstin: '', emailId: businessTypeData.emailId });
      setFetchedGstins([]);
      setShowPanModal(true);
    }
  };

  const handleVerifyGst = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (gstVerifyInFlightRef.current) {
      return { success: false, inFlight: true };
    }

    const validation = validateGstinFormat(gstData.gstin);
    if (!validation.valid) {
      setError(validation.error);
      return { success: false, error: validation.error };
    }

    let tokenToUse = authManager.getActiveAccessToken() || accessToken;
    if (!tokenToUse) {
      try {
        const activeUser = authManager.getActiveUserData() || profileData;
        const activeRefresh = authManager.getActiveRefreshToken();
        if (activeUser && activeRefresh) {
          const refreshed = await authManager.ensureValidAccessTokenForAccount({
            token: '',
            refreshToken: activeRefresh,
            userData: activeUser,
          });
          tokenToUse = refreshed?.accessToken || '';
        }
      } catch {
        tokenToUse = '';
      }
    }

    if (!tokenToUse) {
      setError(GST_ERROR_MESSAGES.AUTH_FAILURE);
      return { success: false, error: GST_ERROR_MESSAGES.AUTH_FAILURE };
    }

    if (gstData.emailId == null || String(gstData.emailId).trim() === '') {
      setError(GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE);
      return { success: false, error: GST_ERROR_MESSAGES.SERVICE_UNAVAILABLE };
    }

    gstVerifyInFlightRef.current = true;
    setLoading(true);
    setError('');
    setGstData((prev) => ({ ...prev, gstin: validation.normalized }));
    try {
      const data = await verifyGstinRequest({
        axiosInstance: axios,
        apiBase: API_BASE,
        emailId: gstData.emailId,
        gstin: validation.normalized,
        accessToken: tokenToUse,
      });

      const latestToken = authManager.getActiveAccessToken() || tokenToUse;
      setShowGstModal(false);
      showAlert(data?.message || 'GSTIN verified successfully. Email is now primary.');
      await fetchEmails(latestToken);
      setProfileData((prev) => (prev ? { ...prev, isPrimary: true } : prev));
      syncAuthenticatedAccountMetadata(latestToken, {
        profile: profileData ? { ...profileData, isPrimary: true } : { isPrimary: true },
      });
      return { success: true };
    } catch (err) {
      const errMsg = formatGstinVerificationError(err);
      if (errMsg) {
        setError(errMsg);
      }
      return { success: false, error: errMsg };
    } finally {
      gstVerifyInFlightRef.current = false;
      setLoading(false);
    }
  };


  const fetchRecoveryInfo = async (token, { accountKey = '', suppressSessionExpired = false } = {}) => {
    if (!token) return { success: false, data: null };
    return performDeduplicatedFetch(recoveryInfoInFlightRef, token, async () => {
      try {
        const { accountKey: resolvedKey } = resolveTokenRequestMeta(token, accountKey);
        const res = await axios.get(`${API_BASE}/users/recovery`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: LOGIN_REQUEST_TIMEOUT_MS,
          ...(resolvedKey ? { _accountKey: resolvedKey } : {}),
          ...(suppressSessionExpired ? { _suppressSessionExpiredCallback: true } : {}),
        });
        if (!isTokenStillActive(token)) return { success: false, data: null };
        if (res.data.success) {
          setRecoveryInfo(res.data.data);
          return { success: true, data: res.data.data };
        }
        return { success: false, data: null };
      } catch (err) {
        if (!isCancelledError(err)) {
          console.error("Failed to fetch recovery info", err?.response?.status || err?.message);
        }
        return { success: false, data: null };
      }
    });
  };

  const authenticatorAccounts = filterAuthenticatorAccountsForSession({
    items: authenticatorAccountsState.items,
    ownerToken: authenticatorAccountsState.ownerToken,
    activeToken: accessToken,
    ownerUserId: authenticatorAccountsState.ownerUserId,
    activeUserId: profileData?.userId ?? profileData?.id ?? null,
  });

  const setAuthenticatorAccounts = (updater) => {
    setAuthenticatorAccountsState((prev) => {
      const activeUserId = profileData?.userId ?? profileData?.id ?? null;
      const currentItems = filterAuthenticatorAccountsForSession({
        items: prev.items,
        ownerToken: prev.ownerToken,
        activeToken: accessToken,
        ownerUserId: prev.ownerUserId,
        activeUserId,
      });
      const nextItems = typeof updater === 'function' ? updater(currentItems) : updater;
      return {
        ownerToken: accessToken,
        ownerUserId: activeUserId,
        items: dedupeAuthenticatorAccounts(nextItems),
      };
    });
  };

  const fetchAuthenticatorAccounts = async (token, { force = false, accountKey = '', suppressSessionExpired = false } = {}) => {
    if (!token) return;
    if (!force && authAccountsInFlightRef.current.token === token && authAccountsInFlightRef.current.promise) {
      return authAccountsInFlightRef.current.promise;
    }

    const reqSeq = ++authAccountsReqSeqRef.current;
    const { accountKey: resolvedKey } = resolveTokenRequestMeta(token, accountKey);
    const requestPromise = (async () => {
      try {
        const res = await axios.get(`${API_BASE}/users/2fa/accounts`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: LOGIN_REQUEST_TIMEOUT_MS,
          ...(resolvedKey ? { _accountKey: resolvedKey } : {}),
          ...(suppressSessionExpired ? { _suppressSessionExpiredCallback: true } : {}),
        });
        if (reqSeq !== authAccountsReqSeqRef.current || !isTokenStillActive(token)) {
          return;
        }
        if (res.data.success) {
          setAuthenticatorAccountsState({
            ownerToken: token,
            ownerUserId: profileData?.userId ?? profileData?.id ?? null,
            items: dedupeAuthenticatorAccounts(res.data.data),
          });
        }
      } catch (err) {
        if (!isCancelledError(err)) {
          console.error("Failed to fetch authenticator accounts", err?.response?.status || err?.message);
        }
      } finally {
        if (authAccountsInFlightRef.current.promise === requestPromise) {
          authAccountsInFlightRef.current = { token: '', promise: null };
        }
      }
    })();

    authAccountsInFlightRef.current = { token, promise: requestPromise };
    return requestPromise;
  };

  const handleDeleteAuthenticatorAccount = async (id) => {
    if (!window.confirm("Are you sure you want to delete this authenticator account?")) {
      return false;
    }
    setLoading(true);
    setError('');
    try {
      const res = await axios.delete(`${API_BASE}/users/2fa/accounts/${id}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.data.success) {
        await fetchAuthenticatorAccounts(accessToken, { force: true });
        showAlert("Authenticator account deleted successfully");
        return true;
      }
      return false;
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete authenticator account");
      return false;
    } finally {
      setLoading(false);
    }
  };



  const handleProcessQR = (text) => {
    if (text.startsWith('otpauth://')) {
      try {
        const url = new URL(text);
        const name = decodeURIComponent(url.pathname.split(':').pop() || 'New Account');
        const secret = url.searchParams.get('secret');
        if (secret) {
          handleAddAuthenticatorAccount(name, secret);
        }
      } catch (e) {
        setError("Invalid QR Code format");
      }
    } else {
      // Assume raw secret
      setManualAuthData({ ...manualAuthData, secret: text });
      setAddAuthMode('manual');
    }
  };

  const handleAddAuthenticatorAccount = async (name, secret) => {
    try {
      const res = await axios.post(`${API_BASE}/users/2fa/accounts`, {
        name, secret
      }, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.data.success) {
        setShowAddAuthModal(false);
        await fetchAuthenticatorAccounts(accessToken, { force: true });
        setManualAuthData({ name: '', secret: '' });
      }
    } catch (err) {
      setError("Failed to add account");
    }
  };

  const handleEnable2FA = async () => {
    setLoading(true);
    setError('');
    let secret = '';
    let qrCodeUrl = '';

    try {
      const res = await axios.post(`${API_BASE}/users/2fa/setup`, {}, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.data?.success && res.data?.data) {
        secret = res.data.data.secret || '';
        qrCodeUrl = res.data.data.qrCodeUrl || '';
      }
    } catch (err) {
      console.warn("Backend 2fa/setup endpoint unavailable, generating local secret:", err);
    }

    if (!secret && qrCodeUrl && qrCodeUrl.startsWith('otpauth://')) {
      try {
        const parsed = new URL(qrCodeUrl);
        const urlSec = parsed.searchParams.get('secret');
        if (urlSec) secret = urlSec;
      } catch (e) {}
    }

    let cleanSecret = secret ? secret.replace(/\s+/g, '').toUpperCase() : '';
    if (!cleanSecret) {
      cleanSecret = new OTPAuth.Secret({ size: 20 }).base32;
    }

    const userAccount = profileData?.email || formData?.identifier || 'User';
    const issuer = 'B2Auth';
    const canonicalQrUri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(userAccount)}?secret=${cleanSecret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

    setSetup2FAData({
      secret: cleanSecret,
      qrCodeUrl: canonicalQrUri
    });
    setSetup2FACode('');
    setShowSetup2FAModal(true);
    setLoading(false);
  };

  const handleCancel2FASetup = () => {
    setShowSetup2FAModal(false);
    setSetup2FACode('');
    setError('');
    setSetup2FAData({ secret: '', qrCodeUrl: '' });
  };

  const handleVerifyAndEnable2FA = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!setup2FACode || setup2FACode.trim().length !== 6) {
      setError('Please enter a valid 6-digit verification code.');
      return false;
    }
    setLoading(true);
    setError('');

    const code = setup2FACode.trim();
    const cleanSecret = (setup2FAData.secret || '').replace(/\s+/g, '').toUpperCase();

    // Verify TOTP according to standard RFC 6238 configuration
    let isValid = false;
    try {
      const totp = new OTPAuth.TOTP({
        issuer: "B2Auth",
        label: profileData?.email || formData?.identifier || 'User',
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(cleanSecret),
      });
      // window: 1 allows delta -1 (previous 30s), delta 0 (current 30s), delta +1 (next 30s) to account for clock drift
      const delta = totp.validate({ token: code, window: 1 });
      isValid = delta !== null;
    } catch (totpErr) {
      console.error("TOTP validation error:", totpErr);
    }

    if (!isValid) {
      setError('Invalid verification code. Please try again.');
      setLoading(false);
      return false;
    }

    // Code is valid! Attempt to notify backend
    try {
      await axios.post(`${API_BASE}/users/2fa/verify`, {
        code: code,
        secret: cleanSecret
      }, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
    } catch (backendErr) {
      console.warn("Backend 2fa/verify notice:", backendErr);
    }

    // Persist verified status in application state
    setProfileData(prev => prev ? ({ ...prev, twoFactorEnabled: true }) : { twoFactorEnabled: true });
    setSettingsData(prev => prev ? ({ ...prev, twoFactorEnabled: true }) : { twoFactorEnabled: true });

    // Backend POST /users/2fa/verify already creates/syncs the "BNX Auth (<email>)" registration;
    // fetch the authoritative list once instead of calling POST /users/2fa/accounts a second time.
    if (accessToken) {
      await fetchAuthenticatorAccounts(accessToken, { force: true });
      fetchFullProfile(accessToken);
    }

    showAlert("2-Step Verification has been enabled successfully.");
    setLoading(false);
    return true;
  };

  const handleDisable2FA = async (verificationInput = null) => {
    if (disable2FAInFlightRef.current) {
      return { success: false, inFlight: true };
    }
    if (!accessToken) {
      const msg = 'Session expired. Please log in again.';
      setError(msg);
      return { success: false, error: msg };
    }

    const validation = buildDisableTwoFactorPayload(verificationInput || {});
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    disable2FAInFlightRef.current = true;
    setLoading(true);
    setError('');
    try {
      const data = await disableTwoFactorRequest({
        axiosInstance: axios,
        apiBase: API_BASE,
        accessToken,
        payload: validation.payload,
      });

      // Prevent any in-flight profile/settings request started before disable from restoring stale state
      profileReqSeqRef.current += 1;
      setProfileData(prev => prev ? ({ ...prev, twoFactorEnabled: false }) : { twoFactorEnabled: false });
      setSettingsData(prev => prev ? ({ ...prev, twoFactorEnabled: false }) : { twoFactorEnabled: false });

      await Promise.all([
        fetchAuthenticatorAccounts(accessToken, { force: true }),
        fetchFullProfile(accessToken),
      ]);

      const successMsg = data?.message || '2-Step Verification has been disabled.';
      showAlert(successMsg);
      return { success: true, message: successMsg };
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to disable 2-Step Verification';
      setError(errMsg);
      return { success: false, error: errMsg };
    } finally {
      disable2FAInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleChangePassword = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (changePasswordInFlightRef.current) {
      return { success: false, inFlight: true };
    }

    const validation = validateChangePasswordForm(passwordForm);
    if (!validation.valid) {
      setError(validation.error);
      return { success: false, error: validation.error };
    }

    const tokenToUse = authManager.getActiveAccessToken() || accessToken;
    changePasswordInFlightRef.current = true;
    setLoading(true);
    setError('');
    try {
      const data = await submitChangePasswordRequest({
        axiosInstance: axios,
        apiBase: API_BASE,
        accessToken: tokenToUse,
        oldPassword: passwordForm.oldPassword,
        newPassword: passwordForm.newPassword,
        confirmPassword: passwordForm.confirmPassword,
      });
      setShowChangePasswordModal(false);
      setPasswordForm({ ...INITIAL_PASSWORD_FORM });
      showAlert(data?.message || 'Password changed successfully');
      return { success: true };
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to change password';
      setError(errMsg);
      return { success: false, error: errMsg };
    } finally {
      changePasswordInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleForgotInModal = () => {
    authManager.cancelPendingRequests('Entered account recovery from modal');
    setShowChangePasswordModal(false);
    setPasswordForm({ ...INITIAL_PASSWORD_FORM });
    setError('');
    const email = profileData?.email || formData.identifier;
    setFormData(prev => ({ ...prev, identifier: email }));
    navigate(`/login${buildOAuthSearchString(oauthParamsRef.current)}`);
    handleForgotPasswordClickWithEmail(email);
  };

  const handleForgotPasswordClickWithEmail = async (email) => {
    if (forgotOptionsInFlightRef.current) return;
    forgotOptionsInFlightRef.current = true;
    setLoading(true);
    setError('');
    try {
      const { identifier: normalizedId, options } = await fetchForgotPasswordOptions({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: email,
      });
      setFormData(prev => ({ ...prev, identifier: normalizedId, otp: '' }));
      setRecoveryOptions(options);
      setView('forgot-password-options');
    } catch (err) {
      if (!isCancelledError(err)) {
        setError(formatRecoveryError(err, 'options'));
        setView('forgot-password-identifier');
      }
    } finally {
      forgotOptionsInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleUpdateRecovery = async (e, draftPayload = null) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }

    const candidateEmail = draftPayload ? (draftPayload.recoveryEmail ?? '') : (recoveryInfo.recoveryEmail ?? '');
    const candidatePhone = draftPayload ? (draftPayload.phoneNumber ?? '') : (recoveryInfo.phoneNumber ?? '');
    const candidateCountryCode =
      draftPayload?.countryCode ||
      parseStoredRecoveryPhone(candidatePhone, recoveryInfo?.countryCode).countryCode;

    const currentAccountEmails = [
      profileData?.email,
      ...(Array.isArray(userEmails) ? userEmails.map((item) => item?.emailAddress || item?.email) : []),
    ].filter(Boolean);

    const validation = validateRecoveryForm({
      recoveryEmail: candidateEmail,
      phoneNumber: candidatePhone,
      countryCode: candidateCountryCode,
      currentAccountEmails,
    });

    if (!validation.valid) {
      return { success: false, errors: validation.errors };
    }

    const payload = buildRecoveryUpdatePayload(validation);

    setLoading(true);
    try {
      const res = await axios.patch(`${API_BASE}/users/recovery`, payload, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.data?.success) {
        const refreshResult = await fetchRecoveryInfo(accessToken);
        const persistedData = refreshResult?.success && refreshResult.data
          ? refreshResult.data
          : (res.data?.data && typeof res.data.data === 'object' ? res.data.data : null);

        if (validation.sanitized.nationalNumber) {
          if (!persistedData) {
            const errMsg = 'Unable to verify saved phone number and country code from the server.';
            setError(errMsg);
            return { success: false, serverError: errMsg };
          }

          const phoneVerification = verifySavedRecoveryPhone({
            savedPhoneNumber: persistedData.phoneNumber,
            savedCountryCode: persistedData.countryCode,
            expectedCountryCode: validation.sanitized.countryCode,
            expectedNationalNumber: validation.sanitized.nationalNumber,
          });

          if (!phoneVerification.valid) {
            const errMsg = phoneVerification.error || 'Selected country code could not be saved.';
            setError(errMsg);
            return { success: false, serverError: errMsg };
          }
        }

        setRecoveryInfo((prev) => ({
          ...prev,
          ...(persistedData || {
            recoveryEmail: payload.recoveryEmail || prev.recoveryEmail,
            phoneNumber: payload.phoneNumber || prev.phoneNumber,
            ...(payload.countryCode ? { countryCode: payload.countryCode } : {}),
          }),
        }));
        setIsEditingRecovery(false);
        const successMsg = res.data?.message || 'Recovery information updated successfully.';
        showAlert(successMsg, 'success');
        return { success: true, message: successMsg };
      }
      const errMsg = res.data?.message || 'Failed to update recovery info';
      setError(errMsg);
      return { success: false, serverError: errMsg };
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to update recovery info';
      setError(errMsg);
      return { success: false, serverError: errMsg };
    } finally {
      setLoading(false);
    }
  };

  const resolveTrustedClientRestriction = async (targetClientId, fallbackUrlMode = '') => {
    const cleanId = typeof targetClientId === 'string' ? targetClientId.trim() : '';
    let trustedCfg = oauthClientConfig;
    if (cleanId && (!trustedCfg || trustedCfg.clientId !== cleanId)) {
      trustedCfg = await authManager.fetchOAuthClientConfig(cleanId);
      if (trustedCfg) {
        setOauthClientConfig(trustedCfg);
      }
    }
    const resolved = resolveClientAccountRestriction({
      clientConfig: trustedCfg,
      clientId: cleanId,
      urlRegistrationMode: fallbackUrlMode,
    });
    setRegistrationMode(resolved);
    return resolved;
  };

  const finalizeAuthenticatedSession = async (authData, { isRecoveryFallback = false, expectedIdentifier = '' } = {}) => {
    const token = authData?.accessToken;
    const refreshToken = authData?.refreshToken || '';
    const userAccountType = authData?.accountType;
    const currentOAuth = oauthParamsRef.current;
    const activeClientId = currentOAuth.clientId || clientId;
    const activeRedirectUri = currentOAuth.redirectUri || redirectUri;
    const activeState = currentOAuth.state ?? state;
    const cliksFlowIdAtStart = cliksAppFlowIdRef.current;

    if (!token) {
      setError('Authentication failed. Missing access token.');
      return false;
    }

    const storedSnapshot = readStoredAccounts();
    const identityCheck = validateAuthenticatedIdentity(authData, {
      expectedIdentifier: expectedIdentifier || pendingLoginIdentifierRef.current,
      allAccounts: storedSnapshot,
    });
    if (!identityCheck.valid) {
      setError(identityCheck.reason || 'Authenticated account identity mismatch. Please try again.');
      return false;
    }

    const activeRestriction = await resolveTrustedClientRestriction(
      activeClientId,
      currentOAuth.registrationMode || registrationMode
    );

    if (activeRestriction === 'business' && userAccountType !== 'BUSINESS') {
      setError('This application requires a Business account.');
      return false;
    }

    if (activeRestriction === 'child' && userAccountType !== 'CHILD') {
      setError('This application is restricted to Child accounts.');
      return false;
    }

    const accountUserData = buildAccountUserDataFromLogin(authData, identityCheck.claims);

    const resolvedAccountKey = getAccountKey(accountUserData);
    const loginEpoch = authManager.getSessionEpoch();
    pendingLoginIdentifierRef.current = '';
    previousActiveSessionRef.current = null;
    setTempToken('');

    if (authData.email) {
      localStorage.setItem(STORAGE_KEYS.LAST_IDENTIFIER, authData.email);
    }

    saveAccount(token, accountUserData, refreshToken, {
      accessTokenExpiresIn: authData.accessTokenExpiresIn,
      refreshTokenExpiresIn: authData.refreshTokenExpiresIn,
      preserveExistingRefreshToken: false,
    });

    const isB2AuthFlow = !window.location.hostname.includes('bnxmail.com');

    if (activeClientId === 'account-ui' && activeRedirectUri) {
      markAccountConfirmedSignedIn(resolvedAccountKey);
      setAccessToken(token);
      window.location.href = buildAccountTokenRedirectUrl(activeRedirectUri, token);
      return true;
    }

    if (activeClientId && activeRedirectUri) {
      const isCliksAppFlow = isCliksAppAccountSelection({
        oauthClientConfig,
        oauthParams: currentOAuth,
        clientId: activeClientId,
        state: activeState,
      });
      try {
        const authResult = await authManager.authorizeOAuth({
          clientId: activeClientId,
          redirectUri: activeRedirectUri,
          state: activeState,
          token,
          refreshToken,
          userData: accountUserData,
        });
        if (loginEpoch !== authManager.getSessionEpoch()) {
          return false;
        }
        if (isCliksAppFlow) {
          confirmCliksAppSelectionFlowSignedIn(cliksFlowIdAtStart, resolvedAccountKey);
        } else {
          markAccountConfirmedSignedIn(resolvedAccountKey);
        }
        setAccessToken(authResult?.session?.accessToken || token);
        window.location.href = authResult.redirectUrl;
        return true;
      } catch (authErr) {
        resetCliksAppSelectionFlow();
        if (isCancelledError(authErr) || loginEpoch !== authManager.getSessionEpoch()) {
          return false;
        }
        if (isGenuineAuthFailure(authErr)) {
          authManager.clearActiveSessionStorage();
          unmarkAccountConfirmedSignedIn(resolvedAccountKey);
          setAccounts(readStoredAccounts());
          setAccessToken('');
        }
        const classified = classifyAuthRequestError(authErr);
        console.error('SSO Authorization Error:', classified.status || classified.kind, classified.message);
        setError(classified.message);
        return false;
      }
    }

    if (activeClientId && !activeRedirectUri) {
      setError('Invalid OAuth request: missing redirect_uri.');
      return false;
    }

    if (isB2AuthFlow || isRecoveryFallback) {
      const verifyIncompleteRecoverySession = async (currentToken, currentProfile) => {
        let verifiedToken = currentToken;
        const verifyNewSessionWithMe = () =>
          axios.get(`${API_BASE}/users/me`, {
            headers: { Authorization: `Bearer ${verifiedToken}` },
            timeout: LOGIN_REQUEST_TIMEOUT_MS,
            _accountKey: resolvedAccountKey,
            _expectedUserData: accountUserData,
            _sessionEpoch: loginEpoch,
            _suppressSessionExpiredCallback: true,
          });

        try {
          const meRes = await verifyNewSessionWithMe();
          if (loginEpoch !== authManager.getSessionEpoch()) {
            return { ok: false };
          }

          if (!meRes?.data?.success || !meRes?.data?.data) {
            authManager.clearActiveSessionStorage();
            unmarkAccountConfirmedSignedIn(resolvedAccountKey);
            setAccessToken('');
            setError('Unable to verify your login session. Please try again.');
            return { ok: false };
          }

          const profile = meRes.data.data;
          if (!isSameAccountEntry({ userData: accountUserData, token: verifiedToken }, profile)) {
            const updated = clearExpiredAccountInStorage(localStorage, accountUserData, { removeAccountEntry: true });
            authManager.clearActiveSessionStorage();
            unmarkAccountConfirmedSignedIn(resolvedAccountKey);
            setAccounts(updated);
            setAccessToken('');
            setError('Authenticated account identity mismatch. Please try again.');
            return { ok: false };
          }

          const latestActiveToken = authManager.getActiveAccessToken();
          if (latestActiveToken && (!resolvedAccountKey || doesTokenMatchAccount(latestActiveToken, accountUserData, readStoredAccounts()))) {
            verifiedToken = latestActiveToken;
          }
          if (!isTokenStillActive(verifiedToken)) {
            return { ok: false };
          }

          return {
            ok: true,
            token: verifiedToken,
            profile: { ...currentProfile, ...profile },
          };
        } catch (meErr) {
          if (isCancelledError(meErr) || loginEpoch !== authManager.getSessionEpoch()) {
            return { ok: false };
          }
          if (isGenuineAuthFailure(meErr) || meErr?.response?.status === 403) {
            const updated = clearExpiredAccountInStorage(localStorage, accountUserData, { removeAccountEntry: true });
            setAccounts(updated);
          } else {
            authManager.clearActiveSessionStorage();
          }
          unmarkAccountConfirmedSignedIn(resolvedAccountKey);
          setAccessToken('');
          const classified = classifyAuthRequestError(meErr);
          setError(classified.message || 'Unable to verify your login session. Please try again.');
          return { ok: false };
        }
      };

      return runDirectDashboardLoginCompletion({
        authData,
        initialToken: token,
        initialProfile: accountUserData,
        isRecoveryFallback,
        verifyWithMe: verifyIncompleteRecoverySession,
        isSessionActive: (activeTok) =>
          loginEpoch === authManager.getSessionEpoch() && isTokenStillActive(activeTok),
        commitSession: (activeTok, verifiedProfile) => {
          const verifiedKey = getAccountKey(verifiedProfile) || resolvedAccountKey;
          markAccountConfirmedSignedIn(verifiedKey);
          setAccessToken(activeTok);
          setProfileData(verifiedProfile);
          setFormData(prev => ({
            ...prev,
            identifier: verifiedProfile.email || authData.email || prev.identifier,
            firstName: verifiedProfile.firstName || authData.firstName || '',
            lastName: verifiedProfile.lastName || authData.lastName || '',
            password: '',
            otp: '',
          }));
        },
        navigateAfterLogin: (verifiedProfile) => {
          navigateAfterAccountAuth(verifiedProfile, currentOAuth);
        },
        fetchEssentialEmails: (activeTok, verifiedProfile) => {
          const verifiedKey = getAccountKey(verifiedProfile) || resolvedAccountKey;
          return fetchEmails(activeTok, {
            fallbackProfile: verifiedProfile,
            accountKey: verifiedKey,
            suppressSessionExpired: true,
          });
        },
        hydrateSecondaryDashboard: (activeTok, verifiedProfile) => {
          const verifiedKey = getAccountKey(verifiedProfile) || resolvedAccountKey;
          return Promise.allSettled([
            fetchSessions(activeTok, { accountKey: verifiedKey, suppressSessionExpired: true }),
            fetchExternalSessions(activeTok, { accountKey: verifiedKey, suppressSessionExpired: true }),
            fetchRecoveryInfo(activeTok, { accountKey: verifiedKey, suppressSessionExpired: true }),
            fetchAuthenticatorAccounts(activeTok, { accountKey: verifiedKey, suppressSessionExpired: true }),
          ]);
        },
      });
    }

    markAccountConfirmedSignedIn(resolvedAccountKey);
    setAccessToken(token);
    window.location.href = 'https://mail.bnxmail.com';
    return true;
  };

  const handleSelectAccount = async (account) => {
    if (selectAccountInFlightRef.current) return;
    if (!account?.userData) return;

    const { userData } = account;
    const currentOAuth = oauthParamsRef.current;
    const activeClientId = currentOAuth.clientId || clientId;
    const activeRedirectUri = currentOAuth.redirectUri || redirectUri;
    const activeState = currentOAuth.state ?? state;
    const rowSelectionKey = getAccountKey(account) || userData.email || '__selecting__';
    const cliksFlowIdAtStart = cliksAppFlowIdRef.current;

    selectAccountInFlightRef.current = true;
    setSelectingAccountKey(rowSelectionKey);
    setLoading(true);
    let selectEpoch = authManager.getSessionEpoch();

    try {
      setError('');

      // Cancel any pending requests belonging to a previously active account
      authManager.cancelPendingRequests('Switching to selected account');
      selectEpoch = authManager.getSessionEpoch();
      const preliminaryRestriction = resolveClientAccountRestriction({
        clientConfig: oauthClientConfig,
        clientId: activeClientId,
        urlRegistrationMode: currentOAuth.registrationMode || registrationMode,
      });

      if (preliminaryRestriction === 'business' && userData.accountType && userData.accountType !== 'BUSINESS') {
        setError('This application requires a Business account.');
        return;
      }

      if (preliminaryRestriction === 'child' && userData.accountType && userData.accountType !== 'CHILD') {
        setError('This application is restricted to Child accounts.');
        return;
      }

      const [activeRestriction, validSession] = await Promise.all([
        resolveTrustedClientRestriction(
          activeClientId,
          currentOAuth.registrationMode || registrationMode
        ),
        authManager.ensureValidAccessTokenForAccount(account, {
          verifyWithBackend: Boolean(activeClientId),
        }),
      ]);
      if (selectEpoch !== authManager.getSessionEpoch()) {
        return;
      }

      const activeToken = validSession.accessToken;
      const activeRefresh = validSession.refreshToken;
      const resolvedUser =
        activeClientId
          ? (validSession.userData || userData)
          : await resolveSelectedAccountProfile(validSession, validSession.userData || userData, {
              sessionEpoch: selectEpoch,
            });
      if (selectEpoch !== authManager.getSessionEpoch()) {
        return;
      }
      if (Array.isArray(validSession.accounts) && resolvedUser === (validSession.userData || userData)) {
        setAccounts(validSession.accounts);
      }

      if (activeRestriction === 'business' && resolvedUser.accountType !== 'BUSINESS') {
        setError('This application requires a Business account.');
        return;
      }

      if (activeRestriction === 'child' && resolvedUser.accountType !== 'CHILD') {
        setError('This application is restricted to Child accounts.');
        return;
      }

      const selectedKey = getAccountKey(resolvedUser) || validSession.accountKey;
      const isCliksAppFlow = isCliksAppAccountSelection({
        oauthClientConfig,
        oauthParams: currentOAuth,
        clientId: activeClientId,
        state: activeState,
      });
      if (!isCliksAppFlow) {
        markAccountConfirmedSignedIn(selectedKey);
      }

      if (resolvedUser?.email) {
        localStorage.setItem(STORAGE_KEYS.LAST_IDENTIFIER, resolvedUser.email);
      }
      authManager.setActiveSessionStorage({
        token: activeToken,
        refreshToken: activeRefresh,
        userData: resolvedUser,
      });
      setAccessToken(activeToken);
      setProfileData(resolvedUser);
      syncAuthenticatedAccountMetadata(activeToken, { profile: resolvedUser });
      setFormData(prev => ({
        ...prev,
        identifier: resolvedUser.email || '',
        firstName: resolvedUser.firstName || '',
        lastName: resolvedUser.lastName || '',
        password: '',
      }));

      if (activeClientId === 'account-ui' && activeRedirectUri) {
        window.location.href = buildAccountTokenRedirectUrl(activeRedirectUri, activeToken);
        return;
      }

      if (activeClientId && activeRedirectUri) {
        const authResult = await authManager.authorizeOAuth({
          clientId: activeClientId,
          redirectUri: activeRedirectUri,
          state: activeState,
          token: activeToken,
          refreshToken: activeRefresh,
          userData: resolvedUser,
        });
        if (selectEpoch !== authManager.getSessionEpoch()) {
          return;
        }
        if (isCliksAppFlow) {
          confirmCliksAppSelectionFlowSignedIn(cliksFlowIdAtStart, selectedKey);
        }
        window.location.href = authResult.redirectUrl;
        return;
      }

      if (activeClientId && !activeRedirectUri) {
        resetCliksAppSelectionFlow();
        setError('Invalid OAuth request: missing redirect_uri.');
        return;
      }

      await runDirectDashboardLoginCompletion({
        authData: {
          accessToken: activeToken,
          userId: resolvedUser?.userId ?? resolvedUser?.id,
          email: resolvedUser?.email,
          accountType: resolvedUser?.accountType,
          ...(typeof resolvedUser?.onboarded === 'boolean' ? { onboarded: resolvedUser.onboarded } : {}),
        },
        initialToken: activeToken,
        initialProfile: resolvedUser,
        isRecoveryFallback: false,
        isSessionActive: (tok) =>
          selectEpoch === authManager.getSessionEpoch() && isTokenStillActive(tok),
        commitSession: () => {},
        navigateAfterLogin: (verifiedProfile) => {
          navigateAfterAccountAuth(verifiedProfile, currentOAuth);
        },
        fetchEssentialEmails: (tok, verifiedProfile) =>
          fetchEmails(tok, { fallbackProfile: verifiedProfile, accountKey: selectedKey, suppressSessionExpired: true }),
        hydrateSecondaryDashboard: (tok) =>
          Promise.allSettled([
            fetchSessions(tok, { accountKey: selectedKey, suppressSessionExpired: true }),
            fetchExternalSessions(tok, { accountKey: selectedKey, suppressSessionExpired: true }),
            fetchRecoveryInfo(tok, { accountKey: selectedKey, suppressSessionExpired: true }),
            fetchAuthenticatorAccounts(tok, { accountKey: selectedKey, suppressSessionExpired: true }),
          ]),
      });
    } catch (err) {
      resetCliksAppSelectionFlow();
      if (isCancelledError(err) || selectEpoch !== authManager.getSessionEpoch()) {
        if (selectEpoch === authManager.getSessionEpoch()) {
          setError('Account selection was interrupted. Please try again.');
        }
        return;
      }

      const classified = classifyAuthRequestError(err);

      if (classified.kind === 'unauthorized') {
        authManager.cancelPendingRequests('Session expired during account selection');
        authManager.clearActiveSessionStorage();
        resetInMemoryUserState();
        unmarkAccountConfirmedSignedIn(userData);
        const updated = clearExpiredAccountInStorage(localStorage, userData, { removeAccountEntry: true });
        setAccounts(updated);
        if (userData?.email) {
          localStorage.setItem(STORAGE_KEYS.LAST_IDENTIFIER, userData.email);
        }
        setAccessToken('');
        setUseSavedAccount(Boolean(userData?.email));
        setFormData(prev => ({ ...prev, identifier: userData.email || '', password: '' }));
        setError(classified.message || SESSION_EXPIRED_MESSAGE);
        setView('login-email');
        return;
      }

      setError(classified.message);
    } finally {
      selectAccountInFlightRef.current = false;
      setSelectingAccountKey('');
      setLoading(false);
    }
  };

  const parseUserAgent = (ua) => {
    if (!ua) return { name: 'Unknown Device', browser: 'Browser', type: 'monitor' };
    const lowerUA = ua.toLowerCase();

    let name = 'Unknown Device';
    let type = 'monitor';
    if (lowerUA.includes('iphone')) {
      name = 'iPhone';
      type = 'phone';
    } else if (lowerUA.includes('android')) {
      name = 'Android Phone';
      type = 'phone';
    } else if (lowerUA.includes('ipad')) {
      name = 'iPad';
      type = 'tablet';
    } else if (lowerUA.includes('macintosh')) {
      name = 'MacBook';
      type = 'monitor';
    } else if (lowerUA.includes('windows')) {
      name = 'Windows PC';
      type = 'monitor';
    } else if (lowerUA.includes('linux')) {
      name = 'Linux PC';
      type = 'monitor';
    }

    let browser = 'Web Browser';
    if (lowerUA.includes('firefox')) {
      browser = 'Firefox';
    } else if (lowerUA.includes('opr/') || lowerUA.includes('opera')) {
      browser = 'Opera';
    } else if (lowerUA.includes('edg/')) {
      browser = 'Edge';
    } else if (lowerUA.includes('chrome')) {
      browser = 'Chrome';
    } else if (lowerUA.includes('safari') && !lowerUA.includes('chrome')) {
      browser = 'Safari';
    }

    return { name, browser, type };
  };

  const normalizeIdentifier = (id) => {
    return normalizeRecoveryIdentifier(id);
  };

  const validatePassword = (password) => {
    if (!password) return { isValid: false, requirements: { minLength: false, hasUpper: false, hasNumber: false, hasSpecial: false } };
    const minLength = password.length >= 8;
    const hasUpper = /[A-Z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);
    return {
      isValid: minLength && hasUpper && hasNumber && hasSpecial,
      requirements: { minLength, hasUpper, hasNumber, hasSpecial }
    };
  };

  const PasswordRequirements = ({ password }) => {
    const { requirements } = validatePassword(password);

    const missing = [];
    if (!requirements.minLength) missing.push("8+ characters");
    if (!requirements.hasUpper) missing.push("one uppercase");
    if (!requirements.hasNumber) missing.push("one number");
    if (!requirements.hasSpecial) missing.push("one special character");

    if (missing.length === 0) return <p className="password-hint success">Password is strong</p>;

    return <p className="password-hint error">Must include: {missing.join(", ")}</p>;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (loginInFlightRef.current) return;

    loginInFlightRef.current = true;
    setLoading(true);
    setError('');
    setTempToken('');

    // Cancel any lingering requests from a previous session before authenticating
    authManager.cancelPendingRequests('Starting login');

    const normalizedEmail = normalizeIdentifier(formData.identifier);
    pendingLoginIdentifierRef.current = normalizedEmail;
    const activeOAuthClientId = oauthParamsRef.current?.clientId || clientId;
    if (activeOAuthClientId && (!oauthClientConfig || oauthClientConfig.clientId !== activeOAuthClientId)) {
      // Prefetch trusted OAuth client metadata concurrently with /auth/login rather than sequentially after login
      void authManager.fetchOAuthClientConfig(activeOAuthClientId).then((trustedCfg) => {
        if (trustedCfg) {
          setOauthClientConfig(trustedCfg);
        }
      });
    }

    try {
      const loginRes = await axios.post(`${API_BASE}/auth/login`, {
        email: normalizedEmail,
        password: formData.password
      }, {
        timeout: LOGIN_REQUEST_TIMEOUT_MS,
      });

      if (loginRes.data.success) {
        const data = loginRes.data.data;

        if (data.status === '2FA_REQUIRED') {
          setTempToken(data.tempToken);
          setFormData(prev => ({ ...prev, otp: '' }));
          setView('login-2fa');
          return;
        }

        await finalizeAuthenticatedSession(data, { expectedIdentifier: normalizedEmail });
      } else {
        pendingLoginIdentifierRef.current = '';
        setError(loginRes.data.message || 'Invalid email or password. Please try again.');
      }
    } catch (err) {
      pendingLoginIdentifierRef.current = '';
      if (isCancelledError(err)) return;

      console.error('Login Error:', err?.response?.status || err?.message);
      setError(formatLoginRequestError(err));
    } finally {
      loginInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleVerifyLogin2fa = async (e) => {
    e.preventDefault();
    if (loginInFlightRef.current) return;

    loginInFlightRef.current = true;
    setLoading(true);
    setError('');
    authManager.cancelPendingRequests('Completing 2FA login');
    const activeOAuthClientId = oauthParamsRef.current?.clientId || clientId;
    if (activeOAuthClientId && (!oauthClientConfig || oauthClientConfig.clientId !== activeOAuthClientId)) {
      void authManager.fetchOAuthClientConfig(activeOAuthClientId).then((trustedCfg) => {
        if (trustedCfg) {
          setOauthClientConfig(trustedCfg);
        }
      });
    }
    try {
      const res = await axios.post(`${API_BASE}/auth/login/2fa`, {
        tempToken: tempToken,
        code: formData.otp
      }, {
        timeout: LOGIN_REQUEST_TIMEOUT_MS,
      });
      if (res.data.success) {
        await finalizeAuthenticatedSession(res.data.data, {
          expectedIdentifier: pendingLoginIdentifierRef.current,
        });
      } else {
        setError(res.data.message || 'Invalid 2FA code');
      }
    } catch (err) {
      if (isCancelledError(err)) return;
      setError(formatLoginRequestError(err, 'Invalid 2FA code'));
    } finally {
      loginInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleCreateAccountClick = () => {
    setError('');
    if (registrationMode === 'business') {
      setSignupType('BUSINESS');
      setView('signup-business');
    }
    else if (registrationMode === 'child') {
      setSignupType('CHILD');
      setView('signup-child');
    } else if (registrationMode === 'public') {
      setSignupType('PERSONAL');
      setView('signup-profile');
    } else setView('signup-selection');
  };

  const calculateAge = (dobString) => {
    if (!dobString) return 0;
    const today = new Date();
    const birthDate = new Date(dobString);
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  const handleGoToMailSignup = (e) => {
    e.preventDefault();
    setError('');

    if (signupType === 'BUSINESS') {
      if (businessSignupType === 'primary') {
        if (primaryBusinessStep === 1) {
          setLoading(true);
          const type = primaryBusinessData.size === 'small' ? 'GSTIN' : 'LARGE_BUSINESS';
          axios.post(`${API_BASE}/auth/verify-business`, {
            type: type,
            pan: primaryBusinessData.pan,
            gstin: primaryBusinessData.gstin
          })
          .then(res => {
            if (res.data.success) {
              setPrimaryBusinessStep(2);
            } else {
              setError(res.data.message || 'Verification failed');
            }
          })
          .catch(err => {
            setError(err.response?.data?.message || 'Verification failed');
          })
          .finally(() => setLoading(false));
        } else {
          // Move to email signup from step 2
          setFormData(prev => ({ ...prev, username: '', emailName: '' }));
          setView('signup-mail');
        }
      } else {
        setFormData(prev => ({ ...prev, username: '', emailName: '' }));
        setView('signup-mail');
      }
      return;
    }

    const age = calculateAge(formData.dob);

    if (signupType === 'PERSONAL') {
      if (age < 5) {
        setError('Age must be at least 5 years old to register.');
        return;
      }
      if (age < 18) {
        setSignupType('CHILD');
        setView('signup-child');
        setError('You are under 18 so open the child account');
        return;
      }
      
      setFormData(prev => ({ ...prev, username: '', emailName: '' }));
      setView('signup-mail');
    } else if (signupType === 'CHILD') {
      if (age < 5) {
        setError('Child must be at least 5 years old to register.');
        return;
      }
      if (age >= 18) {
        setSignupType('PERSONAL');
        setView('signup-profile');
        setError('You are 18 or older so open the personal account');
        return;
      }
      setParentOtpSent(false);
      setParentVerifiedEmail('');
      setView('signup-parent-verify');
    }
  };

  const handleSendParentOtp = async (e) => {
    e.preventDefault();
    if (parentOtpInFlightRef.current) return;

    parentOtpInFlightRef.current = true;
    setLoading(true);
    setError('');
    setParentVerifiedEmail('');
    try {
      const result = await sendParentOtpRequest({
        axiosInstance: axios,
        apiBase: API_BASE,
        parentName: formData.parentName,
        parentEmail: formData.parentEmail,
        parentPhone: formData.parentPhone,
      });
      setFormData((prev) => ({
        ...prev,
        parentName: result.parentName,
        parentEmail: result.parentEmail,
        parentPhone: result.parentPhone,
        parentOtp: '',
      }));
      setParentOtpSent(true);
    } catch (err) {
      setParentOtpSent(false);
      setError(formatParentOtpError(err, 'send'));
    } finally {
      parentOtpInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleVerifyParentOtp = async (e) => {
    e.preventDefault();
    if (parentOtpInFlightRef.current) return;

    parentOtpInFlightRef.current = true;
    setLoading(true);
    setError('');
    try {
      const result = await verifyParentOtpRequest({
        axiosInstance: axios,
        apiBase: API_BASE,
        parentEmail: formData.parentEmail,
        otp: formData.parentOtp,
      });
      setParentVerifiedEmail(result.parentEmail);
      setFormData((prev) => ({
        ...prev,
        parentEmail: result.parentEmail,
        parentOtp: '',
        username: '',
        emailName: '',
      }));
      setView('signup-mail');
    } catch (err) {
      setParentVerifiedEmail('');
      setError(formatParentOtpError(err, 'verify'));
    } finally {
      parentOtpInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleFileChange = (e, field) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setOnboardingData(prev => ({
          ...prev,
          [field]: reader.result
        }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleOnboardingSubmit = async (e) => {
    e.preventDefault();
    if (!onboardingData.acceptTerms) {
      setError('You must accept the Terms of Service & Privacy Policy');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await axios.post(`${API_BASE}/business/onboard`, onboardingData, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.data.success) {
        // Fallback flag for extra client-side routing speed
        localStorage.setItem('bnx_business_onboarded_' + formData.identifier, 'true');
        
        // Fetch fresh profile state to sync profile photo, logo, etc.
        const meRes = await axios.get(`${API_BASE}/users/me`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        const refreshedProfile = meRes.data.success ? { ...meRes.data.data, onboarded: true } : { ...(profileData || {}), onboarded: true };
        if (meRes.data.success) {
          setProfileData(refreshedProfile);
        }
        syncAuthenticatedAccountMetadata(accessToken, { profile: refreshedProfile });
        setOnboardingStep(1);
        setView('dashboard');
        if (window.location.pathname === '/' || window.location.pathname === '/login') navigate('/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to complete business profile onboarding.');
    } finally {
      setLoading(false);
    }
  };

  const handleFinalSignupSubmit = async (e) => {
    e.preventDefault();
    if (signupSubmitRef.current) return;
    
    if (!formData.username || !formData.username.trim()) {
      setError('Please select a suggested email handle or type one');
      setView('signup-mail');
      return;
    }

    signupSubmitRef.current = true;
    const username = formData.username.trim();
    if (username.length < 10) {
      setError('Email handle must be atleast 10 characters long.');
      setView('signup-mail');
      signupSubmitRef.current = false;
      return;
    }
    const digits = (username.match(/\d/g) || []).length;
    const letters = (username.match(/[a-zA-Z]/g) || []).length;
    console.log({
        username,
        letters,
        digits,
        length: username.length
    });
    if (digits < 3 || letters < 7) {
      setError('Email handle must be at least 7 letters and 3 numbers.');
      setView('signup-mail');
      signupSubmitRef.current = false;
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      signupSubmitRef.current = false;
      return;
    }

    const { isValid } = validatePassword(formData.password);
    if (!isValid) {
      setError('Password does not meet the security requirements');
      signupSubmitRef.current = false;
      return;
    }

    if (signupType === 'CHILD') {
      const normalizedParent = normalizeParentEmail(formData.parentEmail);
      if (!normalizedParent || !parentVerifiedEmail || parentVerifiedEmail !== normalizedParent) {
        setError("Please verify your parent's email with OTP before creating a Child Account.");
        setParentOtpSent(false);
        setView('signup-parent-verify');
        signupSubmitRef.current = false;
        return;
      }
    }

    setLoading(true);
    setError('');

    let payload = {
      username: formData.username,
      password: formData.password,
      mode: signupType === 'CHILD' ? 'PERSONAL' : signupType,
      firstName: formData.firstName,
      lastName: formData.lastName,
      phoneNumber: formData.mobileNumber,
      dob: formData.dob
    };

    if (signupType === 'CHILD') {
      payload.parentEmail = normalizeParentEmail(formData.parentEmail);
    }

    if (signupType === 'BUSINESS') {
      payload = buildBusinessRegistrationPayload(payload, {
        businessFlow: businessSignupType,
        formData,
        primaryBusinessData,
        onboardingData,
      });
    }

    try {
      const regRes = await axios.post(`${API_BASE}/auth/register`, payload);
      if (regRes.data.success) {
        const token = regRes.data.data.tempToken;
        const mailRes = await axios.post(
          `${API_BASE}/emails/create`,
          { emailName: formData.username, password: formData.password, isPrimary: true },
          {
            headers: { Authorization: `Bearer ${token}` },
            _suppressSessionExpiredCallback: true,
          }
        );
        if (mailRes.data.success) {
          setFormData(prev => ({ ...prev, identifier: mailRes.data.data.email }));
          signupSubmitRef.current = false;
          setView('login-password');
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed');
      signupSubmitRef.current = false;
    } finally {
      setLoading(false);
    }
  };

  const handleMailFormSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!formData.username || !formData.username.trim()) {
      setError('Please select a suggested email handle or type one');
      return;
    }

    const username = formData.username.trim();
    if (username.length < 10) {
      setError('Email handle must be atleast 10 characters long.');
      return;
    }
    const digits = (username.match(/\d/g) || []).length;
    const letters = (username.match(/[a-zA-Z]/g) || []).length;
    console.log({
        username,
        letters,
        digits,
        length: username.length
    });
    if (digits < 3 || letters < 7) {
      setError('Email handle must contain at least 7 letters and 3 numbers.');
      return;
    }

    if (tempToken) {
      handleCreateMailbox(e);
    } else {
      setView('signup-mobile-verify');
    }
  };

  const handleSendMobileOtp = async (e) => {
    e.preventDefault();
    if (!formData.mobileNumber) {
      setError('Mobile number is required');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await axios.post(`${API_BASE}/auth/send-mobile-otp`, { mobile: formData.mobileNumber });
      
      if (response.data && response.data.success === false) {
          setError(response.data.message || 'Failed to send OTP');
          setLoading(false);
          return;
      }

      setMobileOtpStep('OTP');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMobileOtp = async (e) => {
    e.preventDefault();
    if (!formData.mobileOtp) {
      setError('Please enter the OTP');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await axios.post(`${API_BASE}/auth/verify-mobile-otp`, {
          mobile: formData.mobileNumber,
          otp: formData.mobileOtp
      });

      if (response.data && response.data.success === false) {
          setError(response.data.message || 'Invalid OTP');
          setLoading(false);
          return;
      }
      
      setView('signup-password-setup');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterProfile = async (e, type = 'PERSONAL') => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const { isValid } = validatePassword(formData.password);
    if (!isValid) {
      setError('Password does not meet the security requirements');
      setLoading(false);
      return;
    }

    let finalUsername = formData.username?.trim();
    if (!finalUsername) {
      if (usernameSuggestions && usernameSuggestions.length > 0) {
        finalUsername = usernameSuggestions[0];
      } else {
        setError('Username is required');
        setLoading(false);
        return;
      }
    }

    let payload = {
      username: finalUsername,
      password: formData.password,
      mode: type,
      phoneNumber: formData.mobileNumber
    };

    if (type === 'BUSINESS') {
      payload = { ...payload, businessName: formData.businessName, businessType: formData.businessType, registrationNumber: formData.registrationNumber, ownerFirstName: formData.ownerFirstName, ownerLastName: formData.ownerLastName, domain: formData.domain };
    } else {
      payload = { ...payload, firstName: formData.firstName, lastName: formData.lastName, dob: formData.dob };
    }

    try {
      const regRes = await axios.post(`${API_BASE}/auth/register`, payload);
      if (regRes.data.success) {
        setTempToken(regRes.data.data.tempToken);
        setFormData(prev => ({ ...prev, username: finalUsername, emailName: finalUsername }));
        setView('signup-mail');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateMailbox = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const mailRes = await axios.post(
        `${API_BASE}/emails/create`,
        { emailName: formData.emailName, password: formData.password, isPrimary: true },
        {
          headers: { Authorization: `Bearer ${tempToken}` },
          _suppressSessionExpiredCallback: true,
        }
      );
      if (mailRes.data.success) {
        setFormData({ ...formData, identifier: mailRes.data.data.email });
        setView('login-password');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Email creation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordClick = async () => {
    authManager.cancelPendingRequests('Entered account recovery');
    setError('');
    const normalizedEmail = normalizeIdentifier(formData.identifier);
    if (normalizedEmail) {
      if (forgotOptionsInFlightRef.current) return;
      forgotOptionsInFlightRef.current = true;
      setLoading(true);
      try {
        const { identifier: resolvedId, options } = await fetchForgotPasswordOptions({
          axiosInstance: axios,
          apiBase: API_BASE,
          identifier: normalizedEmail,
        });
        setFormData(prev => ({ ...prev, identifier: resolvedId, otp: '' }));
        setRecoveryOptions(options);
        setView('forgot-password-options');
      } catch (err) {
        if (!isCancelledError(err)) {
          setError(formatRecoveryError(err, 'options'));
          setView('forgot-password-identifier');
        }
      } finally {
        forgotOptionsInFlightRef.current = false;
        setLoading(false);
      }
    } else {
      setView('forgot-password-identifier');
    }
  };

  const handleForgotPasswordIdentifierSubmit = async (e) => {
    e.preventDefault();
    if (forgotOptionsInFlightRef.current) return;
    forgotOptionsInFlightRef.current = true;
    setLoading(true);
    setError('');
    try {
      const { identifier: resolvedId, options } = await fetchForgotPasswordOptions({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: formData.identifier,
      });
      setFormData(prev => ({ ...prev, identifier: resolvedId, otp: '' }));
      setRecoveryOptions(options);
      setView('forgot-password-options');
    } catch (err) {
      if (!isCancelledError(err)) {
        setError(err.isValidationError ? err.message : formatRecoveryError(err, 'options'));
      }
    } finally {
      forgotOptionsInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleSendOtp = async (method) => {
    if (forgotSendOtpInFlightRef.current) return false;
    const normalizedMethod = normalizeRecoveryMethod(method);
    const normalizedEmail = normalizeIdentifier(formData.identifier);

    if (!normalizedEmail) {
      setError('Please enter your email or username.');
      setView('forgot-password-identifier');
      return false;
    }

    if (!normalizedMethod) {
      setError('Please select a valid recovery method.');
      return false;
    }

    forgotSendOtpInFlightRef.current = true;
    setLoading(true);
    setError('');
    setSelectedRecoveryMethod(normalizedMethod);

    try {
      await sendForgotPasswordOtp({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: normalizedEmail,
        method: normalizedMethod,
      });

      setFormData(prev => ({ ...prev, identifier: normalizedEmail, otp: '' }));
      setView('forgot-password-otp');
      return true;
    } catch (err) {
      if (!isCancelledError(err)) {
        setError(err.isValidationError ? err.message : formatRecoveryError(err, 'send-otp'));
      }
      return false;
    } finally {
      forgotSendOtpInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (forgotVerifyOtpInFlightRef.current) return;
    const cleanOtp = (formData.otp || '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Please enter a valid 6-digit code');
      return;
    }

    forgotVerifyOtpInFlightRef.current = true;
    setLoading(true);
    setError('');
    try {
      await verifyForgotPasswordOtp({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: formData.identifier,
        otp: cleanOtp,
      });
      setView('forgot-password-reset');
    } catch (err) {
      if (!isCancelledError(err)) {
        setError(err.isValidationError ? err.message : formatRecoveryError(err, 'verify-otp'));
      }
    } finally {
      forgotVerifyOtpInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleSend2faRecoveryOtp = async () => {
    setLoading(true);
    setError('');
    setSuccessMessage('');
    try {
      await axios.post(`${API_BASE}/auth/login/2fa/send-otp`, { tempToken });
      setSuccessMessage("Recovery code sent to your email.");
      setFormData({ ...formData, otp: '' });
      // Clear success message after 5 seconds
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send recovery code');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2faRecoveryOtp = async (e) => {
    e.preventDefault();
    if (loginInFlightRef.current) return;
    if (!formData.otp) {
      setError('Please enter the code from your email');
      return;
    }

    loginInFlightRef.current = true;
    setLoading(true);
    setError('');
    authManager.cancelPendingRequests('Completing 2FA recovery login');
    try {
      const res = await axios.post(`${API_BASE}/auth/login/2fa/verify-otp`, {
        tempToken,
        otp: formData.otp
      });
      if (res.data.success) {
        await finalizeAuthenticatedSession(res.data.data, {
          isRecoveryFallback: true,
          expectedIdentifier: pendingLoginIdentifierRef.current,
        });
      } else {
        setError(res.data.message || 'Invalid recovery code');
      }
    } catch (err) {
      if (isCancelledError(err)) return;
      if (isTransientNetworkOrServerError(err)) {
        setError('Unable to connect to server. Please try again.');
      } else {
        setError(err.response?.data?.message || 'Invalid recovery code');
      }
    } finally {
      loginInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (forgotResetInFlightRef.current) return;

    setError('');
    const { isValid } = validatePassword(formData.newPassword);
    if (!isValid) {
      setError('New password does not meet security requirements');
      setLoading(false);
      return;
    }
    if (formData.newPassword !== formData.confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }

    forgotResetInFlightRef.current = true;
    setLoading(true);
    try {
      const result = await resetForgotPassword({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: formData.identifier,
        otp: formData.otp,
        newPassword: formData.newPassword,
      });
      // Backend revokes all active refresh tokens on password reset; clear stale cached tokens for this account
      authManager.cancelPendingRequests('Password reset completed');
      const updated = clearExpiredAccountInStorage(localStorage, { email: result.identifier }, { removeAccountEntry: true });
      setAccounts(updated);
      authManager.clearActiveSessionStorage();
      resetInMemoryUserState();
      setFormData(prev => ({
        ...prev,
        identifier: result.identifier,
        password: '',
        otp: '',
        newPassword: '',
        confirmPassword: '',
      }));
      setUseSavedAccount(false);
      setView('login-password');
      showAlert('Password reset successfully.');
    } catch (err) {
      if (!isCancelledError(err)) {
        setError(err.isValidationError ? err.message : formatRecoveryError(err, 'reset-password'));
      }
    } finally {
      forgotResetInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleSwitchAccount = async (account) => {
    const switchEpochRef = { value: authManager.getSessionEpoch() };
    return runAccountSwitchFlow({
      account,
      switchInFlightRef: switchAccountInFlightRef,
      storedAccounts: accounts,
      cancelPendingRequests: (reason) => {
        authManager.cancelPendingRequests(reason);
        switchEpochRef.value = authManager.getSessionEpoch();
      },
      onSwitchStart: () => {
        setError('');
        setShowAccountSwitcher(false);
        setLoading(true);
      },
      ensureValidSession: (targetAccount) =>
        authManager.ensureValidAccessTokenForAccount(targetAccount, {
          verifyWithBackend: false,
        }),
      resolveProfileBeforeNavigation: (validSession, resolvedUser) =>
        resolveSelectedAccountProfile(validSession, resolvedUser, {
          sessionEpoch: switchEpochRef.value,
        }),
      isSwitchCurrent: () => switchEpochRef.value === authManager.getSessionEpoch(),
      isSessionActive: (activeTok) =>
        switchEpochRef.value === authManager.getSessionEpoch() && isTokenStillActive(activeTok),
      commitSwitchedSession: (validSession, resolvedUser) => {
        const nextToken = validSession.accessToken;
        const nextRefresh = validSession.refreshToken || '';
        const selectedKey = getAccountKey(resolvedUser) || validSession.accountKey;

        setUserEmails([]);
        setEmailsLoaded(false);
        setEmailsLoading(true);
        setSessions([]);
        setExternalSessions([]);
        setSettingsData(null);
        setAuthenticatorAccountsState({ ownerToken: '', ownerUserId: null, items: [] });
        setRecoveryInfo({ recoveryEmail: '', phoneNumber: '' });
        authAccountsReqSeqRef.current += 1;
        authAccountsInFlightRef.current = { token: '', promise: null };
        emailsInFlightRef.current = { token: '', promise: null };
        sessionsInFlightRef.current = { token: '', promise: null };
        externalSessionsInFlightRef.current = { token: '', promise: null };
        recoveryInfoInFlightRef.current = { token: '', promise: null };
        profileReqSeqRef.current += 1;
        externalSessionsReqSeqRef.current += 1;

        markAccountConfirmedSignedIn(selectedKey);
        if (resolvedUser?.email) {
          localStorage.setItem(STORAGE_KEYS.LAST_IDENTIFIER, resolvedUser.email);
        }
        const updatedAccounts = upsertAccountInStorage(localStorage, {
          token: nextToken,
          refreshToken: nextRefresh,
          userData: resolvedUser,
          setAsActive: true,
          preserveExistingRefreshToken: true,
        });
        accountsRef.current = updatedAccounts;
        setAccounts(updatedAccounts);
        setAccessToken(nextToken);
        setProfileData(resolvedUser);
        setFormData((prev) => ({
          ...prev,
          identifier: resolvedUser?.email || '',
          firstName: resolvedUser?.firstName || '',
          lastName: resolvedUser?.lastName || '',
          password: '',
          otp: '',
        }));
      },
      navigateAfterSwitch: (resolvedUser) => {
        navigateAfterAccountAuth(resolvedUser, oauthParamsRef.current);
      },
      fetchEssentialEmails: (nextToken, resolvedUser) => {
        const selectedKey = getAccountKey(resolvedUser);
        return fetchEmails(nextToken, {
          fallbackProfile: resolvedUser,
          accountKey: selectedKey,
          suppressSessionExpired: true,
        });
      },
      hydrateSecondaryDashboard: (nextToken, resolvedUser) => {
        const selectedKey = getAccountKey(resolvedUser);
        return Promise.allSettled([
          fetchSessions(nextToken, { accountKey: selectedKey, suppressSessionExpired: true }),
          fetchExternalSessions(nextToken, { accountKey: selectedKey, suppressSessionExpired: true }),
          fetchRecoveryInfo(nextToken, { accountKey: selectedKey, suppressSessionExpired: true }),
          fetchAuthenticatorAccounts(nextToken, { accountKey: selectedKey, suppressSessionExpired: true }),
        ]);
      },
      onSwitchFailed: (err, targetUser, message) => {
        if (isGenuineAuthFailure(err)) {
          const currentActiveUser = profileData || authManager.getActiveUserData();
          const failedIsCurrentActive =
            currentActiveUser && isSameAccountEntry({ userData: currentActiveUser }, targetUser);
          const updated = clearExpiredAccountInStorage(localStorage, targetUser, {
            removeAccountEntry: false,
          });
          setAccounts(updated);
          if (failedIsCurrentActive) {
            handleLogout({ errorMessage: formatSessionExpiredMessage(err, SESSION_EXPIRED_MESSAGE) });
            return;
          }
        }
        setError(message || 'Unable to switch accounts right now. Please try again.');
      },
      onSwitchFinally: () => {
        setLoading(false);
      },
    });
  };

  const handleSignOutAll = () => {
    authManager.cancelPendingRequests('Sign out of all accounts');
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER_DATA);
    localStorage.removeItem(STORAGE_KEYS.ACCOUNTS);
    localStorage.removeItem(STORAGE_KEYS.LAST_IDENTIFIER);
    resetInMemoryUserState();
    setAccounts([]);
    setConfirmedSignedInKeys([]);
    setUseSavedAccount(false);
    setError('');
    setView('login-email');
    navigate(`/login${buildOAuthSearchString(oauthParamsRef.current)}`, { replace: true });
  };

  const fetchFullProfile = async (token) => {
    if (!token) return;
    const reqSeq = ++profileReqSeqRef.current;
    setLoading(true);
    try {
      const { accountKey: resolvedKey } = resolveTokenRequestMeta(token);
      const reqConfig = {
        headers: { Authorization: `Bearer ${token}` },
        timeout: LOGIN_REQUEST_TIMEOUT_MS,
        ...(resolvedKey ? { _accountKey: resolvedKey } : {}),
      };
      const [meRes, settingsRes, recoveryRes] = await Promise.all([
        axios.get(`${API_BASE}/users/me`, reqConfig),
        axios.get(`${API_BASE}/users/settings`, reqConfig),
        axios.get(`${API_BASE}/users/recovery`, reqConfig)
      ]);

      if (reqSeq !== profileReqSeqRef.current || !isTokenStillActive(token)) {
        return;
      }

      if (meRes.data.success) {
        const profile = meRes.data.data;
        setProfileData(profile);
        syncAuthenticatedAccountMetadata(token, { emails: userEmails, profile });
      }
      if (settingsRes.data.success) setSettingsData(settingsRes.data.data);
      if (recoveryRes.data.success) {
        setRecoveryInfo(recoveryRes.data.data || {
          recoveryEmail: '',
          phoneNumber: '',
        });
      }
    } catch (err) {
      if (!isCancelledError(err)) {
        console.error("Failed to fetch full profile:", err?.response?.status || err?.message);
        setError("Failed to load profile details");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleProfileClick = async () => {
    const activeToken = authManager.getActiveAccessToken() || accessToken;
    const activeUser = profileData || authManager.getActiveUserData();
    if (!activeToken || !activeUser) {
      handleLogout({ errorMessage: SESSION_EXPIRED_MESSAGE });
      return;
    }

    try {
      const validSession = await authManager.ensureValidAccessTokenForAccount(
        {
          token: activeToken,
          refreshToken: authManager.getActiveRefreshToken(),
          userData: activeUser,
        },
        { verifyWithBackend: true }
      );
      window.open(buildAccountTokenRedirectUrl('https://account.beta-softnet.com', validSession.accessToken), '_blank');
    } catch (err) {
      if (isCancelledError(err)) return;
      if (isGenuineAuthFailure(err)) {
        clearExpiredAccountInStorage(localStorage, activeUser, { removeAccountEntry: true });
        handleLogout({ errorMessage: formatSessionExpiredMessage(err, SESSION_EXPIRED_MESSAGE) });
        return;
      }
      setError('Unable to verify session right now. Please try again.');
    }
  };

  const handleAddAccount = () => {
    stashActiveSessionIfPresent();
    authManager.cancelPendingRequests('Adding another account');
    authManager.clearActiveSessionStorage();
    resetInMemoryUserState();
    pendingLoginIdentifierRef.current = '';
    setError('');
    setShowAccountSwitcher(false);
    setView('login-email');
    setUseSavedAccount(false);
    setFormData(prev => ({ ...prev, identifier: '', password: '', otp: '' }));
    navigate(`/login${buildOAuthSearchString(oauthParamsRef.current)}`);
  };

  const handleBackToDashboard = async () => {
    const targetAccount =
      previousActiveSessionRef.current ||
      readStoredAccounts().find(hasValidOrRefreshableSession) ||
      null;
    if (!targetAccount) {
      setView('login-email');
      return;
    }
    previousActiveSessionRef.current = null;
    await handleSelectAccount(targetAccount);
  };

  const handleRemoveAccount = (accountToRemove) => {
    if (!accountToRemove) return;
    const removedRefresh = accountToRemove.refreshToken;
    if (removedRefresh) {
      axios
        .post(
          `${API_BASE}/auth/logout`,
          { refreshToken: removedRefresh },
          { _skipAuthInterceptor: true }
        )
        .catch(() => {});
    }
    const updated = clearExpiredAccountInStorage(localStorage, accountToRemove, {
      removeAccountEntry: true,
    });
    unmarkAccountConfirmedSignedIn(accountToRemove);
    setAccounts(updated);
    if (
      previousActiveSessionRef.current &&
      isSameAccountEntry(previousActiveSessionRef.current, accountToRemove)
    ) {
      previousActiveSessionRef.current = null;
    }
    if (accessToken && accessToken === accountToRemove.token) {
      setAccessToken('');
    }
  };

  useEffect(() => {
    if (isAuthInitializing || loginInFlightRef.current || selectAccountInFlightRef.current) {
      return;
    }
    if (
      !oauthParamsRef.current?.clientId &&
      view === 'dashboard' &&
      accessToken &&
      !isTokenStrictlyExpired(accessToken) &&
      !DASHBOARD_ROUTES.has(location.pathname) &&
      !LEGAL_ROUTES.has(location.pathname) &&
      location.pathname !== '/verification-complete'
    ) {
      navigate('/dashboard', { replace: true });
    }
  }, [accessToken, isAuthInitializing, location.pathname, navigate, view]);

  if (view === 'legal-privacy' || view === 'legal-terms') {
    return (
      <LegalPrivacy
        documentKey={view === 'legal-privacy' ? 'privacy' : 'terms'}
        onBack={leaveLegalPage}
        onShowDocument={showLegalPage}
      />
    );
  }

  if (view === 'restoring') {
    return (
      <div className="restoring-container">
        <div className="restoring-content">
          <img src={betaLogo} alt="B2Auth" className="loading-logo-spin" />
          <div className="restoring-text">
            <h3>Restoring Session</h3>
            <p>Checking your credentials...</p>
          </div>
          <div className="loading-spinner-bar">
            <div className="loading-spinner-progress"></div>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'profile-details') {
    return (
      <div className="dashboard-container">
        <header className="dashboard-topbar">
          <div className="topbar-left">
            <div className="navbar-brand">
              <img src={b2authLogo} alt="B2Auth" className="navbar-logo-img" />
              <span className="brand-text">B2Auth</span>
            </div>
          </div>
          <div className="topbar-right"></div>
        </header>

        <aside className="dashboard-sidebar">
          <nav className="sidebar-nav">
            <button className="sidebar-item" onClick={() => setView('dashboard')}>
              <div className="icon-box"><ChevronRight size={18} style={{ transform: 'rotate(180deg)' }} /></div>
              <span className="label">Back to Dashboard</span>
            </button>
          </nav>
        </aside>

        <main className="dashboard-content profile-page-content">
          <header className="section-header">
            <h2>Your B2Auth Account</h2>
            <p>Manage your personal info, security across BNX services.</p>
          </header>

          <div className="profile-card-elite animate-scale-in">
            <div className="profile-hero-section">
              <div className="profile-cover"></div>
              <div className="profile-header-main">
                <div className="large-avatar-circle">
                  {profileData?.name?.[0] || formData.firstName?.[0] || 'U'}
                </div>
                <div className="profile-titles">
                  <h3>{profileData?.name || `${formData.firstName} ${formData.lastName}`}</h3>
                  <p>{profileData?.email || formData.identifier}</p>
                  <div className="account-badge">{profileData?.accountType || 'PERSONAL'} ACCOUNT</div>
                </div>
              </div>
            </div>

            <div className="profile-details-grid">
              <div className="detail-category">
                <h4><User size={18} /> Personal Information</h4>
                <div className="info-list">
                  <div className="info-item">
                    <span className="info-label">Full Name</span>
                    <span className="info-value">{profileData?.name || 'Not set'}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Display Email</span>
                    <span className="info-value">{profileData?.email || 'Not set'}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Location</span>
                    <span className="info-value">{settingsData?.location || 'Not set'}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Job Title</span>
                    <span className="info-value">{settingsData?.jobTitle || 'Not set'}</span>
                  </div>
                </div>
              </div>

              <div className="detail-category">
                <h4><ShieldCheck size={18} /> Security & Recovery</h4>
                <div className="info-list">
                  <div className="info-item">
                    <span className="info-label">Recovery Email</span>
                    <span className="info-value">{recoveryInfo.recoveryEmail || 'Not configured'}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Phone Number</span>
                    <span className="info-value">{recoveryInfo.phoneNumber || 'Not configured'}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">2FA Status</span>
                    <span className="info-value">{settingsData?.twoFactorEnabled ? 'Enabled' : 'Disabled'}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Storage Limit</span>
                    <span className="info-value">{settingsData?.storageLimit || '5 GB'}</span>
                  </div>
                </div>
              </div>

              {/* <div className="detail-category">
                <h4><Settings size={18} /> Preferences</h4>
                <div className="info-list">
                  <div className="info-item">
                    <span className="info-label">Display Language</span>
                    <span className="info-value">{settingsData?.language || 'English (US)'}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Theme Preference</span>
                    <span className="info-value" style={{textTransform: 'capitalize'}}>{settingsData?.themeMode || 'Light'}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Accent Color</span>
                    <div className="color-preview-box" style={{backgroundColor: settingsData?.accentColor || '#4f46e5'}}></div>
                  </div>
                </div>
              </div> */}
            </div>

            <footer className="profile-card-footer">
              <button className="primary-btn" onClick={() => { setDashboardTab('settings'); setView('dashboard'); }}>
                Go to Settings
              </button>
            </footer>
          </div>
        </main>
      </div>
    );
  }



  const contextValue = {
    AuthenticatorCode, PasswordRequirements, API_BASE, accessToken, accounts, confirmedSignedInKeys, cliksAppSignedInKey, selectingAccountKey, isAuthInitializing, addAuthMode, authenticatorAccounts,
    businessSignupType, businessTypeData, calculateAge, clientId, customAlert, dashboardTab, emailsLoaded, emailsLoading, error,
    expandedExternalSessionId, expandedSessionId, externalSessions, fetchAuthenticatorAccounts, fetchEmails,
    fetchExternalSessions, fetchFullProfile, fetchRecoveryInfo, fetchSessions, fetchedGstins,
    fetchingGstins, fetchingSignupGstins, formData, gstData, handleAddAccount, handleAddAuthenticatorAccount, handleBackToDashboard,
    handleBusinessTypeSelect, handleChangePassword, handleCreateAccountClick, handleCreateMailbox,
    handleDeleteAuthenticatorAccount, handleDisable2FA, handleEnable2FA, handleFetchGstins, handleFileChange,
    handleFinalSignupSubmit, handleForgotInModal, handleForgotPasswordClick, handleForgotPasswordClickWithEmail,
    handleForgotPasswordIdentifierSubmit, handleGoToMailSignup, handleInputChange, handleLogin, handleLogout,
    handleMailFormSubmit, handleMakePrimary, handleOnboardingSubmit, handleProcessQR,
    handleProfileClick, handleRegisterProfile, handleRemoveAccount, handleResetPassword, handleRevokeExternalSession, handleRevokeSession,
    handleSelectAccount, handleSend2faRecoveryOtp, handleSendMobileOtp, handleSendOtp, handleSendParentOtp,
    handleSignOutAll, handleSwitchAccount, handleSwitchAccountSelection, handleUpdateRecovery, handleUseAnotherAccount, handleVerificationCallback, handleVerify2faRecoveryOtp,
    handleVerifyAndEnable2FA, handleCancel2FASetup, handleVerifyGst, handleVerifyLogin2fa, handleVerifyMobileOtp, handleVerifyOtp,
    handleVerifyPan, handleVerifyParentOtp, isEditingRecovery, language, leaveLegalPage, loading, manualAuthData,
    mobileOtpStep, normalizeIdentifier, oauthParams, onboardingData, onboardingStep, panData,
    parentOtpSent, parentVerifiedEmail, parseUserAgent, passwordForm, primaryBusinessData, primaryBusinessStep, profileData,
    recoveryInfo, recoveryOptions, redirectUri, registrationMode, oauthClientConfig, resetSignupForm, saveAccount, selectedRecoveryMethod,
    sessions, setAccessToken, setAccounts, setAddAuthMode, setAuthenticatorAccounts, setBusinessSignupType,
    setBusinessTypeData, setClientId, setCustomAlert, setDashboardTab, setError, setExpandedExternalSessionId,
    setExpandedSessionId, setExternalSessions, setFetchedGstins, setFetchingGstins, setFetchingSignupGstins,
    setFormData, setGstData, setIsEditingRecovery, setLanguage, setLoading, setManualAuthData, setMobileOtpStep,
    setOnboardingData, setOnboardingStep, setPanData, setParentOtpSent, setParentVerifiedEmail, setPasswordForm, setPrimaryBusinessData,
    setPrimaryBusinessStep, setProfileData, setRecoveryInfo, setRecoveryOptions, setRedirectUri, setRegistrationMode,
    setSelectedRecoveryMethod, setSessions, setSettingsData, setSetup2FACode, setSetup2FAData, setShow2faRecovery,
    setShowAccountSwitcher, setShowAddAuthModal, setShowBusinessTypeModal, setShowChangePasswordModal, setShowGstModal,
    setShowPanModal, setShowSetup2FAModal, setSidebarCategory, setSignupFetchedGstins, setSignupType, setState,
    setSuccessMessage, setTempToken, setUseSavedAccount, setUserEmails, setUsernameSuggestions,
    setVerificationStatus, setVerifyPanResult, setView, setVkycUrl, settingsData, setup2FACode, setup2FAData,
    show2faRecovery, showAccountSwitcher, showAddAuthModal, showAlert, showBusinessTypeModal, showChangePasswordModal,
    showGstModal, showLegalPage, showPanModal, showSetup2FAModal, sidebarCategory, signupFetchedGstins, signupType,
    state, successMessage, tempToken, useSavedAccount, userEmails, usernameSuggestions,
    validatePassword, verificationStatus, verifyPanResult, view, vkycUrl,
    authLogo, cliksBusinessLogo, cliksLogo, bitToolLogo,
  };

  const authFlowElement =
    view === 'account-selection' ? <AccountSelection /> :
    view === 'verifying' ? <Verifying /> :
    view === 'login-2fa' ? <Login2FA /> :
    view === 'legal-privacy' ? <LegalPrivacy /> :
    view === 'legal-terms' ? <LegalPrivacy /> :
    view.startsWith('forgot') ? (
      view === 'forgot-password-identifier' ? <ForgotPasswordIdentifier /> :
      view === 'forgot-password-options' ? <ForgotPasswordOptions /> :
      view === 'forgot-password-otp' ? <ForgotPasswordOtp /> :
      <ForgotPasswordReset />
    ) : view.startsWith('signup') ? (
      view === 'signup-selection' ? <SignupSelection /> :
      view === 'signup-profile' ? <SignupProfile /> :
      view === 'signup-business' ? <SignupBusiness /> :
      view === 'signup-business-onboarding' ? <SignupBusinessOnboarding /> :
      view === 'signup-child' ? <SignupChild /> :
      view === 'signup-parent-verify' ? <SignupParentVerify /> :
      view === 'signup-mail' ? <SignupMail /> :
      view === 'signup-mobile-verify' ? <SignupMobileVerify /> :
      <SignupPasswordSetup />
    ) : view === 'restoring' ? (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', minHeight: '300px' }}>
        <RefreshCw className="spin" size={24} color="#64748b" />
      </div>
    ) : <LoginView />;

  const showLandingAtRoot = isRootLandingPath(location.pathname, location.search);

  return (
    <AppContext.Provider value={contextValue}>
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<EmailsTab />} />
          <Route path="/security" element={<SecurityTab />} />
          <Route path="/settings" element={<SettingsTab />} />
          <Route path="/activity" element={<ActivityTab />} />
        </Route>

        {showLandingAtRoot && <Route path="/" element={<LandingPage />} />}

        <Route element={<AuthLayout />}>
          {/* Auth Routes */}
          {!showLandingAtRoot && <Route path="/" element={authFlowElement} />}
          <Route path="/login" element={authFlowElement} />
          <Route path="/verification-complete" element={authFlowElement} />
          <Route path="/privacy" element={<LegalPrivacy />} />
          <Route path="/privacy-policy" element={<LegalPrivacy />} />
          <Route path="/terms-and-conditions" element={<LegalPrivacy />} />
        </Route>
      </Routes>
    </AppContext.Provider>
  );
}

export default App;
