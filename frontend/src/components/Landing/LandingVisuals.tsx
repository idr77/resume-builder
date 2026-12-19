import React from 'react';
import {
  BadgeCheck,
  Bot,
  Calendar,
  Check,
  FileText,
  Sparkles,
  Target,
} from 'lucide-react';
import { AppIcon } from '../Common/AppIcon';
import type { LandingCopy } from './landingContent';

/**
 * Visuels de la landing page : maquettes produit composées en HTML/CSS et SVG
 * inline (aucune image externe, aucune dépendance supplémentaire).
 */

const TONE_PILL_CLASS: Record<'info' | 'success' | 'warning', string> = {
  info: 'bg-status-info-subtle text-status-info border-status-info/25',
  success: 'bg-status-success-subtle text-status-success border-status-success/25',
  warning: 'bg-status-warning-subtle text-status-warning border-status-warning/25',
};

/** Marque ResumeBuilder (SVG inline décoratif). */
export const BrandMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 32 32"
    className={className}
    role="img"
    aria-hidden="true"
    focusable="false"
  >
    <rect x="2" y="2" width="28" height="28" rx="8" className="fill-accent" />
    <path
      d="M10 9.5h8.2L22 13.3V22a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 9 22V11a1.5 1.5 0 0 1 1-1.5Z"
      fill="none"
      stroke="#ffffff"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M17.8 9.7v3.9h4"
      fill="none"
      stroke="#ffffff"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M12.2 16.6h7.6M12.2 19.6h5.2"
      fill="none"
      stroke="#ffffff"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

interface ScoreRingProps {
  /** Score de matching entre 0 et 100. */
  value: number;
  /** Libellé accessible de l'anneau. */
  label: string;
}

/** Anneau de score ATS en SVG (cercle + `stroke-dasharray`). */
export const ScoreRing: React.FC<ScoreRingProps> = ({ value, label }) => {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <svg
      viewBox="0 0 80 80"
      className="h-20 w-20 shrink-0 -rotate-90"
      role="img"
      aria-label={`${label} : ${clamped}%`}
    >
      <circle
        cx="40"
        cy="40"
        r={radius}
        fill="none"
        strokeWidth="7"
        className="stroke-surface-muted dark:stroke-gray-700"
      />
      <circle
        cx="40"
        cy="40"
        r={radius}
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className="stroke-accent"
      />
    </svg>
  );
};

