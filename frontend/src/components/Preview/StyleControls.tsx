import { Palette, Layout, Type, X, Lock, Globe, Image as ImageIcon } from 'lucide-react';
import type { ResumeStyleSettings } from '../../types/resume';
import { AppIcon } from '../Common/AppIcon';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { getTranslation } from '../../i18n/translations';
import { resolveMarketProfile, resolveShowPhoto } from '../../utils/cvPagination';

interface Props {
  settings: ResumeStyleSettings;
  onChange: (settings: ResumeStyleSettings) => void;
  language: 'en' | 'fr';
  onClose?: () => void;
  className?: string;
  /** Affiche le contrôle photo uniquement lorsqu'une photo est renseignée dans le profil. */
  hasPhoto?: boolean;
}

const colorMap: Record<
  ResumeStyleSettings['themeColor'],
  { hex: string; bg: string; name: string }
> = {
  slate: { hex: '#475569', bg: 'bg-slate-600', name: 'Slate' },
  navy: { hex: '#1e3a8a', bg: 'bg-blue-900', name: 'Navy' },
  emerald: { hex: '#059669', bg: 'bg-emerald-600', name: 'Emerald' },
  indigo: { hex: '#4f46e5', bg: 'bg-indigo-600', name: 'Indigo' },
  burgundy: { hex: '#881337', bg: 'bg-rose-900', name: 'Burgundy' },
};

const SELECT_CLASS =
  'w-full px-2.5 py-1.5 text-xs bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors cursor-pointer';

