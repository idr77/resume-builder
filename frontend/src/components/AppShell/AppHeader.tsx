import {
  Settings,
  Languages,
  Loader2,
  Sun,
  Moon,
  Cloud,
  CloudOff,
  AlertTriangle,
  LogOut,
  FolderOpen,
  ChevronDown,
  Lock,
  Crown,
  Shield,
  Eye,
} from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import type { OptimizationResult } from '../../utils/atsOptimizer';
import type { UiMode } from '../../utils/uiMode';
import { getTranslation } from '../../i18n/translations';
import { apiService } from '../../utils/apiService';
import { AppIcon, NavIcon, type WorkflowNavTab } from '../Common/AppIcon';
import { getWorkflowNavItems } from './navItems';

interface AppHeaderProps {
  language: ResumeData['language'];
  activeVersion: { id: string; name: string; isLocked?: boolean } | null;
  onOpenVersions: () => void;
  workflowTab: WorkflowNavTab;
  onSelectWorkflowTab: (nextTab: WorkflowNavTab) => void;
  atsResult: OptimizationResult;
  isAdmin: boolean;
  onOpenAdmin: () => void;
  adminSimulateFree: boolean;
  onExitFreePreview: () => void;
  freemiumEnabled: boolean;
  isPro: boolean;
  onOpenUpgrade: () => void;
  uiMode: UiMode;
  onChangeUiMode: (nextMode: UiMode) => void;
  isTranslating: boolean;
  onTranslate: (targetLang: 'en' | 'fr') => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  isLoggedIn: boolean;
  syncConflictsCount: number;
  pendingSyncCount: number;
  cloudState: 'checking' | 'online' | 'offline';
  isSyncingNow: boolean;
  onLanguageChange: (lang: 'fr' | 'en') => void;
}

