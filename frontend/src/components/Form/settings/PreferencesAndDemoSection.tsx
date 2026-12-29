import { Settings, Sparkles } from 'lucide-react';
import { getTranslation } from '../../../i18n/translations';
import type { Language } from '../../../types/resume';
import type { UiMode } from '../../../utils/uiMode';
import { AdminUsersSection } from '../../Billing/AdminUsersSection';
import { AppIcon } from '../../Common/AppIcon';
import {
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../../Common/Modal';
import {
  SETTINGS_OPTION_CARD_ACTIVE_CLASS,
  SETTINGS_OPTION_CARD_INACTIVE_CLASS,
  SETTINGS_SECTION_TITLE_CLASS,
} from './settingsStyles';

export interface PreferencesAndDemoSectionProps {
  language: Language;
  uiMode: UiMode;
  onChangeUiMode: (mode: UiMode) => void;
  isDemoMode: boolean;
  onEnterDemoMode?: () => void;
  onExitDemoMode?: () => void;
  onCloseModal: () => void;
}

export function PreferencesAndDemoSection({
  language,
  uiMode,
  onChangeUiMode,
  isDemoMode,
  onEnterDemoMode,
  onExitDemoMode,
  onCloseModal,
}: PreferencesAndDemoSectionProps) {
  const tSettings = getTranslation(language).form.settings;
  const tUiMode = getTranslation(language).uiMode;
  const tDemo = getTranslation(language).demo;

  return (
    <>
      {/* Section: Interface Complexity Mode */}
      <div className="border-b border-border-subtle dark:border-gray-800 pb-5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className={SETTINGS_SECTION_TITLE_CLASS}>
            <AppIcon icon={Settings} size={14} className="text-accent" />
            <span>{tSettings.interfaceMode}</span>
          </h4>
          <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
            {uiMode === 'simple'
              ? tUiMode.simple
              : tUiMode.advanced}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={uiMode === 'simple'}
            onClick={() => onChangeUiMode('simple')}
            className={`text-left p-3 rounded-[var(--radius-card)] border text-xs transition-colors duration-[var(--duration-fast)] cursor-pointer ${
              uiMode === 'simple'
                ? SETTINGS_OPTION_CARD_ACTIVE_CLASS
                : SETTINGS_OPTION_CARD_INACTIVE_CLASS
            }`}
          >
            <div className="font-semibold text-ink-primary dark:text-gray-100">
              {tSettings.simpleModeTitle}
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
              {tSettings.simpleModeDesc}
            </p>
          </button>

          <button
            type="button"
            aria-pressed={uiMode === 'advanced'}
            onClick={() => onChangeUiMode('advanced')}
            className={`text-left p-3 rounded-[var(--radius-card)] border text-xs transition-colors duration-[var(--duration-fast)] cursor-pointer ${
              uiMode === 'advanced'
                ? SETTINGS_OPTION_CARD_ACTIVE_CLASS
                : SETTINGS_OPTION_CARD_INACTIVE_CLASS
            }`}
          >
            <div className="font-semibold text-ink-primary dark:text-gray-100">
              {tSettings.advancedModeTitle}
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
              {tSettings.advancedModeDesc}
            </p>
          </button>
        </div>
      </div>

      {/* Section: Demo data (opt-in, reversible in one click) */}
      <div className="border-b border-border-subtle dark:border-gray-800 pb-5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className={SETTINGS_SECTION_TITLE_CLASS}>
            <AppIcon icon={Sparkles} size={14} className="text-accent" />
            <span>{tDemo.settingsSection}</span>
          </h4>
          {isDemoMode && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
              {tDemo.activeBadge}
            </span>
          )}
        </div>
        <p className="text-xs text-ink-muted dark:text-gray-400 leading-relaxed">
          {tDemo.settingsDescription}
        </p>
        <button
          type="button"
          data-testid="settings-demo-toggle"
          onClick={() => {
            if (isDemoMode) {
              onExitDemoMode?.();
            } else {
              onEnterDemoMode?.();
            }
            onCloseModal();
          }}
          className={`${isDemoMode ? MODAL_SECONDARY_BTN_CLASS : MODAL_PRIMARY_BTN_CLASS} w-full`}
        >
          <AppIcon icon={Sparkles} size={14} />
          <span>{isDemoMode ? tDemo.exitButtonSettings : tDemo.loadButton}</span>
        </button>
      </div>
    </>
  );
}

export interface AdminSettingsSectionProps {
  language: Language;
  isServerOnline: boolean;
  isLoggedIn: boolean;
  isAdmin: boolean;
  onPlanUpdated: () => void;
}

export function AdminSettingsSection({
  language,
  isServerOnline,
  isLoggedIn,
  isAdmin,
  onPlanUpdated,
}: AdminSettingsSectionProps) {
  if (!isServerOnline || !isLoggedIn || !isAdmin) return null;

  return (
    <AdminUsersSection
      language={language}
      onPlanUpdated={onPlanUpdated}
    />
  );
}

export default PreferencesAndDemoSection;
