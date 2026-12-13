import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { initialResumeState, type ResumeData } from '../../types/resume';
import { analyzeResumeMatch } from '../atsOptimizer';

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: { children: React.ReactNode }) => React.createElement('div', { 'data-pdf-doc': 'true' }, children),
  Page: ({ children }: { children: React.ReactNode }) => React.createElement('div', { 'data-pdf-page': 'true' }, children),
  Text: ({ children }: { children: React.ReactNode }) => React.createElement('span', null, children),
  View: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  Image: () => React.createElement('img'),
  Link: ({ children }: { children: React.ReactNode }) => React.createElement('a', null, children),
  Font: { registerHyphenationCallback: vi.fn() },
  StyleSheet: { create: (styles: Record<string, unknown>) => styles },
  PDFViewer: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-mock-pdf-viewer': 'true' }, children),
  PDFDownloadLink: ({
    children,
    fileName,
  }: {
    children: React.ReactNode | ((state: { loading: boolean }) => React.ReactNode);
    fileName?: string;
  }) =>
    React.createElement(
      'a',
      { 'data-mock-pdf-download': fileName || 'document.pdf' },
      typeof children === 'function' ? children({ loading: false }) : children
    ),
}));

import OptimizationDashboard from '../../components/Preview/OptimizationDashboard';
import StyleControls from '../../components/Preview/StyleControls';
import PdfStudio, { isCoverLetterEmpty } from '../../components/Preview/PdfStudio';
import { resolvePreviewTabOnWorkflowChange } from '../../App';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ATS Matching & PDF Studio (US-F17)', () => {
  it('renders full-width target job description above ATS score and clean skill badges', () => {
    const resume: ResumeData = {
      ...initialResumeState,
      language: 'fr',
      targetJobDescription: 'Développeur React TypeScript Docker',
    };
    const result = analyzeResumeMatch(resume, ['React', 'TypeScript', 'Docker']);

    const html = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: resume,
        onChange: () => {},
        result,
        setAiKeywords: () => {},
      })
    );

    expect(html).toContain('Description de poste (Cible)');
    expect(html).toContain('rows="6"');
    expect(html).toContain('Score ATS');
    expect(html).toContain('67%');
    expect(html).toContain('Docker');
    expect(html).toContain('React');
    expect(html).not.toContain('bg-gradient-to-br');
    expect(html).toContain('stroke-width="1.75"');

    // Job description input section appears before score & diagnostic sections
    const jdIdx = html.indexOf('ats-target-job-description');
    const scoreIdx = html.indexOf('Score ATS');
    const diagIdx = html.indexOf('Diagnostic ATS détaillé');
    expect(jdIdx).toBeGreaterThan(-1);
    expect(scoreIdx).toBeGreaterThan(jdIdx);
    expect(diagIdx).toBeGreaterThan(scoreIdx);
  });

  it('renders empty state guidance in OptimizationDashboard when no keywords are extracted', () => {
    const resume: ResumeData = {
      ...initialResumeState,
      language: 'fr',
      targetJobDescription: '',
    };
    const result = analyzeResumeMatch(resume, []);

    const html = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: resume,
        onChange: () => {},
        result,
        setAiKeywords: () => {},
      })
    );

    expect(html).toContain('data-component="empty-state"');
    expect(html).toContain('Aucune offre analysée');
    expect(html).toContain('--%');
  });

  it('renders structured StyleControls popover aligned with design tokens and dark mode', () => {
    const html = renderToStaticMarkup(
      React.createElement(StyleControls, {
        settings: {
          template: 'modern',
          themeColor: 'indigo',
          fontFamily: 'Helvetica',
          fontSize: 'medium',
        },
        onChange: () => {},
        language: 'fr',
        onClose: () => {},
      })
    );

    expect(html).toContain('data-component="style-controls-popover"');
    expect(html).toContain('bg-surface-card');
    expect(html).toContain('dark:bg-gray-900');
    expect(html).toContain('Apparence du PDF');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Fermer les options de style');
    expect(html).toContain('stroke-width="1.75"');
  });

  it('defaults right-side preview to My CV when opening the ATS Matching tab', () => {
    expect(resolvePreviewTabOnWorkflowChange('editor', 'ats', 'cl')).toBe('cv');
    expect(resolvePreviewTabOnWorkflowChange('preview', 'ats', 'cl')).toBe('cv');
    expect(resolvePreviewTabOnWorkflowChange('tracker', 'ats', 'cv')).toBe('cv');
    // Keeps user choice if already on ATS or navigating elsewhere
    expect(resolvePreviewTabOnWorkflowChange('ats', 'ats', 'cl')).toBe('cl');
    expect(resolvePreviewTabOnWorkflowChange('ats', 'preview', 'cl')).toBe('cl');
  });

  it('detects empty cover letters and shows direct link to Cover Letter editor section in PdfStudio', () => {
    expect(isCoverLetterEmpty(undefined)).toBe(true);
    expect(isCoverLetterEmpty('')).toBe(true);
    expect(isCoverLetterEmpty('   \n  ')).toBe(true);
    expect(isCoverLetterEmpty('Madame, Monsieur,')).toBe(false);

    const emptyLetterHtml = renderToStaticMarkup(
      React.createElement(PdfStudio, {
        resumeData: { ...initialResumeState, language: 'fr', coverLetter: '' },
        debouncedResumeData: { ...initialResumeState, language: 'fr', coverLetter: '' },
        onUpdateResumeData: () => {},
        previewTab: 'cl',
        onPreviewTabChange: () => {},
        showStyleControls: false,
        onToggleStyleControls: () => {},
        isGeneratingPreview: false,
        cvSaveStatus: 'idle',
        generatingPdfLabel: 'Génération...',
        downloadPdfLabel: 'Télécharger le PDF',
        onGoToCoverLetterEditor: () => {},
      })
    );

    expect(emptyLetterHtml).toContain('data-component="empty-state"');
    expect(emptyLetterHtml).toContain('Aucune lettre de motivation rédigée');
    expect(emptyLetterHtml).toContain('Aller à la section Lettre de Motivation');
    expect(emptyLetterHtml).not.toContain('data-mock-pdf-viewer="true"');
    expect(emptyLetterHtml).toContain('data-mock-pdf-download="Jane_Doe_Cover_Letter.pdf"');

    const filledLetterHtml = renderToStaticMarkup(
      React.createElement(PdfStudio, {
        resumeData: { ...initialResumeState, language: 'fr', coverLetter: 'Bonjour,\nJe postule...' },
        debouncedResumeData: { ...initialResumeState, language: 'fr', coverLetter: 'Bonjour,\nJe postule...' },
        onUpdateResumeData: () => {},
        previewTab: 'cl',
        onPreviewTabChange: () => {},
        showStyleControls: false,
        onToggleStyleControls: () => {},
        isGeneratingPreview: false,
        cvSaveStatus: 'idle',
        generatingPdfLabel: 'Génération...',
        downloadPdfLabel: 'Télécharger le PDF',
        onGoToCoverLetterEditor: () => {},
      })
    );

    expect(filledLetterHtml).toContain('data-mock-pdf-viewer="true"');
    expect(filledLetterHtml).not.toContain('Aucune lettre de motivation rédigée');
  });
});
