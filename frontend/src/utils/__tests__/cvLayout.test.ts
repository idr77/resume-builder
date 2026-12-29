import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoResumeState as initialResumeState, type ResumeData, type ResumeStyleSettings } from '../../types/resume';
import {
  DEFAULT_MARKET_PROFILE,
  RECOMMENDED_MAX_PAGES,
  countPdfPagesInBlob,
  countPdfPagesInBytes,
  estimateCvPageCount,
  evaluateCvPagination,
  getRecommendedMaxPages,
  resolveMarketProfile,
  resolveShowPhoto,
} from '../cvPagination';

const capturedDocumentOnRender: { current: unknown } = { current: undefined };

vi.mock('@react-pdf/renderer', () => ({
  Document: ({
    children,
    onRender,
  }: {
    children: React.ReactNode;
    onRender?: unknown;
  }) => {
    capturedDocumentOnRender.current = onRender;
    return React.createElement('div', { 'data-pdf-doc': 'true' }, children);
  },
  Page: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-pdf-page': 'true' }, children),
  Text: ({ children }: { children: React.ReactNode }) => React.createElement('span', null, children),
  View: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  Image: () => React.createElement('img', { 'data-pdf-image': 'true' }),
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
  pdf: vi.fn(),
}));

import PDFTemplate from '../../components/Preview/PDFTemplate';
import StyleControls from '../../components/Preview/StyleControls';
import PdfStudio from '../../components/Preview/PdfStudio';

const baseSettings: ResumeStyleSettings = {
  template: 'classic',
  themeColor: 'slate',
  fontFamily: 'Helvetica',
  fontSize: 'medium',
};

const resumeWithPhoto: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  personalInfo: {
    ...initialResumeState.personalInfo,
    photoUrl: 'data:image/png;base64,AAAA',
  },
};

