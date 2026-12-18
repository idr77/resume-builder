import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoResumeState as initialResumeState, type ResumeData, type ResumeStyleSettings } from '../../types/resume';
import {
  DEFAULT_MARKET_PROFILE,
  RECOMMENDED_MAX_PAGES,
  estimateCvPageCount,
  evaluateCvPagination,
  getRecommendedMaxPages,
  resolveMarketProfile,
  resolveShowPhoto,
} from '../cvPagination';

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-pdf-doc': 'true' }, children),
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
});

describe('PDFTemplate photo filtering (Lot 12)', () => {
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
