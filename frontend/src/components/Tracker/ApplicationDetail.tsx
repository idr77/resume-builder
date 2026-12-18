import React, { useEffect, useRef, useState } from 'react';
import type { ApplicationStatus, InterviewStep, JobApplication } from '../../types/tracker';
import type { ResumeData } from '../../types/resume';
import {
  generateAtsAdviceWithGemini,
  generateCoverLetterWithGemini,
  generateInterviewPrepWithGemini,
} from '../../utils/geminiApiService';
import {
  buildCoverLetterPrompt,
  buildInterviewPrepPrompt,
  buildSalaryEstimatePrompt,
  cleanResumeForAiPrompt,
  mergeLiveStepNotes,
} from '../../utils/aiContextBuilder';
import { apiService } from '../../utils/apiService';
import { formatVersionUpdatedAt } from '../../utils/syncHelpers';
import { getActiveApiKey, getSelectedLlmProvider } from '../../utils/llmApiService';
import { BillingApiError } from '../../types/billing';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { UNDO_TOAST_DURATION_MS } from '../../utils/toastQueue';
import {
  getApplicationStatusMeta,
  getFollowUpStatus,
} from '../../utils/trackerHelpers';
import { CareerTrackingCard } from './CareerTrackingCard';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  FileCheck2,
  FileText,
  FileUp,
  ListChecks,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Save,
  Settings,
  Share2,
  Sparkles,
  StickyNote,
  Trash2,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import MarkdownRenderer from '../Common/MarkdownRenderer';
import { AppIcon } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import { ErrorState } from '../Common/ErrorState';
import { MODAL_INPUT_CLASS, MODAL_LABEL_CLASS, MODAL_TEXTAREA_CLASS } from '../Common/Modal';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import type { UiMode } from '../../utils/uiMode';
import { resumeToDossierMarkdown } from '../../utils/dossierMarkdownParser';
import { createTimestampValue } from '../../utils/idHelpers';

interface Props {
  application: JobApplication;
  activeResumeData: ResumeData;
  onBack: () => void;
  onUpdate: (app: JobApplication) => void;
  language: 'en' | 'fr';
  onOpenSettings?: () => void;
  uiMode?: UiMode;
}

const CARD_CLASS =
  'bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]';

const SUB_PANEL_CLASS =
  'bg-surface-subtle/60 dark:bg-gray-850/75 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] transition-colors duration-[var(--duration-fast)]';

const COMPACT_SELECT_CLASS =
  'px-2.5 py-1.5 text-xs bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 cursor-pointer transition-colors duration-[var(--duration-fast)]';

const parseMarkdownToHtml = (md: string) => {
  if (!md) return '';

  const escaped = md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const lines = escaped.split('\n');
  let inList = false;
  const processedLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('### ')) {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      const headerText = trimmed.substring(4);
      processedLines.push(
        `<h4 style="color: #80397b; font-size: 14px; font-weight: bold; margin-top: 14px; margin-bottom: 6px; font-family: 'Segoe UI', sans-serif;">${headerText}</h4>`
      );
      continue;
    }
    if (trimmed.startsWith('## ')) {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      const headerText = trimmed.substring(3);
      processedLines.push(
        `<h3 style="color: #80397b; font-size: 16px; font-weight: bold; margin-top: 16px; margin-bottom: 8px; font-family: 'Segoe UI', sans-serif;">${headerText}</h3>`
      );
      continue;
    }
    if (trimmed.startsWith('# ')) {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      const headerText = trimmed.substring(2);
      processedLines.push(
        `<h2 style="color: #80397b; font-size: 18px; font-weight: bold; margin-top: 18px; margin-bottom: 10px; font-family: 'Segoe UI', sans-serif;">${headerText}</h2>`
      );
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*+])\s+(.*)$/);
    if (listMatch) {
      if (!inList) {
        processedLines.push(
          '<ul style="margin: 4px 0 12px 20px; padding: 0; list-style-type: disc; font-family: \'Segoe UI\', sans-serif;">'
        );
        inList = true;
      }
      const content = listMatch[3];
      let inlineItem = content;
      inlineItem = inlineItem.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      inlineItem = inlineItem.replace(/__(.*?)__/g, '<strong>$1</strong>');
      inlineItem = inlineItem.replace(/\*(.*?)\*/g, '<em>$1</em>');
      inlineItem = inlineItem.replace(/_(.*?)_/g, '<em>$1</em>');
      inlineItem = inlineItem.replace(
        /`(.*?)`/g,
        '<code style="background-color: #f3f4f6; color: #1f2937; padding: 2px 4px; border-radius: 4px; font-family: monospace; font-size: 12px;">$1</code>'
      );
      processedLines.push(
        `<li style="margin-bottom: 4px; font-family: 'Segoe UI', sans-serif; font-size: 13px; color: #374151;">${inlineItem}</li>`
      );
      continue;
    } else if (inList) {
      processedLines.push('</ul>');
      inList = false;
    }

    let inlineLine = line;
    inlineLine = inlineLine.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    inlineLine = inlineLine.replace(/__(.*?)__/g, '<strong>$1</strong>');
    inlineLine = inlineLine.replace(/\*(.*?)\*/g, '<em>$1</em>');
    inlineLine = inlineLine.replace(/_(.*?)_/g, '<em>$1</em>');
    inlineLine = inlineLine.replace(
      /`(.*?)`/g,
      '<code style="background-color: #f3f4f6; color: #1f2937; padding: 2px 4px; border-radius: 4px; font-family: monospace; font-size: 12px;">$1</code>'
    );

    if (trimmed === '') {
      processedLines.push('<br />');
    } else {
      processedLines.push(
        `<div style="margin-bottom: 4px; font-family: 'Segoe UI', sans-serif; font-size: 13px; color: #374151;">${inlineLine}</div>`
      );
    }
  }

  if (inList) {
    processedLines.push('</ul>');
  }

  return processedLines.join('\n');
};

