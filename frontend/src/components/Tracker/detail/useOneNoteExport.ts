import { useEffect, useState } from 'react';
import type { JobApplication } from '../../../types/tracker';
import type { InterviewStep } from '../../../types/tracker';
import type { ScopedToastResult } from '../../Common/ToastContext';
import { parseMarkdownToHtml } from './parseMarkdownToHtml';
import { getTranslation } from '../../../i18n/translations';

interface Args {
  application: JobApplication;
  appStatus: JobApplication['status'];
  appNotes: string;
  dossierText: string;
  coverLetterText: string;
  jdText: string;
  currentSteps: InterviewStep[];
  isFrench: boolean;
  pushToast: ScopedToastResult['pushToast'];
}

export function useOneNoteExport({
  application,
  appStatus,
  appNotes,
  dossierText,
  coverLetterText,
  jdText,
  currentSteps,
  isFrench,
  pushToast,
}: Args) {
  const t = getTranslation(isFrench ? 'fr' : 'en').trackerDetail;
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
      return oneNoteCustomPrefix.trim() || (t.application);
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
        message: t.oneNoteTitleCopied,
      });
    } catch (err) {
      console.error('Failed to copy title', err);
      pushToast({
        variant: 'error',
        message: t.couldNotCopyTitleClipboard,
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
          🗓️ ${t.recruitmentStepsTimeline}
        </h3>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; text-align: left; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; font-family: 'Segoe UI', sans-serif;">
          <thead>
            <tr style="background-color: #f3f4f6; border-bottom: 2px solid #e5e7eb;">
              <th style="padding: 12px 16px; font-weight: bold; color: #374151; border: 1px solid #e5e7eb;">${t.step2}</th>
              <th style="padding: 12px 16px; font-weight: bold; color: #374151; width: 120px; border: 1px solid #e5e7eb;">${t.status3}</th>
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
                    ${step.status === 'completed' ? (t.completed) : step.status === 'failed' ? (t.failed) : t.pending}
                  </span>
                </td>
                <td style="padding: 14px 16px; color: #4b5563; line-height: 1.5; vertical-align: top; border: 1px solid #e5e7eb;">
                  ${step.notes ? `<div style="margin-bottom: 8px;">${parseMarkdownToHtml(step.notes)}</div>` : `<span style="color: #9ca3af; font-style: italic;">${t.noNotes}</span>`}
                  ${
                    step.aiPrep
                      ? `
                    <div style="margin-top: 12px; background-color: #f5f3ff; border: 1px dashed #c084fc; padding: 12px; border-radius: 6px; font-size: 12px;">
                      <strong style="color: #6b21a8; display: block; margin-bottom: 4px;">✨ ${t.aiInterviewCoach2} :</strong>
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
              📝 ${t.generalNotes}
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
              💼 ${t.skillsDossierTechNotes}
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
              ✉️ ${t.coverLetter2}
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
              📋 ${t.jobDescription2}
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
          ${t.applicationExportedAtsResumeBuilder}
        </p>
      </div>
    `;

    // 2. Generate clean markdown/plain text fallback
    let plainText = `# ${title}\n\n`;
    plainText += `**${t.status3}**: ${appStatus.toUpperCase()}\n`;
    plainText += `**Date**: ${application.appliedDate}\n\n`;

    if (appNotes) {
      plainText += `## 📝 ${t.generalNotes}\n${appNotes}\n\n`;
    }

    if (currentSteps.length > 0) {
      plainText += `## 🗓️ ${t.recruitmentStepsTimeline}\n`;
      currentSteps.forEach((s) => {
        plainText += `### ${s.title} [${s.status.toUpperCase()}]\n`;
        if (s.notes) plainText += `${s.notes}\n`;
        if (s.aiPrep) plainText += `\n*✨ Prep Coach AI*:\n${s.aiPrep}\n`;
        plainText += `\n`;
      });
    }

    if (dossierText) {
      plainText += `## 💼 ${t.skillsDossier2}\n${dossierText}\n\n`;
    }

    if (coverLetterText) {
      plainText += `## ✉️ ${t.coverLetter2}\n${coverLetterText}\n\n`;
    }

    if (jdText) {
      plainText += `## 📋 ${t.jobDescription2}\n${jdText}\n\n`;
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
        message: t.oneNoteDossierCopiedClipboard,
      });
    } catch (err) {
      console.error('Failed to copy rich text: ', err);
      try {
        await navigator.clipboard.writeText(plainText);
        setCopiedContent(true);
        setTimeout(() => setCopiedContent(false), 2000);
        pushToast({
          variant: 'success',
          message: t.dossierCopiedPlainText,
        });
      } catch {
        pushToast({
          variant: 'error',
          message: t.couldNotCopyClipboard,
        });
      }
    }
  };

  return {
    oneNotePrefix,
    setOneNotePrefix,
    oneNoteCustomPrefix,
    setOneNoteCustomPrefix,
    copiedTitle,
    copiedContent,
    showOneNotePanel,
    setShowOneNotePanel,
    getOneNotePageTitle,
    handleCopyTitle,
    handleCopyContent,
  };
}
