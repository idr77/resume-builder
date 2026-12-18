import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoResumeState as initialResumeState } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';
import { apiService } from '../apiService';

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  Page: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  Text: ({ children }: { children: React.ReactNode }) => React.createElement('span', null, children),
  View: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  Image: () => React.createElement('img'),
  Link: ({ children }: { children: React.ReactNode }) => React.createElement('a', null, children),
  Svg: ({ children }: { children: React.ReactNode }) => React.createElement('svg', null, children),
  Path: () => React.createElement('path'),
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

import PdfStudio from '../../components/Preview/PdfStudio';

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
      store.set(key, value);
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  apiService.invalidateApplicationCaches();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  apiService.invalidateApplicationCaches();
});

function renderStudio(props: { previewTab: 'cv' | 'cl'; language: 'fr' | 'en' }) {
  const data = { ...initialResumeState, language: props.language };
  return renderToStaticMarkup(
    React.createElement(PdfStudio, {
      resumeData: data,
      debouncedResumeData: data,
      onUpdateResumeData: () => {},
      previewTab: props.previewTab,
      onPreviewTabChange: () => {},
      showStyleControls: false,
      onToggleStyleControls: () => {},
      isGeneratingPreview: false,
      cvSaveStatus: 'idle',
      generatingPdfLabel: props.language === 'fr' ? 'Génération...' : 'Generating...',
      downloadPdfLabel: props.language === 'fr' ? 'Télécharger le PDF' : 'Download PDF',
    })
  );
}

describe('Studio PDF — export DOCX/TXT (Lot 11)', () => {
  it('affiche les boutons Exporter DOCX et Exporter TXT dans la vue CV (FR)', () => {
    const html = renderStudio({ previewTab: 'cv', language: 'fr' });
    expect(html).toContain('Exporter DOCX');
    expect(html).toContain('Exporter TXT');
    expect(html).toContain('aria-busy="false"');
    expect(html).toContain('Exporter le CV au format DOCX');
    expect(html).toContain('Exporter le CV au format TXT');
    expect(html).toContain('stroke-width="1.75"');
    expect(html).toContain('dark:bg-gray-850');
    // Le téléchargement PDF reste présent à côté
    expect(html).toContain('data-mock-pdf-download="Jane_Doe_Resume.pdf"');
  });

  it('utilise les libellés EN via getTranslation', () => {
    const html = renderStudio({ previewTab: 'cv', language: 'en' });
    expect(html).toContain('Export DOCX');
    expect(html).toContain('Export TXT');
    expect(getTranslation('en').exportDoc.exportAria.replace('{format}', 'DOCX')).toBe('Export CV as DOCX');
    expect(getTranslation('fr').exportDoc.exportDocx).toBe('Exporter DOCX');
  });

  it('masque les exports DOCX/TXT sur la vue lettre de motivation', () => {
    const html = renderStudio({ previewTab: 'cl', language: 'fr' });
    expect(html).not.toContain('Exporter DOCX');
    expect(html).not.toContain('Exporter TXT');
  });
});