export default function ApplicationDetail({
  application,
  activeResumeData,
  onBack,
  onUpdate,
  language,
  onOpenSettings,
  uiMode = 'advanced',
}: Props) {
  const isSimpleMode = uiMode === 'simple';
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const [appStatus, setAppStatus] = useState<ApplicationStatus>(application.status);
  const [acceptedTab, setAcceptedTab] = useState<'career' | 'application'>(
    application.status === 'accepted' ? 'career' : 'application'
  );
  const [jdText, setJdText] = useState(application.jobDescription);
  const [nextFollowUpDate, setNextFollowUpDate] = useState(application.nextFollowUpDate || '');
  const [lastContactDate, setLastContactDate] = useState(application.lastContactDate || '');

  // Timeline Step States
  const [activeStepId, setActiveStepId] = useState<string | null>(
    application.interviewSteps && application.interviewSteps.length > 0
      ? application.interviewSteps[0].id
      : null
  );
  const activeStepIdRef = useRef<string | null>(activeStepId);
  const activeStepIndexRef = useRef<number>(0);
  const stepInputRef = useRef<HTMLInputElement>(null);
  const [newStepTitle, setNewStepTitle] = useState('');

  // Latest application ref to protect undo callbacks against stale closures
  const latestApplicationRef = useRef<JobApplication>(application);
  useEffect(() => {
    latestApplicationRef.current = application;
  }, [application]);

  // AI Prep States
  const [loadingStepId, setLoadingStepId] = useState<string | null>(null);
  const [aiError, setAiError] = useState('');

  // Skills Dossier File State
  const [fileName, setFileName] = useState(application.skillsDossierFileName || '');
  const [dossierText, setDossierText] = useState(application.skillsDossierText || '');

  // Cover Letter States
  const [coverLetterText, setCoverLetterText] = useState(application.coverLetterText || '');
  const [coverLetterMode, setCoverLetterMode] = useState<'edit' | 'preview'>('preview');
  const [isGeneratingLetter, setIsGeneratingLetter] = useState(false);
  const [copiedCoverLetter, setCopiedCoverLetter] = useState(false);

  // Local notes state for typing and save status
  const [notesText, setNotesText] = useState('');
  const [appNotes, setAppNotes] = useState(application.notes || '');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Toggle modes for markdown fields
  const [dossierMode, setDossierMode] = useState<'edit' | 'preview'>('preview');
  const [notesMode, setNotesMode] = useState<'edit' | 'preview'>('edit');

  const isFrench = language === 'fr';
  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();

  // CDI/Freelance Salary & TJM Estimation and Simulation States
  const [compCompanyType, setCompCompanyType] = useState<
    'startup' | 'scaleup' | 'pme' | 'esn' | 'grand_groupe' | ''
  >(application.companyType || '');
  const [compLocation, setCompLocation] = useState(application.location || '');
  const [compContractType, setCompContractType] = useState<'cdi' | 'freelance' | ''>(
    application.contractType || ''
  );
  const [compSalaryExpectation, setCompSalaryExpectation] = useState<number | undefined>(
    application.salaryExpectation
  );
  const [compSalaryOffer, setCompSalaryOffer] = useState<number | undefined>(
    application.salaryOffer
  );
  const [compTjmExpectation, setCompTjmExpectation] = useState<number | undefined>(
    application.tjmExpectation
  );
  const [compTjmOffer, setCompTjmOffer] = useState<number | undefined>(application.tjmOffer);
  const [compSalaryEstimateAiResult, setCompSalaryEstimateAiResult] = useState(
    application.salaryEstimateAiResult || ''
  );
  const [isEstimatingSalary, setIsEstimatingSalary] = useState(false);

  // Associated CV versions list
  const [cvVersions, setCvVersions] = useState<
    { id: string; name: string; updatedAt: string; data: ResumeData }[]
  >([]);

  const loadCvVersions = async () => {
    try {
      const online = await apiService.checkHealth();
      if (online && apiService.isLoggedIn()) {
        const cloudVersions = await apiService.fetchVersions();
        setCvVersions(
          cloudVersions.map((v) => ({
            id: v.id,
            name: v.name,
            updatedAt: v.updatedAt,
            data: v.data,
          }))
        );
        return;
      }
    } catch {
      console.warn('Offline or unauthenticated, falling back to local resumes for association.');
    }

    try {
      const stored = localStorage.getItem('ats_resumes_history');
      if (stored) {
        setCvVersions(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to load resume history in ApplicationDetail', e);
    }
  };

  useEffect(() => {
    // Chargement différé d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      loadCvVersions();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const handleAssociateSelection = (nextValue: string) => {
    const prevResumeDataUsed = application.resumeDataUsed;
    const prevResumeVersionId = application.resumeVersionId || '';

    if (nextValue === 'active') {
      updateApplication({
        resumeDataUsed: activeResumeData,
        resumeVersionId: 'active',
      });
      pushToast({
        variant: 'success',
        message: isFrench
          ? 'CV actif de l’éditeur associé à la candidature'
          : 'Active editor CV associated with application',
        durationMs: UNDO_TOAST_DURATION_MS,
        onUndo: () => {
          onUpdate({
            ...latestApplicationRef.current,
            resumeDataUsed: prevResumeDataUsed,
            resumeVersionId: prevResumeVersionId,
          });
        },
      });
      return;
    }

    if (nextValue === '') {
      updateApplication({
        resumeDataUsed: undefined,
        resumeVersionId: '',
      });
      pushToast({
        variant: 'info',
        message: isFrench ? 'CV dissocié de la candidature' : 'CV dissociated from application',
        durationMs: UNDO_TOAST_DURATION_MS,
        onUndo: () => {
          onUpdate({
            ...latestApplicationRef.current,
            resumeDataUsed: prevResumeDataUsed,
            resumeVersionId: prevResumeVersionId,
          });
        },
      });
      return;
    }

    const version = cvVersions.find((v) => v.id === nextValue);
    if (!version) return;

    updateApplication({
      resumeDataUsed: version.data,
      resumeVersionId: nextValue,
    });
    pushToast({
      variant: 'success',
      message: isFrench
        ? `Version « ${version.name} » associée`
        : `Version "${version.name}" associated`,
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: () => {
        onUpdate({
          ...latestApplicationRef.current,
          resumeDataUsed: prevResumeDataUsed,
          resumeVersionId: prevResumeVersionId,
        });
      },
    });
  };

  // OneNote Export States & Methods
  const [oneNotePrefix, setOneNotePrefix] = useState<
    'Opportunité' | 'Candidature' | 'Entretien' | 'custom'
  >('Opportunité');
  const [oneNoteCustomPrefix, setOneNoteCustomPrefix] = useState('');
  const [copiedTitle, setCopiedTitle] = useState(false);
  const [copiedContent, setCopiedContent] = useState(false);
  const [showOneNotePanel, setShowOneNotePanel] = useState(false);

  // Initialize prefix when application status changes
  useEffect(() => {
    // Mise à jour différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      if (appStatus === 'interviewing') {
        setOneNotePrefix('Entretien');
      } else if (appStatus === 'draft') {
        setOneNotePrefix('Opportunité');
      } else {
        setOneNotePrefix('Candidature');
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [appStatus]);

  const getPrefixString = () => {
    if (oneNotePrefix === 'custom') {
      return oneNoteCustomPrefix.trim() || (isFrench ? 'Candidature' : 'Application');
    }
    return oneNotePrefix;
  };

  const getOneNotePageTitle = () => {
    return `${getPrefixString()} ${application.companyName}`;
  };

  const handleCopyTitle = async () => {
    try {
      await navigator.clipboard.writeText(getOneNotePageTitle());
      setCopiedTitle(true);
      setTimeout(() => setCopiedTitle(false), 2000);
      pushToast({
        variant: 'success',
        message: isFrench ? 'Titre OneNote copié' : 'OneNote title copied',
      });
    } catch (err) {
      console.error('Failed to copy title', err);
      pushToast({
        variant: 'error',
        message: isFrench
          ? 'Impossible de copier le titre dans le presse-papiers.'
          : 'Could not copy title to clipboard.',
      });
    }
  };

  const handleCopyContent = async () => {
    const title = getOneNotePageTitle();

    // 1. Generate text/html blob (Premium Inline Styles for OneNote)
    const stepsHtml =
      currentSteps.length > 0
        ? `
      <div style="margin-bottom: 28px;">
        <h3 style="color: #80397b; font-size: 18px; font-weight: bold; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-bottom: 16px; font-family: 'Segoe UI', sans-serif;">
          🗓️ ${isFrench ? 'Étapes & Entretiens' : 'Recruitment Steps & Timeline'}
        </h3>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; text-align: left; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; font-family: 'Segoe UI', sans-serif;">
          <thead>
            <tr style="background-color: #f3f4f6; border-bottom: 2px solid #e5e7eb;">
              <th style="padding: 12px 16px; font-weight: bold; color: #374151; border: 1px solid #e5e7eb;">${isFrench ? 'Étape' : 'Step'}</th>
              <th style="padding: 12px 16px; font-weight: bold; color: #374151; width: 120px; border: 1px solid #e5e7eb;">${isFrench ? 'Statut' : 'Status'}</th>
              <th style="padding: 12px 16px; font-weight: bold; color: #374151; border: 1px solid #e5e7eb;">Notes</th>
            </tr>
          </thead>
          <tbody>
            ${currentSteps
              .map(
                (step, idx) => `
              <tr style="border-bottom: 1px solid #e5e7eb; background-color: ${idx % 2 === 0 ? '#ffffff' : '#f9fafb'};">
                <td style="padding: 14px 16px; font-weight: 600; color: #1f2937; vertical-align: top; border: 1px solid #e5e7eb;">
                  ${step.title}
                </td>
                <td style="padding: 14px 16px; vertical-align: top; border: 1px solid #e5e7eb;">
                  <span style="display: inline-block; padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: bold; text-align: center; text-transform: uppercase; 
                    background-color: ${step.status === 'completed' ? '#d1fae5' : step.status === 'failed' ? '#fee2e2' : '#fef3c7'}; 
                    color: ${step.status === 'completed' ? '#065f46' : step.status === 'failed' ? '#991b1b' : '#92400e'}; border: 1px solid ${step.status === 'completed' ? '#bbf7d0' : step.status === 'failed' ? '#fecaca' : '#fef3c7'};">
                    ${step.status === 'completed' ? (isFrench ? 'Complété' : 'Completed') : step.status === 'failed' ? (isFrench ? 'Échoué' : 'Failed') : isFrench ? 'À venir' : 'Pending'}
                  </span>
                </td>
                <td style="padding: 14px 16px; color: #4b5563; line-height: 1.5; vertical-align: top; border: 1px solid #e5e7eb;">
                  ${step.notes ? `<div style="margin-bottom: 8px;">${parseMarkdownToHtml(step.notes)}</div>` : `<span style="color: #9ca3af; font-style: italic;">${isFrench ? 'Aucune note' : 'No notes'}</span>`}
                  ${
                    step.aiPrep
                      ? `
                    <div style="margin-top: 12px; background-color: #f5f3ff; border: 1px dashed #c084fc; padding: 12px; border-radius: 6px; font-size: 12px;">
                      <strong style="color: #6b21a8; display: block; margin-bottom: 4px;">✨ ${isFrench ? 'Coaching de Préparation IA' : 'AI Interview Coach'} :</strong>
                      <div>${parseMarkdownToHtml(step.aiPrep)}</div>
                    </div>
                  `
                      : ''
                  }
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
        : '';

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 800px; color: #333333; line-height: 1.6; padding: 10px;">
        <!-- Header Banner -->
        <div style="background-color: #80397b; color: #ffffff; padding: 24px; border-radius: 12px; margin-bottom: 24px; border-left: 8px solid #4c1d95;">
          <h1 style="margin: 0; font-size: 26px; font-weight: bold; color: #ffffff;">${application.companyName}</h1>
          <h2 style="margin: 6px 0 0 0; font-size: 18px; font-weight: 500; color: #e9d5ff;">${application.roleTitle}</h2>
          <div style="margin-top: 14px; font-size: 12px;">
            <strong style="background-color: rgba(255, 255, 255, 0.2); padding: 4px 10px; border-radius: 4px; margin-right: 10px;">Statut : ${appStatus.toUpperCase()}</strong>
            <strong style="background-color: rgba(255, 255, 255, 0.2); padding: 4px 10px; border-radius: 4px;">Date : ${application.appliedDate}</strong>
          </div>
        </div>

        <!-- Notes -->
        ${
          appNotes
            ? `
          <div style="margin-bottom: 28px;">
            <h3 style="color: #80397b; font-size: 18px; font-weight: bold; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-bottom: 12px; font-family: 'Segoe UI', sans-serif;">
              📝 ${isFrench ? 'Notes Générales' : 'General Notes'}
            </h3>
            <div style="background-color: #fcfaff; border-left: 4px solid #80397b; padding: 14px 18px; border-radius: 0 8px 8px 0;">
              ${parseMarkdownToHtml(appNotes)}
            </div>
          </div>
        `
            : ''
        }

        <!-- Steps Timeline -->
        ${stepsHtml}

        <!-- Skills Dossier -->
        ${
          dossierText
            ? `
          <div style="margin-bottom: 28px;">
            <h3 style="color: #80397b; font-size: 18px; font-weight: bold; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-bottom: 12px; font-family: 'Segoe UI', sans-serif;">
              💼 ${isFrench ? 'Dossier de Compétences & Notes Techniques' : 'Skills Dossier & Tech Notes'}
            </h3>
            <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px;">
              ${parseMarkdownToHtml(dossierText)}
            </div>
          </div>
        `
            : ''
        }

        <!-- Cover Letter -->
        ${
          coverLetterText
            ? `
          <div style="margin-bottom: 28px;">
            <h3 style="color: #80397b; font-size: 18px; font-weight: bold; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-bottom: 12px; font-family: 'Segoe UI', sans-serif;">
              ✉️ ${isFrench ? 'Lettre de Motivation' : 'Cover Letter'}
            </h3>
            <div style="background-color: #fcfcfc; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px;">
              ${parseMarkdownToHtml(coverLetterText)}
            </div>
          </div>
        `
            : ''
        }

        <!-- Job Description -->
        ${
          jdText
            ? `
          <div style="margin-bottom: 28px;">
            <h3 style="color: #80397b; font-size: 18px; font-weight: bold; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-bottom: 12px; font-family: 'Segoe UI', sans-serif;">
              📋 ${isFrench ? 'Description du Poste' : 'Job Description'}
            </h3>
            <div style="background-color: #fafafa; border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px;">
              ${parseMarkdownToHtml(jdText)}
            </div>
          </div>
        `
            : ''
        }

        <hr style="border: 0; border-top: 1px solid #e5e7eb; margin-top: 30px; margin-bottom: 10px;" />
        <p style="font-size: 11px; color: #9ca3af; text-align: right; font-style: italic; font-family: 'Segoe UI', sans-serif;">
          ${isFrench ? 'Candidature exportée depuis ATS Resume Builder.' : 'Application exported from ATS Resume Builder.'}
        </p>
      </div>
    `;

    // 2. Generate clean markdown/plain text fallback
    let plainText = `# ${title}\n\n`;
    plainText += `**${isFrench ? 'Statut' : 'Status'}**: ${appStatus.toUpperCase()}\n`;
    plainText += `**Date**: ${application.appliedDate}\n\n`;

    if (appNotes) {
      plainText += `## 📝 ${isFrench ? 'Notes Générales' : 'General Notes'}\n${appNotes}\n\n`;
    }

    if (currentSteps.length > 0) {
      plainText += `## 🗓️ ${isFrench ? 'Étapes & Entretiens' : 'Recruitment Steps & Timeline'}\n`;
      currentSteps.forEach((s) => {
        plainText += `### ${s.title} [${s.status.toUpperCase()}]\n`;
        if (s.notes) plainText += `${s.notes}\n`;
        if (s.aiPrep) plainText += `\n*✨ Prep Coach AI*:\n${s.aiPrep}\n`;
        plainText += `\n`;
      });
    }

    if (dossierText) {
      plainText += `## 💼 ${isFrench ? 'Dossier de Compétences' : 'Skills Dossier'}\n${dossierText}\n\n`;
    }

    if (coverLetterText) {
      plainText += `## ✉️ ${isFrench ? 'Lettre de Motivation' : 'Cover Letter'}\n${coverLetterText}\n\n`;
    }

    if (jdText) {
      plainText += `## 📋 ${isFrench ? 'Description du Poste' : 'Job Description'}\n${jdText}\n\n`;
    }

    try {
      const textBlob = new Blob([plainText], { type: 'text/plain' });
      const htmlBlob = new Blob([htmlContent], { type: 'text/html' });
      const clipboardItem = new ClipboardItem({
        'text/plain': textBlob,
        'text/html': htmlBlob,
      });
      await navigator.clipboard.write([clipboardItem]);
      setCopiedContent(true);
      setTimeout(() => setCopiedContent(false), 2000);
      pushToast({
        variant: 'success',
        message: isFrench
          ? 'Dossier OneNote copié dans le presse-papiers'
          : 'OneNote dossier copied to clipboard',
      });
    } catch (err) {
      console.error('Failed to copy rich text: ', err);
      try {
        await navigator.clipboard.writeText(plainText);
        setCopiedContent(true);
        setTimeout(() => setCopiedContent(false), 2000);
        pushToast({
          variant: 'success',
          message: isFrench
            ? 'Dossier copié (texte brut)'
            : 'Dossier copied (plain text)',
        });
      } catch {
        pushToast({
          variant: 'error',
          message: isFrench
            ? 'Impossible de copier dans le presse-papiers.'
            : 'Could not copy to clipboard.',
        });
      }
    }
  };

  const handleCopyCoverLetter = async () => {
    if (!coverLetterText.trim()) return;
    try {
      await navigator.clipboard.writeText(coverLetterText);
      setCopiedCoverLetter(true);
      setTimeout(() => setCopiedCoverLetter(false), 2000);
      pushToast({
        variant: 'success',
        message: isFrench ? 'Lettre de motivation copiée' : 'Cover letter copied',
      });
    } catch {
      pushToast({
        variant: 'error',
        message: isFrench
          ? 'Impossible de copier la lettre dans le presse-papiers.'
          : 'Could not copy cover letter to clipboard.',
      });
    }
  };

  // Sync state if application changes
  useEffect(() => {
    // Synchronisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setAppNotes(application.notes || '');
      setJdText(application.jobDescription);
      setDossierText(application.skillsDossierText || '');
      setFileName(application.skillsDossierFileName || '');
      setAppStatus(application.status);
      setAcceptedTab(application.status === 'accepted' ? 'career' : 'application');
      setCoverLetterText(application.coverLetterText || '');
      setNextFollowUpDate(application.nextFollowUpDate || '');
      setLastContactDate(application.lastContactDate || '');

      // Sync salary simulation states
      setCompCompanyType(application.companyType || '');
      setCompLocation(application.location || '');
      setCompContractType(application.contractType || '');
      setCompSalaryExpectation(application.salaryExpectation);
      setCompSalaryOffer(application.salaryOffer);
      setCompTjmExpectation(application.tjmExpectation);
      setCompTjmOffer(application.tjmOffer);
      setCompSalaryEstimateAiResult(application.salaryEstimateAiResult || '');

      // Reset activeStepId to the first step when opening a different application
      const steps = application.interviewSteps || [];
      const firstStepId = steps.length > 0 ? steps[0].id : null;
      setActiveStepId(firstStepId);
      activeStepIdRef.current = firstStepId;
      activeStepIndexRef.current = 0;

      const step = steps.find((s) => s.id === firstStepId);
      setNotesText(step ? step.notes || '' : '');

      // Reset Edit/Preview toggles
      setDossierMode('preview');
      setNotesMode('edit');
      setCoverLetterMode('preview');
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [application.id]);

  // Keep activeStepId and activeStepIndex synced and prevent accidental deselection (BUG-02)
  useEffect(() => {
    // Synchronisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      const steps = application.interviewSteps || [];
      if (steps.length === 0) {
        if (activeStepId !== null) {
          setActiveStepId(null);
          activeStepIdRef.current = null;
          activeStepIndexRef.current = 0;
          setNotesText('');
        }
        return;
      }

      const existingStep = steps.find((s) => s.id === activeStepId);
      if (existingStep) {
        const idx = steps.findIndex((s) => s.id === activeStepId);
        if (idx !== -1) activeStepIndexRef.current = idx;
      } else {
        const fallbackIdx = Math.min(Math.max(0, activeStepIndexRef.current), steps.length - 1);
        const recovered = steps[fallbackIdx];
        if (recovered) {
          setActiveStepId(recovered.id);
          activeStepIdRef.current = recovered.id;
          activeStepIndexRef.current = fallbackIdx;
          setNotesText(recovered.notes || '');
        }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [application.interviewSteps, activeStepId]);

  const handleSelectStep = (stepId: string) => {
    if (stepId === activeStepId) return;

    // 1. If user had modified notes on the previously active step, persist them before switching
    const currentStepId = activeStepIdRef.current;
    if (currentStepId) {
      const currentStep = (application.interviewSteps || []).find((s) => s.id === currentStepId);
      if (currentStep && notesText !== (currentStep.notes || '')) {
        const updatedSteps = (application.interviewSteps || []).map((s) =>
          s.id === currentStepId ? { ...s, notes: notesText } : s
        );
        updateApplication({ interviewSteps: updatedSteps });
      }
    }

    // 2. Select target step and initialize notesText in the same event
    const steps = application.interviewSteps || [];
    const targetIdx = steps.findIndex((s) => s.id === stepId);
    if (targetIdx !== -1) {
      activeStepIndexRef.current = targetIdx;
    }

    activeStepIdRef.current = stepId;
    setActiveStepId(stepId);
    const targetStep = steps.find((s) => s.id === stepId);
    setNotesText(targetStep ? targetStep.notes || '' : '');
  };

  const saveAllPendingChanges = async (
    nextNotes = notesText,
    nextDossier = dossierText,
    nextJd = jdText,
    nextStatus = appStatus,
    nextAppNotes = appNotes,
    nextCoverLetter = coverLetterText,
    nextCompanyType = compCompanyType,
    nextLocation = compLocation,
    nextContractType = compContractType,
    nextSalaryExpectation = compSalaryExpectation,
    nextSalaryOffer = compSalaryOffer,
    nextTjmExpectation = compTjmExpectation,
    nextTjmOffer = compTjmOffer,
    nextSalaryEstimateAiResult = compSalaryEstimateAiResult
  ) => {
    setSaveStatus('saving');
    try {
      const targetStepId = activeStepIdRef.current;
      const updatedSteps = (application.interviewSteps || []).map((s) => {
        if (s.id === targetStepId) {
          return { ...s, notes: nextNotes };
        }
        return s;
      });

      const updatedApp: JobApplication = {
        ...application,
        status: nextStatus,
        jobDescription: nextJd,
        skillsDossierText: nextDossier,
        skillsDossierFileName: fileName,
        interviewSteps: updatedSteps,
        notes: nextAppNotes,
        coverLetterText: nextCoverLetter,
        companyType: nextCompanyType,
        location: nextLocation,
        contractType: nextContractType,
        salaryExpectation: nextSalaryExpectation,
        salaryOffer: nextSalaryOffer,
        tjmExpectation: nextTjmExpectation,
        tjmOffer: nextTjmOffer,
        salaryEstimateAiResult: nextSalaryEstimateAiResult,
      };

      onUpdate(updatedApp);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 3000);
      return true;
    } catch (err) {
      console.error('Failed to save application changes', err);
      setSaveStatus('error');
      return false;
    }
  };

  // Debounced Auto-save effect
  useEffect(() => {
    const step = (application.interviewSteps || []).find((s) => s.id === activeStepId);
    const currentNotes = step ? step.notes || '' : '';

    const hasNotesChanged = notesText !== currentNotes;
    const hasDossierChanged = dossierText !== (application.skillsDossierText || '');
    const hasJdChanged = jdText !== application.jobDescription;
    const hasAppNotesChanged = appNotes !== (application.notes || '');
    const hasCoverLetterChanged = coverLetterText !== (application.coverLetterText || '');
    const hasCompanyTypeChanged = compCompanyType !== (application.companyType || '');
    const hasLocationChanged = compLocation !== (application.location || '');
    const hasContractTypeChanged = compContractType !== (application.contractType || '');
    const hasSalaryExpectationChanged = compSalaryExpectation !== application.salaryExpectation;
    const hasSalaryOfferChanged = compSalaryOffer !== application.salaryOffer;
    const hasTjmExpectationChanged = compTjmExpectation !== application.tjmExpectation;
    const hasTjmOfferChanged = compTjmOffer !== application.tjmOffer;
    const hasSalaryEstimateAiResultChanged =
      compSalaryEstimateAiResult !== (application.salaryEstimateAiResult || '');

    if (
      !hasNotesChanged &&
      !hasDossierChanged &&
      !hasJdChanged &&
      !hasAppNotesChanged &&
      !hasCoverLetterChanged &&
      !hasCompanyTypeChanged &&
      !hasLocationChanged &&
      !hasContractTypeChanged &&
      !hasSalaryExpectationChanged &&
      !hasSalaryOfferChanged &&
      !hasTjmExpectationChanged &&
      !hasTjmOfferChanged &&
      !hasSalaryEstimateAiResultChanged
    ) {
      return;
    }

    const timer = setTimeout(() => {
      saveAllPendingChanges(
        notesText,
        dossierText,
        jdText,
        appStatus,
        appNotes,
        coverLetterText,
        compCompanyType,
        compLocation,
        compContractType,
        compSalaryExpectation,
        compSalaryOffer,
        compTjmExpectation,
        compTjmOffer,
        compSalaryEstimateAiResult
      );
    }, 1500);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    notesText,
    dossierText,
    jdText,
    appNotes,
    coverLetterText,
    compCompanyType,
    compLocation,
    compContractType,
    compSalaryExpectation,
    compSalaryOffer,
    compTjmExpectation,
    compTjmOffer,
    compSalaryEstimateAiResult,
  ]);

  const updateApplication = (fields: Partial<JobApplication>) => {
    const updatedSteps = (application.interviewSteps || []).map((s) => {
      if (s.id === activeStepId) {
        return { ...s, notes: notesText };
      }
      return s;
    });

    const updated: JobApplication = {
      ...application,
      status: appStatus,
      jobDescription: jdText,
      skillsDossierText: dossierText,
      skillsDossierFileName: fileName,
      interviewSteps: updatedSteps,
      notes: appNotes,
      coverLetterText: coverLetterText,
      companyType: compCompanyType,
      location: compLocation,
      contractType: compContractType,
      salaryExpectation: compSalaryExpectation,
      salaryOffer: compSalaryOffer,
      tjmExpectation: compTjmExpectation,
      tjmOffer: compTjmOffer,
      salaryEstimateAiResult: compSalaryEstimateAiResult,
      ...fields,
    };
    onUpdate(updated);
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextStatus = e.target.value as ApplicationStatus;
    setAppStatus(nextStatus);
    setAcceptedTab(nextStatus === 'accepted' ? 'career' : 'application');
    saveAllPendingChanges(notesText, dossierText, jdText, nextStatus);
    const meta = getApplicationStatusMeta(nextStatus, language);
    pushToast({
      variant: 'info',
      message: isFrench ? `Statut : ${meta.localizedLabel}` : `Status: ${meta.localizedLabel}`,
    });
  };

  // Add Step to Recruitment Timeline
  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStepTitle.trim()) return;

    const createdTitle = newStepTitle.trim();
    const newStepId = createTimestampValue();
    const newStep: InterviewStep = {
      id: newStepId,
      title: createdTitle,
      status: 'pending',
      notes: '',
      aiPrep: '',
    };

    const currentSteps = application.interviewSteps || [];
    const updatedSteps = [...currentSteps, newStep];
    const newIdx = updatedSteps.length - 1;
    activeStepIndexRef.current = newIdx;
    activeStepIdRef.current = newStepId;
    setActiveStepId(newStepId);
    setNotesText('');
    updateApplication({ interviewSteps: updatedSteps });
    setNewStepTitle('');
    pushToast({
      variant: 'success',
      message: isFrench ? `Étape « ${createdTitle} » ajoutée` : `Step "${createdTitle}" added`,
    });
  };

  const handleDeleteStep = (stepId: string) => {
    const previousSteps = application.interviewSteps || [];
    const deletedStep = previousSteps.find((s) => s.id === stepId);
    if (!deletedStep) return;

    const previousActiveId = activeStepId;
    const previousNotes = notesText;
    const updatedSteps = previousSteps.filter((s) => s.id !== stepId);

    updateApplication({ interviewSteps: updatedSteps });

    if (activeStepId === stepId) {
      const nextActive = updatedSteps.length > 0 ? updatedSteps[0] : null;
      const nextActiveId = nextActive ? nextActive.id : null;
      activeStepIndexRef.current = 0;
      activeStepIdRef.current = nextActiveId;
      setActiveStepId(nextActiveId);
      setNotesText(nextActive ? nextActive.notes || '' : '');
    }

    pushToast({
      variant: 'warning',
      message: isFrench
        ? `Étape « ${deletedStep.title} » supprimée`
        : `Step "${deletedStep.title}" deleted`,
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: () => {
        activeStepIdRef.current = previousActiveId;
        const restoredIdx = previousSteps.findIndex((s) => s.id === previousActiveId);
        activeStepIndexRef.current = restoredIdx >= 0 ? restoredIdx : 0;
        setActiveStepId(previousActiveId);
        setNotesText(previousNotes);
        onUpdate({
          ...latestApplicationRef.current,
          interviewSteps: previousSteps,
        });
      },
    });
  };

  const handleUpdateStepField = <K extends keyof InterviewStep>(
    stepId: string,
    key: K,
    value: InterviewStep[K]
  ) => {
    const currentSteps = application.interviewSteps || [];
    const updatedSteps = currentSteps.map((s) => {
      if (s.id === stepId) {
        return { ...s, [key]: value };
      }
      return s;
    });

    if (key === 'notes' && stepId === activeStepId) {
      setNotesText(value as string);
    }

    updateApplication({ interviewSteps: updatedSteps });
  };

  // Skills Dossier Uploader
  const handleDossierUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setFileName(file.name);
      setDossierText(text);
      updateApplication({
        skillsDossierFileName: file.name,
        skillsDossierText: text,
      });
      pushToast({
        variant: 'success',
        message: isFrench
          ? `Dossier « ${file.name} » importé`
          : `Dossier "${file.name}" uploaded`,
      });
    };
    reader.readAsText(file);
  };

  const handleRemoveDossier = () => {
    const prevText = dossierText;
    const prevFileName = fileName;
    setDossierText('');
    setFileName('');
    updateApplication({ skillsDossierText: '', skillsDossierFileName: '' });

    pushToast({
      variant: 'warning',
      message: isFrench ? 'Dossier de compétences retiré' : 'Skills dossier removed',
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: () => {
        setDossierText(prevText);
        setFileName(prevFileName);
        onUpdate({
          ...latestApplicationRef.current,
          skillsDossierText: prevText,
          skillsDossierFileName: prevFileName,
        });
      },
    });
  };

  const getEffectiveInterviewSteps = (): InterviewStep[] =>
    mergeLiveStepNotes(
      application.interviewSteps,
      activeStepIdRef.current ?? activeStepId,
      notesText
    );

  // Query Gemini or proxy through Backend AI Gateway to generate a custom Cover Letter
  const handleGenerateCoverLetter = async () => {
    if (!canUseFeature('cover_letter')) {
      openUpgradeModal('cover_letter');
      return;
    }
    setAiError('');
    setIsGeneratingLetter(true);

    try {
      const online = await apiService.checkHealth();
      const isCloudConnected = online && apiService.isLoggedIn();
      const apiKey = getActiveApiKey();

      if (!apiKey && !isCloudConnected) {
        throw new Error(
          isFrench
            ? 'Clé API IA manquante. Configurez votre clé ou connectez-vous au Cloud.'
            : 'Missing AI API Key. Configure a key or connect to Cloud.'
        );
      }

      const resumeDataRaw =
        application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
          ? application.resumeDataUsed
          : activeResumeData;
      const effectiveSteps = getEffectiveInterviewSteps();

      let letter = '';

      if (isCloudConnected) {
        const { systemPrompt, userPrompt } = buildCoverLetterPrompt({
          resumeData: resumeDataRaw,
          jobDescription: jdText || '',
          language,
          companyName: application.companyName,
          roleTitle: application.roleTitle,
          companyType: compCompanyType,
          contractType: compContractType,
          location: compLocation,
          skillsDossierText: dossierText,
          applicationNotes: appNotes,
          interviewSteps: effectiveSteps,
        });
        letter = await apiService.proxyLlm(
          systemPrompt,
          userPrompt,
          getSelectedLlmProvider(),
          undefined,
          undefined,
          'COVER_LETTER'
        );
      } else {
        letter = await generateCoverLetterWithGemini(
          apiKey!,
          JSON.stringify(cleanResumeForAiPrompt(resumeDataRaw)),
          jdText || '',
          language,
          application.companyName,
          application.roleTitle,
          dossierText,
          {
            companyType: compCompanyType,
            contractType: compContractType,
            location: compLocation,
            applicationNotes: appNotes,
            interviewSteps: effectiveSteps,
          }
        );
      }

      setCoverLetterText(letter);
      setCoverLetterMode('preview');
      saveAllPendingChanges(notesText, dossierText, jdText, appStatus, appNotes, letter);
      pushToast({
        variant: 'success',
        message: isFrench ? 'Lettre de motivation générée' : 'Cover letter generated',
        action: {
          label: isFrench ? 'Copier' : 'Copy',
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(letter);
              setCopiedCoverLetter(true);
              setTimeout(() => setCopiedCoverLetter(false), 2000);
              pushToast({
                variant: 'success',
                message: isFrench ? 'Lettre de motivation copiée' : 'Cover letter copied',
              });
            } catch {
              pushToast({
                variant: 'error',
                message: isFrench
                  ? 'Impossible de copier la lettre dans le presse-papiers.'
                  : 'Could not copy cover letter to clipboard.',
              });
            }
          },
        },
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('cover_letter', err.message);
      } else {
        const error = err as { message?: string };
        setAiError(error?.message || 'An error occurred.');
      }
    } finally {
      setIsGeneratingLetter(false);
    }
  };

  // Query Gemini or proxy through Backend AI Gateway for Interview Preparation Guide
  const handleGeneratePrep = async (stepId: string, stepTitle: string) => {
    if (!canUseFeature('interview_prep')) {
      openUpgradeModal('interview_prep');
      return;
    }
    setAiError('');
    setLoadingStepId(stepId);

    try {
      const online = await apiService.checkHealth();
      const isCloudConnected = online && apiService.isLoggedIn();
      const apiKey = getActiveApiKey();

      if (!apiKey && !isCloudConnected) {
        throw new Error(
          isFrench
            ? 'Clé API IA manquante. Configurez votre clé ou connectez-vous au Cloud.'
            : 'Missing AI API Key. Configure a key or connect to Cloud.'
        );
      }

      const resumeDataRaw =
        application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
          ? application.resumeDataUsed
          : activeResumeData;
      const effectiveSteps = getEffectiveInterviewSteps();

      let prepGuide = '';

      if (isCloudConnected) {
        const { systemPrompt, userPrompt } = buildInterviewPrepPrompt({
          resumeData: resumeDataRaw,
          jobDescription: jdText || '',
          stepTitle,
          focusStepId: stepId,
          language,
          companyName: application.companyName,
          roleTitle: application.roleTitle,
          companyType: compCompanyType,
          contractType: compContractType,
          location: compLocation,
          status: appStatus,
          skillsDossierText: dossierText,
          applicationNotes: appNotes,
          interviewSteps: effectiveSteps,
        });
        prepGuide = await apiService.proxyLlm(
          systemPrompt,
          userPrompt,
          getSelectedLlmProvider(),
          undefined,
          undefined,
          'INTERVIEW_PREP'
        );
      } else {
        prepGuide = await generateInterviewPrepWithGemini(
          apiKey!,
          JSON.stringify(cleanResumeForAiPrompt(resumeDataRaw)),
          jdText || '',
          stepTitle,
          dossierText,
          appNotes,
          application.companyName,
          application.roleTitle,
          {
            stepId,
            language,
            companyType: compCompanyType,
            contractType: compContractType,
            location: compLocation,
            status: appStatus,
            interviewSteps: effectiveSteps,
          }
        );
      }

      handleUpdateStepField(stepId, 'aiPrep', prepGuide);
      pushToast({
        variant: 'success',
        message: isFrench
          ? `Préparation générée pour « ${stepTitle} »`
          : `Prep guide generated for "${stepTitle}"`,
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('interview_prep', err.message);
      } else {
        const error = err as { message?: string };
        setAiError(error?.message || 'An error occurred.');
      }
    } finally {
      setLoadingStepId(null);
    }
  };

  const handleGenerateSalaryEstimate = async () => {
    if (!canUseFeature('salary_estimate')) {
      openUpgradeModal('salary_estimate');
      return;
    }
    setAiError('');
    setIsEstimatingSalary(true);

    try {
      const online = await apiService.checkHealth();
      const isCloudConnected = online && apiService.isLoggedIn();
      const apiKey = getActiveApiKey();

      if (!apiKey && !isCloudConnected) {
        throw new Error(
          isFrench
            ? 'Clé API IA manquante. Configurez votre clé ou connectez-vous au Cloud.'
            : 'Missing AI API Key. Configure a key or connect to Cloud.'
        );
      }

      const resumeDataRaw =
        application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
          ? application.resumeDataUsed
          : activeResumeData;
      const effectiveSteps = getEffectiveInterviewSteps();

      const { systemPrompt, userPrompt } = buildSalaryEstimatePrompt({
        resumeData: resumeDataRaw,
        language,
        companyName: application.companyName,
        roleTitle: application.roleTitle,
        companyType: compCompanyType,
        location: compLocation,
        contractType: compContractType,
        salaryExpectation: compSalaryExpectation,
        salaryOffer: compSalaryOffer,
        tjmExpectation: compTjmExpectation,
        tjmOffer: compTjmOffer,
        jobDescription: jdText || '',
        skillsDossierText: dossierText,
        applicationNotes: appNotes,
        interviewSteps: effectiveSteps,
      });

      let resultText = '';
      if (isCloudConnected) {
        resultText = await apiService.proxyLlm(
          systemPrompt,
          userPrompt,
          getSelectedLlmProvider(),
          undefined,
          undefined,
          'SALARY_ESTIMATE'
        );
      } else {
        resultText = await generateAtsAdviceWithGemini(apiKey!, systemPrompt, userPrompt);
      }

      setCompSalaryEstimateAiResult(resultText);
      saveAllPendingChanges(
        notesText,
        dossierText,
        jdText,
        appStatus,
        appNotes,
        coverLetterText,
        compCompanyType,
        compLocation,
        compContractType,
        compSalaryExpectation,
        compSalaryOffer,
        compTjmExpectation,
        compTjmOffer,
        resultText
      );
      pushToast({
        variant: 'success',
        message: isFrench ? 'Estimation salariale générée' : 'Salary estimate generated',
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('salary_estimate', err.message);
      } else {
        const error = err as { message?: string };
        setAiError(error?.message || 'An error occurred.');
      }
    } finally {
      setIsEstimatingSalary(false);
    }
  };

  const currentSteps = application.interviewSteps || [];
  const activeStep = currentSteps.find((s) => s.id === activeStepId);
  const statusMeta = getApplicationStatusMeta(appStatus, language);
  const isAccepted = appStatus === 'accepted';
  const followUpStatus = getFollowUpStatus(
    { status: appStatus, nextFollowUpDate },
    new Date(),
    language
  );

  // Visual compensation delta helper
  const compDelta =
    compContractType === 'cdi' &&
    typeof compSalaryExpectation === 'number' &&
    typeof compSalaryOffer === 'number'
      ? compSalaryOffer - compSalaryExpectation
      : compContractType === 'freelance' &&
        typeof compTjmExpectation === 'number' &&
        typeof compTjmOffer === 'number'
      ? compTjmOffer - compTjmExpectation
      : null;

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      {/* Top Action Bar */}
      <div
        className={`${CARD_CLASS} p-3 sm:px-4 flex flex-wrap justify-between items-center gap-3 text-xs`}
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-ink-secondary dark:text-gray-200 hover:text-accent dark:hover:text-indigo-300 font-semibold transition-colors duration-[var(--duration-fast)] cursor-pointer"
        >
          <AppIcon icon={ArrowLeft} size={16} />
          <span>{isFrench ? 'Retour aux candidatures' : 'Back to applications'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {saveStatus !== 'idle' && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full font-medium border transition-all ${
                saveStatus === 'saving'
                  ? 'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60 animate-pulse'
                  : saveStatus === 'saved'
                  ? 'bg-status-success-subtle text-status-success border-emerald-200 dark:border-emerald-900/60'
                  : 'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60'
              }`}
            >
              {saveStatus === 'saving' && (isFrench ? 'Enregistrement...' : 'Saving...')}
              {saveStatus === 'saved' && (isFrench ? 'Enregistré' : 'Saved')}
              {saveStatus === 'error' && (isFrench ? 'Erreur' : 'Error')}
            </span>
          )}

          <button
            type="button"
            onClick={async () => {
              const saved = await saveAllPendingChanges();
              if (saved) {
                pushToast({
                  variant: 'success',
                  message: isFrench ? 'Candidature enregistrée' : 'Application saved',
                });
              }
            }}
            disabled={saveStatus === 'saving'}
            className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-foreground px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold shadow-2xs transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-50"
          >
            <AppIcon icon={Save} size={13} />
            <span>{isFrench ? 'Enregistrer' : 'Save'}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <label htmlFor="detail-app-status" className="text-ink-muted dark:text-gray-400 font-medium">
              {isFrench ? 'Statut :' : 'Status:'}
            </label>
            <select
              id="detail-app-status"
              value={appStatus}
              onChange={handleStatusChange}
              className={COMPACT_SELECT_CLASS}
            >
              <option value="draft">{isFrench ? 'Brouillon' : 'Draft'}</option>
              <option value="applied">{isFrench ? 'Candidaté' : 'Applied'}</option>
              <option value="interviewing">{isFrench ? 'Entretien' : 'Interviewing'}</option>
              <option value="offer">{isFrench ? 'Offre reçue' : 'Offer received'}</option>
              <option value="accepted">{isFrench ? 'Acceptée' : 'Accepted'}</option>
              <option value="rejected">{isFrench ? 'Refusé' : 'Rejected'}</option>
            </select>
          </div>

          {!isSimpleMode && (
            <button
              type="button"
              onClick={() => {
                if (!canUseFeature('onenote_export')) {
                  openUpgradeModal('onenote_export');
                  return;
                }
                setShowOneNotePanel((prev) => !prev);
              }}
              aria-expanded={showOneNotePanel}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[var(--radius-control)] border transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                showOneNotePanel
                  ? 'bg-accent-subtle dark:bg-indigo-950/60 border-accent-border dark:border-indigo-700 text-accent dark:text-indigo-300'
                  : 'bg-surface-card dark:bg-gray-850 border-border-default dark:border-gray-700 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white'
              }`}
            >
              <AppIcon icon={Share2} size={13} />
              <span>{isFrench ? 'Export OneNote' : 'OneNote Export'}</span>
              {!canUseFeature('onenote_export') && <ProBadge />}
            </button>
          )}
        </div>
      </div>

      {/* Global AI / Action Error Banner */}
      {aiError && (() => {
        const resolved = formatPedagogicalError(aiError, language, 'ai');
        return (
          <ErrorState
            compact
            lang={language}
            preset={resolved.preset}
            title={resolved.title}
            description={resolved.description}
            action={
              resolved.preset === 'missingApiKey' && onOpenSettings
                ? {
                    label: isFrench ? 'Ouvrir les paramètres' : 'Open Settings',
                    icon: Settings,
                    onClick: onOpenSettings,
                  }
                : undefined
            }
            onDismiss={() => setAiError('')}
          />
        );
      })()}

      {/* OneNote Export Panel */}
      {!isSimpleMode && showOneNotePanel && (
        <section
          aria-label={isFrench ? 'Export Formaté pour OneNote' : 'Formatted Export for OneNote'}
          data-testid="onenote-export-panel"
          className={`${CARD_CLASS} p-4 sm:p-5 border-accent-border dark:border-indigo-900/60 space-y-4`}
        >
          <div className="flex justify-between items-start gap-3">
            <div>
              <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
                <AppIcon icon={Share2} size={15} className="text-accent" />
                <span>
                  {isFrench ? 'Export formaté pour OneNote' : 'Formatted export for OneNote'}
                </span>
              </h3>
              <p className="text-caption text-ink-muted dark:text-gray-400 mt-1 leading-relaxed">
                {isFrench
                  ? 'Copiez le titre puis le dossier complet au format enrichi (HTML) pour le coller directement dans OneNote.'
                  : 'Copy the page title and the complete dossier in rich HTML format to paste directly into OneNote.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowOneNotePanel(false)}
              aria-label={isFrench ? 'Fermer le panneau OneNote' : 'Close OneNote panel'}
              className="p-1 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <AppIcon icon={X} size={15} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Title Selector & Copy */}
            <div className={`${SUB_PANEL_CLASS} p-3.5 flex flex-col justify-between space-y-3`}>
              <div className="space-y-2">
                <span className={MODAL_LABEL_CLASS}>
                  {isFrench ? '1. Préfixe de la page OneNote' : '1. OneNote page prefix'}
                </span>
                <div className="flex gap-1.5 flex-wrap">
                  {(['Opportunité', 'Candidature', 'Entretien'] as const).map((pref) => (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => setOneNotePrefix(pref)}
                      className={`px-2.5 py-1 rounded-[var(--radius-control)] text-xs font-medium border transition-colors cursor-pointer ${
                        oneNotePrefix === pref
                          ? 'bg-accent-subtle dark:bg-indigo-950/60 border-accent-border dark:border-indigo-700 text-accent dark:text-indigo-300 font-semibold'
                          : 'bg-surface-card dark:bg-gray-900 border-border-default dark:border-gray-700 text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
                      }`}
                    >
                      {pref}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOneNotePrefix('custom')}
                    className={`px-2.5 py-1 rounded-[var(--radius-control)] text-xs font-medium border transition-colors cursor-pointer ${
                      oneNotePrefix === 'custom'
                        ? 'bg-accent-subtle dark:bg-indigo-950/60 border-accent-border dark:border-indigo-700 text-accent dark:text-indigo-300 font-semibold'
                        : 'bg-surface-card dark:bg-gray-900 border-border-default dark:border-gray-700 text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
                    }`}
                  >
                    {isFrench ? 'Autre...' : 'Custom...'}
                  </button>
                </div>

                {oneNotePrefix === 'custom' && (
                  <input
                    type="text"
                    value={oneNoteCustomPrefix}
                    onChange={(e) => setOneNoteCustomPrefix(e.target.value)}
                    placeholder={isFrench ? 'Ex : Offre de...' : 'e.g. Offer from...'}
                    className={MODAL_INPUT_CLASS}
                  />
                )}
              </div>

              <div className="space-y-2 pt-2.5 border-t border-border-subtle dark:border-gray-800">
                <div className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
                  {isFrench ? 'Titre généré :' : 'Generated title:'}
                </div>
                <div className="text-xs font-semibold text-ink-primary dark:text-gray-100 bg-surface-card dark:bg-gray-900 px-3 py-2 rounded-[var(--radius-control)] border border-dashed border-border-default dark:border-gray-700 truncate">
                  {getOneNotePageTitle()}
                </div>
                <button
                  type="button"
                  onClick={handleCopyTitle}
                  className="w-full inline-flex items-center justify-center gap-1.5 bg-surface-card dark:bg-gray-900 hover:bg-surface-subtle dark:hover:bg-gray-800 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 py-2 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <AppIcon
                    icon={copiedTitle ? Check : Copy}
                    size={14}
                    className={copiedTitle ? 'text-status-success' : 'text-ink-muted dark:text-gray-400'}
                  />
                  <span>
                    {copiedTitle
                      ? isFrench
                        ? 'Titre copié'
                        : 'Title copied'
                      : isFrench
                      ? 'Copier le titre'
                      : 'Copy title'}
                  </span>
                </button>
              </div>
            </div>

            {/* Content Copy Block */}
            <div className={`${SUB_PANEL_CLASS} p-3.5 flex flex-col justify-between space-y-4`}>
              <div className="space-y-2">
                <span className={MODAL_LABEL_CLASS}>
                  {isFrench ? '2. Contenu du dossier de candidature' : '2. Application dossier content'}
                </span>
                <p className="text-caption text-ink-secondary dark:text-gray-300 leading-relaxed">
                  {isFrench
                    ? 'Inclut la description de poste, vos notes générales, la lettre de motivation, l’historique des entretiens et les fiches de préparation IA.'
                    : 'Includes job description, general notes, cover letter, full interview step logs, and AI preparation guides.'}
                </p>
                <div className="inline-flex items-center gap-1.5 text-[11px] text-status-success bg-status-success-subtle px-2.5 py-1 rounded-full font-medium">
                  <AppIcon icon={CheckCircle2} size={12} />
                  <span>
                    {isFrench
                      ? 'Format enrichi HTML compatible OneNote'
                      : 'OneNote-compatible rich HTML formatting'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyContent}
                className="w-full inline-flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-accent-foreground py-2.5 rounded-[var(--radius-control)] text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                <AppIcon icon={copiedContent ? Check : Copy} size={15} />
                <span>
                  {copiedContent
                    ? isFrench
                      ? 'Dossier copié — Prêt à coller'
                      : 'Dossier copied — Ready to paste'
                    : isFrench
                    ? 'Copier le dossier complet'
                    : 'Copy complete dossier'}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Application Summary Header */}
      <div className={`${CARD_CLASS} border-l-[3px] ${statusMeta.stripeClass} p-4 sm:px-5`}>
        <div className="flex flex-wrap justify-between items-start gap-3">
          <div className="min-w-0">
            <h2 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
              {application.companyName}
            </h2>
            <p className="text-body text-ink-secondary dark:text-gray-400 mt-0.5">
              {application.roleTitle}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center gap-1 text-caption text-ink-muted dark:text-gray-400">
              <AppIcon icon={Calendar} size={13} />
              <span>{application.appliedDate}</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium border rounded-full ${statusMeta.badgeClass}`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
              />
              <span>{statusMeta.localizedLabel}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Two-Column Workspace */}
      {/* Accepted application: career tracking is the primary view */}
      {isAccepted && (
        <div
          role="tablist"
          aria-label={isFrench ? 'Vue de la candidature' : 'Application view'}
          className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-900 shadow-[var(--shadow-card)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={acceptedTab === 'career'}
            onClick={() => setAcceptedTab('career')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
              acceptedTab === 'career'
                ? 'bg-emerald-600 text-white'
                : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
            }`}
          >
            <AppIcon icon={TrendingUp} size={13} />
            <span>{isFrench ? 'Suivi de carrière' : 'Career tracking'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={acceptedTab === 'application'}
            onClick={() => setAcceptedTab('application')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
              acceptedTab === 'application'
                ? 'bg-accent text-accent-foreground'
                : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
            }`}
          >
            <AppIcon icon={Briefcase} size={13} />
            <span>{isFrench ? 'Candidature' : 'Application'}</span>
          </button>
        </div>
      )}

      {isAccepted && acceptedTab === 'career' && (
        <div data-testid="detail-career-view">
          <CareerTrackingCard
            application={application}
            resumeData={
              application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
                ? application.resumeDataUsed
                : activeResumeData
            }
            isFrench={isFrench}
            onUpdateCareerTracking={(careerTracking) =>
              onUpdate({
                ...application,
                status: appStatus,
                careerTracking,
              })
            }
          />
        </div>
      )}

      {(!isAccepted || acceptedTab === 'application') && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Sidebar: Associated CV, Recruitment Timeline & Skills Dossier */}
        <div className="lg:col-span-4 space-y-4">
          {/* Associated CV Manager (Advanced Mode) */}
          {!isSimpleMode && (
          <section className={`${CARD_CLASS} p-4 text-xs space-y-3`}>
            <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
              <AppIcon icon={FileText} size={15} className="text-accent" />
              <span>{isFrench ? 'CV associé à la candidature' : 'Associated CV'}</span>
            </h3>

            {application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0 ? (
              <div className="p-3 bg-accent-subtle/60 dark:bg-indigo-950/25 border border-accent-border dark:border-indigo-900/50 rounded-[var(--radius-control)] space-y-1">
                <div className="font-semibold text-accent dark:text-indigo-300 flex items-center gap-1.5">
                  <AppIcon icon={FileCheck2} size={14} />
                  <span>{isFrench ? 'CV spécifique sauvegardé' : 'Saved Resume Snapshot'}</span>
                </div>
                <div className="text-[11px] text-ink-secondary dark:text-gray-300">
                  {application.resumeDataUsed.personalInfo?.fullName || '-'} —{' '}
                  {application.resumeDataUsed.personalInfo?.jobTitle || '-'}
                </div>
              </div>
            ) : (
              <div className="p-3 bg-status-warning-subtle/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-[var(--radius-control)] space-y-1">
                <div className="font-semibold text-status-warning flex items-center gap-1.5">
                  <AppIcon icon={AlertTriangle} size={14} />
                  <span>{isFrench ? 'Aucun CV spécifique' : 'No specific CV'}</span>
                </div>
                <div className="text-[11px] text-ink-secondary dark:text-gray-300 leading-relaxed">
                  {isFrench
                    ? 'Utilise par défaut le CV actif de l’éditeur. Associez une version ci-dessous pour figer le CV utilisé.'
                    : 'Uses the active builder CV by default. Associate a specific version below to lock it.'}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="detail-associated-cv" className={MODAL_LABEL_CLASS}>
                {isFrench ? 'Associer un CV' : 'Associate a CV'}
              </label>
              <select
                id="detail-associated-cv"
                value={application.resumeVersionId || ''}
                onChange={(e) => handleAssociateSelection(e.target.value)}
                className={`w-full ${COMPACT_SELECT_CLASS}`}
              >
                <option value="">
                  {isFrench ? '-- Aucun CV figé (défaut) --' : '-- No locked CV (default) --'}
                </option>
                <option value="active">
                  {isFrench ? 'CV actuel de l’éditeur' : 'Current Builder CV'}
                </option>
                {cvVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({formatVersionUpdatedAt(v.updatedAt)})
                  </option>
                ))}
              </select>
            </div>
          </section>
          )}

          {/* Follow-up Tracking */}
          <section className={`${CARD_CLASS} p-4 text-xs space-y-3`} data-testid="detail-follow-up">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
                <AppIcon icon={Calendar} size={15} className="text-accent" />
                <span>{isFrench ? 'Suivi & relance' : 'Follow-up'}</span>
              </h3>
              {followUpStatus.state !== 'none' && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    followUpStatus.state === 'overdue'
                      ? 'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60'
                      : followUpStatus.state === 'due_soon'
                      ? 'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60'
                      : 'bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 border-border-subtle dark:border-gray-700'
                  }`}
                >
                  {followUpStatus.label}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="detail-next-follow-up" className={MODAL_LABEL_CLASS}>
                  {isFrench ? 'Prochaine relance' : 'Next follow-up'}
                </label>
                <input
                  id="detail-next-follow-up"
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => {
                    const value = e.target.value;
                    setNextFollowUpDate(value);
                    updateApplication({ nextFollowUpDate: value });
                  }}
                  className={MODAL_INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="detail-last-contact" className={MODAL_LABEL_CLASS}>
                  {isFrench ? 'Dernier contact' : 'Last contact'}
                </label>
                <input
                  id="detail-last-contact"
                  type="date"
                  value={lastContactDate}
                  onChange={(e) => {
                    const value = e.target.value;
                    setLastContactDate(value);
                    updateApplication({ lastContactDate: value });
                  }}
                  className={MODAL_INPUT_CLASS}
                />
              </div>
            </div>
            <p className="text-caption text-ink-muted dark:text-gray-400">
              {isFrench
                ? 'Ces dates alimentent les relances du tracker et le contexte de l’assistant IA.'
                : 'These dates drive tracker follow-up reminders and the AI assistant context.'}
            </p>
          </section>

          {/* Recruitment Timeline */}
          <section className={`${CARD_CLASS} p-4 text-xs space-y-3`}>
            <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
              <AppIcon icon={ListChecks} size={15} className="text-accent" />
              <span>{isFrench ? 'Étapes de recrutement' : 'Recruitment timeline'}</span>
            </h3>

            <form onSubmit={handleAddStep} className="flex gap-2">
              <input
                ref={stepInputRef}
                type="text"
                value={newStepTitle}
                onChange={(e) => setNewStepTitle(e.target.value)}
                placeholder={isFrench ? 'Ex : Entretien RH, Tech...' : 'e.g. HR Interview, Tech...'}
                aria-label={isFrench ? 'Nouvelle étape de recrutement' : 'New recruitment step'}
                className={MODAL_INPUT_CLASS}
                required
              />
              <button
                type="submit"
                aria-label={isFrench ? 'Ajouter une étape' : 'Add step'}
                className="shrink-0 bg-accent hover:bg-accent-hover text-accent-foreground px-3 rounded-[var(--radius-control)] transition-colors cursor-pointer inline-flex items-center justify-center"
              >
                <AppIcon icon={Plus} size={15} />
              </button>
            </form>

            {currentSteps.length === 0 ? (
              <EmptyState
                compact
                icon={Calendar}
                lang={language}
                title={isFrench ? 'Aucune étape définie' : 'No steps yet'}
                description={
                  isFrench
                    ? 'Ajoutez votre première étape (RH, Technique, Fit) ci-dessus.'
                    : 'Add your first interview step (HR, Technical, Fit) above.'
                }
                action={{
                  label: isFrench ? 'Ajouter une étape' : 'Add a step',
                  icon: Plus,
                  onClick: () => stepInputRef.current?.focus(),
                }}
              />
            ) : (
              <div
                data-testid="detail-interview-timeline"
                className="relative space-y-2 pl-3 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-border-subtle dark:before:bg-gray-800"
              >
                {currentSteps.map((step) => {
                  const isActive = step.id === activeStepId;
                  const StepIcon =
                    step.status === 'completed'
                      ? CheckCircle2
                      : step.status === 'failed'
                      ? XCircle
                      : Clock;
                  const stepIconColor =
                    step.status === 'completed'
                      ? 'text-status-success'
                      : step.status === 'failed'
                      ? 'text-status-danger'
                      : 'text-status-warning';

                  return (
                    <div
                      key={step.id}
                      onClick={() => handleSelectStep(step.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectStep(step.id);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-pressed={isActive}
                      className={`relative p-2.5 rounded-[var(--radius-control)] border cursor-pointer transition-colors duration-[var(--duration-fast)] flex items-center justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isActive
                          ? 'bg-accent-subtle/70 dark:bg-indigo-950/35 border-accent-border dark:border-indigo-800 text-ink-primary dark:text-gray-100'
                          : 'bg-surface-card dark:bg-gray-900 border-border-subtle dark:border-gray-800 hover:bg-surface-subtle dark:hover:bg-gray-800/60 text-ink-secondary dark:text-gray-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AppIcon icon={StepIcon} size={14} className={`${stepIconColor} shrink-0`} />
                        <span className="font-medium truncate">{step.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteStep(step.id);
                        }}
                        aria-label={
                          isFrench ? `Supprimer l’étape ${step.title}` : `Delete step ${step.title}`
                        }
                        className="p-1 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-status-danger hover:bg-status-danger-subtle dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0"
                      >
                        <AppIcon icon={Trash2} size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Detailed Skills Dossier Uploader (Advanced Mode) */}
          {!isSimpleMode && (
          <section className={`${CARD_CLASS} p-4 text-xs space-y-2.5`}>
            <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
              <AppIcon icon={FileUp} size={15} className="text-accent" />
              <span>{isFrench ? 'Dossier de compétences' : 'Skills Dossier'}</span>
            </h3>
            <p className="text-caption text-ink-muted dark:text-gray-400 leading-relaxed">
              {isFrench
                ? 'Importez vos notes ou un dossier détaillé pour enrichir les réponses et préparations IA.'
                : 'Upload notes or a master skills document to give the AI deeper context.'}
            </p>

            <label className="flex items-center justify-center gap-2 border border-dashed border-border-default dark:border-gray-700 bg-surface-subtle/50 dark:bg-gray-850/60 hover:bg-surface-subtle dark:hover:bg-gray-800 p-3 rounded-[var(--radius-control)] cursor-pointer transition-colors text-xs font-medium text-accent dark:text-indigo-300">
              <AppIcon icon={FileText} size={14} />
              <span className="truncate">
                {fileName || (isFrench ? 'Importer un fichier (.txt, .md)' : 'Upload file (.txt, .md)')}
              </span>
              <input type="file" accept=".txt,.md,.json" onChange={handleDossierUpload} className="hidden" />
            </label>

            {(application.resumeDataUsed || activeResumeData) && (
              <button
                type="button"
                onClick={() => {
                  const sourceResume = application.resumeDataUsed || activeResumeData;
                  if (!sourceResume) return;
                  const generated = resumeToDossierMarkdown(sourceResume);
                  setDossierText(generated);
                  setFileName('dossier-depuis-cv.md');
                  updateApplication({
                    skillsDossierText: generated,
                    skillsDossierFileName: 'dossier-depuis-cv.md',
                  });
                  pushToast({
                    variant: 'success',
                    message: isFrench
                      ? 'Dossier de compétences généré depuis le CV.'
                      : 'Skills dossier generated from CV.',
                  });
                }}
                className="btn-press w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card hover:bg-surface-subtle dark:bg-gray-900 dark:hover:bg-gray-850 text-ink-primary dark:text-gray-100 text-xs font-semibold cursor-pointer"
              >
                <AppIcon icon={Sparkles} size={13} className="text-accent" />
                <span>{isFrench ? 'Générer depuis le CV' : 'Generate from CV'}</span>
              </button>
            )}

            {dossierText && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 p-0.5 border border-border-subtle dark:border-gray-700">
                    <button
                      type="button"
                      onClick={() => setDossierMode('edit')}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        dossierMode === 'edit'
                          ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                          : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                      }`}
                    >
                      <AppIcon icon={Pencil} size={11} />
                      <span>{isFrench ? 'Éditer' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDossierMode('preview')}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        dossierMode === 'preview'
                          ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                          : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                      }`}
                    >
                      <AppIcon icon={Eye} size={11} />
                      <span>{isFrench ? 'Aperçu' : 'Preview'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleRemoveDossier}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-status-danger hover:bg-status-danger-subtle dark:hover:bg-rose-950/30 px-2 py-1 rounded-[var(--radius-control)] transition-colors cursor-pointer"
                  >
                    <AppIcon icon={Trash2} size={11} />
                    <span>{isFrench ? 'Retirer' : 'Remove'}</span>
                  </button>
                </div>

                {dossierMode === 'edit' ? (
                  <textarea
                    value={dossierText}
                    onChange={(e) => setDossierText(e.target.value)}
                    onBlur={() => saveAllPendingChanges(notesText, dossierText, jdText, appStatus)}
                    className={`${MODAL_TEXTAREA_CLASS} h-36 text-xs resize-y`}
                  />
                ) : (
                  <div className="w-full h-36 p-3 overflow-y-auto border border-border-subtle dark:border-gray-800 bg-surface-subtle/40 dark:bg-gray-950 text-ink-secondary dark:text-gray-300 rounded-[var(--radius-control)] text-xs leading-relaxed">
                    <MarkdownRenderer content={dossierText} />
                  </div>
                )}
              </div>
            )}
          </section>
          )}
        </div>

        {/* Right Main Column: Step Notes & AI Coach, Cover Letter, Salary Simulator, JD & Notes */}
        <div className="lg:col-span-8 space-y-4">
          {/* 1. Active Step Details & AI Interview Coach */}
          {activeStep ? (
            <section className={`${CARD_CLASS} p-4 sm:p-5 text-xs space-y-4`}>
              <div className="flex flex-wrap justify-between items-center gap-2.5 border-b border-border-subtle dark:border-gray-800 pb-3">
                <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
                  <AppIcon icon={Calendar} size={15} className="text-accent" />
                  <span>
                    {isFrench ? `Étape : ${activeStep.title}` : `Step: ${activeStep.title}`}
                  </span>
                </h3>

                <div className="flex items-center gap-2">
                  <label htmlFor="detail-step-status" className="text-ink-muted dark:text-gray-400 font-medium">
                    {isFrench ? 'Statut :' : 'Status:'}
                  </label>
                  <select
                    id="detail-step-status"
                    value={activeStep.status}
                    onChange={(e) =>
                      handleUpdateStepField(
                        activeStep.id,
                        'status',
                        e.target.value as InterviewStep['status']
                      )
                    }
                    className={COMPACT_SELECT_CLASS}
                  >
                    <option value="pending">{isFrench ? 'À venir' : 'Pending'}</option>
                    <option value="completed">{isFrench ? 'Complété' : 'Completed'}</option>
                    <option value="failed">{isFrench ? 'Échoué' : 'Failed'}</option>
                  </select>
                </div>
              </div>

              {/* Interview Notes Markdown Area */}
              <div className="space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <label className="font-semibold text-ink-primary dark:text-gray-200 flex items-center gap-1.5">
                    <AppIcon icon={StickyNote} size={14} className="text-ink-muted dark:text-gray-400" />
                    <span>{isFrench ? 'Notes de l’entretien' : 'Interview notes'}</span>
                  </label>

                  <div className="inline-flex rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 p-0.5 border border-border-subtle dark:border-gray-700">
                    <button
                      type="button"
                      onClick={() => setNotesMode('edit')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        notesMode === 'edit'
                          ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                          : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                      }`}
                    >
                      <AppIcon icon={Pencil} size={11} />
                      <span>{isFrench ? 'Saisie' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotesMode('preview')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        notesMode === 'preview'
                          ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                          : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                      }`}
                    >
                      <AppIcon icon={Eye} size={11} />
                      <span>{isFrench ? 'Aperçu' : 'Preview'}</span>
                    </button>
                  </div>
                </div>

                {notesMode === 'edit' ? (
                  <textarea
                    value={notesText}
                    onChange={(e) => setNotesText(e.target.value)}
                    onBlur={() => saveAllPendingChanges(notesText, dossierText, jdText, appStatus)}
                    className={`${MODAL_TEXTAREA_CLASS} h-32 text-xs resize-y`}
                    placeholder={
                      isFrench
                        ? '- Vos questions prévues...\n- Réponses du recruteur...\n- Salaire évoqué : 65k...\n- Feedback : positif'
                        : '- Questions to prepare...\n- Interviewer answers...\n- Budget discussed: 65k...\n- Feedback: positive'
                    }
                  />
                ) : (
                  <div className="w-full min-h-32 p-3 overflow-y-auto border border-border-subtle dark:border-gray-800 bg-surface-subtle/40 dark:bg-gray-950 text-ink-secondary dark:text-gray-300 rounded-[var(--radius-control)] text-xs leading-relaxed">
                    {notesText ? (
                      <MarkdownRenderer content={notesText} />
                    ) : (
                      <EmptyState
                        compact
                        icon={StickyNote}
                        lang={language}
                        title={isFrench ? 'Aucune note rédigée' : 'No notes yet'}
                        description={
                          isFrench
                            ? 'Notez vos questions, le budget évoqué et les retours du recruteur.'
                            : 'Write down your questions, budget discussed, and interviewer feedback.'
                        }
                        action={{
                          label: isFrench ? 'Rédiger des notes' : 'Write notes',
                          icon: Pencil,
                          onClick: () => setNotesMode('edit'),
                        }}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* AI Preparation block */}
              <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <h4 className="font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-1.5">
                    <AppIcon icon={Sparkles} size={14} className="text-accent" />
                    <span>{isFrench ? 'Assistant IA de préparation' : 'AI interview coach'}</span>
                  </h4>

                  <button
                    type="button"
                    onClick={() => handleGeneratePrep(activeStep.id, activeStep.title)}
                    disabled={loadingStepId !== null}
                    className="inline-flex items-center gap-1.5 bg-accent-subtle hover:bg-accent-subtle/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-accent dark:text-indigo-300 border border-accent-border dark:border-indigo-800/80 px-3 py-1.5 rounded-[var(--radius-control)] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <AppIcon
                      icon={loadingStepId === activeStep.id ? Loader2 : Sparkles}
                      size={13}
                      className={loadingStepId === activeStep.id ? 'animate-spin' : undefined}
                    />
                    <span>
                      {loadingStepId === activeStep.id
                        ? isFrench
                          ? 'Analyse en cours...'
                          : 'Analyzing...'
                        : isFrench
                        ? 'Générer l’entraînement IA'
                        : 'Generate AI prep'}
                    </span>
                    {!canUseFeature('interview_prep') && <ProBadge />}
                  </button>
                </div>

                {activeStep.aiPrep ? (
                  <div className={`${SUB_PANEL_CLASS} p-4 max-h-96 overflow-y-auto`}>
                    <MarkdownRenderer content={activeStep.aiPrep} />
                  </div>
                ) : (
                  <EmptyState
                    compact
                    icon={Sparkles}
                    lang={language}
                    title={isFrench ? 'Aucune fiche de préparation' : 'No prep guide yet'}
                    description={
                      isFrench
                        ? 'Générez des questions ciblées, des réponses STAR et des sujets techniques adaptés à cette étape.'
                        : 'Generate tailored interview questions, STAR answers, and technical topics for this step.'
                    }
                  />
                )}
              </div>
            </section>
          ) : (
            <EmptyState
              compact
              icon={ListChecks}
              lang={language}
              title={isFrench ? 'Aucune étape sélectionnée' : 'No interview step selected'}
              description={
                isFrench
                  ? 'Sélectionnez ou ajoutez une étape de recrutement dans la timeline pour prendre des notes et lancer le coach IA.'
                  : 'Select or add an interview step in the timeline to take notes and use the AI interview coach.'
              }
            />
          )}

          {/* 2. Tailored Cover Letter */}
          <section
            data-testid="detail-cover-letter-section"
            className={`${CARD_CLASS} p-4 sm:p-5 text-xs space-y-3`}
          >
            <div className="flex flex-wrap justify-between items-center gap-2.5 border-b border-border-subtle dark:border-gray-800 pb-3">
              <div>
                <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
                  <AppIcon icon={Mail} size={15} className="text-accent" />
                  <span>{isFrench ? 'Lettre de motivation' : 'Cover letter'}</span>
                </h3>
                <p className="text-caption text-ink-muted dark:text-gray-400 mt-0.5">
                  {isFrench
                    ? 'Rédigez ou générez une lettre alignée sur votre CV associé et cette offre.'
                    : 'Write or generate a letter tailored to your associated CV and this job offer.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 p-0.5 border border-border-subtle dark:border-gray-700">
                  <button
                    type="button"
                    onClick={() => setCoverLetterMode('edit')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      coverLetterMode === 'edit'
                        ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                        : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                    }`}
                  >
                    <AppIcon icon={Pencil} size={11} />
                    <span>{isFrench ? 'Modifier' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverLetterMode('preview')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      coverLetterMode === 'preview'
                        ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                        : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                    }`}
                  >
                    <AppIcon icon={Eye} size={11} />
                    <span>{isFrench ? 'Aperçu' : 'Preview'}</span>
                  </button>
                </div>

                {coverLetterText.trim() && (
                  <button
                    type="button"
                    onClick={handleCopyCoverLetter}
                    className="inline-flex items-center gap-1.5 bg-surface-card dark:bg-gray-850 hover:bg-surface-subtle dark:hover:bg-gray-800 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 px-2.5 py-1.5 rounded-[var(--radius-control)] font-medium text-xs transition-colors cursor-pointer"
                  >
                    <AppIcon
                      icon={copiedCoverLetter ? Check : Copy}
                      size={13}
                      className={copiedCoverLetter ? 'text-status-success' : undefined}
                    />
                    <span>
                      {copiedCoverLetter
                        ? isFrench
                          ? 'Copiée'
                          : 'Copied'
                        : isFrench
                        ? 'Copier'
                        : 'Copy'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleGenerateCoverLetter}
                  disabled={isGeneratingLetter}
                  className="inline-flex items-center gap-1.5 bg-accent-subtle hover:bg-accent-subtle/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-accent dark:text-indigo-300 border border-accent-border dark:border-indigo-800/80 px-3 py-1.5 rounded-[var(--radius-control)] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <AppIcon
                    icon={isGeneratingLetter ? Loader2 : Sparkles}
                    size={13}
                    className={isGeneratingLetter ? 'animate-spin' : undefined}
                  />
                  <span>
                    {isGeneratingLetter
                      ? isFrench
                        ? 'Génération...'
                        : 'Generating...'
                      : isFrench
                      ? 'Générer avec IA'
                      : 'Generate with AI'}
                  </span>
                  {!canUseFeature('cover_letter') && <ProBadge />}
                </button>
              </div>
            </div>

            {coverLetterMode === 'edit' ? (
              <textarea
                value={coverLetterText}
                onChange={(e) => setCoverLetterText(e.target.value)}
                onBlur={() =>
                  saveAllPendingChanges(
                    notesText,
                    dossierText,
                    jdText,
                    appStatus,
                    appNotes,
                    coverLetterText
                  )
                }
                className={`${MODAL_TEXTAREA_CLASS} h-52 text-xs resize-y`}
                placeholder={
                  isFrench
                    ? "Rédigez votre lettre ou cliquez sur 'Générer avec IA'..."
                    : "Write your cover letter or click 'Generate with AI'..."
                }
              />
            ) : coverLetterText ? (
              <div className="w-full max-h-72 p-4 overflow-y-auto border border-border-subtle dark:border-gray-800 bg-surface-subtle/40 dark:bg-gray-950 text-ink-primary dark:text-gray-200 rounded-[var(--radius-control)] text-xs leading-relaxed">
                <MarkdownRenderer content={coverLetterText} />
              </div>
            ) : (
              <EmptyState
                compact
                icon={Mail}
                lang={language}
                title={isFrench ? 'Aucune lettre de motivation rédigée' : 'No cover letter yet'}
                description={
                  isFrench
                    ? 'Générez une première version sur mesure avec l’IA ou passez en mode Modifier.'
                    : 'Generate a tailored first draft with AI or switch to Edit mode.'
                }
                action={{
                  label: isFrench ? 'Générer avec IA' : 'Generate with AI',
                  icon: Sparkles,
                  onClick: handleGenerateCoverLetter,
                }}
              />
            )}
          </section>

          {/* 3. Compensation Simulator & AI Estimator (Advanced Mode) */}
          {!isSimpleMode && (
          <section
            data-testid="detail-salary-simulator"
            className={`${CARD_CLASS} p-4 sm:p-5 text-xs space-y-4`}
          >
            <div className="flex flex-wrap justify-between items-center gap-2.5 border-b border-border-subtle dark:border-gray-800 pb-3">
              <div>
                <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
                  <AppIcon icon={Calculator} size={15} className="text-accent" />
                  <span>
                    {isFrench
                      ? 'Simulateur & estimateur salarial / TJM'
                      : 'Salary & TJM simulator'}
                  </span>
                </h3>
                <p className="text-caption text-ink-muted dark:text-gray-400 mt-0.5">
                  {isFrench
                    ? 'Comparez vos attentes à la proposition reçue et estimez la fourchette de marché.'
                    : 'Compare your expectations against the offer and estimate market compensation.'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleGenerateSalaryEstimate}
                disabled={isEstimatingSalary || !compContractType}
                className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-foreground px-3.5 py-1.5 rounded-[var(--radius-control)] font-semibold text-xs shadow-2xs transition-colors cursor-pointer disabled:bg-surface-muted dark:disabled:bg-gray-800 disabled:text-ink-muted dark:disabled:text-gray-500 disabled:cursor-not-allowed"
              >
                <AppIcon
                  icon={isEstimatingSalary ? Loader2 : Sparkles}
                  size={13}
                  className={isEstimatingSalary ? 'animate-spin' : undefined}
                />
                <span>
                  {isEstimatingSalary
                    ? isFrench
                      ? 'Analyse...'
                      : 'Analyzing...'
                    : isFrench
                    ? 'Estimer avec l’IA'
                    : 'Estimate with AI'}
                </span>
                {!canUseFeature('salary_estimate') && <ProBadge />}
              </button>
            </div>

            {/* Inputs Panel */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="comp-contract-type" className={MODAL_LABEL_CLASS}>
                  {isFrench ? 'Type de contrat' : 'Contract type'}
                </label>
                <select
                  id="comp-contract-type"
                  value={compContractType}
                  onChange={(e) =>
                    setCompContractType(e.target.value as 'cdi' | 'freelance' | '')
                  }
                  className={`w-full ${COMPACT_SELECT_CLASS} py-2`}
                >
                  <option value="">-- {isFrench ? 'Sélectionner' : 'Select'} --</option>
                  <option value="cdi">CDI</option>
                  <option value="freelance">Freelance (TJM)</option>
                </select>
              </div>

              <div>
                <label htmlFor="comp-company-type" className={MODAL_LABEL_CLASS}>
                  {isFrench ? 'Type d’entreprise' : 'Company type'}
                </label>
                <select
                  id="comp-company-type"
                  value={compCompanyType}
                  onChange={(e) =>
                    setCompCompanyType(
                      e.target.value as
                        | 'startup'
                        | 'scaleup'
                        | 'pme'
                        | 'esn'
                        | 'grand_groupe'
                        | ''
                    )
                  }
                  className={`w-full ${COMPACT_SELECT_CLASS} py-2`}
                >
                  <option value="">-- {isFrench ? 'Sélectionner' : 'Select'} --</option>
                  <option value="startup">Startup</option>
                  <option value="scaleup">Scaleup</option>
                  <option value="pme">PME</option>
                  <option value="esn">ESN / ESN Digitale</option>
                  <option value="grand_groupe">Grand Groupe</option>
                </select>
              </div>

              <div>
                <label htmlFor="comp-location" className={MODAL_LABEL_CLASS}>
                  {isFrench ? 'Localisation du poste' : 'Job location'}
                </label>
                <input
                  id="comp-location"
                  type="text"
                  value={compLocation}
                  onChange={(e) => setCompLocation(e.target.value)}
                  placeholder={isFrench ? 'ex : Paris, Remote...' : 'e.g. London, Remote...'}
                  className={MODAL_INPUT_CLASS}
                />
              </div>
            </div>

            {compContractType === 'cdi' && (
              <div className={`${SUB_PANEL_CLASS} p-3.5 space-y-3`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="comp-salary-expectation" className={MODAL_LABEL_CLASS}>
                      {isFrench
                        ? 'Mes attentes (annuel brut €)'
                        : 'My expectations (annual gross €)'}
                    </label>
                    <input
                      id="comp-salary-expectation"
                      type="number"
                      value={compSalaryExpectation ?? ''}
                      onChange={(e) =>
                        setCompSalaryExpectation(
                          e.target.value ? Number(e.target.value) : undefined
                        )
                      }
                      placeholder="ex : 55000"
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="comp-salary-offer" className={MODAL_LABEL_CLASS}>
                      {isFrench
                        ? 'Proposition entreprise (annuel brut €)'
                        : 'Company offer (annual gross €)'}
                    </label>
                    <input
                      id="comp-salary-offer"
                      type="number"
                      value={compSalaryOffer ?? ''}
                      onChange={(e) =>
                        setCompSalaryOffer(e.target.value ? Number(e.target.value) : undefined)
                      }
                      placeholder="ex : 52000"
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                </div>
                {compDelta !== null && (
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-border-subtle dark:border-gray-800">
                    <span className="text-ink-muted dark:text-gray-400">
                      {isFrench ? 'Écart proposition / attente :' : 'Offer vs expectation gap:'}
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        compDelta >= 0 ? 'text-status-success' : 'text-status-warning'
                      }`}
                    >
                      {compDelta >= 0 ? `+${compDelta}` : compDelta} € / {isFrench ? 'an' : 'yr'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {compContractType === 'freelance' && (
              <div className={`${SUB_PANEL_CLASS} p-3.5 space-y-3`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="comp-tjm-expectation" className={MODAL_LABEL_CLASS}>
                      {isFrench ? 'Mon TJM souhaité (€/jour)' : 'My desired TJM (€/day)'}
                    </label>
                    <input
                      id="comp-tjm-expectation"
                      type="number"
                      value={compTjmExpectation ?? ''}
                      onChange={(e) =>
                        setCompTjmExpectation(e.target.value ? Number(e.target.value) : undefined)
                      }
                      placeholder="ex : 600"
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="comp-tjm-offer" className={MODAL_LABEL_CLASS}>
                      {isFrench ? 'Proposition de TJM (€/jour)' : 'Company TJM offer (€/day)'}
                    </label>
                    <input
                      id="comp-tjm-offer"
                      type="number"
                      value={compTjmOffer ?? ''}
                      onChange={(e) =>
                        setCompTjmOffer(e.target.value ? Number(e.target.value) : undefined)
                      }
                      placeholder="ex : 550"
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                </div>
                {compDelta !== null && (
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-border-subtle dark:border-gray-800">
                    <span className="text-ink-muted dark:text-gray-400">
                      {isFrench ? 'Écart TJM proposé / souhaité :' : 'Offer vs target TJM gap:'}
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        compDelta >= 0 ? 'text-status-success' : 'text-status-warning'
                      }`}
                    >
                      {compDelta >= 0 ? `+${compDelta}` : compDelta} € / {isFrench ? 'jour' : 'day'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* AI Estimation Result Panel */}
            {compContractType ? (
              <div className="space-y-2.5 pt-2 border-t border-border-subtle dark:border-gray-800">
                <h4 className="font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-1.5">
                  <AppIcon icon={Sparkles} size={14} className="text-accent" />
                  <span>
                    {isFrench
                      ? 'Analyse comparative & estimation IA'
                      : 'AI comparative analysis & valuation'}
                  </span>
                </h4>

                {compSalaryEstimateAiResult ? (
                  <div className={`${SUB_PANEL_CLASS} p-4 max-h-96 overflow-y-auto`}>
                    <MarkdownRenderer content={compSalaryEstimateAiResult} />
                  </div>
                ) : (
                  <EmptyState
                    compact
                    icon={Calculator}
                    lang={language}
                    title={isFrench ? 'Aucune estimation générée' : 'No estimation generated yet'}
                    description={
                      isFrench
                        ? 'Renseignez vos attentes et cliquez sur « Estimer avec l’IA » pour obtenir une simulation nette et des arguments de négociation.'
                        : 'Fill in your expectations and click "Estimate with AI" for a market range and negotiation strategy.'
                    }
                  />
                )}
              </div>
            ) : (
              <EmptyState
                compact
                icon={Calculator}
                lang={language}
                title={isFrench ? 'Sélectionnez un type de contrat' : 'Select a contract type'}
                description={
                  isFrench
                    ? 'Choisissez CDI ou Freelance (TJM) pour renseigner vos attentes et lancer la simulation.'
                    : 'Choose CDI or Freelance (TJM) above to enter expectations and run the simulator.'
                }
              />
            )}
          </section>
          )}

          {/* 4. Job Description & General Application Notes */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <section className={`${CARD_CLASS} p-4 text-xs space-y-2.5`}>
              <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
                <AppIcon icon={ClipboardList} size={15} className="text-accent" />
                <span>{isFrench ? 'Description de poste' : 'Job description'}</span>
              </h3>
              <textarea
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                onBlur={() => saveAllPendingChanges(notesText, dossierText, jdText, appStatus)}
                className={`${MODAL_TEXTAREA_CLASS} h-36 text-xs resize-y`}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => saveAllPendingChanges(notesText, dossierText, jdText, appStatus)}
                  className="inline-flex items-center gap-1.5 bg-surface-subtle dark:bg-gray-800 hover:bg-surface-muted dark:hover:bg-gray-750 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer"
                >
                  <AppIcon icon={Save} size={13} />
                  <span>{isFrench ? 'Mettre à jour' : 'Update JD'}</span>
                </button>
              </div>
            </section>

            <section className={`${CARD_CLASS} p-4 text-xs space-y-2.5`}>
              <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
                <AppIcon icon={StickyNote} size={15} className="text-accent" />
                <span>
                  {isFrench ? 'Notes générales de la candidature' : 'General application notes'}
                </span>
              </h3>
              <textarea
                value={appNotes}
                onChange={(e) => setAppNotes(e.target.value)}
                onBlur={() =>
                  saveAllPendingChanges(notesText, dossierText, jdText, appStatus, appNotes)
                }
                placeholder={
                  isFrench
                    ? 'Saisissez des notes sur l’entreprise, contact RH, salaire, culture, questions clés...'
                    : 'Enter notes on company research, HR contact details, discussed salary, fit questions...'
                }
                className={`${MODAL_TEXTAREA_CLASS} h-36 text-xs resize-y`}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    const saved = await saveAllPendingChanges(
                      notesText,
                      dossierText,
                      jdText,
                      appStatus,
                      appNotes
                    );
                    if (saved) {
                      pushToast({
                        variant: 'success',
                        message: isFrench ? 'Notes enregistrées' : 'Notes saved',
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 bg-surface-subtle dark:bg-gray-800 hover:bg-surface-muted dark:hover:bg-gray-750 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer"
                >
                  <AppIcon icon={Save} size={13} />
                  <span>{isFrench ? 'Mettre à jour' : 'Update notes'}</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
      )}

      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />}
    </div>
  );
}
