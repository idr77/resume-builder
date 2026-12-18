import {
  Sparkles,
  Briefcase,
  Target,
  Coins,
  Wand2,
  MessageSquare,
  TrendingUp,
} from 'lucide-react';
import type { ResumeData } from '../../../types/resume';
import type { JobApplication } from '../../../types/tracker';
import type { AiChatMode } from '../../../utils/aiChatActionService';
import { getChatSuggestions } from '../../../utils/aiChatSuggestions';
import type { WidgetSuggestion } from './chatWidgetTypes';
import { getTranslation } from '../../../i18n/translations';

// Quick suggestion prompts (contextual to mode + open application status)
const SUGGESTION_ICONS: Record<string, typeof Sparkles> = {
  'improve-summary': Wand2,
  'add-ats-keywords': Target,
  'enrich-experience': Sparkles,
  'application-notes': Briefcase,
  'career-tracking-goals': TrendingUp,
  'portfolio-review': Briefcase,
  priorities: Target,
  'skills-gaps': Target,
  'salary-estimate': Coins,
  'strengths-gaps': Sparkles,
  'follow-up-message': MessageSquare,
  'interview-pitch': Briefcase,
  'interview-questions': MessageSquare,
  'negotiate-offer': Coins,
  'rejection-debrief': MessageSquare,
  'career-review': TrendingUp,
  renegotiation: Coins,
};

export function buildWidgetSuggestions(
  chatMode: AiChatMode,
  isFr: boolean,
  selectedApplication?: JobApplication | null
): WidgetSuggestion[] {
  return getChatSuggestions(chatMode, isFr, selectedApplication).map((spec) => ({
    ...spec,
    icon: SUGGESTION_ICONS[spec.id] ?? Sparkles,
  }));
}

export function buildChatContextBadge(
  isFr: boolean,
  selectedApplication: JobApplication | null | undefined,
  resumeData: ResumeData
): string {
  const t = getTranslation(isFr ? 'fr' : 'en').chat.suggestions;
  return selectedApplication
    ? `${t.applicationBadge} : ${selectedApplication.companyName || t.inProgress}`
    : resumeData.targetJobDescription
    ? t.targetJobSet
    : `CV : ${resumeData.personalInfo.fullName || t.generalProfile}`;
}
