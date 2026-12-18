import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Sparkles } from 'lucide-react';
import { Modal } from '../../components/Common/Modal';
import { shouldCloseModalOnKeyDown } from '../../components/Common/modalHelpers';
import ImportModal from '../../components/Form/ImportModal';
import SettingsModal from '../../components/Form/SettingsModal';
import VersionManager from '../../components/Form/VersionManager';
import AIRewriteModal from '../../components/Form/AIRewriteModal';
import AIGlobalOptimizeModal from '../../components/Form/AIGlobalOptimizeModal';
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
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Unified Modal System (US-F16)', () => {
  it('closes on Escape key unless closeDisabled or defaultPrevented is set', () => {
    expect(shouldCloseModalOnKeyDown('Escape')).toBe(true);
    expect(shouldCloseModalOnKeyDown('Enter')).toBe(false);
    expect(shouldCloseModalOnKeyDown('Escape', { closeDisabled: true })).toBe(false);
    expect(shouldCloseModalOnKeyDown('Escape', { defaultPrevented: true })).toBe(false);
  });

  it('renders Modal primitive with unified header, scrollable body, footer, dark mode contrast and thin icons', () => {
    const closedHtml = renderToStaticMarkup(
      React.createElement(
        Modal,
        { isOpen: false, onClose: () => {}, title: 'Hidden' },
        React.createElement('p', null, 'Body')
      )
    );
    expect(closedHtml).toBe('');

    const openHtml = renderToStaticMarkup(
      React.createElement(
        Modal,
        {
          isOpen: true,
          onClose: () => {},
          title: 'Ma Modale',
          icon: Sparkles,
          language: 'fr',
          footer: React.createElement('button', { type: 'button' }, 'Valider'),
        },
        React.createElement('p', null, 'Contenu principal')
      )
    );

    expect(openHtml).toContain('role="dialog"');
    expect(openHtml).toContain('aria-modal="true"');
    expect(openHtml).toContain('data-modal-backdrop="true"');
    expect(openHtml).toContain('data-modal-body="true"');
    expect(openHtml).toContain('data-modal-footer="true"');
    expect(openHtml).toContain('aria-label="Fermer la fenêtre"');
    expect(openHtml).toContain('stroke-width="1.75"');
    expect(openHtml).toContain('data-icon-variant="outline"');
    expect(openHtml).not.toContain('data-icon-variant="filled"');
    expect(openHtml).toContain('dark:bg-gray-900');
    expect(openHtml).toContain('dark:bg-gray-950');
    expect(openHtml).toContain('Ma Modale');
    expect(openHtml).toContain('Contenu principal');
    expect(openHtml).toContain('Valider');
  });

  it.each([
    {
      name: 'ImportModal',
      render: () =>
        renderToStaticMarkup(
          React.createElement(ImportModal, {
            isOpen: true,
            onClose: () => {},
            currentResume: initialResumeState,
            onApplyResume: () => {},
            language: 'fr',
          })
        ),
    },
    {
      name: 'SettingsModal',
      render: () =>
        renderToStaticMarkup(
          React.createElement(SettingsModal, {
            isOpen: true,
            onClose: () => {},
            language: 'fr',
          })
        ),
    },
    {
      name: 'VersionManager (modal mode)',
      render: () =>
        renderToStaticMarkup(
          React.createElement(VersionManager, {
            data: initialResumeState,
            onLoad: () => {},
            language: 'fr',
            activeVersion: { id: 'initial', name: 'Version Initiale', isLocked: false },
            setActiveVersion: () => {},
            isOpenModal: true,
            onCloseModal: () => {},
          })
        ),
    },
    {
      name: 'AIRewriteModal',
      render: () =>
        renderToStaticMarkup(
          React.createElement(AIRewriteModal, {
            isOpen: true,
            onClose: () => {},
            originalText: 'Developed web apps',
            missingKeywords: ['TypeScript', 'Docker'],
            language: 'fr',
            onApply: () => {},
            mode: 'experience',
          })
        ),
    },
    {
      name: 'AIGlobalOptimizeModal',
      render: () =>
        renderToStaticMarkup(
          React.createElement(AIGlobalOptimizeModal, {
            isOpen: true,
            onClose: () => {},
            data: { ...initialResumeState, language: 'fr' },
            onApply: () => {},
          })
        ),
    },
  ])('$name shares the unified modal shell, unified thin icons and dark mode contrast', ({ render }) => {
    const html = render();

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('data-modal-backdrop="true"');
    expect(html).toContain('data-modal-body="true"');
    expect(html).toContain('data-modal-footer="true"');
    expect(html).toContain('aria-label="Fermer la fenêtre"');
    expect(html).toContain('stroke-width="1.75"');
    expect(html).not.toContain('data-icon-variant="filled"');
    expect(html).toContain('dark:bg-gray-900');
    expect(html).toContain('dark:bg-gray-950');
    expect(html).not.toContain('×');
  });

  it('preserves VersionManager inline expandable card mode when isOpenModal is omitted', () => {
    const inlineHtml = renderToStaticMarkup(
      React.createElement(VersionManager, {
        data: initialResumeState,
        onLoad: () => {},
        language: 'en',
        activeVersion: null,
        setActiveVersion: () => {},
      })
    );

    expect(inlineHtml).not.toContain('role="dialog"');
    expect(inlineHtml).toContain('Version Manager (Local)');
    expect(inlineHtml).toContain('stroke-width="1.75"');
  });
});