describe('cvPagination helpers (Lot 12)', () => {
  it('defaults market profile and page thresholds in a backward-compatible way', () => {
    expect(DEFAULT_MARKET_PROFILE).toBe('fr');
    expect(RECOMMENDED_MAX_PAGES).toEqual({ fr: 2, international: 1 });
    expect(resolveMarketProfile(undefined)).toBe('fr');
    expect(resolveMarketProfile({})).toBe('fr');
    expect(resolveMarketProfile({ marketProfile: 'international' })).toBe('international');
    expect(getRecommendedMaxPages(undefined)).toBe(2);
    expect(getRecommendedMaxPages({ marketProfile: 'fr' })).toBe(2);
    expect(getRecommendedMaxPages({ marketProfile: 'international' })).toBe(1);
  });

  it('resolves photo visibility defaults while preserving explicit choices', () => {
    // Backward-compatible default: photo shown when style settings have no showPhoto field
    expect(resolveShowPhoto(undefined)).toBe(true);
    expect(resolveShowPhoto({})).toBe(true);
    expect(resolveShowPhoto({ showPhoto: true })).toBe(true);
    expect(resolveShowPhoto({ showPhoto: false })).toBe(false);

    // International profile hides photo by default…
    expect(resolveShowPhoto({ marketProfile: 'international' })).toBe(false);
    // …but never overrides an explicit choice
    expect(resolveShowPhoto({ marketProfile: 'international', showPhoto: true })).toBe(true);
    expect(resolveShowPhoto({ marketProfile: 'fr', showPhoto: false })).toBe(false);
  });

  it('evaluates the page count against the profile threshold', () => {
    expect(evaluateCvPagination(1, undefined)).toMatchObject({
      pageCount: 1,
      recommendedMaxPages: 2,
      isOverLimit: false,
      severity: 'ok',
      source: 'exact',
    });
    expect(evaluateCvPagination(2, baseSettings).isOverLimit).toBe(false);
    expect(evaluateCvPagination(3, baseSettings)).toMatchObject({
      isOverLimit: true,
      severity: 'warning',
    });
    expect(evaluateCvPagination(1, { marketProfile: 'international' }).isOverLimit).toBe(false);
    expect(evaluateCvPagination(2, { marketProfile: 'international' })).toMatchObject({
      isOverLimit: true,
      recommendedMaxPages: 1,
    });
    expect(evaluateCvPagination(4, baseSettings, 'estimated')).toMatchObject({
      source: 'estimated',
      isOverLimit: true,
    });
  });

  it('estimates a fallback page count from content length', () => {
    const light = estimateCvPageCount(
      {
        ...initialResumeState,
        summary: 'Short summary',
        experience: [],
        education: [],
        skills: [],
        resumeLanguages: [],
        interests: [],
      },
      baseSettings
    );
    expect(light).toBe(1);

    const heavy: ResumeData = {
      ...initialResumeState,
      summary: 'S'.repeat(4000),
      experience: [
        {
          id: 'exp-heavy',
          company: 'Big Co',
          role: 'Lead Dev',
          startDate: '2020',
          endDate: '2024',
          current: false,
          description: 'D'.repeat(4000),
        },
      ],
    };
    const heavyMedium = estimateCvPageCount(heavy, baseSettings);
    const heavyLarge = estimateCvPageCount(heavy, { fontSize: 'large' });
    expect(heavyMedium).toBeGreaterThan(2);
    expect(heavyLarge).toBeGreaterThanOrEqual(heavyMedium);
  });

  it('excludes DC-only fields and showInCv=false entries from the fallback estimate', () => {
    const base: ResumeData = {
      ...initialResumeState,
      summary: 'Short summary',
      experience: [
        {
          id: 'exp-1',
          company: 'Acme',
          role: 'Engineer',
          startDate: '2022',
          endDate: '2024',
          current: false,
          description: 'Built APIs.',
          detailedDescription: 'X'.repeat(8000),
          missions: [
            {
              id: 'm-1',
              title: 'Huge DC mission',
              description: 'M'.repeat(4000),
              tasks: [
                {
                  id: 't-1',
                  title: 'T'.repeat(2000),
                  subtasks: ['S'.repeat(2000)],
                },
              ],
            },
          ],
        },
        {
          id: 'exp-hidden',
          company: 'Hidden Co',
          role: 'Old role',
          startDate: '2018',
          endDate: '2020',
          current: false,
          description: 'H'.repeat(8000),
          showInCv: false,
        },
      ],
      projects: [
        {
          id: 'p-1',
          name: 'DC Project',
          description: 'P'.repeat(6000),
        },
      ],
      education: [],
      skills: [],
      resumeLanguages: [],
      interests: [],
    };
    expect(estimateCvPageCount(base, baseSettings)).toBe(1);
  });

  it('counts pages accurately directly from PDF bytes without a worker', async () => {
    const toBytes = (pdfText: string) => new TextEncoder().encode(pdfText);

    // 1-page PDF
    expect(
      countPdfPagesInBytes(
        toBytes('%PDF-1.3\n1 0 obj\n<< /Type /Pages /Kids [2 0 R] /Count 1 >>\nendobj\n%%EOF')
      )
    ).toBe(1);

    // 2-page PDF with nested /Pages tree (root Count 2, child Count 1)
    const twoPagePdf =
      '%PDF-1.3\n' +
      '1 0 obj\n<< /Type /Pages /Kids [2 0 R 3 0 R] /Count 2 >>\nendobj\n' +
      '2 0 obj\n<< /Type /Pages /Count 1 /Kids [4 0 R] >>\nendobj\n' +
      '4 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n' +
      '%%EOF';
    expect(countPdfPagesInBytes(toBytes(twoPagePdf))).toBe(2);
    expect(await countPdfPagesInBlob(new Blob([twoPagePdf], { type: 'application/pdf' }))).toBe(2);

    // Reversed key order (/Count before /Type /Pages)
    expect(
      countPdfPagesInBytes(
        toBytes('%PDF-1.3\n1 0 obj\n<< /Count 3 /Type /Pages /Kids [2 0 R] >>\nendobj\n%%EOF')
      )
    ).toBe(3);

    // Fallback counting /Type /Page leaf objects when /Pages /Count is absent
    expect(
      countPdfPagesInBytes(
        toBytes(
          '%PDF-1.3\n2 0 obj\n<< /Type /Page >>\nendobj\n3 0 obj\n<< /Type /Page >>\nendobj\n%%EOF'
        )
      )
    ).toBe(2);

    // Immunity to fake /Type /Page or /Type /Pages inside stream ... endstream
    const pdfWithStreamNoise =
      '%PDF-1.3\n' +
      '1 0 obj\n<< /Type /Pages /Kids [2 0 R 3 0 R] /Count 2 >>\nendobj\n' +
      '4 0 obj\n<< /Length 50 >>\nstream\n/Type /Pages /Count 99 /Type /Page /Type /Page\nendstream\nendobj\n' +
      '%%EOF';
    expect(countPdfPagesInBytes(toBytes(pdfWithStreamNoise))).toBe(2);

    // Non-PDF bytes return null so caller can fall back to pdfjs-dist
    expect(countPdfPagesInBytes(toBytes('not a pdf'))).toBeNull();
  });
});

