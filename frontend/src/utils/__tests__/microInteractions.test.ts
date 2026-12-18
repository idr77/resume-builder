import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Sparkles } from 'lucide-react';

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-pdf-doc': 'true' }, children),
  Page: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-pdf-page': 'true' }, children),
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

import { prefersReducedMotion, resolveExitDelayMs } from '../useAnimatedPresence';
import { Modal } from '../../components/Common/Modal';
import { Toast } from '../../components/Common/Toast';
import PdfStudio from '../../components/Preview/PdfStudio';
import AIChatWidget from '../../components/Chat/AIChatWidget';
import OptimizationDashboard from '../../components/Preview/OptimizationDashboard';
import ResumeForm from '../../components/Form/ResumeForm';
import { analyzeResumeMatch } from '../atsOptimizer';
import { demoResumeState as initialResumeState } from '../../types/resume';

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
  vi.stubGlobal('sessionStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Micro-interactions, transitions & reduced motion (US-F21)', () => {
  it('detects prefers-reduced-motion safely and resolves exit delays to 0ms when enabled', () => {
    expect(prefersReducedMotion()).toBe(false);

    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: true }),
    });
    expect(prefersReducedMotion()).toBe(true);
    expect(resolveExitDelayMs(140, prefersReducedMotion())).toBe(0);

    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
    });
    expect(prefersReducedMotion()).toBe(false);
    expect(resolveExitDelayMs(140, prefersReducedMotion())).toBe(140);
    expect(resolveExitDelayMs(0, false)).toBe(0);
  });

  it('applies open/close transition classes on Modal and pop animation on success Toast', () => {
    const closedModalHtml = renderToStaticMarkup(
      React.createElement(
        Modal,
        { isOpen: false, onClose: () => {}, title: 'Hidden Modal' },
        React.createElement('p', null, 'Hidden')
      )
    );
    expect(closedModalHtml).toBe('');

    const modalHtml = renderToStaticMarkup(
      React.createElement(
        Modal,
        { isOpen: true, onClose: () => {}, title: 'Test Modal', icon: Sparkles },
        React.createElement('p', null, 'Contenu')
      )
    );
    expect(modalHtml).toContain('data-modal-state="open"');
    expect(modalHtml).toContain('anim-backdrop-in');
    expect(modalHtml).toContain('anim-modal-in');

    const toastHtml = renderToStaticMarkup(
      React.createElement(Toast, {
        toast: { id: 't1', message: 'Enregistré', variant: 'success' },
        onDismiss: () => {},
        lang: 'fr',
      })
    );
    expect(toastHtml).toContain('anim-toast-in');
    expect(toastHtml).toContain('anim-check-pop');
  });

  it('animates StyleControls popover, saved status badge in PdfStudio, and open AIChatWidget', () => {
    const pdfHtml = renderToStaticMarkup(
      React.createElement(PdfStudio, {
        resumeData: { ...initialResumeState, language: 'fr' },
        debouncedResumeData: { ...initialResumeState, language: 'fr' },
        onUpdateResumeData: () => {},
        previewTab: 'cv',
        onPreviewTabChange: () => {},
        showStyleControls: true,
        onToggleStyleControls: () => {},
        isGeneratingPreview: false,
        cvSaveStatus: 'saved',
        generatingPdfLabel: 'Génération...',
        downloadPdfLabel: 'Télécharger le PDF',
      })
    );
    expect(pdfHtml).toContain('data-popover-state="open"');
    expect(pdfHtml).toContain('anim-popover-in');
    expect(pdfHtml).toContain('anim-check-pop');
    expect(pdfHtml).toContain('Enregistré');

    const chatHtml = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: { ...initialResumeState, language: 'fr' },
        defaultOpen: true,
      })
    );
    expect(chatHtml).toContain('data-chat-state="open"');
    expect(chatHtml).toContain('anim-modal-in');
    expect(chatHtml).not.toContain('animate-pulse');

    const atsHtml = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: { ...initialResumeState, language: 'fr', targetJobDescription: 'React TypeScript' },
        onChange: () => {},
        result: analyzeResumeMatch(initialResumeState, ['React', 'TypeScript']),
        setAiKeywords: () => {},
      })
    );
    expect(atsHtml).toContain('btn-press');
    expect(atsHtml).toContain('duration-[var(--duration-slow)]');

    const formHtml = renderToStaticMarkup(
      React.createElement(ResumeForm, {
        data: { ...initialResumeState, language: 'fr' },
        onChange: () => {},
        activeVersion: { id: 'v1', name: 'CV Principal' },
        setActiveVersion: () => {},
        onOpenVersions: () => {},
      })
    );
    expect(formHtml).toContain('anim-section-enter');
    expect(formHtml).toContain('btn-press');
  });
});
