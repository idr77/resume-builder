import React, { useState } from 'react';
import {
  ArrowRight,
  Cloud,
  HardDrive,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiService } from '../../utils/apiService';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import type { Language } from '../../types/resume';
import { AppIcon } from '../Common/AppIcon';
import { ErrorState } from '../Common/ErrorState';

interface Props {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLoginSuccess: () => void;
  onContinueOffline: () => void;
  initialError?: string;
}

export default function CloudLoginPage({
  language,
  onLanguageChange,
  theme,
  onToggleTheme,
  onLoginSuccess,
  onContinueOffline,
  initialError = '',
}: Props) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState(() => localStorage.getItem('ats_backend_email') || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isFr = language === 'fr';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      if (authMode === 'login') {
        await apiService.login(email.trim(), password);
      } else {
        await apiService.signup(email.trim(), password);
      }
      onLoginSuccess();
    } catch (err: any) {
      setError(
        err.message ||
          (isFr ? "Une erreur s'est produite lors de l'authentification." : 'Authentication failed.')
      );
    } finally {
      setIsSubmitting(false);
    }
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
              <AppIcon icon={Cloud} size={22} />
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-status-success-subtle dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-status-success dark:text-emerald-300 text-[11px] font-medium">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-status-success" />
              <span>
                {isFr ? 'Serveur Cloud PostgreSQL détecté' : 'Cloud PostgreSQL Server Detected'}
              </span>
            </div>

            <h1 className="text-lg font-semibold tracking-tight text-ink-primary dark:text-white pt-0.5">
              {authMode === 'login'
                ? isFr
                  ? 'Connexion à votre espace'
                  : 'Sign in to your workspace'
                : isFr
                ? 'Créer votre compte Cloud'
                : 'Create your Cloud account'}
            </h1>
            <p className="text-xs text-ink-muted dark:text-gray-400 leading-relaxed">
              {isFr
                ? 'Retrouvez et synchronisez tous vos CV et candidatures en sécurité sur votre serveur.'
                : 'Access and synchronize all your resumes and job applications securely on your server.'}
            </p>
          </div>

          {/* Auth Form */}
          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-surface-subtle dark:bg-gray-950 border border-border-subtle dark:border-gray-800 gap-1">
              <button
                type="button"
                aria-pressed={authMode === 'login'}
                onClick={() => {
                  setAuthMode('login');
                  setError('');
                }}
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
                onClick={() => {
                  setAuthMode('signup');
                  setError('');
                }}
                className={`py-2 text-xs rounded-lg transition-all duration-[var(--duration-fast)] cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-surface-card dark:bg-gray-800 text-accent dark:text-indigo-300 shadow-[var(--shadow-card)] ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200 font-medium'
                }`}
              >
                {isFr ? 'Créer un compte' : 'Sign Up'}
              </button>
            </div>

            {error && (() => {
              const resolved = formatPedagogicalError(error, language, 'auth');
              return (
                <ErrorState
                  compact
                  lang={language}
                  preset={resolved.preset}
                  title={resolved.title}
                  description={resolved.description}
                  action={{
                    label: isFr ? 'Continuer hors-ligne' : 'Continue offline',
                    icon: HardDrive,
                    onClick: onContinueOffline,
                  }}
                  onDismiss={() => setError('')}
                />
              );
            })()}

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
                <label
                  htmlFor="cloud-login-password"
                  className="block text-xs font-medium text-ink-secondary dark:text-gray-300 mb-1.5"
                >
                  {isFr ? 'Mot de passe' : 'Password'}
                </label>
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
