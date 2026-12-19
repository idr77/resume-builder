import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  Cloud,
  Crown,
  FileText,
  Globe,
  MessageSquare,
  Moon,
  PenLine,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  type LucideIcon,
} from 'lucide-react';
import type { Language } from '../../types/resume';
import { useAppTheme } from '../../hooks/useAppTheme';
import { AppIcon } from '../Common/AppIcon';
import { buildAppHref, buildAuthHref } from '../../utils/landingRoute';
import {
  getLandingCopy,
  resolveLandingLanguage,
  type LandingFeatureId,
} from './landingContent';
import {
  AiCoachVisual,
  BrandMark,
  HeroProductMockup,
  PdfStudioVisual,
  TrackerVisual,
} from './LandingVisuals';

const FEATURE_ICONS: Record<LandingFeatureId, LucideIcon> = {
  editor: PenLine,
  ats: Target,
  ai: Sparkles,
  pdf: FileText,
  tracker: Briefcase,
  coach: MessageSquare,
  sync: Cloud,
  i18n: Globe,
};

const FOCUS_OUTLINE_CLASS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

const PRIMARY_LINK_CLASS = `btn-press inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground shadow-[var(--shadow-card)] hover:bg-accent-hover ${FOCUS_OUTLINE_CLASS}`;

const SECONDARY_LINK_CLASS = `btn-press inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border-default bg-surface-card px-4 py-2.5 text-sm font-semibold text-ink-primary hover:bg-surface-subtle dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-850 ${FOCUS_OUTLINE_CLASS}`;

const ICON_BTN_CLASS = `btn-press inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-border-default bg-surface-card text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-850 dark:hover:text-white ${FOCUS_OUTLINE_CLASS}`;

/**
 * Landing page marketing publique de ResumeBuilder.
 *
 * Rendu autonome (sans providers, sans health-check ni appel d'authentification),
 * à l'image de la page de partage public. Les CTA renvoient vers l'application
 * existante avec `?auth=signup` / `?auth=login` pour ouvrir `CloudLoginPage`
 * directement sur le bon mode.
 */
