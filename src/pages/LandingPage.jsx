import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  KeyRound,
  Lock,
  Users,
  UserCheck,
  RefreshCw,
  MonitorCheck,
  SlidersHorizontal,
  ArrowRight,
  CheckCircle2,
  Smartphone,
  Globe,
  LogIn,
  Menu,
  X,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import b2authLogo from '../assets/B2Auth (1).png';
import { useAppContext } from '../context/AppContext';
import './LandingPage.css';

const FEATURES = [
  {
    icon: KeyRound,
    title: 'Single Sign-On (SSO)',
    description:
      'Sign in once with your B2Auth identity to seamlessly access connected applications without repeated logins.',
  },
  {
    icon: Smartphone,
    title: 'Multi-Factor Authentication (MFA)',
    description:
      'Strengthen account protection with authenticator-based two-factor verification when signing in.',
  },
  {
    icon: Lock,
    title: 'Secure User Authentication',
    description:
      'Verify user identities reliably with structured credential validation and protected sign-in workflows.',
  },
  {
    icon: Users,
    title: 'Centralized Identity Management',
    description:
      'Manage personal, business, and child accounts along with linked email identities from one place.',
  },
  {
    icon: UserCheck,
    title: 'Account Verification',
    description:
      'Verify email addresses, mobile numbers, and business details during onboarding and recovery.',
  },
  {
    icon: RefreshCw,
    title: 'Password Management',
    description:
      'Update passwords and complete guided password recovery using verified recovery options.',
  },
  {
    icon: MonitorCheck,
    title: 'Secure Session Management',
    description:
      'Review active sessions across devices and connected applications, and revoke access anytime.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Application Access Control',
    description:
      'Control which accounts are used to sign in to connected client applications with clear consent.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: 1,
    icon: Globe,
    title: 'Open Connected Application',
    description: 'User opens a connected application such as Beta, Cliks, or BNXmail.',
  },
  {
    step: 2,
    icon: LogIn,
    title: 'Select Sign In',
    description: 'User chooses to sign in with their B2Auth account.',
  },
  {
    step: 3,
    icon: ArrowRight,
    title: 'Redirect to B2Auth',
    description: 'The application redirects the user to the trusted B2Auth sign-in portal.',
  },
  {
    step: 4,
    icon: Lock,
    title: 'Enter Credentials',
    description: 'User selects an existing account or enters their email and password.',
  },
  {
    step: 5,
    icon: Smartphone,
    title: 'Complete MFA Verification',
    description: 'When enabled or required, user confirms sign-in with two-factor authentication.',
  },
  {
    step: 6,
    icon: CheckCircle2,
    title: 'Securely Access Application',
    description: 'B2Auth completes verification and redirects the user back into the application.',
  },
];

const SECURITY_CAPABILITIES = [
  {
    icon: Lock,
    title: 'Secure Authentication',
    description:
      'Protected sign-in and account switching flows designed to validate user credentials before granting access.',
  },
  {
    icon: Smartphone,
    title: 'MFA Verification',
    description:
      'Two-factor authentication support using authenticator codes and recovery verification when needed.',
  },
  {
    icon: MonitorCheck,
    title: 'Protected User Sessions',
    description:
      'Token-backed sessions with active session visibility and the ability to sign out or revoke external sessions.',
  },
  {
    icon: Users,
    title: 'Centralized Access Management',
    description:
      'Manage linked identities, recovery contacts, and security preferences from your B2Auth dashboard.',
  },
  {
    icon: ShieldCheck,
    title: 'Secure Application Integration',
    description:
      'OAuth and SSO redirect handling that connects supported applications through one unified identity provider.',
  },
];