export default function StyleControls({
  settings,
  onChange,
  language,
  onClose,
  className = '',
  hasPhoto = false,
}: Props) {
  const t = getTranslation(language).pdfStudio.styleControls;
  const cvLayout = getTranslation(language).cvLayout;
  const { canUseTemplate, canUseColor, openUpgradeModal } = useEntitlements();
  const marketProfile = resolveMarketProfile(settings);
  const showPhoto = resolveShowPhoto(settings);

  const updateSetting = <K extends keyof ResumeStyleSettings>(
    key: K,
    value: ResumeStyleSettings[K]
  ) => {
    if (key === 'template' && !canUseTemplate(String(value))) {
      openUpgradeModal('templates_premium');
      return;
    }
    if (key === 'themeColor' && !canUseColor(String(value))) {
      openUpgradeModal('colors_premium');
      return;
    }
    onChange({
      ...settings,
      [key]: value,
    });
  };

  return (
    <div
      role="region"
      aria-label={t.regionLabel}
      data-component="style-controls-popover"
      className={`bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-popover)] p-4 text-ink-primary dark:text-gray-100 transition-colors ${className}`.trim()}
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-border-subtle dark:border-gray-800">
        <div className="flex items-center gap-2">
          <AppIcon icon={Palette} size={15} className="text-accent shrink-0" />
          <span className="text-xs font-semibold text-ink-primary dark:text-gray-100">
            {t.title}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="btn-press h-6 w-6 inline-flex items-center justify-center rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
          >
            <AppIcon icon={X} size={14} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Template Select */}
        <div className="space-y-1.5">
          <label
            htmlFor="pdf-style-template"
            className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-gray-300"
          >
            <AppIcon icon={Layout} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
            <span>{t.template}</span>
          </label>
          <select
            id="pdf-style-template"
            value={settings.template}
            onChange={(e) =>
              updateSetting('template', e.target.value as ResumeStyleSettings['template'])
            }
            className={SELECT_CLASS}
          >
            <option value="classic">{t.classicFree}</option>
            <option value="modern">
              {canUseTemplate('modern') ? 'Modern' : 'Modern (Pro)'}
            </option>
            <option value="executive">
              {canUseTemplate('executive') ? 'Executive' : 'Executive (Pro)'}
            </option>
          </select>
        </div>

        {/* Accent Colors */}
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-gray-300">
            <AppIcon icon={Palette} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
            <span>{t.accentColor}</span>
          </span>
          <div className="flex items-center gap-2 h-8 px-2.5 rounded-[var(--radius-control)] bg-surface-subtle/70 dark:bg-gray-850 border border-border-subtle dark:border-gray-800">
            {(Object.keys(colorMap) as Array<keyof typeof colorMap>).map((col) => {
              const isActive = settings.themeColor === col;
              const isLockedColor = !canUseColor(col);
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => updateSetting('themeColor', col)}
                  aria-label={isLockedColor ? `${colorMap[col].name} (Pro)` : colorMap[col].name}
                  aria-pressed={isActive}
                  title={isLockedColor ? `${colorMap[col].name} (Pro)` : colorMap[col].name}
                  className={`relative w-5 h-5 rounded-full ${colorMap[col].bg} transition-all duration-[var(--duration-fast)] ease-[var(--ease-premium)] cursor-pointer flex items-center justify-center ${
                    isActive
                      ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface-card dark:ring-offset-gray-900 scale-110'
                      : isLockedColor
                        ? 'opacity-55 hover:opacity-85'
                        : 'hover:scale-105 opacity-85 hover:opacity-100'
                  }`}
                >
                  {isLockedColor && <AppIcon icon={Lock} size={10} className="text-white" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Font Family */}
        <div className="space-y-1.5">
          <label
            htmlFor="pdf-style-font"
            className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-gray-300"
          >
            <AppIcon icon={Type} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
            <span>{t.font}</span>
          </label>
          <select
            id="pdf-style-font"
            value={settings.fontFamily}
            onChange={(e) =>
              updateSetting('fontFamily', e.target.value as ResumeStyleSettings['fontFamily'])
            }
            className={SELECT_CLASS}
          >
            <option value="Helvetica">Sans-Serif (Helvetica)</option>
            <option value="Times-Roman">Serif (Times-Roman)</option>
            <option value="Courier">Monospace (Courier)</option>
          </select>
        </div>

        {/* Font Size */}
        <div className="space-y-1.5">
          <label
            htmlFor="pdf-style-size"
            className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-gray-300"
          >
            <AppIcon icon={Type} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
            <span>{t.fontSize}</span>
          </label>
          <select
            id="pdf-style-size"
            value={settings.fontSize}
            onChange={(e) =>
              updateSetting('fontSize', e.target.value as ResumeStyleSettings['fontSize'])
            }
            className={SELECT_CLASS}
          >
            <option value="small">{t.small}</option>
            <option value="medium">{t.medium}</option>
            <option value="large">{t.large}</option>
          </select>
        </div>

        {/* Market profile */}
        <div className="space-y-1.5">
          <label
            htmlFor="pdf-style-market-profile"
            className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-gray-300"
          >
            <AppIcon icon={Globe} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
            <span>{cvLayout.marketProfile}</span>
          </label>
          <select
            id="pdf-style-market-profile"
            value={marketProfile}
            onChange={(e) =>
              updateSetting(
                'marketProfile',
                e.target.value === 'international' ? 'international' : 'fr'
              )
            }
            className={SELECT_CLASS}
          >
            <option value="fr">{cvLayout.marketFr}</option>
            <option value="international">{cvLayout.marketInternational}</option>
          </select>
        </div>

        {/* Photo toggle (visible only when the profile has a photo) */}
        {hasPhoto && (
          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary dark:text-gray-300">
              <AppIcon icon={ImageIcon} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
              <span>{cvLayout.photo}</span>
            </span>
            <label
              htmlFor="pdf-style-show-photo"
              className="flex items-center gap-2 h-8 px-2.5 rounded-[var(--radius-control)] bg-surface-subtle/70 dark:bg-gray-850 border border-border-subtle dark:border-gray-800 text-xs text-ink-primary dark:text-gray-100 cursor-pointer"
            >
              <input
                id="pdf-style-show-photo"
                type="checkbox"
                checked={showPhoto}
                onChange={(e) => updateSetting('showPhoto', e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border-default dark:border-gray-600 text-accent cursor-pointer"
              />
              <span className="leading-snug">{cvLayout.showPhoto}</span>
            </label>
          </div>
        )}

        {/* Market usage hint */}
        <p className="sm:col-span-2 text-[11px] leading-snug text-ink-muted dark:text-gray-400">
          {marketProfile === 'international'
            ? cvLayout.marketHintInternational
            : cvLayout.marketHintFr}
        </p>
      </div>
    </div>
  );
}
