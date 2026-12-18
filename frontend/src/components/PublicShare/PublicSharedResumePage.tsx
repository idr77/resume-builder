import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  FileText,
  Link2Off,
  Loader2,
  Mail,
  MapPin,
  Moon,
  Phone,
  Printer,
  Sun,
  Globe,
} from 'lucide-react';
import type { Language, ResumeData } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';
import { apiService } from '../../utils/apiService';
import { useAppTheme } from '../../hooks/useAppTheme';
import { AppIcon } from '../Common/AppIcon';
import { ErrorState } from '../Common/ErrorState';
import {
  PublicShareError,
  formatShareDate,
  isValidShareToken,
  resolvePublicShareLanguage,
  type PublicSharedResume,
} from '../../utils/publicShare';

interface Props {
  token: string;
}

interface CertificationItem {
  id?: string;
  name: string;
  issuer?: string;
  date?: string;
  description?: string;
}

type ResumeDataWithCertifications = ResumeData & { certifications?: CertificationItem[] };

export default function PublicSharedResumePage({ token }: Props) {
  const [language, setLanguage] = useState<Language>(() =>
    resolvePublicShareLanguage(
      null,
      typeof navigator !== 'undefined' ? navigator.language : null
    )
  );
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [resume, setResume] = useState<PublicSharedResume | null>(null);
  const [errorKind, setErrorKind] = useState<'not_found' | 'network' | 'invalid_token'>('not_found');
  const [loadNonce, setLoadNonce] = useState(0);
  const { theme, toggleTheme } = useAppTheme();

  const load = useCallback(async () => {
    if (!isValidShareToken(token)) {
      setErrorKind('invalid_token');
      setStatus('error');
      return;
    }
    setStatus('loading');
    try {
      const data = await apiService.fetchPublicResume(token);
      setResume(data);
      setLanguage(
        resolvePublicShareLanguage(
          data.language,
          typeof navigator !== 'undefined' ? navigator.language : null
        )
      );
      setStatus('ready');
    } catch (err: unknown) {
      if (err instanceof PublicShareError && (err.status === 404 || err.status === 410 || err.code === 'SHARE_NOT_FOUND')) {
        setErrorKind('not_found');
      } else if (err instanceof PublicShareError && err.code === 'SHARE_NETWORK_ERROR') {
        setErrorKind('network');
      } else {
        setErrorKind('network');
      }
      setStatus('error');
    }
  }, [token]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, loadNonce]);

  const t = getTranslation(language).publicShare;

  if (status === 'loading') {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-3 bg-surface-canvas dark:bg-gray-950 text-ink-secondary dark:text-gray-300 px-4"
        aria-busy="true"
        role="status"
      >
        <AppIcon icon={Loader2} size={26} className="animate-spin text-accent" />
        <p className="text-xs font-medium tracking-wide">{t.loading}</p>
      </div>
    );
  }

  if (status === 'error' || !resume) {
    const title = errorKind === 'not_found' || errorKind === 'invalid_token' ? t.notFoundTitle : t.errorTitle;
    const description =
      errorKind === 'not_found' || errorKind === 'invalid_token' ? t.notFoundDescription : t.errorDescription;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-surface-canvas dark:bg-gray-950 px-4 py-10">
        <ErrorState
          preset={errorKind === 'network' ? 'network' : 'generic'}
          icon={errorKind === 'network' ? FileText : Link2Off}
          title={title}
          description={description}
          lang={language}
          onRetry={errorKind === 'network' ? () => setLoadNonce((n) => n + 1) : undefined}
          retryLabel={t.retry}
          className="w-full max-w-md"
        />
      </div>
    );
  }

  const data = resume.resumeData as ResumeDataWithCertifications;
  const personal = data.personalInfo;
  const experiences = (data.experience || []).filter((exp) => exp.showInCv !== false);
  const education = (data.education || []).filter((edu) => edu.showInCv !== false);
  const skills = data.skills || [];
  const languages = data.resumeLanguages || [];
  const projects = data.projects || [];
  const certifications = Array.isArray(data.certifications) ? data.certifications : [];
  const interests = data.interests || [];

  const sectionClass = 'space-y-3';
  const headingClass =
    'text-caption font-semibold uppercase tracking-wider text-accent dark:text-indigo-300 border-b border-border-subtle dark:border-gray-800 pb-1.5';
  const levelLabels: Record<number, string> = {
    1: t.levelBasic,
    2: t.levelIntermediate,
    3: t.levelFluent,
  };

  return (
    <div className="min-h-screen bg-surface-canvas dark:bg-gray-950 text-ink-primary dark:text-gray-100">
      <header className="print:hidden sticky top-0 z-10 border-b border-border-subtle dark:border-gray-800 bg-surface-card/95 dark:bg-gray-900/95 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AppIcon icon={FileText} size={18} className="text-accent shrink-0" />
            <span className="text-sm font-semibold truncate">{t.readOnlyBadge}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t.toggleTheme}
              className="btn-press inline-flex items-center justify-center h-9 w-9 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
            >
              <AppIcon icon={theme === 'dark' ? Sun : Moon} size={16} />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label={t.printAria}
              className="btn-press inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] bg-accent hover:bg-accent-hover text-accent-foreground cursor-pointer"
            >
              <AppIcon icon={Printer} size={15} />
              <span>{t.print}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-3 sm:px-8 py-6 sm:py-10">
        <article
          aria-labelledby="public-resume-name"
          className="rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 shadow-[var(--shadow-card)] p-5 sm:p-8 space-y-7 print:border-0 print:shadow-none print:p-0"
        >
          {/* Identity */}
          <header className="space-y-2 border-b border-border-subtle dark:border-gray-800 pb-5">
            <h1
              id="public-resume-name"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-primary dark:text-gray-100"
            >
              {personal.fullName}
            </h1>
            {personal.jobTitle && (
              <p className="text-base font-medium text-accent dark:text-indigo-300">{personal.jobTitle}</p>
            )}
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-secondary dark:text-gray-300 pt-1">
              {personal.email && (
                <li className="inline-flex items-center gap-1.5">
                  <AppIcon icon={Mail} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
                  <a href={`mailto:${personal.email}`} className="hover:text-accent underline-offset-2 hover:underline">
                    {personal.email}
                  </a>
                </li>
              )}
              {personal.phone && (
                <li className="inline-flex items-center gap-1.5">
                  <AppIcon icon={Phone} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
                  <span>{personal.phone}</span>
                </li>
              )}
              {personal.location && (
                <li className="inline-flex items-center gap-1.5">
                  <AppIcon icon={MapPin} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
                  <span>{personal.location}</span>
                </li>
              )}
              {personal.linkedin && (
                <li className="inline-flex items-center gap-1.5">
                  <AppIcon icon={Globe} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
                  <span className="break-all">{personal.linkedin}</span>
                </li>
              )}
              {personal.portfolio && (
                <li className="inline-flex items-center gap-1.5">
                  <AppIcon icon={Globe} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
                  <span className="break-all">{personal.portfolio}</span>
                </li>
              )}
            </ul>
          </header>

          {data.summary?.trim() && (
            <section className={sectionClass} aria-labelledby="public-resume-summary">
              <h2 id="public-resume-summary" className={headingClass}>{t.sectionSummary}</h2>
              <p className="text-sm leading-relaxed whitespace-pre-line text-ink-secondary dark:text-gray-300">
                {data.summary}
              </p>
            </section>
          )}

          {experiences.length > 0 && (
            <section className={sectionClass} aria-labelledby="public-resume-experience">
              <h2 id="public-resume-experience" className={headingClass}>{t.sectionExperience}</h2>
              <div className="space-y-4">
                {experiences.map((exp, idx) => (
                  <div key={exp.id || `exp-${idx}`} className="space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">{exp.role}</h3>
                      <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400 whitespace-nowrap">
                        {[exp.startDate, exp.current ? t.present : exp.endDate].filter(Boolean).join(' – ')}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-accent dark:text-indigo-300">
                      {[exp.company, exp.location].filter(Boolean).join(' · ')}
                    </p>
                    {exp.description?.trim() && (
                      <p className="text-sm leading-relaxed whitespace-pre-line text-ink-secondary dark:text-gray-300">
                        {exp.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {education.length > 0 && (
            <section className={sectionClass} aria-labelledby="public-resume-education">
              <h2 id="public-resume-education" className={headingClass}>{t.sectionEducation}</h2>
              <div className="space-y-3">
                {education.map((edu, idx) => (
                  <div key={edu.id || `edu-${idx}`} className="space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">{edu.degree}</h3>
                      <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400 whitespace-nowrap">
                        {[edu.startDate, edu.endDate].filter(Boolean).join(' – ')}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-accent dark:text-indigo-300">{edu.school}</p>
                    {edu.description?.trim() && (
                      <p className="text-sm leading-relaxed whitespace-pre-line text-ink-secondary dark:text-gray-300">
                        {edu.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {skills.length > 0 && (
            <section className={sectionClass} aria-labelledby="public-resume-skills">
              <h2 id="public-resume-skills" className={headingClass}>{t.sectionSkills}</h2>
              <ul className="flex flex-wrap gap-1.5">
                {skills.map((skill) => (
                  <li
                    key={skill.id}
                    className="px-2.5 py-1 text-xs rounded-full border border-border-subtle dark:border-gray-700 bg-surface-subtle dark:bg-gray-850 text-ink-secondary dark:text-gray-200"
                  >
                    {skill.name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {languages.length > 0 && (
            <section className={sectionClass} aria-labelledby="public-resume-languages">
              <h2 id="public-resume-languages" className={headingClass}>{t.sectionLanguages}</h2>
              <ul className="space-y-1.5">
                {languages.map((lang) => (
                  <li key={lang.id} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-ink-primary dark:text-gray-100">{lang.name}</span>
                    <span className="text-xs text-ink-muted dark:text-gray-400">
                      {levelLabels[Math.max(1, Math.min(3, lang.level))]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {certifications.length > 0 && (
            <section className={sectionClass} aria-labelledby="public-resume-certifications">
              <h2 id="public-resume-certifications" className={headingClass}>{t.sectionCertifications}</h2>
              <div className="space-y-2">
                {certifications.map((cert, idx) => (
                  <div key={cert.id || `cert-${idx}`} className="space-y-0.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">{cert.name}</h3>
                      {cert.date && (
                        <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">{cert.date}</span>
                      )}
                    </div>
                    {cert.issuer && (
                      <p className="text-xs font-medium text-accent dark:text-indigo-300">{cert.issuer}</p>
                    )}
                    {cert.description && (
                      <p className="text-sm leading-relaxed whitespace-pre-line text-ink-secondary dark:text-gray-300">
                        {cert.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {projects.length > 0 && (
            <section className={sectionClass} aria-labelledby="public-resume-projects">
              <h2 id="public-resume-projects" className={headingClass}>{t.sectionProjects}</h2>
              <div className="space-y-3">
                {projects.map((project) => (
                  <div key={project.id} className="space-y-0.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">{project.name}</h3>
                      {project.period && (
                        <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">{project.period}</span>
                      )}
                    </div>
                    {project.description?.trim() && (
                      <p className="text-sm leading-relaxed whitespace-pre-line text-ink-secondary dark:text-gray-300">
                        {project.description}
                      </p>
                    )}
                    {project.technicalEnvironment && (
                      <p className="text-xs text-ink-muted dark:text-gray-400">
                        {project.technicalEnvironment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {interests.length > 0 && (
            <section className={sectionClass} aria-labelledby="public-resume-interests">
              <h2 id="public-resume-interests" className={headingClass}>{t.sectionInterests}</h2>
              <ul className="flex flex-wrap gap-1.5">
                {interests.map((interest) => (
                  <li
                    key={interest.id}
                    className="px-2.5 py-1 text-xs rounded-full border border-border-subtle dark:border-gray-700 bg-surface-subtle dark:bg-gray-850 text-ink-secondary dark:text-gray-200"
                  >
                    {interest.name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle dark:border-gray-800 pt-4 text-[11px] text-ink-muted dark:text-gray-400">
            <span className="inline-flex items-center gap-1.5">
              <AppIcon icon={Check} size={12} className="text-status-success shrink-0" />
              {t.sharedVia}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <AppIcon icon={Calendar} size={12} className="shrink-0" />
              {t.updatedOn.replace('{date}', formatShareDate(resume.updatedAt, language))}
            </span>
          </footer>
        </article>
      </main>
    </div>
  );
}