const LandingPage = () => {
  const navigate = useNavigate();
  const { setView, setError, showLegalPage } = useAppContext();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignInClick = () => {
    setMobileMenuOpen(false);
    if (setError) setError('');
    if (setView) setView('login-email');
    navigate('/login');
  };

  const scrollToSection = (sectionId) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleLegalClick = (docKey) => {
    setMobileMenuOpen(false);
    if (showLegalPage) {
      showLegalPage(docKey);
    } else {
      navigate(docKey === 'privacy' ? '/privacy-policy' : '/terms-and-conditions');
    }
  };

  return (
    <div className="b2-landing" id="home">
      {/* Navbar */}
      <header className="b2-navbar">
        <div className="b2-container b2-navbar-inner">
          <button
            type="button"
            className="b2-brand"
            onClick={() => scrollToSection('home')}
          >
            <img src={b2authLogo} alt="B2Auth" />
            <span>B2Auth</span>
          </button>

          <nav className="b2-nav-links" aria-label="Main navigation">
            <button type="button" className="b2-nav-link" onClick={() => scrollToSection('home')}>
              Home
            </button>
            <button type="button" className="b2-nav-link" onClick={() => scrollToSection('features')}>
              Features
            </button>
            <button type="button" className="b2-nav-link" onClick={() => scrollToSection('about')}>
              About
            </button>
            <button type="button" className="b2-nav-link" onClick={() => scrollToSection('security')}>
              Security
            </button>
            <button type="button" className="b2-nav-link" onClick={() => scrollToSection('contact')}>
              Contact
            </button>
          </nav>

          <div className="b2-nav-actions">
            <button
              type="button"
              className="b2-btn b2-btn-primary"
              onClick={handleSignInClick}
            >
              Sign In
            </button>
          </div>

          <button
            type="button"
            className="b2-mobile-toggle"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        <div className={`b2-mobile-menu ${mobileMenuOpen ? 'open' : ''}`}>
          <button type="button" className="b2-nav-link" onClick={() => scrollToSection('home')}>
            Home
          </button>
          <button type="button" className="b2-nav-link" onClick={() => scrollToSection('features')}>
            Features
          </button>
          <button type="button" className="b2-nav-link" onClick={() => scrollToSection('about')}>
            About
          </button>
          <button type="button" className="b2-nav-link" onClick={() => scrollToSection('security')}>
            Security
          </button>
          <button type="button" className="b2-nav-link" onClick={() => scrollToSection('contact')}>
            Contact
          </button>
          <button
            type="button"
            className="b2-btn b2-btn-primary"
            onClick={handleSignInClick}
          >
            Sign In
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="b2-hero">
        <div className="b2-container b2-hero-grid">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <div className="b2-badge">
              <ShieldCheck size={16} />
              <span>Unified Identity &amp; Authentication Platform</span>
            </div>

            <h1 className="b2-hero-title">
              One Identity.{' '}
              <span className="b2-hero-title-accent">Secure Access.</span>{' '}
              Seamless Experience.
            </h1>

            <p className="b2-hero-desc">
              Experience secure, seamless, and intelligent authentication with B2Auth. Access your
              connected applications through one trusted identity platform.
            </p>

            <div className="b2-hero-actions">
              <button
                type="button"
                className="b2-btn b2-btn-primary b2-btn-lg"
                onClick={handleSignInClick}
              >
                <span>Sign In</span>
                <ArrowRight size={18} />
              </button>
              <button
                type="button"
                className="b2-btn b2-btn-secondary b2-btn-lg"
                onClick={() => scrollToSection('features')}
              >
                Explore Features
              </button>
            </div>

            <div className="b2-hero-highlights">
              <span className="b2-hero-highlight">
                <CheckCircle2 size={16} color="#2563eb" /> Single Sign-On
              </span>
              <span className="b2-hero-highlight">
                <CheckCircle2 size={16} color="#2563eb" /> MFA Protection
              </span>
              <span className="b2-hero-highlight">
                <CheckCircle2 size={16} color="#2563eb" /> Session Control
              </span>
            </div>
          </motion.div>

          <motion.div
            className="b2-hero-visual"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
          >
            <div className="b2-visual-card" aria-label="B2Auth Identity Platform Overview">
              <div className="b2-visual-header">
                <div className="b2-visual-brand">
                  <img src={b2authLogo} alt="B2Auth Shield" />
                  <span>B2Auth Identity Hub</span>
                </div>
                <span className="b2-status-pill">
                  <ShieldCheck size={14} /> Protected
                </span>
              </div>

              <div className="b2-visual-rows">
                <div className="b2-visual-row">
                  <div className="b2-visual-row-left">
                    <div className="b2-visual-icon">
                      <KeyRound size={18} />
                    </div>
                    <div>
                      <div className="b2-visual-row-title">Single Sign-On (SSO)</div>
                      <div className="b2-visual-row-sub">One account across connected apps</div>
                    </div>
                  </div>
                  <span className="b2-visual-tag">Active</span>
                </div>

                <div className="b2-visual-row">
                  <div className="b2-visual-row-left">
                    <div className="b2-visual-icon">
                      <Smartphone size={18} />
                    </div>
                    <div>
                      <div className="b2-visual-row-title">Multi-Factor Verification</div>
                      <div className="b2-visual-row-sub">Authenticator 2FA protection</div>
                    </div>
                  </div>
                  <span className="b2-visual-tag">Verified</span>
                </div>

                <div className="b2-visual-row">
                  <div className="b2-visual-row-left">
                    <div className="b2-visual-icon">
                      <MonitorCheck size={18} />
                    </div>
                    <div>
                      <div className="b2-visual-row-title">Session &amp; Access Control</div>
                      <div className="b2-visual-row-sub">Monitor and manage active devices</div>
                    </div>
                  </div>
                  <span className="b2-visual-tag">Managed</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="b2-section" id="features">
        <div className="b2-container">
          <div className="b2-section-header">
            <span className="b2-section-eyebrow">Platform Capabilities</span>
            <h2 className="b2-section-title">Everything You Need for Trusted Authentication</h2>
            <p className="b2-section-subtitle">
              B2Auth brings together sign-in, verification, recovery, and session control in one
              cohesive identity platform.
            </p>
          </div>

          <div className="b2-features-grid">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={feature.title}
                  className="b2-feature-card"
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35 }}
                >
                  <div className="b2-feature-icon">
                    <Icon size={22} />
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How B2Auth Works / About */}
      <section className="b2-section b2-section-tinted" id="about">
        <div className="b2-container">
          <div className="b2-section-header">
            <span className="b2-section-eyebrow">How B2Auth Works</span>
            <h2 className="b2-section-title">Simple, Consistent Sign-In Flow</h2>
            <p className="b2-section-subtitle">
              From opening a connected application to completing verification, every step is built
              for clarity and security.
            </p>
          </div>

          <div className="b2-steps-grid">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  className="b2-step-card"
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35 }}
                >
                  <div className="b2-step-top">
                    <span className="b2-step-number">{item.step}</span>
                    <Icon size={20} className="b2-step-icon" />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Security Section */}
      <section className="b2-section" id="security">
        <div className="b2-container b2-security-grid">
          <div className="b2-security-panel">
            <ShieldAlert size={36} />
            <h3>Security Built Into Every Sign-In</h3>
            <p>
              B2Auth protects user accounts and connected applications with layered verification,
              transparent session visibility, and centralized identity controls.
            </p>
            <button
              type="button"
              className="b2-btn b2-btn-secondary"
              onClick={handleSignInClick}
            >
              Sign In to Your Account
            </button>
          </div>

          <div className="b2-security-list">
            {SECURITY_CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.title} className="b2-security-item">
                  <div className="b2-security-item-icon">
                    <Icon size={20} />
                  </div>
                  <div>
                    <h4>{cap.title}</h4>
                    <p>{cap.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="b2-footer" id="contact">
        <div className="b2-container">
          <div className="b2-footer-grid">
            <div>
              <div className="b2-footer-brand">
                <img src={b2authLogo} alt="B2Auth" />
                <span>B2Auth</span>
              </div>
              <p className="b2-footer-desc">
                Centralized identity and authentication platform powering secure sign-in, MFA
                verification, and session management across connected applications.
              </p>
            </div>

            <div>
              <h4 className="b2-footer-heading">Platform</h4>
              <ul className="b2-footer-links">
                <li>
                  <button type="button" className="b2-footer-link" onClick={() => scrollToSection('about')}>
                    About B2Auth
                  </button>
                </li>
                <li>
                  <button type="button" className="b2-footer-link" onClick={() => scrollToSection('features')}>
                    Features
                  </button>
                </li>
                <li>
                  <button type="button" className="b2-footer-link" onClick={() => scrollToSection('security')}>
                    Security
                  </button>
                </li>
                <li>
                  <button type="button" className="b2-footer-link" onClick={handleSignInClick}>
                    Sign In
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="b2-footer-heading">Legal</h4>
              <ul className="b2-footer-links">
                <li>
                  <button
                    type="button"
                    className="b2-footer-link"
                    onClick={() => handleLegalClick('privacy')}
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="b2-footer-link"
                    onClick={() => handleLegalClick('terms')}
                  >
                    Terms and Conditions
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="b2-footer-heading">Contact</h4>
              <div className="b2-footer-contact-item">
                <Mail size={16} />
                <span>support@b2auth.com</span>
              </div>
              <div className="b2-footer-contact-item">
                <Globe size={16} />
                <span>https://b2auth.com</span>
              </div>
            </div>
          </div>

          <div className="b2-footer-bottom">
            <span>&copy; {new Date().getFullYear()} B2Auth. All rights reserved.</span>
            <span>One Identity. Secure Access.</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