/** Maquette principale : éditeur de CV + matching ATS (hero). */
export const HeroProductMockup: React.FC<{ labels: LandingCopy['mockup'] }> = ({ labels }) => (
  <div className="relative mx-auto w-full max-w-xl">
    <div
      role="img"
      aria-label={labels.ariaLabel}
      className="overflow-hidden rounded-[var(--radius-modal)] border border-border-default bg-surface-card shadow-[var(--shadow-modal)] dark:border-gray-700 dark:bg-gray-900"
    >
      {/* Barre de fenêtre */}
      <div className="flex items-center gap-2 border-b border-border-subtle bg-surface-subtle px-4 py-2.5 dark:border-gray-800 dark:bg-gray-850">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
        </span>
        <span className="ml-2 truncate rounded-full bg-surface-card px-2.5 py-0.5 text-[10px] font-medium text-ink-muted dark:bg-gray-900 dark:text-gray-400">
          {labels.windowTitle}
        </span>
      </div>

      <div className="grid gap-3 p-3 sm:grid-cols-[1.15fr_0.85fr] sm:p-4">
        {/* Éditeur */}
        <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-canvas p-3.5 dark:border-gray-800 dark:bg-gray-950">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted dark:text-gray-400">
              {labels.editorLabel}
            </span>
            <AppIcon icon={FileText} size={14} className="text-accent" />
          </div>

          <div className="mt-3 flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-xs font-semibold text-accent">
              CL
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink-primary dark:text-gray-100">
                {labels.candidateName}
              </span>
              <span className="block truncate text-[11px] text-ink-muted dark:text-gray-400">
                {labels.candidateRole}
              </span>
            </span>
          </div>

          <div className="mt-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted dark:text-gray-400">
              {labels.experienceLabel}
            </div>
            <div className="mt-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface-card p-2.5 dark:border-gray-800 dark:bg-gray-900">
              <div className="text-xs font-semibold text-ink-primary dark:text-gray-100">
                {labels.experienceRole}
              </div>
              <div className="mt-0.5 text-[10px] text-ink-muted dark:text-gray-400">
                {labels.experienceMeta}
              </div>
              <ul className="mt-1.5 space-y-1">
                {labels.experienceBullets.map((bullet) => (
                  <li
                    key={bullet}
                    className="flex items-start gap-1.5 text-[10.5px] leading-snug text-ink-secondary dark:text-gray-300"
                  >
                    <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted dark:text-gray-400">
              {labels.skillsLabel}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {labels.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-full border border-border-subtle bg-surface-card px-2 py-0.5 text-[10px] font-medium text-ink-secondary dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Matching ATS */}
        <div className="flex flex-col gap-3">
          <div className="rounded-[var(--radius-card)] border border-accent-border bg-accent-subtle/60 p-3.5 dark:border-indigo-900 dark:bg-indigo-950/40">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-accent">
              {labels.scoreLabel}
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div className="relative flex items-center justify-center">
                <ScoreRing value={87} label={labels.scoreLabel} />
                <span className="absolute text-sm font-bold text-ink-primary dark:text-gray-100">
                  87%
                </span>
              </div>
              <p className="text-[11px] leading-snug text-ink-secondary dark:text-gray-300">
                {labels.scoreCaption}
              </p>
            </div>
          </div>

          <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-canvas p-3.5 dark:border-gray-800 dark:bg-gray-950">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted dark:text-gray-400">
              <AppIcon icon={Target} size={12} className="text-accent" />
              <span>{labels.keywordsLabel}</span>
            </div>

            <div className="mt-2.5 text-[10px] font-semibold text-status-success">
              {labels.foundLabel}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {labels.foundKeywords.map((keyword) => (
                <span
                  key={keyword}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  <AppIcon icon={Check} size={10} />
                  {keyword}
                </span>
              ))}
            </div>

            <div className="mt-2.5 text-[10px] font-semibold text-status-warning">
              {labels.missingLabel}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {labels.missingKeywords.map((keyword) => (
                <span
                  key={keyword}
                  className="inline-flex items-center rounded-full border border-dashed border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  {keyword}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>

    {/* Carte flottante : export prêt */}
    <div className="absolute -bottom-5 left-4 flex items-center gap-2.5 rounded-[var(--radius-card)] border border-border-default bg-surface-elevated px-3.5 py-2.5 shadow-[var(--shadow-popover)] dark:border-gray-700 dark:bg-gray-850">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-status-success-subtle text-status-success">
        <AppIcon icon={BadgeCheck} size={17} />
      </span>
      <span>
        <span className="block text-xs font-semibold text-ink-primary dark:text-gray-100">
          {labels.exportTitle}
        </span>
        <span className="block text-[10.5px] text-ink-muted dark:text-gray-400">
          {labels.exportDetail}
        </span>
      </span>
    </div>
  </div>
);

/** Aperçu d'une page de CV générée par le Studio PDF. */
export const PdfStudioVisual: React.FC<{ labels: LandingCopy['preview']['pdf']['visual'] }> = ({
  labels,
}) => (
  <div
    role="img"
    aria-label={labels.ariaLabel}
    className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-subtle p-3 sm:p-4 dark:border-gray-800 dark:bg-gray-850"
  >
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {labels.chips.map((chip, idx) => (
          <span
            key={chip}
            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
              idx === 0
                ? 'bg-accent text-accent-foreground'
                : 'border border-border-default bg-surface-card text-ink-secondary dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300'
            }`}
          >
            {chip}
          </span>
        ))}
      </div>
      <span className="rounded-md border border-border-subtle bg-surface-card px-2 py-0.5 text-[10px] font-medium text-ink-muted dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400">
        {labels.pageLabel}
      </span>
    </div>

    {/* Feuille A4 (toujours claire, comme le PDF exporté) */}
    <div className="mx-auto max-w-[280px] rounded-[6px] border border-slate-200 bg-white px-4 py-4 text-slate-900 shadow-[0_6px_18px_-8px_rgb(15_23_42/0.25)]">
      <div className="border-b border-slate-200 pb-2">
        <div className="text-[13px] font-bold tracking-tight">{labels.name}</div>
        <div className="text-[9.5px] font-medium text-indigo-700">{labels.role}</div>
        <div className="mt-0.5 text-[8px] text-slate-500">{labels.contact}</div>
      </div>

      <div className="mt-2.5">
        <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500">
          {labels.summaryTitle}
        </div>
        <p className="mt-1 text-[8.5px] leading-relaxed text-slate-700">{labels.summary}</p>
      </div>

      <div className="mt-2.5">
        <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500">
          {labels.experienceTitle}
        </div>
        <div className="mt-1 text-[9px] font-semibold">{labels.experienceRole}</div>
        <div className="text-[8px] text-slate-500">{labels.experienceMeta}</div>
        <ul className="mt-1 space-y-0.5">
          {labels.experienceBullets.map((bullet) => (
            <li key={bullet} className="flex gap-1 text-[8.5px] leading-snug text-slate-700">
              <span aria-hidden="true">•</span>
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-2.5">
        <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500">
          {labels.skillsTitle}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          {labels.skills.map((skill) => (
            <span
              key={skill}
              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[8px] font-medium text-slate-700"
            >
              {skill}
            </span>
          ))}
        </div>
      </div>
    </div>
  </div>
);

/** Aperçu du tracker de candidatures (KPI + liste + relance). */
export const TrackerVisual: React.FC<{ labels: LandingCopy['preview']['tracker']['visual'] }> = ({
  labels,
}) => (
  <div
    role="img"
    aria-label={labels.ariaLabel}
    className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-subtle p-3 sm:p-4 dark:border-gray-800 dark:bg-gray-850"
  >
    <div className="flex items-center gap-2">
      <AppIcon icon={Target} size={15} className="text-accent" />
      <span className="text-xs font-semibold text-ink-primary dark:text-gray-100">
        {labels.title}
      </span>
    </div>

    <div className="mt-3 grid grid-cols-3 gap-2">
      {labels.kpis.map((kpi) => (
        <div
          key={kpi.label}
          className="rounded-[var(--radius-control)] border border-border-subtle bg-surface-card px-2.5 py-2 dark:border-gray-700 dark:bg-gray-900"
        >
          <div className="text-base font-bold leading-tight text-ink-primary dark:text-gray-100">
            {kpi.value}
          </div>
          <div className="text-[10px] text-ink-muted dark:text-gray-400">{kpi.label}</div>
        </div>
      ))}
    </div>

    <ul className="mt-3 space-y-2">
      {labels.items.map((item) => (
        <li
          key={`${item.company}-${item.role}`}
          className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface-card px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
        >
          <span className="min-w-0">
            <span className="block truncate text-[11.5px] font-semibold text-ink-primary dark:text-gray-100">
              {item.role}
            </span>
            <span className="block truncate text-[10px] text-ink-muted dark:text-gray-400">
              {item.company}
            </span>
          </span>
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${TONE_PILL_CLASS[item.tone]}`}
          >
            {item.status}
          </span>
        </li>
      ))}
    </ul>

    <div className="mt-3 flex items-center gap-2 rounded-[var(--radius-control)] border border-dashed border-border-default px-3 py-2 text-[10.5px] font-medium text-ink-secondary dark:border-gray-700 dark:text-gray-300">
      <AppIcon icon={Calendar} size={13} className="text-accent" />
      <span>{labels.followUp}</span>
    </div>
  </div>
);

/** Aperçu de l'assistant carrière IA. */
export const AiCoachVisual: React.FC<{ labels: LandingCopy['preview']['ai']['visual'] }> = ({
  labels,
}) => (
  <div
    role="img"
    aria-label={labels.ariaLabel}
    className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-subtle p-3 sm:p-4 dark:border-gray-800 dark:bg-gray-850"
  >
    <div className="flex items-center gap-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-subtle text-accent">
        <AppIcon icon={Bot} size={15} />
      </span>
      <span className="text-xs font-semibold text-ink-primary dark:text-gray-100">
        {labels.title}
      </span>
      <AppIcon icon={Sparkles} size={14} className="ml-auto text-accent" />
    </div>

    <div className="mt-3 space-y-2.5">
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-[var(--radius-card)] rounded-br-sm bg-accent px-3 py-2 text-[11px] leading-relaxed text-accent-foreground">
          {labels.userMessage}
        </p>
      </div>
      <div className="flex justify-start">
        <p className="max-w-[90%] rounded-[var(--radius-card)] rounded-bl-sm border border-border-subtle bg-surface-card px-3 py-2 text-[11px] leading-relaxed text-ink-secondary dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
          {labels.aiMessage}
        </p>
      </div>
    </div>

    <div className="mt-3 flex flex-wrap gap-1.5">
      {labels.suggestions.map((suggestion) => (
        <span
          key={suggestion}
          className="rounded-full border border-border-default bg-surface-card px-2.5 py-1 text-[10px] font-medium text-ink-secondary dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
        >
          {suggestion}
        </span>
      ))}
    </div>
  </div>
);
