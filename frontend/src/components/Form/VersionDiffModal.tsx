import { useMemo, useState } from 'react';
import { CheckCircle2, GitCompareArrows } from 'lucide-react';
import type { Language, ResumeData } from '../../types/resume';
import type { SavedVersion } from '../../utils/apiService';
import { diffResumeVersions, type DiffKind, type VersionDiffResult } from '../../utils/versionDiff';
import { formatVersionUpdatedAt } from '../../utils/syncHelpers';
import { getTranslation } from '../../i18n/translations';
import { AppIcon } from '../Common/AppIcon';
import {
  Modal,
  MODAL_INPUT_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../Common/Modal';

/** Identifiant synthétique de l'option « version actuelle en cours d'édition ». */
export const CURRENT_VERSION_OPTION_ID = '__current__';

export interface VersionDiffModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  versions: SavedVersion[];
  /** Données live de l'éditeur (option « version actuelle »). */
  currentData: ResumeData;
  activeVersion: { id: string; name: string; isLocked?: boolean } | null;
  /** Version cliquée dans le gestionnaire : sert de Version B par défaut. */
  initialCompareVersionId: string | null;
}

const KIND_CLASSES: Record<DiffKind, string> = {
  added:
    'bg-status-success-subtle text-status-success border-emerald-200/80 dark:border-emerald-900/60',
  removed:
    'bg-status-danger-subtle text-status-danger border-rose-200/80 dark:border-rose-900/60',
  modified:
    'bg-status-warning-subtle text-status-warning border-amber-200/80 dark:border-amber-900/60',
};

function resolveDefaultSelection(
  versions: SavedVersion[],
  activeVersion: { id: string; name: string } | null,
  initialCompareVersionId: string | null
): { a: string; b: string } {
  const bCandidate =
    initialCompareVersionId && versions.some((v) => v.id === initialCompareVersionId)
      ? initialCompareVersionId
      : versions[0]?.id ?? CURRENT_VERSION_OPTION_ID;

  const others = versions.filter((v) => v.id !== bCandidate);
  const activeIsOther =
    activeVersion !== null &&
    activeVersion.id !== bCandidate &&
    versions.some((v) => v.id === activeVersion.id);

  let a: string;
  if (activeIsOther) {
    a = activeVersion.id;
  } else if (activeVersion !== null && activeVersion.id !== bCandidate) {
    // Version active courante non (encore) présente dans la liste : on compare le live.
    a = CURRENT_VERSION_OPTION_ID;
  } else {
    a = others[0]?.id ?? CURRENT_VERSION_OPTION_ID;
  }
  return { a, b: bCandidate };
}

export function VersionDiffModal({
  isOpen,
  onClose,
  language,
  versions,
  currentData,
  activeVersion,
  initialCompareVersionId,
}: VersionDiffModalProps) {
  const t = getTranslation(language).versionDiff;
  const [initial] = useState(() =>
    resolveDefaultSelection(versions, activeVersion, initialCompareVersionId)
  );
  const [versionA, setVersionA] = useState<string>(initial.a);
  const [versionB, setVersionB] = useState<string>(initial.b);

  const options = useMemo(
    () => [
      { id: CURRENT_VERSION_OPTION_ID, label: t.currentVersion, updatedAt: '' },
      ...versions.map((v) => ({ id: v.id, label: v.name, updatedAt: v.updatedAt })),
    ],
    [versions, t]
  );

  const findOption = (id: string) =>
    options.find((option) => option.id === id) ?? options[0];

  const resolveData = (id: string): ResumeData => {
    if (id === CURRENT_VERSION_OPTION_ID) return currentData;
    return versions.find((v) => v.id === id)?.data ?? currentData;
  };

  const dataA = resolveData(versionA);
  const dataB = resolveData(versionB);

  const diff: VersionDiffResult = useMemo(
    () =>
      diffResumeVersions(dataA, dataB, {
        fieldLabels: t.fields as unknown as Record<string, string>,
      }),
    [dataA, dataB, t]
  );

  const kindLabels: Record<DiffKind, string> = {
    added: t.kindAdded,
    removed: t.kindRemoved,
    modified: t.kindModified,
  };
  const sectionLabels = t.sections as unknown as Record<string, string>;

  const renderSelector = (
    side: 'A' | 'B',
    value: string,
    onChange: (next: string) => void
  ) => {
    const selected = findOption(value);
    const label = side === 'A' ? t.versionA : t.versionB;
    return (
      <label className="block min-w-0">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted dark:text-gray-400 mb-1">
          {label}
        </span>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label} — ${t.selectAria}`}
          data-testid={`version-diff-select-${side.toLowerCase()}`}
          className={`${MODAL_INPUT_CLASS} cursor-pointer`}
        >
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="block text-[10px] text-ink-muted dark:text-gray-400 mt-1 min-h-[14px]">
          {selected?.updatedAt
            ? `${t.updatedLabel}${formatVersionUpdatedAt(selected.updatedAt, language)}`
            : '\u00a0'}
        </span>
      </label>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t.title}
      icon={GitCompareArrows}
      size="3xl"
      language={language}
      footer={
        <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN_CLASS}>
          {t.close}
        </button>
      }
    >
      <div className="space-y-4" data-testid="version-diff-modal">
        <p className="text-xs text-ink-muted dark:text-gray-400">{t.subtitle}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {renderSelector('A', versionA, setVersionA)}
          {renderSelector('B', versionB, setVersionB)}
        </div>

        {!diff.hasChanges ? (
          <div
            data-testid="version-diff-empty"
            className="flex flex-col items-center justify-center gap-2 py-8 px-4 text-center rounded-[var(--radius-card)] border border-dashed border-border-subtle dark:border-gray-800 bg-surface-subtle/50 dark:bg-gray-950/40"
          >
            <AppIcon
              icon={CheckCircle2}
              size={22}
              className="text-status-success dark:text-emerald-400"
            />
            <p className="text-sm font-semibold text-ink-primary dark:text-gray-100">
              {t.noChanges}
            </p>
            <p className="text-xs text-ink-muted dark:text-gray-400 max-w-md">
              {t.noChangesHint}
            </p>
          </div>
        ) : (
          <div className="space-y-4" data-testid="version-diff-sections">
            {diff.sections.map((section) => (
              <section
                key={section.id}
                data-testid={`version-diff-section-${section.id}`}
                className="space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-semibold text-ink-primary dark:text-gray-100">
                    {sectionLabels[section.id] ?? section.id}
                  </h4>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-300 border border-border-subtle dark:border-gray-700/80">
                    {t.changeCount.replace('{count}', String(section.count))}
                  </span>
                </div>
                <ul className="space-y-1">
                  {section.entries.map((entry, index) => (
                    <li
                      key={`${entry.kind}-${index}-${entry.label}`}
                      data-diff-kind={entry.kind}
                      className={`flex items-start gap-2 text-xs rounded-[var(--radius-control)] border px-2.5 py-1.5 ${KIND_CLASSES[entry.kind]}`}
                    >
                      <span className="font-semibold shrink-0">{kindLabels[entry.kind]}</span>
                      <span className="min-w-0 break-words">
                        <span className="font-medium">{entry.label}</span>
                        {entry.detail && (
                          <span className="opacity-80"> — {entry.detail}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default VersionDiffModal;