describe('PDFTemplate photo filtering (Lot 12)', () => {
  it('forwards onRender to @react-pdf Document so PdfStudio counts the rendered blob', () => {
    capturedDocumentOnRender.current = undefined;
    const onRender = vi.fn();
    renderToStaticMarkup(React.createElement(PDFTemplate, { data: resumeWithPhoto, onRender }));
    expect(capturedDocumentOnRender.current).toBe(onRender);
  });
  it('shows the photo by default and hides it when showPhoto is false', () => {
    const defaultHtml = renderToStaticMarkup(
      React.createElement(PDFTemplate, { data: resumeWithPhoto })
    );
    expect(defaultHtml).toContain('data-pdf-image="true"');

    const hiddenHtml = renderToStaticMarkup(
      React.createElement(PDFTemplate, {
        data: {
          ...resumeWithPhoto,
          styleSettings: { ...baseSettings, showPhoto: false },
        },
      })
    );
    expect(hiddenHtml).not.toContain('data-pdf-image="true"');
  });

  it('hides the photo by default on the international market profile but keeps an explicit opt-in', () => {
    const internationalHtml = renderToStaticMarkup(
      React.createElement(PDFTemplate, {
        data: {
          ...resumeWithPhoto,
          styleSettings: { ...baseSettings, marketProfile: 'international' },
        },
      })
    );
    expect(internationalHtml).not.toContain('data-pdf-image="true"');

    const optInHtml = renderToStaticMarkup(
      React.createElement(PDFTemplate, {
        data: {
          ...resumeWithPhoto,
          styleSettings: {
            ...baseSettings,
            marketProfile: 'international',
            showPhoto: true,
          },
        },
      })
    );
    expect(optInHtml).toContain('data-pdf-image="true"');
  });

  it('does not render a photo when the profile has none', () => {
    const html = renderToStaticMarkup(
      React.createElement(PDFTemplate, {
        data: {
          ...resumeWithPhoto,
          personalInfo: { ...resumeWithPhoto.personalInfo, photoUrl: '' },
        },
      })
    );
    expect(html).not.toContain('data-pdf-image="true"');
  });
});

describe('StyleControls market profile & photo toggle (Lot 12)', () => {
  it('exposes the market profile selector and the photo toggle only when a photo exists', () => {
    const withPhoto = renderToStaticMarkup(
      React.createElement(StyleControls, {
        settings: baseSettings,
        onChange: () => {},
        language: 'fr',
        hasPhoto: true,
      })
    );
    expect(withPhoto).toContain('Profil marché');
    expect(withPhoto).toContain('France');
    expect(withPhoto).toContain('International (US / UK)');
    expect(withPhoto).toContain('Afficher la photo (déconseillé sur certains marchés)');
    expect(withPhoto).toContain('Marché français : photo autorisée, 2 pages conseillées maximum.');
    expect(withPhoto).toContain('data-component="style-controls-popover"');

    const withoutPhoto = renderToStaticMarkup(
      React.createElement(StyleControls, {
        settings: baseSettings,
        onChange: () => {},
        language: 'fr',
      })
    );
    expect(withoutPhoto).not.toContain('Afficher la photo');
    expect(withoutPhoto).toContain('Profil marché');
  });

  it('explains international usage and shows the photo as hidden by default', () => {
    const html = renderToStaticMarkup(
      React.createElement(StyleControls, {
        settings: { ...baseSettings, marketProfile: 'international' },
        onChange: () => {},
        language: 'en',
        hasPhoto: true,
      })
    );
    expect(html).toContain('Market profile');
    expect(html).toContain('Show photo (not recommended in some markets)');
    expect(html).toContain('International market: no photo, no date of birth, 1-page CV.');
    // Photo checkbox is rendered unchecked by default on the international profile
    expect(html).toContain('id="pdf-style-show-photo"');
    expect(html).not.toContain('checked=');
  });
});

describe('PdfStudio page counter (Lot 12)', () => {
  const renderStudio = (data: ResumeData, previewTab: 'cv' | 'cl' = 'cv') =>
    renderToStaticMarkup(
      React.createElement(PdfStudio, {
        resumeData: data,
        debouncedResumeData: data,
        onUpdateResumeData: () => {},
        previewTab,
        onPreviewTabChange: () => {},
        showStyleControls: false,
        onToggleStyleControls: () => {},
        isGeneratingPreview: false,
        cvSaveStatus: 'idle',
        generatingPdfLabel: 'Génération...',
        downloadPdfLabel: 'Télécharger le PDF',
      })
    );

  it('shows a page count indicator in the CV studio header', () => {
    const html = renderStudio({ ...initialResumeState, language: 'fr' });
    expect(html).toContain('data-testid="cv-page-count"');
    expect(html).toContain('1 page');
    expect(html).toContain('data-over-limit="false"');
    expect(html).toContain('Nombre de pages du CV');
  });

  it('warns beyond the threshold with a short trim suggestion (international profile)', () => {
    const heavy: ResumeData = {
      ...initialResumeState,
      language: 'fr',
      summary: 'S'.repeat(4200),
      styleSettings: { ...baseSettings, marketProfile: 'international' },
    };
    const html = renderStudio(heavy);
    expect(html).toContain('data-over-limit="true"');
    expect(html).toContain('visez 1 page(s) — allégez le contenu');
    expect(html).toContain('text-status-warning');
  });

  it('does not show the page counter on the cover letter tab', () => {
    const html = renderStudio(
      { ...initialResumeState, language: 'fr', coverLetter: 'Bonjour,\nJe postule...' },
      'cl'
    );
    expect(html).not.toContain('data-testid="cv-page-count"');
  });
});
