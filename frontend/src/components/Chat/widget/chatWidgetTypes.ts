import type { LucideIcon } from 'lucide-react';
import type { ChatSuggestionSpec } from '../../../utils/aiChatSuggestions';

export interface WidgetSuggestion extends ChatSuggestionSpec {
  icon: LucideIcon;
}

export interface ChatSessionSummary {
  id: string;
  title: string;
  updatedAt: string;
}
