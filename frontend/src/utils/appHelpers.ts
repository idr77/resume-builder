import type { WorkflowNavTab } from '../components/Common/AppIcon';

/**
 * Détermine l'onglet d'aperçu PDF à afficher lors d'un changement d'onglet de workflow.
 * À l'ouverture de l'onglet Matching ATS, l'aperçu de droite est positionné par défaut sur Mon CV.
 */
export function resolvePreviewTabOnWorkflowChange(
  currentWorkflowTab: WorkflowNavTab,
  nextWorkflowTab: WorkflowNavTab,
  currentPreviewTab: 'cv' | 'cl'
): 'cv' | 'cl' {
  if (nextWorkflowTab === 'ats' && currentWorkflowTab !== 'ats') {
    return 'cv';
  }
  return currentPreviewTab;
}

/**
 * Extrait un éventuel jeton de réinitialisation de mot de passe depuis la query string (`?resetToken=...`).
 */
export function extractResetTokenFromSearch(search: string): string {
  if (!search) return '';
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    return (params.get('resetToken') || '').trim();
  } catch {
    return '';
  }
}

// Heuristic to extract target company from Job Description
export const extractTargetCompany = (jdText: string): string => {
  if (!jdText) return '';
  const lines = jdText.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return '';

  const prefixRegex = /^(company|entreprise|société|employeur|client)\s*:\s*(.+)$/i;
  for (const line of lines.slice(0, 8)) {
    const match = line.match(prefixRegex);
    if (match && match[2]) {
      return match[2].trim();
    }
  }

  // Fallback: look for "at [Company]" or "chez [Company]"
  const atRegex = /\b(at|chez)\s+([A-Z][a-zA-Z0-9_\s-]{1,20})\b/;
  const match = jdText.match(atRegex);
  if (match && match[2]) {
    const company = match[2].trim();
    const commonWords = ['la', 'le', 'une', 'un', 'des', 'les', 'this', 'the', 'my', 'our', 'new'];
    if (!commonWords.includes(company.toLowerCase())) {
      return company;
    }
  }

  return '';
};
