import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppContext } from '../../context/AppContext';
import { mergeAuthenticatorAccountsForDisplay } from '../../services/authenticatorAccounts';
import { filterActiveExternalSessions } from '../../services/externalSessions';
import {
  INITIAL_PASSWORD_FORM,
  evaluateChangePasswordRequirements,
  shouldSubmitChangePassword,
  validateChangePasswordForm,
} from '../../services/changePassword';
import axios from 'axios';
import {
  fetchForgotPasswordOptions,
  formatRecoveryError,
  resetForgotPassword,
  sendForgotPasswordOtp,
  verifyForgotPasswordOtp,
} from '../../services/forgotPassword';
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
  ChevronLeft,
  QrCode,
  Keyboard,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  Copy
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { QRCodeSVG } from 'qrcode.react';
import betaLogo from '../../assets/beta2.png';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080/api';

// React-safe QR Scanner Component with robust camera detection & error handling
const QrScannerCard = ({ onScanSuccess }) => {
  const videoFeedRef = useRef(null);
  const fileInputRef = useRef(null);
  const scannerInstanceRef = useRef(null);
  const activeStreamRef = useRef(null);
  const isMountedRef = useRef(true);
  const isStartingRef = useRef(false);

  const [isScanning, setIsScanning] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [cameraError, setCameraError] = useState(null);

  const handleCameraError = (err) => {
    const errName = err?.name || '';
    const errMsg = String(err?.message || err || '');

    if (
      errName === 'NotAllowedError' ||
      errName === 'PermissionDeniedError' ||
      errMsg.includes('NotAllowedError') ||
      errMsg.includes('Permission denied')
    ) {
      setCameraError({
        title: "Camera permission denied",
        desc: "Allow camera access in your browser settings and try again."
      });
    } else if (
      errName === 'NotFoundError' ||
      errName === 'DevicesNotFoundError' ||
      errMsg.includes('NotFoundError') ||
      errMsg.includes('Requested device not found')
    ) {
      setCameraError({
        title: "Camera not found",
        desc: "Please connect or enable a camera and try again."
      });
    } else if (
      errName === 'NotReadableError' ||
      errName === 'TrackStartError' ||
      errMsg.includes('NotReadableError') ||
      errMsg.includes('Could not start video source')
    ) {
      setCameraError({
        title: "Camera is already in use",
        desc: "Please close other applications using the camera and try again."
      });
    } else if (
      errName === 'OverconstrainedError' ||
      errMsg.includes('OverconstrainedError')
    ) {
      setCameraError({
        title: "Camera constraints could not be satisfied",
        desc: "Please check camera settings and try again."
      });
    } else if (
      errName === 'SecurityError' ||
      errMsg.includes('SecurityError')
    ) {
      setCameraError({
        title: "Camera access restricted",
        desc: "Camera access is blocked by security policy."
      });
    } else {
      setCameraError({
        title: "Camera not found",
        desc: "Please connect or enable a camera and try again."
      });
    }
  };

  const cleanupScanner = async () => {
    isStartingRef.current = false;

    // 1. Stop any active MediaStream tracks
    if (activeStreamRef.current) {
      try {
        activeStreamRef.current.getTracks().forEach((track) => {
          track.enabled = false;
          track.stop();
        });
      } catch (e) {
        console.debug("Error stopping media tracks:", e);
      }
      activeStreamRef.current = null;
    }

    // 2. Stop and clear Html5Qrcode instance
    const instance = scannerInstanceRef.current;
    scannerInstanceRef.current = null;

    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch (e) {
        console.debug("Scanner stop handled:", e);
      }
      try {
        instance.clear();
      } catch (e) {
        console.debug("Scanner clear handled:", e);
      }
    }

    if (isMountedRef.current) {
      setIsScanning(false);
      setIsStarting(false);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      cleanupScanner();
    };
  }, []);

  const handleRequestPermissions = async () => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    setIsStarting(true);
    setCameraError(null);

    // 1. Check if browser supports camera access
    if (!navigator?.mediaDevices?.getUserMedia) {
      if (isMountedRef.current) {
        setCameraError({
          title: "Camera access is not supported in this browser.",
          desc: ""
        });
        setIsStarting(false);
        isStartingRef.current = false;
      }
      return;
    }

    try {
      // 2. Detect available cameras using enumerateDevices()
      let devices = [];
      try {
        devices = await navigator.mediaDevices.enumerateDevices();
      } catch (e) {
        console.debug("enumerateDevices error:", e);
      }

      const initialVideoDevices = devices.filter((d) => d.kind === "videoinput");
      if (devices.length > 0 && initialVideoDevices.length === 0) {
        if (isMountedRef.current) {
          setCameraError({
            title: "Camera not found",
            desc: "Please connect or enable a camera and try again."
          });
          setIsStarting(false);
          isStartingRef.current = false;
        }
        return;
      }

      // 6. Safe getUserMedia configuration
      let testStream = null;
      try {
        testStream = await navigator.mediaDevices.getUserMedia({ video: true });
        activeStreamRef.current = testStream;
      } catch (err) {
        if (isMountedRef.current) {
          handleCameraError(err);
          setIsStarting(false);
          isStartingRef.current = false;
        }
        return;
      }

      // Check if unmounted while prompt was pending
      if (!isMountedRef.current) {
        if (testStream) {
          testStream.getTracks().forEach((t) => t.stop());
        }
        activeStreamRef.current = null;
        return;
      }

      // 7. Stop temporary permission stream
      if (testStream) {
        testStream.getTracks().forEach((t) => t.stop());
        activeStreamRef.current = null;
      }

      // Re-query devices for accurate labels/IDs
      let freshDevices = [];
      try {
        freshDevices = await navigator.mediaDevices.enumerateDevices();
      } catch (e) {
        freshDevices = devices;
      }
      const freshVideoDevices = freshDevices.filter((d) => d.kind === "videoinput");

      if (freshDevices.length > 0 && freshVideoDevices.length === 0) {
        if (isMountedRef.current) {
          setCameraError({
            title: "Camera not found",
            desc: "Please connect or enable a camera and try again."
          });
          setIsStarting(false);
          isStartingRef.current = false;
        }
        return;
      }

      // Mobile: allow browser/rear camera selection without forcing exact environment
      // Desktop: select available webcam
      const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      let cameraConfig;

      if (isMobile) {
        const rearCamera = freshVideoDevices.find((d) => /back|rear|environment/i.test(d.label));
        if (rearCamera && rearCamera.deviceId) {
          cameraConfig = rearCamera.deviceId;
        } else {
          cameraConfig = { facingMode: "environment" };
        }
      } else {
        if (freshVideoDevices.length > 0 && freshVideoDevices[0].deviceId) {
          cameraConfig = freshVideoDevices[0].deviceId;
        } else {
          cameraConfig = { facingMode: "user" };
        }
      }

      // Initialize scanner instance (only once)
      let scanner = scannerInstanceRef.current;
      if (!scanner) {
        scanner = new Html5Qrcode("scanner-video-feed");
        scannerInstanceRef.current = scanner;
      }

      const scanConfig = {
        fps: 10,
        qrbox: { width: 220, height: 220 },
        aspectRatio: 1.0
      };

      const handleScanSuccess = (decodedText) => {
        if (!isMountedRef.current) return;
        cleanupScanner();
        if (onScanSuccess) {
          onScanSuccess(decodedText);
        }
      };

      const handleScanError = () => {
        // Transient frame scan error, ignore
      };

      try {
        await scanner.start(cameraConfig, scanConfig, handleScanSuccess, handleScanError);
        if (isMountedRef.current) {
          setIsScanning(true);
        } else {
          cleanupScanner();
        }
      } catch (startErr) {
        // Fallback: try default camera if specific device/facingMode fails
        try {
          await scanner.start({ facingMode: "user" }, scanConfig, handleScanSuccess, handleScanError);
          if (isMountedRef.current) {
            setIsScanning(true);
          } else {
            cleanupScanner();
          }
        } catch (fallbackErr) {
          if (isMountedRef.current) {
            handleCameraError(startErr || fallbackErr);
          }
        }
      }
    } catch (err) {
      if (isMountedRef.current) {
        handleCameraError(err);
      }
    } finally {
      if (isMountedRef.current) {
        setIsStarting(false);
        isStartingRef.current = false;
      }
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);

    try {
      let scanner = scannerInstanceRef.current;
      if (!scanner) {
        scanner = new Html5Qrcode("scanner-video-feed");
        scannerInstanceRef.current = scanner;
      }

      if (scanner.isScanning) {
        await scanner.stop();
        setIsScanning(false);
      }

      const result = await scanner.scanFileV2(file, false);
      if (result && result.decodedText) {
        cleanupScanner();
        if (onScanSuccess) {
          onScanSuccess(result.decodedText);
        }
      }
    } catch (err) {
      setCameraError({
        title: "No QR code detected",
        desc: "Please choose a clear image with a valid QR code."
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="qr-scanner-card">
      <div id="reader">
        <div id="reader__scan_region">
          <div id="scanner-video-feed" ref={videoFeedRef} />
          <div className="b2auth-scanner-hud">
            <span className="hud-corner hud-tl"></span>
            <span className="hud-corner hud-tr"></span>
            <span className="hud-corner hud-bl"></span>
            <span className="hud-corner hud-br"></span>
            <div className="hud-laser-line"></div>
            {!isScanning && (
              <div className="hud-qr-art">
                <svg width="76" height="76" viewBox="0 0 76 76" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect width="76" height="76" rx="14" fill="#F8FAFC"/>
                  <rect x="12" y="12" width="22" height="22" rx="5" stroke="#4F46E5" strokeWidth="2.5" fill="#EEF2FF"/>
                  <rect x="18" y="18" width="10" height="10" rx="2" fill="#4F46E5"/>
                  <rect x="42" y="12" width="22" height="22" rx="5" stroke="#4F46E5" strokeWidth="2.5" fill="#EEF2FF"/>
                  <rect x="48" y="18" width="10" height="10" rx="2" fill="#4F46E5"/>
                  <rect x="12" y="42" width="22" height="22" rx="5" stroke="#4F46E5" strokeWidth="2.5" fill="#EEF2FF"/>
                  <rect x="18" y="48" width="10" height="10" rx="2" fill="#4F46E5"/>
                  <rect x="42" y="42" width="6" height="6" rx="1.5" fill="#6366F1"/>
                  <rect x="58" y="42" width="6" height="6" rx="1.5" fill="#4F46E5"/>
                  <rect x="50" y="50" width="6" height="6" rx="1.5" fill="#6366F1"/>
                  <rect x="42" y="58" width="6" height="6" rx="1.5" fill="#4F46E5"/>
                  <rect x="58" y="58" width="6" height="6" rx="1.5" fill="#6366F1"/>
                  <circle cx="38" cy="23" r="2" fill="#94A3B8"/>
                  <circle cx="23" cy="38" r="2" fill="#94A3B8"/>
                  <circle cx="38" cy="38" r="2.5" fill="#4F46E5"/>
                </svg>
              </div>
            )}
          </div>
        </div>

        <p className="scanner-hint">Point your camera at the QR code</p>

        {cameraError && (
          <div id="reader__header_message" style={{ display: "block" }}>
            <div style={{ fontWeight: 600 }}>{cameraError.title}</div>
            {cameraError.desc && (
              <div style={{ fontSize: "12px", marginTop: "3px", opacity: 0.9 }}>
                {cameraError.desc}
              </div>
            )}
          </div>
        )}

        <div id="reader__dashboard">
          <div id="reader__dashboard_section">
            {!isScanning && (
              <div id="reader__dashboard_section_csr">
                <button
                  id="html5-qrcode-button-camera-permission"
                  type="button"
                  onClick={handleRequestPermissions}
                  disabled={isStarting}
                >
                  {isStarting ? "Requesting Permissions..." : "Request Camera Permissions"}
                </button>
              </div>
            )}
            <div id="reader__dashboard_section_swaplink">
              <button
                id="html5-qrcode-anchor-scan-type-change"
                type="button"
                onClick={() => fileInputRef.current?.click()}
              >
                Scan an Image File
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const WindowsIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="#0284c7">
    <path d="M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-13.051-1.95" />
  </svg>
);

const SecurityTab = () => {
  const {
    userEmails, loading, handleMakePrimary,
    profileData, sessions, handleSignOutAll, expandedSessionId,
    setExpandedSessionId, handleRevokeSession, externalSessions,
    expandedExternalSessionId, setExpandedExternalSessionId, handleRevokeExternalSession,
    showSetup2FAModal, setShowSetup2FAModal, setup2FAData, setSetup2FACode,
    setup2FACode, error, setError, handleVerifyAndEnable2FA, handleCancel2FASetup,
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
    accessToken, accounts, businessSignupType, businessTypeData, calculateAge, clientId, customAlert, dashboardTab, fetchAuthenticatorAccounts, fetchEmails, fetchExternalSessions, fetchFullProfile, fetchRecoveryInfo, fetchSessions, fetchingSignupGstins, formData, gstData, handleAddAccount, handleBusinessTypeSelect, handleCreateAccountClick, handleCreateMailbox, handleEnable2FA, handleFileChange, handleFinalSignupSubmit, handleForgotInModal, handleForgotPasswordClick, handleForgotPasswordClickWithEmail, handleForgotPasswordIdentifierSubmit, handleGoToMailSignup, handleLogin, handleLogout, handleMailFormSubmit, handleOnboardingSubmit, handleProfileClick, handleRegisterProfile, handleResetPassword, handleSelectAccount, handleSendMobileOtp, handleSendOtp, handleSendParentOtp, handleSwitchAccount, handleVerificationCallback, handleVerifyGst, handleVerifyLogin2fa, handleVerifyMobileOtp, handleVerifyOtp, handleVerifyPan, handleVerifyParentOtp, leaveLegalPage, normalizeIdentifier, onboardingData, onboardingStep, panData, parentOtpSent, parseUserAgent, primaryBusinessData, primaryBusinessStep, recoveryOptions, redirectUri, registrationMode, resetSignupForm, saveAccount, selectedRecoveryMethod, setAccessToken, setAccounts, setAuthenticatorAccounts, setBusinessSignupType, setBusinessTypeData, setClientId, setCustomAlert, setDashboardTab, setExternalSessions, setFetchedGstins, setFetchingGstins, setFetchingSignupGstins, setFormData, setGstData, setLoading, setOnboardingData, setOnboardingStep, setPanData, setParentOtpSent, setPasswordForm, setPrimaryBusinessData, setPrimaryBusinessStep, setProfileData, setRecoveryInfo, setRecoveryOptions, setRedirectUri, setRegistrationMode, setSelectedRecoveryMethod, setSessions, setSettingsData, setSetup2FAData, setShowAccountSwitcher, setShowBusinessTypeModal, setSidebarCategory, setSignupFetchedGstins, setSignupType, setState, setSuccessMessage, setTempToken, setUseSavedAccount, setUserEmails, setUsernameSuggestions, setVerificationStatus, setVerifyPanResult, setView, setVkycUrl, settingsData, showAccountSwitcher, showAlert, showBusinessTypeModal, showGstModal, showLegalPage, showPanModal, sidebarCategory, signupFetchedGstins, signupType, successMessage, tempToken, useSavedAccount, usernameSuggestions, validatePassword, verificationStatus, verifyPanResult, view, vkycUrl, authLogo, cliksBusinessLogo, cliksLogo, bitToolLogo,} = useAppContext();

  const [sessionToRevoke, setSessionToRevoke] = useState(null);
  const [isRevokingAccess, setIsRevokingAccess] = useState(false);
  const [authGroupToDelete, setAuthGroupToDelete] = useState(null);
  const [selectedAuthRegistrationId, setSelectedAuthRegistrationId] = useState('');
  const [isDeletingAuthRegistration, setIsDeletingAuthRegistration] = useState(false);
  const [showDisable2FAModal, setShowDisable2FAModal] = useState(false);
  const [disable2FAMethod, setDisable2FAMethod] = useState('password');
  const [disable2FAPassword, setDisable2FAPassword] = useState('');
  const [showDisablePassword, setShowDisablePassword] = useState(false);
  const [disable2FACode, setDisable2FACode] = useState('');
  const [disable2FAError, setDisable2FAError] = useState('');
  const [isDisabling2FA, setIsDisabling2FA] = useState(false);
  const [twoFactorFeedback, setTwoFactorFeedback] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [isVerifySuccess, setIsVerifySuccess] = useState(false);
  const totpInputRef = useRef(null);

  const displayedAuthenticatorAccounts = React.useMemo(
    () => mergeAuthenticatorAccountsForDisplay(authenticatorAccounts),
    [authenticatorAccounts]
  );

  const activeExternalSessions = React.useMemo(
    () => filterActiveExternalSessions(externalSessions),
    [externalSessions]
  );

  useEffect(() => {
    if (accessToken && fetchAuthenticatorAccounts) {
      fetchAuthenticatorAccounts(accessToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  useEffect(() => {
    if (showSetup2FAModal) {
      setCopiedSecret(false);
      setIsVerifySuccess(false);
      setTimeout(() => {
        totpInputRef.current?.focus();
      }, 100);
    } else {
      setIsVerifySuccess(false);
    }
  }, [showSetup2FAModal]);

  const handleCopySecret = async () => {
    if (!setup2FAData?.secret) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(setup2FAData.secret);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = setup2FAData.secret;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch (err) {
      console.warn('Failed to copy secret:', err);
    }
  };

  const formatSecret = (sec) => (sec ? sec.replace(/(.{4})/g, '$1 ').trim() : '');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && sessionToRevoke && !isRevokingAccess) {
        setSessionToRevoke(null);
      }
      if (e.key === 'Escape' && authGroupToDelete && !isDeletingAuthRegistration) {
        setAuthGroupToDelete(null);
        setSelectedAuthRegistrationId('');
      }
      if (e.key === 'Escape' && showDisable2FAModal && !isDisabling2FA) {
        setShowDisable2FAModal(false);
        setDisable2FAError('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sessionToRevoke, isRevokingAccess, authGroupToDelete, isDeletingAuthRegistration, showDisable2FAModal, isDisabling2FA]);

  const [localForgotStep, setLocalForgotStep] = useState('none'); // 'none', 'options', 'otp', 'reset'
  const [localRecoveryOptions, setLocalRecoveryOptions] = useState({});
  const [selectedLocalMethod, setSelectedLocalMethod] = useState(null);
  const [localOtp, setLocalOtp] = useState('');
  const [localNewPassword, setLocalNewPassword] = useState('');
  const [localConfirmPassword, setLocalConfirmPassword] = useState('');
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    return () => {
      setPasswordForm({ ...INITIAL_PASSWORD_FORM });
      if (setError) setError('');
    };
  }, []);

  const startLocalForgotFlow = async () => {
    if (localLoading) return;
    setPasswordForm({ ...INITIAL_PASSWORD_FORM });
    setShowOldPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    if (setError) setError('');
    setLocalLoading(true);
    setLocalError('');
    const email = profileData?.email || formData.identifier;
    try {
      const { options } = await fetchForgotPasswordOptions({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: email,
      });
      setLocalRecoveryOptions(options);
      setLocalForgotStep('options');
    } catch (err) {
      setLocalError(err.isValidationError ? err.message : formatRecoveryError(err, 'options'));
    } finally {
      setLocalLoading(false);
    }
  };

  const handleLocalSendOtp = async (method) => {
    if (localLoading) return;
    setLocalLoading(true);
    setLocalError('');
    const email = profileData?.email || formData.identifier;
    try {
      await sendForgotPasswordOtp({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: email,
        method,
      });
      setSelectedLocalMethod(method);
      setLocalOtp('');
      setLocalForgotStep('otp');
    } catch (err) {
      setLocalError(err.isValidationError ? err.message : formatRecoveryError(err, 'send-otp'));
    } finally {
      setLocalLoading(false);
    }
  };

  const handleLocalVerifyOtp = async () => {
    if (localLoading) return;
    setLocalLoading(true);
    setLocalError('');
    const email = profileData?.email || formData.identifier;
    try {
      await verifyForgotPasswordOtp({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: email,
        otp: localOtp,
      });
      setLocalForgotStep('reset');
    } catch (err) {
      setLocalError(err.isValidationError ? err.message : formatRecoveryError(err, 'verify-otp'));
    } finally {
      setLocalLoading(false);
    }
  };

  const handleLocalResetPassword = async () => {
    if (localLoading) return;
    const { isValid } = validatePassword(localNewPassword);
    if (!isValid) {
      setLocalError('New password does not meet security requirements');
      return;
    }
    if (localNewPassword !== localConfirmPassword) {
      setLocalError('Passwords do not match');
      return;
    }
    setLocalLoading(true);
    setLocalError('');
    const email = profileData?.email || formData.identifier;
    try {
      await resetForgotPassword({
        axiosInstance: axios,
        apiBase: API_BASE,
        identifier: email,
        otp: localOtp,
        newPassword: localNewPassword,
      });
      closeChangePasswordModal();
      showAlert("Password reset successfully. Please sign in with your new password.");
      if (handleLogout) {
        handleLogout({ errorMessage: '' });
      }
    } catch (err) {
      setLocalError(err.isValidationError ? err.message : formatRecoveryError(err, 'reset-password'));
    } finally {
      setLocalLoading(false);
    }
  };

  const resetChangePasswordModalFields = () => {
    setLocalForgotStep('none');
    setLocalOtp('');
    setLocalNewPassword('');
    setLocalConfirmPassword('');
    setLocalError('');
    setPasswordForm({ ...INITIAL_PASSWORD_FORM });
    setError('');
    setShowOldPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const openChangePasswordModal = () => {
    resetChangePasswordModalFields();
    setShowChangePasswordModal(true);
  };

  const closeChangePasswordModal = () => {
    resetChangePasswordModalFields();
    setShowChangePasswordModal(false);
  };

  const handleChangePasswordSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const gate = shouldSubmitChangePassword({
      eventType: e?.type,
      isSubmitting: Boolean(loading || localLoading),
      passwordForm,
    });
    if (!gate.allowed) {
      if (e?.type === 'click' && !loading && !localLoading && gate.validation?.error) {
        setError(gate.validation.error);
      }
      return;
    }
    setLocalError('');
    const result = await handleChangePassword(e);
    if (result?.success) {
      resetChangePasswordModalFields();
    }
  };

  const openDisable2FAModal = () => {
    setDisable2FAMethod('password');
    setDisable2FAPassword('');
    setDisable2FACode('');
    setShowDisablePassword(false);
    setDisable2FAError('');
    setTwoFactorFeedback('');
    if (setError) setError('');
    setShowDisable2FAModal(true);
  };

  const closeDisable2FAModal = () => {
    if (isDisabling2FA) return;
    setShowDisable2FAModal(false);
    setDisable2FAPassword('');
    setDisable2FACode('');
    setShowDisablePassword(false);
    setDisable2FAError('');
  };

  const submitDisable2FA = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (isDisabling2FA) return;
    setDisable2FAError('');
    setIsDisabling2FA(true);
    try {
      const result = await handleDisable2FA({
        method: disable2FAMethod,
        password: disable2FAPassword,
        code: disable2FACode,
      });
      if (result?.success) {
        setShowDisable2FAModal(false);
        setDisable2FAPassword('');
        setDisable2FACode('');
        setTwoFactorFeedback(result.message || '2-Step Verification has been disabled.');
      } else if (result?.error) {
        setDisable2FAError(result.error);
      }
    } finally {
      setIsDisabling2FA(false);
    }
  };

  const isTwoFactorEnabled = Boolean(profileData?.twoFactorEnabled || settingsData?.twoFactorEnabled);

  return (
    <>
      
              <motion.div
                key="security"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="content-section"
              >
                <header className="section-header">
                  <h2>Security Dashboard</h2>
                  <p>Settings and recommendations to help you keep your account secure.</p>
                </header>

                {error && !showSetup2FAModal && !showAddAuthModal && !showChangePasswordModal && !showDisable2FAModal && (
                  <div className="b2auth-inline-error" role="alert" style={{ marginBottom: '16px' }}>
                    <AlertCircle size={16} />
                    <span>{error}</span>
                  </div>
                )}

                {twoFactorFeedback && (
                  <div className="account-settings-feedback success" role="status" style={{ marginBottom: '16px' }}>
                    <CheckCircle size={16} />
                    <span>{twoFactorFeedback}</span>
                  </div>
                )}

                <div className="security-grid">
                  {/* Signing in to B2Auth Section */}
                  <div className="security-section security-section-top">
                    <div className="header-with-flex">
                      <h3 className="identity-group-title"><LockIcon size={14} /> SIGNING IN TO B2AUTH</h3>
                    </div>
                    <div className="identity-container">
                      <div className="identity-row">
                        <div className="identity-leading">
                          <div className="identity-icon-box security-icon-box-blue"><LockIcon size={18} /></div>
                        </div>
                        <div className="identity-info">
                          <div className="identity-label">Password</div>
                          <div className="identity-sub">A secure password helps protect your B2Auth account.</div>
                        </div>
                        <div className="identity-trailing">
                          <button type="button" className="btn-dashboard-secondary" onClick={openChangePasswordModal}>
                            <Edit3 size={15} /> Change
                          </button>
                        </div>
                      </div>
                      <div className="identity-row">
                        <div className="identity-leading">
                          <div className="identity-icon-box security-icon-box-purple"><ShieldCheck size={18} /></div>
                        </div>
                        <div className="identity-info">
                          <div className="identity-label">2-Step Verification</div>
                          <div className="identity-sub">
                            <span className={`two-factor-status-label ${isTwoFactorEnabled ? 'on' : 'off'}`}>
                              {isTwoFactorEnabled ? 'On' : 'Off'}
                            </span>
                          </div>
                        </div>
                        <div className="identity-trailing">
                          {isTwoFactorEnabled ? (
                            <div className="status-with-action">
                              <div className="status-indicator-pill on">Enabled</div>
                              <button
                                type="button"
                                className="btn-dashboard-danger"
                                onClick={openDisable2FAModal}
                                disabled={loading || isDisabling2FA}
                              >
                                Disable
                              </button>
                            </div>
                          ) : (
                            <div className="status-with-action">
                              <div className="status-indicator-pill off">Disabled</div>
                              <button
                                type="button"
                                className="btn-dashboard-primary"
                                onClick={() => {
                                  setTwoFactorFeedback('');
                                  handleEnable2FA();
                                }}
                                disabled={loading}
                              >
                                <ShieldCheck size={16} /> Enable
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Cloud Authenticator Section */}
                  <div className="security-section security-section-top cloud-authenticator-section">
                    <div className="header-with-flex">
                      <h3 className="identity-group-title"><Smartphone size={14} /> CLOUD AUTHENTICATOR</h3>
                      <button className="btn-dashboard-primary" onClick={() => setShowAddAuthModal(true)}>
                        <Plus size={15} /> Add account
                      </button>
                    </div>
                    <div className="identity-container cloud-authenticator-container">
                      {displayedAuthenticatorAccounts.length > 0 ? (
                        displayedAuthenticatorAccounts.map((acc, idx) => (
                          <div key={String(acc.key ?? acc.id ?? `${acc.accountName || acc.name || 'auth'}-${idx}`)} className="identity-row auth-row">
                            <div className="identity-leading">
                              <div className="identity-icon-box security-icon-box-blue"><Smartphone size={18} /></div>
                            </div>
                            <div className="identity-info">
                              <div className="identity-label">
                                {acc.accountName || acc.name || 'Cloud Authenticator'}
                              </div>
                              <div className="identity-sub">
                                <span className="two-factor-status-label on">Authenticator connected</span>
                                {acc.account && !acc.accountName?.includes(acc.account) && ` • ${acc.account}`}
                                {!acc.account && acc.email && !acc.accountName?.includes(acc.email) && ` • ${acc.email}`}
                              </div>
                            </div>
                            <div className="identity-trailing">
                              <button
                                className="btn-dashboard-danger"
                                onClick={() => {
                                  if (Array.isArray(acc.registrations) && acc.registrations.length > 1) {
                                    setAuthGroupToDelete(acc);
                                    setSelectedAuthRegistrationId('');
                                    return;
                                  }
                                  handleDeleteAuthenticatorAccount(acc.id);
                                }}
                              >
                                <Trash2 size={14} /> Delete
                              </button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="cloud-auth-empty-card">
                          <div className="cloud-auth-empty-icon-box">
                            <Smartphone size={22} />
                          </div>
                          <div className="cloud-auth-empty-info">
                            <div className="cloud-auth-empty-title">No authenticator accounts synced.</div>
                            <div className="cloud-auth-empty-sub">Add an account to keep your B2Auth account secure.</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Your Devices Section */}
                  <div className="security-section">
                    <h3 className="identity-group-title"><Monitor size={14} /> ACTIVE SESSIONS</h3>
                    <div className="identity-container scrollable-identity-container">
                      {sessions.map(session => {
                        const device = parseUserAgent(session.userAgent);
                        const isWindows = session.userAgent?.toLowerCase().includes('windows') || device.name?.toLowerCase().includes('windows');
                        return (
                          <div key={session.id} className="session-item-wrapper">
                            <div 
                              className="identity-row" 
                              onClick={() => setExpandedSessionId(expandedSessionId === session.id ? null : session.id)}
                              style={{ cursor: 'pointer' }}
                            >
                              <div className="identity-leading">
                                <div className="identity-icon-box security-icon-box-blue">
                                  {isWindows ? <WindowsIcon /> :
                                    device.type === 'phone' ? <Smartphone size={18} /> :
                                    device.type === 'tablet' ? <Tablet size={18} /> : <Monitor size={18} />}
                                </div>
                              </div>
                              <div className="identity-info">
                                <div className="identity-label">
                                  {device.name}
                                  {session.isCurrentSession && <span className="current-badge-mini">This device</span>}
                                </div>
                                <div className="identity-sub">{session.ipAddress} • {device.browser}</div>
                              </div>
                              <div className="identity-trailing">
                                {!session.isCurrentSession && (
                                  <button className="btn-dashboard-danger" onClick={(e) => { e.stopPropagation(); handleRevokeSession(session.id); }}>
                                    <LogOut size={14} /> Sign Out
                                  </button>
                                )}
                              </div>
                            </div>
                            {expandedSessionId === session.id && (
                              <div className="session-details-expanded">
                                <div style={{ marginBottom: '6px' }}><strong>Location:</strong> {session.location || 'Unknown'}</div>
                                <div><strong>Device/Browser:</strong> {session.userAgent || 'Unknown'}</div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Connected Apps Section */}
                  <div className="security-section">
                    <h3 className="identity-group-title"><Globe size={14} /> THIRD-PARTY APPS WITH ACCOUNT ACCESS</h3>
                    <div className="identity-container scrollable-identity-container">
                      {activeExternalSessions.length > 0 ? activeExternalSessions.map(session => {
                        const device = parseUserAgent(session.userAgent);
                        const isBeta = session.appName?.toLowerCase().includes('beta');
                        return (
                        <div key={session.id} className="session-item-wrapper">
                          <div 
                            className="identity-row" 
                            onClick={() => setExpandedExternalSessionId(expandedExternalSessionId === session.id ? null : session.id)} 
                            style={{ cursor: 'pointer' }}
                          >
                            <div className="identity-leading">
                              <div className="identity-icon-box security-icon-box-blue">
                                {isBeta ? (
                                  <span className="app-letter-badge">B</span>
                                ) : session.appName?.toLowerCase().includes('cliks business') ? (
                                  <img src={cliksBusinessLogo} alt="Cliks Business" style={{ width: '20px', height: '20px', objectFit: 'contain' }} />
                                ) : session.appName?.toLowerCase().includes('cliks') ? (
                                  <img src={cliksLogo} alt="Cliks" style={{ width: '20px', height: '20px', objectFit: 'contain' }} />
                                ) : session.appName?.toLowerCase().includes('bit tool') || session.appName?.toLowerCase().includes('bit-tool') ? (
                                  <img src={bitToolLogo} alt="Bit Tool" style={{ width: '20px', height: '20px', objectFit: 'contain' }} />
                                ) : (
                                  <span className="app-letter-badge">{session.appName?.charAt(0) || 'A'}</span>
                                )}
                              </div>
                            </div>
                            <div className="identity-info">
                              <div className="identity-label">{session.appName}</div>
                              <div className="identity-sub">
                                {session.ipAddress} • {device.browser} on {device.name}
                              </div>
                            </div>
                            <div className="identity-trailing">
                              <button className="btn-dashboard-danger" onClick={(e) => { e.stopPropagation(); setSessionToRevoke(session); }}>
                                <Trash2 size={14} /> Remove access
                              </button>
                            </div>
                          </div>
                          {expandedExternalSessionId === session.id && (
                            <div className="session-details-expanded">
                              <div style={{ marginBottom: '6px' }}><strong>Location:</strong> {session.location || 'Unknown'}</div>
                              <div><strong>User Agent:</strong> {session.userAgent || 'Unknown'}</div>
                            </div>
                          )}
                        </div>
                      );
                      }) : (
                        <div className="empty-row-hint">No apps have access to your account.</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Custom Remove Access Confirmation Modal */}
                {sessionToRevoke && (
                  <div 
                    className="remove-access-modal-overlay"
                    onClick={(e) => {
                      if (e.target === e.currentTarget && !isRevokingAccess) {
                        setSessionToRevoke(null);
                      }
                    }}
                  >
                    <div 
                      className="remove-access-modal-card animate-scale-in"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="remove-access-icon-badge">
                        <Trash2 size={24} />
                      </div>

                      <h3 className="remove-access-modal-title">Remove access?</h3>
                      
                      <p className="remove-access-modal-desc">
                        Are you sure you want to remove access for this application?
                      </p>

                      <p className="remove-access-modal-sub">
                        This application will no longer have access to your B2Auth account.
                      </p>

                      <div className="remove-access-btn-group">
                        <button
                          type="button"
                          className="btn-remove-access-cancel"
                          onClick={() => setSessionToRevoke(null)}
                          disabled={isRevokingAccess}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="btn-remove-access-confirm"
                          onClick={async () => {
                            if (isRevokingAccess || !sessionToRevoke) return;
                            setIsRevokingAccess(true);
                            try {
                              const success = await handleRevokeExternalSession(sessionToRevoke.id);
                              if (success !== false) {
                                setSessionToRevoke(null);
                                setTwoFactorFeedback('Application access revoked successfully.');
                              }
                            } finally {
                              setIsRevokingAccess(false);
                            }
                          }}
                          disabled={isRevokingAccess}
                        >
                          {isRevokingAccess ? (
                            <>
                              <RefreshCw size={14} className="spin" />
                              <span>Removing...</span>
                            </>
                          ) : (
                            <>
                              <Trash2 size={14} />
                              <span>Remove access</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Explicit Authenticator Registration Selection Modal (when multiple registrations share an email) */}
                {authGroupToDelete && (
                  <div
                    className="remove-access-modal-overlay"
                    onClick={(e) => {
                      if (e.target === e.currentTarget && !isDeletingAuthRegistration) {
                        setAuthGroupToDelete(null);
                        setSelectedAuthRegistrationId('');
                      }
                    }}
                  >
                    <div
                      className="remove-access-modal-card animate-scale-in"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="remove-access-icon-badge">
                        <Trash2 size={24} />
                      </div>

                      <h3 className="remove-access-modal-title">Select registration to delete</h3>

                      <p className="remove-access-modal-desc">
                        Multiple authenticator registrations exist for{' '}
                        <strong>{authGroupToDelete.normalizedEmail || authGroupToDelete.accountName}</strong>.
                        Choose the specific registration you want to delete:
                      </p>

                      <div className="auth-registration-select-list">
                        {(authGroupToDelete.registrations || []).map((reg, idx) => {
                          const regId = String(reg.id ?? '');
                          const isSelected = selectedAuthRegistrationId === regId;
                          return (
                            <label
                              key={regId || `reg-${idx}`}
                              className={`auth-registration-option${isSelected ? ' selected' : ''}`}
                            >
                              <input
                                type="radio"
                                name="auth-registration-delete"
                                value={regId}
                                checked={isSelected}
                                onChange={() => setSelectedAuthRegistrationId(regId)}
                                disabled={isDeletingAuthRegistration}
                              />
                              <div className="auth-registration-option-info">
                                <span className="auth-registration-option-name">
                                  {reg.accountName || reg.name || 'Cloud Authenticator'}
                                </span>
                                <span className="auth-registration-option-meta">
                                  ID #{reg.id}
                                  {reg.createdAt ? ` • Added ${new Date(reg.createdAt).toLocaleString()}` : ''}
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      <div className="remove-access-btn-group">
                        <button
                          type="button"
                          className="btn-remove-access-cancel"
                          onClick={() => {
                            setAuthGroupToDelete(null);
                            setSelectedAuthRegistrationId('');
                          }}
                          disabled={isDeletingAuthRegistration}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="btn-remove-access-confirm"
                          disabled={!selectedAuthRegistrationId || isDeletingAuthRegistration}
                          onClick={async () => {
                            if (!selectedAuthRegistrationId || isDeletingAuthRegistration) return;
                            setIsDeletingAuthRegistration(true);
                            try {
                              const success = await handleDeleteAuthenticatorAccount(selectedAuthRegistrationId);
                              if (success) {
                                setAuthGroupToDelete(null);
                                setSelectedAuthRegistrationId('');
                              }
                            } finally {
                              setIsDeletingAuthRegistration(false);
                            }
                          }}
                        >
                          <Trash2 size={14} />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Disable 2-Step Verification Re-Authentication Modal */}
                {showDisable2FAModal && (
                  <div
                    className="auth-modal-overlay"
                    onClick={(e) => {
                      if (e.target === e.currentTarget) closeDisable2FAModal();
                    }}
                  >
                    <div
                      className="auth-modal-content animate-scale-in"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="auth-modal-header add-authenticator-header">
                        <div className="auth-header-left">
                          <div className="auth-header-shield-badge">
                            <ShieldCheck size={20} className="auth-shield-icon" />
                          </div>
                          <div className="auth-header-text">
                            <h3 className="auth-modal-title">Disable 2-Step Verification</h3>
                            <p className="auth-modal-subtitle">Confirm your identity to disable 2-Step Verification.</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="auth-close-btn"
                          onClick={closeDisable2FAModal}
                          disabled={isDisabling2FA}
                          aria-label="Close"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      <div className="auth-tab-switcher">
                        <button
                          type="button"
                          className={`auth-tab-btn ${disable2FAMethod === 'password' ? 'active' : ''}`}
                          onClick={() => {
                            setDisable2FAMethod('password');
                            setDisable2FAError('');
                          }}
                          disabled={isDisabling2FA}
                        >
                          <Lock size={16} />
                          <span>Account Password</span>
                        </button>
                        <button
                          type="button"
                          className={`auth-tab-btn ${disable2FAMethod === 'code' ? 'active' : ''}`}
                          onClick={() => {
                            setDisable2FAMethod('code');
                            setDisable2FAError('');
                          }}
                          disabled={isDisabling2FA}
                        >
                          <KeyRound size={16} />
                          <span>Verification Code</span>
                        </button>
                      </div>

                      <form className="auth-modal-body" onSubmit={submitDisable2FA} noValidate>
                        <div className="manual-entry-card-wrapper">
                          <div className="manual-form-body">
                            {disable2FAMethod === 'password' ? (
                              <div className="manual-input-group">
                                <label htmlFor="disable-2fa-password">Account Password</label>
                                <div className="input-with-icon">
                                  <Lock size={18} className="input-icon" />
                                  <input
                                    id="disable-2fa-password"
                                    type={showDisablePassword ? 'text' : 'password'}
                                    placeholder="Enter your password"
                                    value={disable2FAPassword}
                                    onChange={(e) => {
                                      setDisable2FAPassword(e.target.value);
                                      if (disable2FAError) setDisable2FAError('');
                                    }}
                                    disabled={isDisabling2FA}
                                    autoFocus
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowDisablePassword((prev) => !prev)}
                                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex' }}
                                    aria-label={showDisablePassword ? 'Hide password' : 'Show password'}
                                  >
                                    {showDisablePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="manual-input-group">
                                <label htmlFor="disable-2fa-code">Authenticator or Recovery Code</label>
                                <div className="input-with-icon">
                                  <KeyRound size={18} className="input-icon" />
                                  <input
                                    id="disable-2fa-code"
                                    type="text"
                                    placeholder="Enter 6-digit code or recovery code"
                                    value={disable2FACode}
                                    onChange={(e) => {
                                      setDisable2FACode(e.target.value);
                                      if (disable2FAError) setDisable2FAError('');
                                    }}
                                    disabled={isDisabling2FA}
                                    autoComplete="one-time-code"
                                    autoFocus
                                  />
                                </div>
                              </div>
                            )}

                            {disable2FAError && (
                              <div className="b2auth-inline-error" role="alert">
                                <AlertCircle size={15} />
                                <span>{disable2FAError}</span>
                              </div>
                            )}

                            <div className="remove-access-btn-group" style={{ marginTop: '8px' }}>
                              <button
                                type="button"
                                className="btn-remove-access-cancel"
                                onClick={closeDisable2FAModal}
                                disabled={isDisabling2FA}
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="btn-remove-access-confirm"
                                disabled={
                                  isDisabling2FA ||
                                  (disable2FAMethod === 'password' ? !disable2FAPassword.trim() : !disable2FACode.trim())
                                }
                              >
                                {isDisabling2FA ? (
                                  <>
                                    <RefreshCw size={14} className="spin" />
                                    <span>Disabling...</span>
                                  </>
                                ) : (
                                  <span>Disable</span>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {/* Add Authenticator Account Modal */}
                {showAddAuthModal && (
                  <div className="auth-modal-overlay">
                    <div className="auth-modal-content animate-scale-in">
                      <div className="auth-modal-header add-authenticator-header">
                        <div className="auth-header-left">
                          <div className="auth-header-shield-badge">
                            <ShieldCheck size={20} className="auth-shield-icon" />
                          </div>
                          <div className="auth-header-text">
                            <h3 className="auth-modal-title">Add Authenticator Account</h3>
                            <p className="auth-modal-subtitle">Connect an authenticator to secure your B2Auth account.</p>
                          </div>
                        </div>
                        <button className="auth-close-btn" onClick={() => setShowAddAuthModal(false)} aria-label="Close">
                          <X size={18} />
                        </button>
                      </div>

                      <div className="auth-tab-switcher">
                        <button
                          type="button"
                          className={`auth-tab-btn ${addAuthMode === "scan" ? "active" : ""}`}
                          onClick={() => setAddAuthMode("scan")}
                        >
                          <QrCode size={16} />
                          <span>Scan QR Code</span>
                        </button>
                        <button
                          type="button"
                          className={`auth-tab-btn ${addAuthMode === "manual" ? "active" : ""}`}
                          onClick={() => setAddAuthMode("manual")}
                        >
                          <Keyboard size={16} />
                          <span>Manual Entry</span>
                        </button>
                      </div>

                      <div className="auth-modal-body">
                        {addAuthMode === "scan" ? (
                          <QrScannerCard onScanSuccess={handleProcessQR} />
                        ) : (
                          <div className="manual-entry-card-wrapper">
                            <div className="manual-entry-card">
                              <div className="manual-card-header">
                                <div className="manual-illustration-wrap">
                                  <svg width="48" height="48" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    {/* Phone Screen & Body */}
                                    <rect x="25" y="14" width="30" height="42" rx="6" stroke="#4F46E5" strokeWidth="2.5" fill="#FFFFFF"/>
                                    {/* TOTP 2x2 Grid Bits */}
                                    <rect x="31" y="21" width="6" height="6" rx="1.5" fill="#4F46E5"/>
                                    <rect x="43" y="21" width="6" height="6" rx="1.5" fill="#4F46E5"/>
                                    <rect x="31" y="31" width="6" height="6" rx="1.5" fill="#6366F1"/>
                                    <rect x="43" y="31" width="6" height="6" rx="1.5" fill="#6366F1"/>
                                    {/* Keypad Base Dock */}
                                    <rect x="18" y="44" width="44" height="22" rx="6" stroke="#4F46E5" strokeWidth="2.5" fill="#FFFFFF"/>
                                    <circle cx="27" cy="51" r="1.5" fill="#4F46E5"/>
                                    <circle cx="35" cy="51" r="1.5" fill="#4F46E5"/>
                                    <circle cx="45" cy="51" r="1.5" fill="#4F46E5"/>
                                    <circle cx="53" cy="51" r="1.5" fill="#4F46E5"/>
                                    <line x1="27" y1="58" x2="53" y2="58" stroke="#4F46E5" strokeWidth="2.2" strokeLinecap="round"/>
                                    {/* Spark Signals */}
                                    <line x1="64" y1="20" x2="68" y2="17" stroke="#3B82F6" strokeWidth="2.5" strokeLinecap="round"/>
                                    <line x1="65" y1="28" x2="70" y2="28" stroke="#3B82F6" strokeWidth="2.5" strokeLinecap="round"/>
                                    <line x1="64" y1="36" x2="68" y2="39" stroke="#3B82F6" strokeWidth="2.5" strokeLinecap="round"/>
                                  </svg>
                                </div>
                                <h4 className="manual-card-title">Enter Account Details</h4>
                                <p className="manual-card-subtitle">Manually enter the information from your authenticator app.</p>
                              </div>

                              <div className="manual-form-body">
                                <div className="manual-input-group">
                                  <label htmlFor="auth-account-name">Account Name</label>
                                  <div className="input-with-icon">
                                    <User size={18} className="input-icon" />
                                    <input
                                      id="auth-account-name"
                                      type="text"
                                      placeholder="e.g. GitHub: vishal"
                                      value={manualAuthData.name}
                                      onChange={e => setManualAuthData({ ...manualAuthData, name: e.target.value })}
                                      autoComplete="off"
                                    />
                                  </div>
                                </div>

                                <div className="manual-input-group">
                                  <label htmlFor="auth-secret-key">Secret Key</label>
                                  <div className="input-with-icon">
                                    <KeyRound size={18} className="input-icon" />
                                    <input
                                      id="auth-secret-key"
                                      type="text"
                                      placeholder="Enter 2FA secret"
                                      value={manualAuthData.secret}
                                      onChange={e => setManualAuthData({ ...manualAuthData, secret: e.target.value })}
                                      autoComplete="off"
                                    />
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  className="manual-save-btn"
                                  onClick={() => handleAddAuthenticatorAccount(manualAuthData.name, manualAuthData.secret)}
                                  disabled={!manualAuthData.name || !manualAuthData.secret}
                                >
                                  <span>Save Account</span>
                                  <ChevronRight size={18} />
                                </button>
                              </div>
                            </div>

                            <button
                              type="button"
                              className="manual-cancel-btn"
                              onClick={() => setShowAddAuthModal(false)}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 2FA Setup Modal */}
                {showSetup2FAModal && (() => {
                  const userAccount = profileData?.email || formData?.identifier || 'User';
                  const totpUri = setup2FAData.qrCodeUrl || (setup2FAData.secret ? `otpauth://totp/B2Auth:${encodeURIComponent(userAccount)}?secret=${setup2FAData.secret}&issuer=B2Auth&algorithm=SHA1&digits=6&period=30` : '');

                  const handleModalClose = () => {
                    setIsVerifySuccess(false);
                    handleCancel2FASetup();
                  };

                  const handleSubmit2FA = async (e) => {
                    e.preventDefault();
                    const success = await handleVerifyAndEnable2FA(e);
                    if (success) {
                      setIsVerifySuccess(true);
                      setTimeout(() => {
                        setIsVerifySuccess(false);
                        setShowSetup2FAModal(false);
                      }, 1300);
                    }
                  };

                  return (
                    <div className="auth-modal-overlay">
                      <div className="totp-modal-content animate-scale-in">
                        <div className="totp-modal-header">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <ShieldCheck size={20} color="var(--primary)" />
                            <h3>Enable 2-Step Verification</h3>
                          </div>
                          <button
                            type="button"
                            className="auth-close-btn"
                            onClick={handleModalClose}
                            disabled={loading}
                            aria-label="Close modal"
                          >
                            <X size={18} />
                          </button>
                        </div>

                        {isVerifySuccess ? (
                          <div className="totp-modal-body" style={{ textAlign: 'center', padding: '28px 20px' }}>
                            <div style={{
                              width: '50px',
                              height: '50px',
                              borderRadius: '50%',
                              background: '#ecfdf5',
                              color: '#10b981',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              margin: '0 auto 12px auto'
                            }}>
                              <CheckCircle size={28} />
                            </div>
                            <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#0f172a', margin: '0 0 6px 0' }}>
                              Verification Successful!
                            </h3>
                            <p style={{ fontSize: '13px', color: '#64748b', margin: 0, lineHeight: 1.4 }}>
                              2-Step Verification has been successfully enabled for your account.
                            </p>
                          </div>
                        ) : (
                          <form onSubmit={handleSubmit2FA} className="totp-modal-form">
                            <div className="totp-modal-body">
                              <p className="totp-modal-subtitle">
                                Scan this QR code with your authenticator app (Google Authenticator, Microsoft Authenticator, Authy, etc.) or manually enter the key below.
                              </p>

                              {/* Scannable QR Code */}
                              <div className="totp-qr-wrapper">
                                {totpUri ? (
                                  <QRCodeSVG
                                    value={totpUri}
                                    size={130}
                                    level="M"
                                    includeMargin={true}
                                  />
                                ) : (
                                  <div className="totp-qr-placeholder">
                                    <RefreshCw className="spin" size={24} color="#94a3b8" />
                                  </div>
                                )}
                              </div>

                              {/* Manual Secret Key with Copy Button */}
                              <div className="totp-secret-container">
                                <div className="totp-secret-label-row">
                                  <span className="totp-secret-label">Secret Key (Manual Entry)</span>
                                  <button
                                    type="button"
                                    className={`totp-copy-btn ${copiedSecret ? 'copied' : ''}`}
                                    onClick={handleCopySecret}
                                    disabled={!setup2FAData.secret}
                                    title="Copy secret key to clipboard"
                                    aria-label="Copy secret key"
                                  >
                                    {copiedSecret ? <Check size={12} /> : <Copy size={12} />}
                                    <span>{copiedSecret ? 'Copied!' : 'Copy'}</span>
                                  </button>
                                </div>
                                <div className="totp-secret-box">
                                  <code className="totp-secret-code">
                                    {formatSecret(setup2FAData.secret)}
                                  </code>
                                </div>
                              </div>

                              {/* Inline Error Message with Dismiss X */}
                              {error && (
                                <div className="totp-inline-error" role="alert">
                                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                                  <span className="totp-error-text">{error}</span>
                                  <button
                                    type="button"
                                    className="totp-error-close-btn"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setError('');
                                    }}
                                    aria-label="Dismiss error"
                                    title="Dismiss error"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              )}

                              {/* 6-Digit Verification Code Input */}
                              <div className="totp-code-input-group">
                                <label className="totp-input-label" htmlFor="totp-code-input">Verification Code</label>
                                <p className="totp-input-subtext">Enter the current 6-digit code shown in your app</p>
                                <input
                                  id="totp-code-input"
                                  ref={totpInputRef}
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  maxLength={6}
                                  placeholder="000000"
                                  value={setup2FACode}
                                  onChange={(e) => {
                                    if (error) setError('');
                                    setSetup2FACode(e.target.value.replace(/\D/g, '').slice(0, 6));
                                  }}
                                  disabled={loading}
                                  autoFocus
                                  autoComplete="one-time-code"
                                  className="totp-code-field"
                                  required
                                />
                              </div>
                            </div>

                            <div className="totp-modal-footer">
                              <button
                                type="button"
                                className="text-btn"
                                onClick={handleModalClose}
                                disabled={loading}
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="primary-btn totp-verify-btn"
                                disabled={loading || setup2FACode.length !== 6}
                              >
                                {loading ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                    <RefreshCw size={15} className="spin" />
                                    <span>Verifying...</span>
                                  </span>
                                ) : (
                                  'Verify & Enable'
                                )}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Change Password Modal */}
                {showChangePasswordModal && (() => {
                  const newPwdVal = passwordForm.newPassword || '';
                  const reqs = evaluateChangePasswordRequirements(newPwdVal);
                  const upperLowerMet = reqs.upperLowerMet;
                  const changePwdValidation = validateChangePasswordForm(passwordForm);

                  return (
                    <div className="auth-modal-overlay">
                      <div className="change-pwd-modal-content animate-scale-in">
                        {localForgotStep === 'none' ? (
                          <>
                            <div className="change-pwd-header">
                              <div className="change-pwd-header-left">
                                <div className="change-pwd-lock-badge">
                                  <Lock size={20} />
                                </div>
                                <div className="change-pwd-header-text">
                                  <h3 className="change-pwd-title">Change Password</h3>
                                  <p className="change-pwd-subtitle">Update your password to keep your B2Auth account secure.</p>
                                </div>
                              </div>
                              <button type="button" className="change-pwd-close-btn" onClick={closeChangePasswordModal} aria-label="Close">
                                <X size={16} />
                              </button>
                            </div>

                            <form
                              className="change-pwd-body"
                              onSubmit={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                }
                              }}
                              noValidate
                            >

                              {/* Current Password Field */}
                              <div className="change-pwd-field">
                                <div className="change-pwd-label-row">
                                  <label htmlFor="change-password-current" className="change-pwd-label">Current Password</label>
                                  <button 
                                    type="button" 
                                    onClick={startLocalForgotFlow} 
                                    className="change-pwd-forgot-link"
                                  >
                                    Forgot password?
                                  </button>
                                </div>
                                <div className="change-pwd-input-wrap">
                                  <Lock size={16} className="change-pwd-input-icon" />
                                  <input
                                    id="change-password-current"
                                    name="currentPassword"
                                    type={showOldPassword ? "text" : "password"}
                                    autoComplete="current-password"
                                    placeholder="Enter current password"
                                    value={passwordForm.oldPassword}
                                    onChange={e => {
                                      const val = e.target.value;
                                      setPasswordForm(prev => ({ ...prev, oldPassword: val }));
                                      if (error) setError('');
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="change-pwd-toggle-btn"
                                    onClick={() => setShowOldPassword(prev => !prev)}
                                    aria-label={showOldPassword ? "Hide current password" : "Show current password"}
                                    aria-pressed={showOldPassword}
                                  >
                                    {showOldPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                  </button>
                                </div>
                              </div>

                              {/* New Password Field */}
                              <div className="change-pwd-field">
                                <label htmlFor="change-password-new" className="change-pwd-label">New Password</label>
                                <div className="change-pwd-input-wrap">
                                  <Lock size={16} className="change-pwd-input-icon" />
                                  <input
                                    id="change-password-new"
                                    name="newPassword"
                                    type={showNewPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    placeholder="Enter new password"
                                    value={passwordForm.newPassword}
                                    onChange={e => {
                                      const val = e.target.value;
                                      setPasswordForm(prev => ({ ...prev, newPassword: val }));
                                      if (error) setError('');
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="change-pwd-toggle-btn"
                                    onClick={() => setShowNewPassword(prev => !prev)}
                                    aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                                    aria-pressed={showNewPassword}
                                  >
                                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                  </button>
                                </div>

                                {/* Password Requirements */}
                                <div className="change-pwd-requirements-grid">
                                  <div className={`change-pwd-req-item ${reqs.minLength ? 'met' : ''}`}>
                                    {reqs.minLength ? (
                                      <CheckCircle size={14} className="req-icon met" />
                                    ) : (
                                      <Circle size={14} className="req-icon" />
                                    )}
                                    <span>At least 8 characters</span>
                                  </div>
                                  <div className={`change-pwd-req-item ${reqs.hasNumber ? 'met' : ''}`}>
                                    {reqs.hasNumber ? (
                                      <CheckCircle size={14} className="req-icon met" />
                                    ) : (
                                      <Circle size={14} className="req-icon" />
                                    )}
                                    <span>Include a number</span>
                                  </div>
                                  <div className={`change-pwd-req-item ${upperLowerMet ? 'met' : ''}`}>
                                    {upperLowerMet ? (
                                      <CheckCircle size={14} className="req-icon met" />
                                    ) : (
                                      <Circle size={14} className="req-icon" />
                                    )}
                                    <span>Include uppercase and lowercase letters</span>
                                  </div>
                                  <div className={`change-pwd-req-item ${reqs.hasSpecial ? 'met' : ''}`}>
                                    {reqs.hasSpecial ? (
                                      <CheckCircle size={14} className="req-icon met" />
                                    ) : (
                                      <Circle size={14} className="req-icon" />
                                    )}
                                    <span>Include a special character (! @ # $ % ^ & *)</span>
                                  </div>
                                </div>
                              </div>

                              {/* Confirm New Password Field */}
                              <div className="change-pwd-field">
                                <label htmlFor="change-password-confirm" className="change-pwd-label">Confirm New Password</label>
                                <div className="change-pwd-input-wrap">
                                  <Lock size={16} className="change-pwd-input-icon" />
                                  <input
                                    id="change-password-confirm"
                                    name="confirmNewPassword"
                                    type={showConfirmPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    placeholder="Confirm new password"
                                    value={passwordForm.confirmPassword}
                                    onChange={e => {
                                      const val = e.target.value;
                                      setPasswordForm(prev => ({ ...prev, confirmPassword: val }));
                                      if (error) setError('');
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="change-pwd-toggle-btn"
                                    onClick={() => setShowConfirmPassword(prev => !prev)}
                                    aria-label={showConfirmPassword ? "Hide confirm new password" : "Show confirm new password"}
                                    aria-pressed={showConfirmPassword}
                                  >
                                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                  </button>
                                </div>
                              </div>

                              {(error || localError) && (
                                <div className="change-pwd-error-inline" role="alert">
                                  {error || localError}
                                </div>
                              )}

                              {/* Actions */}
                              <div className="change-pwd-footer">
                                <button
                                  type="button"
                                  className="btn-change-pwd-cancel"
                                  onClick={closeChangePasswordModal}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  className="btn-change-pwd-submit"
                                  onClick={handleChangePasswordSubmit}
                                  disabled={loading || localLoading || !changePwdValidation.valid}
                                >
                                  {loading || localLoading ? (
                                    <>
                                      <RefreshCw className="spin" size={15} />
                                      <span>Updating...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock size={15} />
                                      <span>Update Password</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </form>
                          </>
                        ) : localForgotStep === 'options' ? (
                          <>
                            <div className="change-pwd-header">
                              <div className="change-pwd-header-left">
                                <div className="change-pwd-lock-badge">
                                  <Lock size={20} />
                                </div>
                                <div className="change-pwd-header-text">
                                  <h3 className="change-pwd-title">Forgot Password</h3>
                                  <p className="change-pwd-subtitle">Choose a method to recover your password.</p>
                                </div>
                              </div>
                              <button type="button" className="change-pwd-close-btn" onClick={closeChangePasswordModal} aria-label="Close">
                                <X size={16} />
                              </button>
                            </div>
                            <div className="change-pwd-body">
                              <div className="recovery-options-list" style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
                                {localRecoveryOptions?.recoveryEmail && (
                                  <div
                                    className={`recovery-option-card ${selectedLocalMethod === 'EMAIL' ? 'selected' : ''}`}
                                    onClick={() => setSelectedLocalMethod('EMAIL')}
                                    style={{ padding: '16px', border: '1px solid #e2e8f0', borderRadius: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', backgroundColor: selectedLocalMethod === 'EMAIL' ? '#eff6ff' : 'transparent', borderColor: selectedLocalMethod === 'EMAIL' ? '#3b82f6' : '#e2e8f0' }}
                                  >
                                    <Mail size={22} color="#2563eb" />
                                    <div>
                                      <div style={{ fontWeight: '600', color: '#0f172a' }}>Email</div>
                                      <div style={{ fontSize: '13px', color: '#64748b' }}>{localRecoveryOptions.recoveryEmail}</div>
                                    </div>
                                  </div>
                                )}
                                {localRecoveryOptions?.phoneNumber && (
                                  <div
                                    className={`recovery-option-card ${selectedLocalMethod === 'PHONE' ? 'selected' : ''}`}
                                    onClick={() => setSelectedLocalMethod('PHONE')}
                                    style={{ padding: '16px', border: '1px solid #e2e8f0', borderRadius: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', backgroundColor: selectedLocalMethod === 'PHONE' ? '#eff6ff' : 'transparent', borderColor: selectedLocalMethod === 'PHONE' ? '#3b82f6' : '#e2e8f0' }}
                                  >
                                    <Smartphone size={22} color="#2563eb" />
                                    <div>
                                      <div style={{ fontWeight: '600', color: '#0f172a' }}>Phone</div>
                                      <div style={{ fontSize: '13px', color: '#64748b' }}>{localRecoveryOptions.phoneNumber}</div>
                                    </div>
                                  </div>
                                )}
                              </div>
                              {localError && <div className="change-pwd-error-inline">{localError}</div>}
                              <div className="change-pwd-footer">
                                <button
                                  type="button"
                                  className="btn-change-pwd-cancel"
                                  onClick={() => setLocalForgotStep('none')}
                                >
                                  Back
                                </button>
                                <button
                                  type="button"
                                  className="btn-change-pwd-submit"
                                  onClick={() => handleLocalSendOtp(selectedLocalMethod)}
                                  disabled={localLoading || !selectedLocalMethod}
                                >
                                  {localLoading ? <RefreshCw className="spin" size={15} /> : "Send Code"}
                                </button>
                              </div>
                            </div>
                          </>
                        ) : localForgotStep === 'otp' ? (
                          <>
                            <div className="change-pwd-header">
                              <div className="change-pwd-header-left">
                                <div className="change-pwd-lock-badge">
                                  <Lock size={20} />
                                </div>
                                <div className="change-pwd-header-text">
                                  <h3 className="change-pwd-title">Enter Verification Code</h3>
                                  <p className="change-pwd-subtitle">Code sent to {selectedLocalMethod === 'EMAIL' ? localRecoveryOptions.recoveryEmail : localRecoveryOptions.phoneNumber}</p>
                                </div>
                              </div>
                              <button type="button" className="change-pwd-close-btn" onClick={closeChangePasswordModal} aria-label="Close">
                                <X size={16} />
                              </button>
                            </div>
                            <div className="change-pwd-body">
                              <div className="change-pwd-field">
                                <label className="change-pwd-label">6-Digit Code</label>
                                <div className="change-pwd-input-wrap">
                                  <input
                                    type="text"
                                    placeholder="Enter 6-digit code"
                                    value={localOtp}
                                    onChange={e => setLocalOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    style={{ textAlign: 'center', letterSpacing: '4px', fontWeight: '700', fontSize: '16px' }}
                                  />
                                </div>
                              </div>
                              {localError && <div className="change-pwd-error-inline">{localError}</div>}
                              <div className="change-pwd-footer">
                                <button
                                  type="button"
                                  className="btn-change-pwd-cancel"
                                  onClick={() => setLocalForgotStep('options')}
                                >
                                  Back
                                </button>
                                <button
                                  type="button"
                                  className="btn-change-pwd-submit"
                                  onClick={handleLocalVerifyOtp}
                                  disabled={localLoading || localOtp.length !== 6}
                                >
                                  {localLoading ? <RefreshCw className="spin" size={15} /> : "Verify Code"}
                                </button>
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="change-pwd-header">
                              <div className="change-pwd-header-left">
                                <div className="change-pwd-lock-badge">
                                  <Lock size={20} />
                                </div>
                                <div className="change-pwd-header-text">
                                  <h3 className="change-pwd-title">Reset Password</h3>
                                  <p className="change-pwd-subtitle">Set a new password for your B2Auth account.</p>
                                </div>
                              </div>
                              <button type="button" className="change-pwd-close-btn" onClick={closeChangePasswordModal} aria-label="Close">
                                <X size={16} />
                              </button>
                            </div>
                            <div className="change-pwd-body">
                              <div className="change-pwd-field">
                                <label className="change-pwd-label">New Password</label>
                                <div className="change-pwd-input-wrap">
                                  <Lock size={16} className="change-pwd-input-icon" />
                                  <input
                                    type={showNewPassword ? "text" : "password"}
                                    placeholder="Enter new password"
                                    value={localNewPassword}
                                    onChange={e => setLocalNewPassword(e.target.value)}
                                  />
                                  <button
                                    type="button"
                                    className="change-pwd-toggle-btn"
                                    onClick={() => setShowNewPassword(!showNewPassword)}
                                  >
                                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                  </button>
                                </div>
                              </div>
                              <div className="change-pwd-field">
                                <label className="change-pwd-label">Confirm New Password</label>
                                <div className="change-pwd-input-wrap">
                                  <Lock size={16} className="change-pwd-input-icon" />
                                  <input
                                    type={showConfirmPassword ? "text" : "password"}
                                    placeholder="Confirm new password"
                                    value={localConfirmPassword}
                                    onChange={e => setLocalConfirmPassword(e.target.value)}
                                  />
                                  <button
                                    type="button"
                                    className="change-pwd-toggle-btn"
                                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                  >
                                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                  </button>
                                </div>
                              </div>
                              {localError && <div className="change-pwd-error-inline">{localError}</div>}
                              <div className="change-pwd-footer">
                                <button
                                  type="button"
                                  className="btn-change-pwd-cancel"
                                  onClick={closeChangePasswordModal}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  className="btn-change-pwd-submit"
                                  onClick={handleLocalResetPassword}
                                  disabled={localLoading || !localNewPassword || localNewPassword !== localConfirmPassword}
                                >
                                  {localLoading ? <RefreshCw className="spin" size={15} /> : "Reset Password"}
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()}


              </motion.div>
            
    </>
  );
};

export default SecurityTab;
