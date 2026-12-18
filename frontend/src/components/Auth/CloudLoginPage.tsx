import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiService } from '../../utils/apiService';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { getTranslation } from '../../i18n/translations';
import type { Language } from '../../types/resume';
import { AppIcon } from '../Common/AppIcon';
import { ErrorState } from '../Common/ErrorState';

export type CloudAuthMode = 'login' | 'signup' | 'forgot' | 'reset';

interface Props {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLoginSuccess: () => void;
  onContinueOffline: () => void;
  initialError?: string;
  initialMode?: CloudAuthMode;
  initialResetToken?: string;
  onClearResetToken?: () => void;
}

export default function CloudLoginPage({
  language,
  onLanguageChange,
  theme,
  onToggleTheme,
  onLoginSuccess,
  onContinueOffline,
  initialError = '',
  initialMode,
  initialResetToken = '',
  onClearResetToken,
}: Props) {
  const [authMode, setAuthMode] = useState<CloudAuthMode>(() => {
    if (initialMode) return initialMode;
    return initialResetToken ? 'reset' : 'login';
  });
  const [email, setEmail] = useState(() => localStorage.getItem('ats_backend_email') || '');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [error, setError] = useState(initialError);
  const [forgotSent, setForgotSent] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [isValidatingToken, setIsValidatingToken] = useState(false);
  const [isTokenValidated, setIsTokenValidated] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isFr = language === 'fr';
  const tAuth = getTranslation(language).cloudAuth;

  useEffect(() => {
    const trimmed = initialResetToken.trim();
    if (!trimmed) return;

    // Les mises à jour d'état initiales sont différées d'un tick pour éviter les
    // rendus en cascade dans l'effet ; le comportement reste identique.
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setResetToken(trimmed);
      setAuthMode('reset');
      setError('');
      setResetSuccess(false);
      setIsValidatingToken(true);
      apiService
        .validateResetToken(trimmed)
        .then((res) => {
          if (cancelled) return;
          if (res.valid) {
            setIsTokenValidated(true);
          } else {
            setIsTokenValidated(false);
            setError(
              res.error ||
                (isFr
                  ? 'Ce jeton de réinitialisation est invalide ou expiré.'
                  : 'This reset token is invalid or has expired.')
            );
          }
        })
        .catch(() => {
          if (!cancelled) {
            setIsTokenValidated(false);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsValidatingToken(false);
          }
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [initialResetToken, isFr]);

  const switchMode = (nextMode: CloudAuthMode) => {
    setAuthMode(nextMode);
    setError('');
    if (nextMode !== 'forgot') {
      setForgotSent(false);
    }
    if (nextMode !== 'login') {
      setResetSuccess(false);
    }
    if (nextMode === 'login' || nextMode === 'signup') {
      onClearResetToken?.();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (authMode === 'forgot') {
      setIsSubmitting(true);
      try {
        await apiService.requestPasswordReset(email.trim(), language);
        setForgotSent(true);
      } catch (err: unknown) {
        setError(
          (err instanceof Error ? err.message : null) ||
            (isFr
              ? "Impossible d'envoyer la demande de réinitialisation."
              : 'Could not send password reset request.')
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (authMode === 'reset') {
      const trimmedToken = resetToken.trim();
      if (!trimmedToken) {
        setError(tAuth.tokenInvalidClient);
        return;
      }
      if (newPassword.length < 8) {
        setError(tAuth.passwordTooShortClient);
        return;
      }
      if (newPassword !== confirmPassword) {
        setError(tAuth.passwordsMismatchClient);
        return;
      }

      setIsSubmitting(true);
      try {
        await apiService.resetPassword(trimmedToken, newPassword);
        setPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setResetToken('');
        setIsTokenValidated(false);
        setForgotSent(false);
        onClearResetToken?.();
        setAuthMode('login');
        setResetSuccess(true);
      } catch (err: unknown) {
        setError(
          (err instanceof Error ? err.message : null) ||
            (isFr
              ? 'Ce jeton de réinitialisation est invalide ou expiré.'
              : 'This reset token is invalid or has expired.')
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (authMode === 'signup' && password.length < 8) {
      setError(tAuth.signupPasswordTooShort);
      return;
    }

    setIsSubmitting(true);
    try {
      if (authMode === 'login') {
        await apiService.login(email.trim(), password);
      } else {
        await apiService.signup(email.trim(), password);
      }
      onLoginSuccess();
    } catch (err: unknown) {
      setError(
        (err instanceof Error ? err.message : null) ||
          (isFr ? "Une erreur s'est produite lors de l'authentification." : 'Authentication failed.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderHeaderTitle = () => {
    if (authMode === 'forgot') return tAuth.forgotTitle;
    if (authMode === 'reset') return tAuth.resetTitle;
    if (authMode === 'signup') {
      return isFr ? 'Créer votre compte Cloud' : 'Create your Cloud account';
    }
    return isFr ? 'Connexion à votre espace' : 'Sign in to your workspace';
  };

  const renderHeaderSubtitle = () => {
    if (authMode === 'forgot') return tAuth.forgotSubtitle;
    if (authMode === 'reset') return tAuth.resetSubtitle;
    return isFr
      ? 'Retrouvez et synchronisez tous vos CV et candidatures en sécurité sur votre serveur.'
      : 'Access and synchronize all your resumes and job applications securely on your server.';
  };

  return (
    <div
      data-testid="cloud-login-page"
      className="min-h-screen flex flex-col bg-surface-canvas dark:bg-gray-950 text-ink-primary dark:text-gray-100 font-sans transition-colors duration-[var(--duration-base)]"
    >
      {/* Top Navbar aligned with App.tsx shell */}
      <header className="w-full px-4 sm:px-6 h-14 flex justify-between items-center border-b border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="text-sm sm:text-[15px] font-semibold tracking-tight flex items-center gap-1.5 select-none">
            <span className="text-accent font-bold">ATS</span>
            <span className="text-ink-primary dark:text-gray-100">ResumeBuilder</span>
          </div>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-300 border border-border-subtle dark:border-gray-700">
            Cloud Edition
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="h-8 w-8 flex items-center justify-center rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 transition-colors duration-[var(--duration-fast)] cursor-pointer"
            title={isFr ? 'Changer de thème' : 'Switch Theme'}
            aria-label={isFr ? 'Changer de thème' : 'Switch Theme'}
          >
            <AppIcon icon={theme === 'light' ? Moon : Sun} size={16} />
          </button>

          <div
            className="flex gap-0.5 bg-surface-subtle dark:bg-gray-800 p-0.5 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-700/80 text-[11px]"
            role="group"
            aria-label={isFr ? 'Langue de l’interface' : 'Interface language'}
          >
            <button
              type="button"
              aria-pressed={language === 'en'}
              onClick={() => onLanguageChange('en')}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                language === 'en'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={language === 'fr'}
              onClick={() => onLanguageChange('fr')}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                language === 'fr'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
            >
              FR
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-modal)] shadow-[var(--shadow-modal)] overflow-hidden">
          {/* Card Header */}
          <div className="px-6 sm:px-8 pt-7 pb-5 bg-surface-subtle/50 dark:bg-gray-900/70 border-b border-border-subtle dark:border-gray-800 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-[var(--radius-card)] bg-accent-subtle dark:bg-indigo-950/70 border border-accent-border dark:border-indigo-800/70 text-accent dark:text-indigo-400 flex items-center justify-center mx-auto">
              <AppIcon
                icon={authMode === 'forgot' || authMode === 'reset' ? KeyRound : Cloud}
                size={22}
              />
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-status-success-subtle dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-status-success dark:text-emerald-300 text-[11px] font-medium">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-status-success" />
              <span>
                {isFr ? 'Serveur Cloud PostgreSQL détecté' : 'Cloud PostgreSQL Server Detected'}
              </span>
            </div>

            <h1 className="text-lg font-semibold tracking-tight text-ink-primary dark:text-white pt-0.5">
              {renderHeaderTitle()}
            </h1>
            <p className="text-xs text-ink-muted dark:text-gray-400 leading-relaxed">
              {renderHeaderSubtitle()}
            </p>
          </div>

          {/* Auth Form */}
          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
            {(authMode === 'login' || authMode === 'signup') && (
              <div className="grid grid-cols-2 p-1 rounded-xl bg-surface-subtle dark:bg-gray-950 border border-border-subtle dark:border-gray-800 gap-1">
                <button
                  type="button"
                  aria-pressed={authMode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`py-2 text-xs rounded-lg transition-all duration-[var(--duration-fast)] cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-surface-card dark:bg-gray-800 text-accent dark:text-indigo-300 shadow-[var(--shadow-card)] ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                      : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200 font-medium'
                  }`}
                >
                  {isFr ? 'Se connecter' : 'Sign In'}
                </button>
                <button
                  type="button"
                  aria-pressed={authMode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`py-2 text-xs rounded-lg transition-all duration-[var(--duration-fast)] cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-surface-card dark:bg-gray-800 text-accent dark:text-indigo-300 shadow-[var(--shadow-card)] ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                      : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200 font-medium'
                  }`}
                >
                  {isFr ? 'Créer un compte' : 'Sign Up'}
                </button>
              </div>
            )}

            {(authMode === 'forgot' || authMode === 'reset') && (
              <button
                type="button"
                data-testid="back-to-login-btn"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-gray-300 hover:text-accent dark:hover:text-indigo-300 transition-colors duration-[var(--duration-fast)] cursor-pointer"
              >
                <AppIcon icon={ArrowLeft} size={14} />
                <span>{tAuth.backToLogin}</span>
              </button>
            )}

            {resetSuccess && authMode === 'login' && (
              <div
                role="status"
                data-testid="reset-password-success"
                className="p-3.5 rounded-[var(--radius-card)] bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5 text-xs"
              >
                <AppIcon
                  icon={CheckCircle2}
                  size={16}
                  className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                />
                <div className="space-y-0.5">
                  <p className="font-semibold">{tAuth.resetSuccessTitle}</p>
                  <p className="text-emerald-800/90 dark:text-emerald-200/90 leading-relaxed">
                    {tAuth.resetSuccessDescription}
                  </p>
                </div>
              </div>
            )}

            {error && (() => {
              const resolved = formatPedagogicalError(error, language, 'auth');
              return (
                <ErrorState
                  compact
                  lang={language}
                  preset={resolved.preset}
                  title={resolved.title}
                  description={resolved.description}
                  action={
                    authMode === 'reset'
                      ? {
                          label: tAuth.requestNewToken,
                          icon: Mail,
                          onClick: () => switchMode('forgot'),
                        }
                      : {
                          label: isFr ? 'Continuer hors-ligne' : 'Continue offline',
                          icon: HardDrive,
                          onClick: onContinueOffline,
                        }
                  }
                  onDismiss={() => setError('')}
                />
              );
            })()}

            {authMode === 'forgot' ? (
              forgotSent ? (
                <div
                  role="status"
                  data-testid="forgot-password-sent"
                  className="space-y-4"
                >
                  <div className="p-4 rounded-[var(--radius-card)] bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5 text-xs">
                    <AppIcon
                      icon={CheckCircle2}
                      size={17}
                      className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                    />
                    <div className="space-y-1">
                      <p className="font-semibold">{tAuth.forgotSentTitle}</p>
                      <p className="text-emerald-800/90 dark:text-emerald-200/90 leading-relaxed">
                        {tAuth.forgotSentDescription}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="proceed-to-reset-btn"
                    onClick={() => switchMode('reset')}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] text-sm font-semibold shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)] cursor-pointer"
                  >
                    <AppIcon icon={KeyRound} size={15} />
                    <span>{tAuth.haveTokenCta}</span>
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="cloud-forgot-email"
                      className="block text-xs font-medium text-ink-secondary dark:text-gray-300 mb-1.5"
                    >
                      {isFr ? 'Adresse e-mail' : 'Email address'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-500 pointer-events-none">
                        <AppIcon icon={Mail} size={15} />
                      </span>
                      <input
                        id="cloud-forgot-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nom@exemple.com"
                        required
                        autoFocus
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] text-sm font-semibold shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)] disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
                  >
                    {isSubmitting ? (
                      <>
                        <AppIcon icon={Loader2} size={16} className="animate-spin" />
                        <span>{tAuth.forgotSubmitting}</span>
                      </>
                    ) : (
                      <>
                        <span>{tAuth.forgotSubmit}</span>
                        <AppIcon icon={ArrowRight} size={15} />
                      </>
                    )}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-accent dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      {tAuth.alreadyHaveToken}
                    </button>
                  </div>
                </>
              )
            ) : authMode === 'reset' ? (
              <>
                {isValidatingToken && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700 text-xs text-ink-secondary dark:text-gray-300">
                    <AppIcon icon={Loader2} size={14} className="animate-spin text-accent" />
                    <span>{tAuth.validatingToken}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="cloud-reset-token"
                        className="block text-xs font-medium text-ink-secondary dark:text-gray-300"
                      >
                        {tAuth.tokenLabel}
                      </label>
                      {isTokenValidated && !error && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-status-success dark:text-emerald-400">
                          <AppIcon icon={CheckCircle2} size={12} />
                          <span>{isFr ? 'Jeton valide' : 'Token verified'}</span>
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-500 pointer-events-none">
                        <AppIcon icon={KeyRound} size={15} />
                      </span>
                      <input
                        id="cloud-reset-token"
                        data-testid="reset-token-input"
                        type="text"
                        value={resetToken}
                        onChange={(e) => {
                          setResetToken(e.target.value);
                          setIsTokenValidated(false);
                        }}
                        placeholder={tAuth.tokenPlaceholder}
                        required
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 placeholder:font-sans border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="cloud-reset-new-password"
                        className="block text-xs font-medium text-ink-secondary dark:text-gray-300"
                      >
                        {tAuth.newPasswordLabel}
                      </label>
                      <span className="text-[11px] text-ink-muted dark:text-gray-400">
                        {tAuth.passwordMinHint}
                      </span>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-500 pointer-events-none">
                        <AppIcon icon={Lock} size={15} />
                      </span>
                      <input
                        id="cloud-reset-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        minLength={8}
                        required
                        className="w-full pl-10 pr-10 py-2.5 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? tAuth.hidePassword : tAuth.showPassword}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200 cursor-pointer"
                      >
                        <AppIcon icon={showNewPassword ? EyeOff : Eye} size={15} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cloud-reset-confirm-password"
                      className="block text-xs font-medium text-ink-secondary dark:text-gray-300 mb-1.5"
                    >
                      {tAuth.confirmPasswordLabel}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-500 pointer-events-none">
                        <AppIcon icon={Lock} size={15} />
                      </span>
                      <input
                        id="cloud-reset-confirm-password"
                        type={showNewPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        minLength={8}
                        required
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || isValidatingToken}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] text-sm font-semibold shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)] disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
                >
                  {isSubmitting ? (
                    <>
                      <AppIcon icon={Loader2} size={16} className="animate-spin" />
                      <span>{tAuth.resetSubmitting}</span>
                    </>
                  ) : (
                    <>
                      <span>{tAuth.resetSubmit}</span>
                      <AppIcon icon={ArrowRight} size={15} />
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="cloud-login-email"
                      className="block text-xs font-medium text-ink-secondary dark:text-gray-300 mb-1.5"
                    >
                      {isFr ? 'Adresse e-mail' : 'Email address'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-500 pointer-events-none">
                        <AppIcon icon={Mail} size={15} />
                      </span>
                      <input
                        id="cloud-login-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nom@exemple.com"
                        required
                        autoFocus
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="cloud-login-password"
                        className="block text-xs font-medium text-ink-secondary dark:text-gray-300"
                      >
                        {isFr ? 'Mot de passe' : 'Password'}
                      </label>
                      {authMode === 'login' && (
                        <button
                          type="button"
                          data-testid="forgot-password-link"
                          onClick={() => switchMode('forgot')}
                          className="text-[11px] font-medium text-accent dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          {tAuth.forgotPasswordLink}
                        </button>
                      )}
                      {authMode === 'signup' && (
                        <span className="text-[11px] text-ink-muted dark:text-gray-400">
                          {tAuth.passwordMinHint}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-500 pointer-events-none">
                        <AppIcon icon={Lock} size={15} />
                      </span>
                      <input
                        id="cloud-login-password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        minLength={authMode === 'signup' ? 8 : undefined}
                        required
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] text-sm font-semibold shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)] disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
                >
                  {isSubmitting ? (
                    <>
                      <AppIcon icon={Loader2} size={16} className="animate-spin" />
                      <span>{isFr ? 'Authentification...' : 'Authenticating...'}</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {authMode === 'login'
                          ? isFr
                            ? 'Se connecter'
                            : 'Sign In'
                          : isFr
                          ? 'Créer mon compte'
                          : 'Create Account'}
                      </span>
                      <AppIcon icon={ArrowRight} size={15} />
                    </>
                  )}
                </button>
              </>
            )}

            <div className="pt-4 border-t border-border-subtle dark:border-gray-800 flex flex-col gap-3">
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted dark:text-gray-400">
                <AppIcon icon={ShieldCheck} size={14} className="text-status-success shrink-0" />
                <span>
                  {isFr
                    ? 'Authentification JWT sécurisée & sauvegarde PostgreSQL'
                    : 'Secure JWT authentication & PostgreSQL persistence'}
                </span>
              </div>

              <button
                type="button"
                onClick={onContinueOffline}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-850/70 hover:bg-surface-subtle dark:hover:bg-gray-800 text-xs font-medium text-ink-secondary dark:text-gray-300 hover:text-ink-primary dark:hover:text-white transition-colors duration-[var(--duration-fast)] cursor-pointer"
              >
                <AppIcon icon={HardDrive} size={14} className="text-ink-muted dark:text-gray-400 shrink-0" />
                <span>
                  {isFr
                    ? 'Continuer hors-ligne (Stockage navigateur uniquement)'
                    : 'Continue offline (Browser storage only)'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