export function AppHeader({
  language,
  activeVersion,
  onOpenVersions,
  workflowTab,
  onSelectWorkflowTab,
  atsResult,
  isAdmin,
  onOpenAdmin,
  adminSimulateFree,
  onExitFreePreview,
  freemiumEnabled,
  isPro,
  onOpenUpgrade,
  uiMode,
  onChangeUiMode,
  isTranslating,
  onTranslate,
  theme,
  onToggleTheme,
  onOpenSettings,
  isLoggedIn,
  syncConflictsCount,
  pendingSyncCount,
  cloudState,
  isSyncingNow,
  onLanguageChange,
}: AppHeaderProps) {
  const t = getTranslation(language).app;
  const tUiMode = getTranslation(language).uiMode;
  const isSimpleMode = uiMode === 'simple';
  const workflowNavItems = getWorkflowNavItems(language);
  return (
      <header className="px-3 sm:px-5 h-14 border-b border-border-subtle dark:border-gray-800 flex justify-between items-center gap-2 bg-surface-card dark:bg-gray-900 text-ink-primary dark:text-gray-100 z-20 shrink-0">
        {/* Left: Brand Logo & Version Trigger */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <h1 className="text-sm sm:text-[15px] font-semibold tracking-tight flex items-center gap-1.5 shrink-0 select-none">
            <span className="text-accent font-bold">ATS</span>
            <span className="hidden xl:inline text-ink-primary dark:text-gray-100">ResumeBuilder</span>
          </h1>

          <div className="h-4 w-px bg-border-subtle dark:bg-gray-800 hidden xl:block shrink-0" />

          {/* Version Trigger Button */}
          <button
            type="button"
            onClick={() => onOpenVersions()}
            className="btn-press flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-control)] text-xs font-medium bg-surface-subtle dark:bg-gray-800 hover:bg-surface-muted/70 dark:hover:bg-gray-750 text-ink-secondary dark:text-gray-200 border border-border-subtle dark:border-gray-700/80 cursor-pointer min-w-0"
            title={language === 'fr' ? 'Gérer les versions de CV' : 'Manage CV versions'}
          >
            <AppIcon icon={FolderOpen} size={14} className="text-accent shrink-0" />
            <span className="max-w-[90px] sm:max-w-[130px] xl:max-w-[160px] truncate font-medium text-ink-primary dark:text-gray-100">
              {activeVersion?.name || (language === 'fr' ? 'CV actif' : 'Active CV')}
            </span>
            {activeVersion?.isLocked && (
              <AppIcon
                icon={Lock}
                size={12}
                className="text-ink-muted dark:text-gray-400 shrink-0"
                aria-label={language === 'fr' ? 'Version verrouillée' : 'Locked version'}
              />
            )}
            <AppIcon icon={ChevronDown} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
          </button>
        </div>

        {/* Center: Desktop Segmented Control Workflow Modes */}
        <nav
          aria-label={language === 'fr' ? 'Navigation principale' : 'Main navigation'}
          className="hidden md:flex items-center bg-surface-subtle dark:bg-gray-850 p-1 rounded-xl border border-border-subtle dark:border-gray-800 gap-0.5 text-xs shrink-0"
        >
          {workflowNavItems.map((item) => {
            const isActive = workflowTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                title={item.desktopLabel}
                onClick={() => onSelectWorkflowTab(item.id)}
                className={`btn-press flex items-center gap-1.5 px-2 lg:px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  isActive
                    ? 'bg-surface-card dark:bg-gray-800 text-accent shadow-[var(--shadow-card)] ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-card/60 dark:hover:bg-gray-800/50'
                }`}
              >
                <NavIcon tab={item.id} active={isActive} size={15} className="shrink-0" />
                <span className="hidden xl:inline">{item.desktopLabel}</span>
                {item.showScoreBadge && atsResult.targetKeywords.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-semibold transition-colors duration-[var(--duration-fast)] ${
                      isActive
                        ? 'bg-accent-subtle text-accent'
                        : 'bg-surface-muted/80 dark:bg-gray-800 text-ink-secondary dark:text-gray-300'
                    }`}
                  >
                    {atsResult.matchScore}%
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Utility Controls (Admin, Plan Badge, UI Mode, AI Translate, Theme, Settings, Cloud, UI Language) */}
        <div className="flex items-center gap-1 sm:gap-1.5 text-xs font-medium shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onOpenAdmin()}
              className="btn-press inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-control)] text-[11px] font-semibold border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
              title={language === 'fr' ? 'Ouvrir le Centre d’Administration' : 'Open Admin Control Center'}
            >
              <AppIcon icon={Shield} size={12} />
              <span className="hidden xl:inline">Admin</span>
            </button>
          )}
          {adminSimulateFree && (
            <button
              type="button"
              onClick={() => onExitFreePreview()}
              className="btn-press inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-control)] text-[11px] font-semibold border border-amber-300 dark:border-amber-700 bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-900/70 cursor-pointer"
              title={language === 'fr' ? 'Quitter l’aperçu Gratuit' : 'Exit Free preview'}
            >
              <AppIcon icon={Eye} size={12} />
              <span>{language === 'fr' ? 'Aperçu Free ✕' : 'Free Preview ✕'}</span>
            </button>
          )}
          {freemiumEnabled && (
            <button
              type="button"
              onClick={() => onOpenUpgrade()}
              className={`btn-press hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-control)] text-[11px] font-semibold border cursor-pointer ${
                isPro
                  ? 'bg-accent-subtle dark:bg-indigo-950/60 text-accent dark:text-indigo-300 border-accent-border dark:border-indigo-800/80'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80 hover:bg-amber-100 dark:hover:bg-amber-900/60'
              }`}
              title={
                isPro
                  ? language === 'fr'
                    ? 'Plan Pro actif'
                    : 'Pro plan active'
                  : language === 'fr'
                    ? 'Passer à ResumeBuilder Pro'
                    : 'Upgrade to ResumeBuilder Pro'
              }
            >
              <AppIcon icon={Crown} size={12} />
              <span>{isPro ? 'Pro' : language === 'fr' ? 'Passer Pro' : 'Go Pro'}</span>
            </button>
          )}
          {/* UI Mode Switcher (Simple / Advanced) */}
          <div
            className="hidden sm:flex gap-0.5 bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700/80 p-0.5 rounded-[var(--radius-control)] text-[11px]"
            role="group"
            data-testid="ui-mode-selector"
            data-ui-mode={uiMode}
            aria-label={tUiMode.label}
          >
            <button
              type="button"
              data-testid="ui-mode-simple"
              aria-pressed={uiMode === 'simple'}
              title={tUiMode.simpleTitle}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                uiMode === 'simple'
                  ? 'bg-surface-card dark:bg-gray-700 text-accent dark:text-indigo-300 font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
              onClick={() => onChangeUiMode('simple')}
            >
              {tUiMode.simple}
            </button>
            <button
              type="button"
              data-testid="ui-mode-advanced"
              aria-pressed={uiMode === 'advanced'}
              title={tUiMode.advancedTitle}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                uiMode === 'advanced'
                  ? 'bg-surface-card dark:bg-gray-700 text-accent dark:text-indigo-300 font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
              onClick={() => onChangeUiMode('advanced')}
            >
              {tUiMode.advanced}
            </button>
          </div>

          {(!isSimpleMode || isTranslating) && (
            <>
              <div className="h-4 w-px bg-border-subtle dark:bg-gray-800 hidden xl:block mx-0.5" />
              {isTranslating ? (
                <span className="anim-section-enter hidden xl:flex items-center gap-1.5 text-accent bg-accent-subtle border border-accent-border px-2.5 py-1 rounded-[var(--radius-control)] text-xs">
                  <AppIcon icon={Loader2} size={13} className="animate-spin shrink-0" />
                  <span className="hidden 2xl:inline">{t.translating}</span>
                </span>
              ) : (
                <div
                  data-testid="header-ai-translate"
                  className="hidden xl:flex items-center gap-0.5 bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700/80 p-0.5 rounded-[var(--radius-control)]"
                  title={t.translateResume}
                >
                  <span className="text-ink-muted dark:text-gray-400 px-1.5 flex items-center text-[11px]">
                    <AppIcon icon={Languages} size={13} className="2xl:mr-1 shrink-0" />
                    <span className="hidden 2xl:inline">{t.translateResume}</span>
                  </span>
                  <button
                    type="button"
                    className="px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors duration-[var(--duration-fast)] hover:bg-surface-card dark:hover:bg-gray-700 text-ink-secondary dark:text-gray-300 hover:text-ink-primary dark:hover:text-white cursor-pointer"
                    onClick={() => onTranslate('en')}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    className="px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors duration-[var(--duration-fast)] hover:bg-surface-card dark:hover:bg-gray-700 text-ink-secondary dark:text-gray-300 hover:text-ink-primary dark:hover:text-white cursor-pointer"
                    onClick={() => onTranslate('fr')}
                  >
                    FR
                  </button>
                </div>
              )}
            </>
          )}

          <div className="h-4 w-px bg-border-subtle dark:bg-gray-800 hidden sm:block mx-0.5" />

          <button
            type="button"
            onClick={() => onToggleTheme()}
            className="btn-press h-8 w-8 flex items-center justify-center rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
            title={language === 'fr' ? 'Changer de thème' : 'Switch Theme'}
            aria-label={language === 'fr' ? 'Changer de thème' : 'Switch Theme'}
          >
            <AppIcon icon={theme === 'light' ? Moon : Sun} size={16} />
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings()}
            className="btn-press h-8 w-8 flex items-center justify-center rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
            title={language === 'fr' ? 'Paramètres' : 'Settings'}
            aria-label={language === 'fr' ? 'Paramètres' : 'Settings'}
          >
            <AppIcon icon={Settings} size={16} />
          </button>

          {(isLoggedIn || syncConflictsCount > 0 || pendingSyncCount > 0) && (
            <div
              role="status"
              aria-live="polite"
              data-testid="sync-status-indicator"
              title={
                syncConflictsCount > 0
                  ? language === 'fr'
                    ? 'Conflit de synchronisation à résoudre'
                    : 'Synchronization conflict to resolve'
                  : cloudState === 'offline'
                    ? language === 'fr'
                      ? 'Mode hors-ligne — les modifications seront synchronisées au retour de la connexion'
                      : 'Offline mode — changes will sync when the connection returns'
                    : pendingSyncCount > 0
                      ? language === 'fr'
                        ? `${pendingSyncCount} modification(s) en attente de synchronisation`
                        : `${pendingSyncCount} change(s) waiting to sync`
                      : language === 'fr'
                        ? 'Synchronisé avec le cloud'
                        : 'Synced with the cloud'
              }
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium border ${
                syncConflictsCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80'
                  : cloudState === 'offline'
                    ? 'bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-300 border-border-subtle dark:border-gray-700'
                    : pendingSyncCount > 0
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                      : 'bg-status-success-subtle text-status-success border-border-subtle dark:border-emerald-900/60'
              }`}
            >
              {syncConflictsCount > 0 ? (
                <AppIcon icon={AlertTriangle} size={12} className="shrink-0" />
              ) : isSyncingNow || (pendingSyncCount > 0 && cloudState === 'online') ? (
                <AppIcon icon={Loader2} size={12} className="shrink-0 animate-spin" />
              ) : cloudState === 'offline' ? (
                <AppIcon icon={CloudOff} size={12} className="shrink-0" />
              ) : (
                <AppIcon icon={Cloud} size={12} className="shrink-0" />
              )}
              <span>
                {syncConflictsCount > 0
                  ? language === 'fr'
                    ? 'Conflit'
                    : 'Conflict'
                  : cloudState === 'offline'
                    ? language === 'fr'
                      ? `Hors-ligne${pendingSyncCount > 0 ? ` · ${pendingSyncCount} en attente` : ''}`
                      : `Offline${pendingSyncCount > 0 ? ` · ${pendingSyncCount} pending` : ''}`
                    : pendingSyncCount > 0
                      ? language === 'fr'
                        ? `${pendingSyncCount} en attente`
                        : `${pendingSyncCount} pending`
                      : language === 'fr'
                        ? 'À jour'
                        : 'Up to date'}
              </span>
            </div>
          )}

          {cloudState === 'online' && isLoggedIn && (
            <div className="flex items-center gap-1.5 bg-status-success-subtle border border-border-subtle dark:border-emerald-900/60 text-status-success px-2 py-1 rounded-full text-xs">
              <AppIcon icon={Cloud} size={13} className="shrink-0" />
              <span className="hidden 2xl:inline max-w-[120px] truncate text-[11px] font-medium" title={apiService.getEmail()}>
                {apiService.getEmail()}
              </span>
              <button
                type="button"
                onClick={() => apiService.logout()}
                className="text-ink-muted dark:text-gray-400 hover:text-status-danger transition-colors duration-[var(--duration-fast)] cursor-pointer"
                title={language === 'fr' ? 'Se déconnecter' : 'Log out'}
                aria-label={language === 'fr' ? 'Se déconnecter' : 'Log out'}
              >
                <AppIcon icon={LogOut} size={13} />
              </button>
            </div>
          )}

          {/* UI Language Switcher */}
          <div
            className="flex gap-0.5 bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700/80 p-0.5 rounded-[var(--radius-control)] text-[11px]"
            role="group"
            aria-label={language === 'fr' ? 'Langue de l’interface' : 'Interface language'}
          >
            <button
              type="button"
              aria-pressed={language === 'en'}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                language === 'en'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
              onClick={() => onLanguageChange('en')}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={language === 'fr'}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                language === 'fr'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
              onClick={() => onLanguageChange('fr')}
            >
              FR
            </button>
          </div>
        </div>
      </header>
  );
}