export default function LandingPage() {
  const [language, setLanguage] = useState<Language>(() =>
    resolveLandingLanguage(typeof navigator !== 'undefined' ? navigator.language : null)
  );
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'quarterly' | 'yearly'>('quarterly');
  const { theme, toggleTheme } = useAppTheme();
  const copy = getLandingCopy(language);

  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const signupHref = buildAuthHref(pathname, 'signup');
  const loginHref = buildAuthHref(pathname, 'login');
  const appHref = buildAppHref(pathname);

  const selectedCycle =
    copy.pricing.cycles.find((cycle) => cycle.id === billingCycle) ?? copy.pricing.cycles[0];

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const previousTitle = document.title;
    document.title =
      language === 'fr'
        ? 'ResumeBuilder — CV compatible ATS, optimisation IA et suivi de candidatures'
        : 'ResumeBuilder — ATS resume builder, AI optimizer and job tracker';
    return () => {
      document.title = previousTitle;
    };
  }, [language]);

  const isFr = language === 'fr';
  const otherLanguage: Language = isFr ? 'en' : 'fr';

  return (
    <div className="min-h-screen bg-surface-canvas font-sans text-ink-primary transition-colors duration-[var(--duration-base)] dark:bg-gray-950 dark:text-gray-100">
      <a
        href="#main"
        className={`sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-foreground ${FOCUS_OUTLINE_CLASS}`}
      >
        {isFr ? 'Aller au contenu principal' : 'Skip to main content'}
      </a>

      {/* ================= HEADER ================= */}
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-surface-canvas/85 backdrop-blur-md dark:border-gray-800 dark:bg-gray-950/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <a
            href={appHref}
            aria-label={copy.header.homeLabel}
            className={`flex items-center gap-2 rounded-[var(--radius-control)] ${FOCUS_OUTLINE_CLASS}`}
          >
            <BrandMark className="h-8 w-8" />
            <span className="text-base font-semibold tracking-tight">ResumeBuilder</span>
          </a>

          <nav
            aria-label={isFr ? 'Navigation principale' : 'Main navigation'}
            className="ml-6 hidden items-center gap-1 lg:flex"
          >
            {[
              { href: '#features', label: copy.nav.features },
              { href: '#preview', label: copy.nav.preview },
              { href: '#pricing', label: copy.nav.pricing },
              { href: '#faq', label: copy.nav.faq },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className={`rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary dark:text-gray-300 dark:hover:bg-gray-850 dark:hover:text-white ${FOCUS_OUTLINE_CLASS}`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setLanguage(otherLanguage)}
              aria-label={copy.header.switchLanguage}
              title={copy.header.switchLanguage}
              className={ICON_BTN_CLASS}
            >
              <span className="text-[11px] font-bold uppercase">{otherLanguage}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? copy.header.themeToLight : copy.header.themeToDark}
              title={theme === 'dark' ? copy.header.themeToLight : copy.header.themeToDark}
              className={ICON_BTN_CLASS}
            >
              <AppIcon icon={theme === 'dark' ? Sun : Moon} size={16} />
            </button>
            <a
              href={loginHref}
              className={`hidden rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary sm:inline-flex dark:text-gray-300 dark:hover:bg-gray-850 dark:hover:text-white ${FOCUS_OUTLINE_CLASS}`}
            >
              {copy.header.login}
            </a>
            <a href={signupHref} className={`${PRIMARY_LINK_CLASS} px-3.5 py-2`}>
              <span>{copy.header.cta}</span>
              <AppIcon icon={ArrowRight} size={15} />
            </a>
          </div>
        </div>
      </header>

      <main id="main">
        {/* ================= HERO ================= */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[440px] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(99_102_241/0.14),transparent_70%)]"
          />
          <div className="relative mx-auto grid max-w-6xl gap-14 px-4 pb-20 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-12 lg:pb-24">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-accent-border bg-accent-subtle px-3 py-1 text-xs font-semibold text-accent">
                <AppIcon icon={Sparkles} size={13} />
                <span>{copy.hero.badge}</span>
              </p>

              <h1 className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight text-ink-primary sm:text-5xl dark:text-white">
                <span className="block">{copy.hero.titleLead}</span>
                <span className="mt-1 block text-accent">{copy.hero.titleAccent}</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg dark:text-gray-300">
                {copy.hero.description}
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <a href={signupHref} className={PRIMARY_LINK_CLASS}>
                  <span>{copy.hero.primaryCta}</span>
                  <AppIcon icon={ArrowRight} size={16} />
                </a>
                <a href="#pricing" className={SECONDARY_LINK_CLASS}>
                  <span>{copy.hero.secondaryCta}</span>
                </a>
              </div>

              <p className="mt-4 flex items-start gap-2 text-xs text-ink-muted dark:text-gray-400">
                <AppIcon icon={ShieldCheck} size={14} className="mt-0.5 shrink-0 text-accent" />
                <span>{copy.hero.note}</span>
              </p>

              <dl className="mt-9 grid gap-5 border-t border-border-subtle pt-6 sm:grid-cols-3 dark:border-gray-800">
                {copy.hero.stats.map((stat) => (
                  <div key={stat.label}>
                    <dt className="sr-only">{stat.label}</dt>
                    <dd>
                      <span className="block text-sm font-bold tracking-tight text-ink-primary sm:text-base dark:text-white">
                        {stat.value}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-muted dark:text-gray-400">
                        {stat.label}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="pb-8 lg:pb-0">
              <HeroProductMockup labels={copy.mockup} />
            </div>
          </div>
        </section>

        {/* ================= FEATURES ================= */}
        <section
          id="features"
          aria-labelledby="features-title"
          className="scroll-mt-20 border-t border-border-subtle bg-surface-subtle/50 py-16 sm:py-20 dark:border-gray-800 dark:bg-gray-900/40"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              {copy.features.eyebrow}
            </p>
            <h2
              id="features-title"
              className="mt-2 max-w-3xl text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl dark:text-white"
            >
              {copy.features.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base dark:text-gray-300">
              {copy.features.subtitle}
            </p>

            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {copy.features.items.map((feature) => (
                <li
                  key={feature.id}
                  className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-5 shadow-[var(--shadow-card)] transition-colors hover:border-border-strong dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] bg-accent-subtle text-accent">
                    <AppIcon icon={FEATURE_ICONS[feature.id]} size={18} />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-ink-primary dark:text-gray-100">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary dark:text-gray-400">
                    {feature.description}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ================= PREVIEW ================= */}
        <section
          id="preview"
          aria-labelledby="preview-title"
          className="scroll-mt-20 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              {copy.preview.eyebrow}
            </p>
            <h2
              id="preview-title"
              className="mt-2 max-w-3xl text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl dark:text-white"
            >
              {copy.preview.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base dark:text-gray-300">
              {copy.preview.subtitle}
            </p>

            <div className="mt-12 space-y-16 lg:space-y-24">
              {[
                {
                  key: 'pdf',
                  title: copy.preview.pdf.title,
                  description: copy.preview.pdf.description,
                  points: copy.preview.pdf.points,
                  visual: <PdfStudioVisual labels={copy.preview.pdf.visual} />,
                },
                {
                  key: 'tracker',
                  title: copy.preview.tracker.title,
                  description: copy.preview.tracker.description,
                  points: copy.preview.tracker.points,
                  visual: <TrackerVisual labels={copy.preview.tracker.visual} />,
                },
                {
                  key: 'ai',
                  title: copy.preview.ai.title,
                  description: copy.preview.ai.description,
                  points: copy.preview.ai.points,
                  visual: <AiCoachVisual labels={copy.preview.ai.visual} />,
                },
              ].map((row, index) => (
                <div key={row.key} className="grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-14">
                  <div className={index % 2 === 1 ? 'lg:order-first' : ''}>{row.visual}</div>
                  <div>
                    <h3 className="text-xl font-semibold tracking-tight text-ink-primary sm:text-2xl dark:text-white">
                      {row.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-ink-secondary sm:text-base dark:text-gray-300">
                      {row.description}
                    </p>
                    <ul className="mt-5 space-y-2.5">
                      {row.points.map((point) => (
                        <li
                          key={point}
                          className="flex items-start gap-2.5 text-sm text-ink-primary dark:text-gray-200"
                        >
                          <AppIcon
                            icon={Check}
                            size={15}
                            className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================= PRICING ================= */}
        <section
          id="pricing"
          aria-labelledby="pricing-title"
          className="scroll-mt-20 border-y border-border-subtle bg-surface-subtle/50 py-16 sm:py-20 dark:border-gray-800 dark:bg-gray-900/40"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                {copy.pricing.eyebrow}
              </p>
              <h2
                id="pricing-title"
                className="mt-2 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl dark:text-white"
              >
                {copy.pricing.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary sm:text-base dark:text-gray-300">
                {copy.pricing.subtitle}
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              {/* Free */}
              <article className="flex flex-col rounded-[var(--radius-modal)] border border-border-subtle bg-surface-card p-6 shadow-[var(--shadow-card)] sm:p-7 dark:border-gray-800 dark:bg-gray-900">
                <h3 className="text-lg font-semibold text-ink-primary dark:text-gray-100">
                  {copy.pricing.freeName}
                </h3>
                <p className="mt-1 text-sm text-ink-muted dark:text-gray-400">
                  {copy.pricing.freeDescription}
                </p>
                <div className="mt-5 flex items-baseline gap-2">
                  <span className="text-4xl font-bold tracking-tight text-ink-primary dark:text-white">
                    {copy.pricing.freePrice}
                  </span>
                  <span className="text-sm text-ink-muted dark:text-gray-400">
                    {copy.pricing.freePeriod}
                  </span>
                </div>
                <a href={signupHref} className={`${SECONDARY_LINK_CLASS} mt-6 w-full`}>
                  <span>{copy.pricing.freeCta}</span>
                </a>

                <h4 className="mt-7 text-xs font-semibold uppercase tracking-wider text-ink-muted dark:text-gray-400">
                  {copy.pricing.freeFeaturesTitle}
                </h4>
                <ul className="mt-3 space-y-2.5">
                  {copy.pricing.freeFeatures.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2.5 text-sm text-ink-secondary dark:text-gray-300"
                    >
                      <AppIcon
                        icon={Check}
                        size={15}
                        className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </article>

              {/* Pro */}
              <article className="relative flex flex-col rounded-[var(--radius-modal)] border border-accent-border bg-surface-card p-6 shadow-[var(--shadow-popover)] ring-1 ring-accent sm:p-7 dark:border-indigo-800 dark:bg-gray-900">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-lg font-semibold text-ink-primary dark:text-gray-100">
                    <AppIcon
                      icon={Crown}
                      size={18}
                      className="text-amber-600 dark:text-amber-400"
                    />
                    <span>{copy.pricing.proName}</span>
                  </h3>
                  <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">
                    {copy.pricing.popular}
                  </span>
                </div>
                <p className="mt-1 text-sm text-ink-muted dark:text-gray-400">
                  {copy.pricing.proDescription}
                </p>

                <div
                  role="group"
                  aria-label={copy.pricing.billingGroupLabel}
                  className="mt-4 grid grid-cols-3 gap-2"
                >
                  {copy.pricing.cycles.map((cycle) => {
                    const active = cycle.id === selectedCycle.id;
                    return (
                      <button
                        key={cycle.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setBillingCycle(cycle.id)}
                        className={`relative rounded-[var(--radius-control)] border px-2 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-accent bg-accent-subtle text-ink-primary dark:bg-indigo-950/60 dark:text-white'
                            : 'border-border-default bg-surface-card text-ink-secondary hover:bg-surface-subtle dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-850'
                        } ${FOCUS_OUTLINE_CLASS}`}
                      >
                        <span className="block text-[11px] font-semibold">{cycle.label}</span>
                        <span className="mt-0.5 block text-[11px] text-ink-muted dark:text-gray-400">
                          {cycle.price}
                        </span>
                        {cycle.badge && (
                          <span className="absolute -top-2 right-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-semibold leading-none text-accent-foreground">
                            {cycle.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="text-4xl font-bold tracking-tight text-ink-primary dark:text-white">
                    {selectedCycle.price}
                  </span>
                  <span className="text-sm text-ink-muted dark:text-gray-400">
                    {selectedCycle.perMonth}
                  </span>
                </div>

                <a href={signupHref} className={`${PRIMARY_LINK_CLASS} mt-6 w-full`}>
                  <span>{copy.pricing.proCta}</span>
                  <AppIcon icon={ArrowRight} size={16} />
                </a>

                <h4 className="mt-7 text-xs font-semibold uppercase tracking-wider text-ink-muted dark:text-gray-400">
                  {copy.pricing.proFeaturesTitle}
                </h4>
                <ul className="mt-3 space-y-2.5">
                  {copy.pricing.proFeatures.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2.5 text-sm text-ink-secondary dark:text-gray-300"
                    >
                      <AppIcon icon={Check} size={15} className="mt-0.5 shrink-0 text-accent" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </div>

            <p className="mx-auto mt-6 flex max-w-2xl items-start justify-center gap-2 text-center text-xs text-ink-muted dark:text-gray-400">
              <AppIcon icon={ShieldCheck} size={14} className="mt-0.5 shrink-0" />
              <span>{copy.pricing.proNote}</span>
            </p>
            <p className="mx-auto mt-2 max-w-2xl text-center text-[11px] leading-relaxed text-ink-muted dark:text-gray-500">
              {copy.pricing.footnote}
            </p>
          </div>
        </section>

        {/* ================= FAQ ================= */}
        <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              {copy.faq.eyebrow}
            </p>
            <h2
              id="faq-title"
              className="mt-2 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl dark:text-white"
            >
              {copy.faq.title}
            </h2>

            <div className="mt-8 divide-y divide-border-subtle rounded-[var(--radius-card)] border border-border-subtle bg-surface-card dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
              {copy.faq.items.map((item) => (
                <details key={item.question} className="group px-5 py-4 sm:px-6">
                  <summary
                    className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-control)] text-sm font-semibold text-ink-primary marker:hidden [&::-webkit-details-marker]:hidden dark:text-gray-100 ${FOCUS_OUTLINE_CLASS}`}
                  >
                    <span>{item.question}</span>
                    <AppIcon
                      icon={ChevronDown}
                      size={16}
                      className="shrink-0 text-ink-muted transition-transform duration-[var(--duration-base)] group-open:rotate-180 dark:text-gray-400"
                    />
                  </summary>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary dark:text-gray-300">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ================= FINAL CTA ================= */}
        <section aria-labelledby="cta-title" className="px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="mx-auto max-w-5xl overflow-hidden rounded-[var(--radius-modal)] bg-accent px-6 py-10 text-center shadow-[var(--shadow-popover)] sm:px-10 sm:py-12">
            <h2
              id="cta-title"
              className="text-2xl font-bold tracking-tight text-accent-foreground sm:text-3xl"
            >
              {copy.finalCta.title}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-indigo-100 sm:text-base">
              {copy.finalCta.description}
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <a
                href={signupHref}
                className="btn-press inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-white px-5 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>{copy.finalCta.primary}</span>
                <AppIcon icon={ArrowRight} size={16} />
              </a>
              <a
                href={loginHref}
                className="btn-press inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] border border-white/40 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>{copy.finalCta.secondary}</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-border-subtle bg-surface-card dark:border-gray-800 dark:bg-gray-900">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2">
              <BrandMark className="h-7 w-7" />
              <span className="text-sm font-semibold tracking-tight">ResumeBuilder</span>
            </div>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-ink-muted dark:text-gray-400">
              {copy.footer.tagline}
            </p>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-secondary dark:text-gray-300">
              {copy.footer.product}
            </div>
            <ul className="mt-3 space-y-2">
              {[
                { href: '#features', label: copy.nav.features },
                { href: '#preview', label: copy.nav.preview },
                { href: '#pricing', label: copy.nav.pricing },
                { href: '#faq', label: copy.nav.faq },
              ].map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className={`rounded text-sm text-ink-muted hover:text-ink-primary dark:text-gray-400 dark:hover:text-white ${FOCUS_OUTLINE_CLASS}`}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-secondary dark:text-gray-300">
              {copy.footer.account}
            </div>
            <ul className="mt-3 space-y-2">
              <li>
                <a
                  href={loginHref}
                  className={`rounded text-sm text-ink-muted hover:text-ink-primary dark:text-gray-400 dark:hover:text-white ${FOCUS_OUTLINE_CLASS}`}
                >
                  {copy.header.login}
                </a>
              </li>
              <li>
                <a
                  href={signupHref}
                  className={`rounded text-sm text-ink-muted hover:text-ink-primary dark:text-gray-400 dark:hover:text-white ${FOCUS_OUTLINE_CLASS}`}
                >
                  {copy.header.cta}
                </a>
              </li>
              <li>
                <a
                  href={appHref}
                  className={`rounded text-sm text-ink-muted hover:text-ink-primary dark:text-gray-400 dark:hover:text-white ${FOCUS_OUTLINE_CLASS}`}
                >
                  {isFr ? 'Ouvrir l’éditeur' : 'Open the editor'}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-border-subtle dark:border-gray-800">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-[11px] text-ink-muted sm:flex-row sm:px-6 dark:text-gray-500">
            <span>{copy.footer.rights}</span>
            <span className="inline-flex items-center gap-1.5">
              <AppIcon icon={Calendar} size={12} />
              <span>
                {isFr
                  ? 'Mise à jour continue · Interface FR / EN'
                  : 'Continuously updated · FR / EN interface'}
              </span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
