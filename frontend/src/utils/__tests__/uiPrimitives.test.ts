import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Plus, Settings } from 'lucide-react';
import { Toast, ToastContainer } from '../../components/Common/Toast';
import { ToastProvider, useScopedToast } from '../../components/Common/ToastContext';
import {
  DEFAULT_TOAST_DURATION_MS,
  MAX_VISIBLE_TOASTS,
  UNDO_TOAST_DURATION_MS,
  createToastItem,
  dismissToastFromQueue,
  enqueueToast,
  resolveToastDuration,
  resolveToastRole,
  restoreItemAtIndex,
  scheduleToastDismissal,
  type ToastItem,
} from '../toastQueue';
import { EmptyState } from '../../components/Common/EmptyState';
import { ErrorState, type ErrorStatePreset } from '../../components/Common/ErrorState';
import { getTranslation, translations } from '../../i18n/translations';

afterEach(() => {
  vi.useRealTimers();
});

describe('Toast queue, timers & presentation (US-T08)', () => {
  it('creates normalized toast items with unique ids and default info variant', () => {
    const first = createToastItem({ message: 'Saved' });
    const second = createToastItem({ message: 'Copied', variant: 'success' });

    expect(first.id).toBeTruthy();
    expect(second.id).toBeTruthy();
    expect(first.id).not.toBe(second.id);
    expect(first.variant).toBe('info');
    expect(second.variant).toBe('success');
  });

  it('enqueues toasts, deduplicates by id, and caps visible stack size', () => {
    let queue: ToastItem[] = [];
    for (let i = 1; i <= MAX_VISIBLE_TOASTS + 2; i += 1) {
      queue = enqueueToast(queue, createToastItem({ id: `t-${i}`, message: `Msg ${i}` }));
    }

    expect(queue).toHaveLength(MAX_VISIBLE_TOASTS);
    expect(queue.map((t) => t.id)).toEqual(['t-3', 't-4', 't-5', 't-6']);

    const updated = enqueueToast(
      queue,
      createToastItem({ id: 't-4', message: 'Updated Msg 4' })
    );
    expect(updated).toHaveLength(MAX_VISIBLE_TOASTS);
    expect(updated[updated.length - 1]).toMatchObject({ id: 't-4', message: 'Updated Msg 4' });

    const afterDismiss = dismissToastFromQueue(updated, 't-4');
    expect(afterDismiss.map((t) => t.id)).toEqual(['t-3', 't-5', 't-6']);
  });

  it('resolves longer default duration when onUndo is provided and respects explicit durationMs', () => {
    expect(resolveToastDuration({})).toBe(DEFAULT_TOAST_DURATION_MS);
    expect(resolveToastDuration({ onUndo: () => {} })).toBe(UNDO_TOAST_DURATION_MS);
    expect(resolveToastDuration({ durationMs: 2500, onUndo: () => {} })).toBe(2500);
    expect(resolveToastDuration({ durationMs: 0 })).toBe(0);
    expect(resolveToastDuration({ durationMs: -100 })).toBe(0);
  });

  it('auto-dismisses after duration and cancels cleanly before expiry', () => {
    vi.useFakeTimers();

    const onExpire = vi.fn();
    scheduleToastDismissal(UNDO_TOAST_DURATION_MS, onExpire);

    vi.advanceTimersByTime(UNDO_TOAST_DURATION_MS - 1);
    expect(onExpire).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);

    const onCancelled = vi.fn();
    const cancel = scheduleToastDismissal(3000, onCancelled);
    vi.advanceTimersByTime(1500);
    cancel();
    vi.advanceTimersByTime(3000);
    expect(onCancelled).not.toHaveBeenCalled();

    const onPersistent = vi.fn();
    scheduleToastDismissal(0, onPersistent);
    vi.advanceTimersByTime(60000);
    expect(onPersistent).not.toHaveBeenCalled();
  });

  it('maps ARIA role according to toast variant', () => {
    expect(resolveToastRole('info')).toBe('status');
    expect(resolveToastRole('success')).toBe('status');
    expect(resolveToastRole('warning')).toBe('alert');
    expect(resolveToastRole('error')).toBe('alert');
  });

  it('renders Toast with accessible roles, Undo button (FR/EN), dark classes and unified icons', () => {
    const frHtml = renderToStaticMarkup(
      React.createElement(Toast, {
        toast: {
          id: 'undo-1',
          message: 'Candidature supprimée',
          description: 'Vous pouvez restaurer cet élément.',
          variant: 'success',
          onUndo: () => {},
        },
        onDismiss: () => {},
        lang: 'fr',
      })
    );

    expect(frHtml).toContain('role="status"');
    expect(frHtml).toContain('aria-live="polite"');
    expect(frHtml).toContain('Candidature supprimée');
    expect(frHtml).toContain('Annuler');
    expect(frHtml).toContain('aria-label="Fermer la notification"');
    expect(frHtml).toContain('stroke-width="1.75"');
    expect(frHtml).toContain('dark:bg-gray-850');

    const enErrorHtml = renderToStaticMarkup(
      React.createElement(Toast, {
        toast: {
          id: 'err-1',
          message: 'Delete failed',
          variant: 'error',
          onUndo: () => {},
          action: { label: 'Open settings', onClick: () => {} },
        },
        onDismiss: () => {},
        lang: 'en',
      })
    );

    expect(enErrorHtml).toContain('role="alert"');
    expect(enErrorHtml).toContain('aria-live="assertive"');
    expect(enErrorHtml).toContain('Undo');
    expect(enErrorHtml).toContain('Open settings');
    expect(enErrorHtml).toContain('aria-label="Close notification"');
  });

  it('renders ToastContainer only when toasts are present', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(ToastContainer, { toasts: [], onDismiss: () => {}, lang: 'fr' })
    );
    expect(emptyHtml).toBe('');

    const populatedHtml = renderToStaticMarkup(
      React.createElement(ToastContainer, {
        toasts: [createToastItem({ id: 'a1', message: 'Sauvegardé', variant: 'success' })],
        onDismiss: () => {},
        lang: 'fr',
      })
    );
    expect(populatedHtml).toContain('aria-label="Notifications"');
    expect(populatedHtml).toContain('Sauvegardé');
    expect(populatedHtml).toContain('z-[60]');
  });

  it('restores deleted items at their original index without duplicates (US-F20)', () => {
    const initial = [
      { id: 'v1', name: 'Version 1' },
      { id: 'v2', name: 'Version 2' },
      { id: 'v3', name: 'Version 3' },
    ];
    const withoutMiddle = initial.filter((v) => v.id !== 'v2');

    const restoredMiddle = restoreItemAtIndex(withoutMiddle, initial[1], 1, (v) => v.id);
    expect(restoredMiddle.map((v) => v.id)).toEqual(['v1', 'v2', 'v3']);

    // Idempotent when already present
    const deduplicated = restoreItemAtIndex(restoredMiddle, initial[1], 0, (v) => v.id);
    expect(deduplicated.map((v) => v.id)).toEqual(['v1', 'v2', 'v3']);

    // Clamps out-of-range indices safely
    const restoredEnd = restoreItemAtIndex(withoutMiddle, initial[1], 99, (v) => v.id);
    expect(restoredEnd.map((v) => v.id)).toEqual(['v1', 'v3', 'v2']);
  });

  it('exposes hosted status via ToastProvider + useScopedToast and supports next-step actions (US-F20)', () => {
    const Probe: React.FC = () => {
      const { isHosted } = useScopedToast();
      return React.createElement('span', { 'data-hosted': String(isHosted) });
    };

    const standaloneHtml = renderToStaticMarkup(React.createElement(Probe));
    expect(standaloneHtml).toContain('data-hosted="false"');

    const hostedHtml = renderToStaticMarkup(
      React.createElement(
        ToastProvider,
        { language: 'fr' },
        React.createElement(Probe)
      )
    );
    expect(hostedHtml).toContain('data-hosted="true"');

    const nextStepToastHtml = renderToStaticMarkup(
      React.createElement(Toast, {
        toast: createToastItem({
          message: 'CV exporté en JSON',
          variant: 'success',
          action: { label: 'Aperçu PDF', onClick: () => {} },
        }),
        onDismiss: () => {},
        lang: 'fr',
      })
    );
    expect(nextStepToastHtml).toContain('CV exporté en JSON');
    expect(nextStepToastHtml).toContain('Aperçu PDF');
  });
});

describe('EmptyState primitive (US-T08)', () => {
  it('renders default FR/EN copy, role="status", CTA buttons and unified icon stroke', () => {
    const frHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        lang: 'fr',
        action: { label: 'Ajouter une candidature', onClick: () => {}, icon: Plus },
        secondaryAction: { label: 'Importer JSON', onClick: () => {} },
      })
    );

    expect(frHtml).toContain('role="status"');
    expect(frHtml).toContain(getTranslation('fr').emptyState.defaultTitle);
    expect(frHtml).toContain('Ajouter une candidature');
    expect(frHtml).toContain('Importer JSON');
    expect(frHtml).toContain('stroke-width="1.75"');
    expect(frHtml).toContain('dark:bg-gray-850');

    const enHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        lang: 'en',
        title: 'No interviews yet',
        description: 'Add your first interview step to track notes.',
        compact: true,
      })
    );

    expect(enHtml).toContain('No interviews yet');
    expect(enHtml).toContain('Add your first interview step to track notes.');
  });
});

describe('ErrorState primitive (US-T08)', () => {
  const presets: ErrorStatePreset[] = ['generic', 'missingApiKey', 'quota', 'network', 'auth'];

  it.each(presets)('renders FR and EN copy for preset "%s"', (preset) => {
    const frHtml = renderToStaticMarkup(React.createElement(ErrorState, { preset, lang: 'fr' }));
    const enHtml = renderToStaticMarkup(React.createElement(ErrorState, { preset, lang: 'en' }));

    expect(frHtml).toContain(`data-error-preset="${preset}"`);
    expect(enHtml).toContain(`data-error-preset="${preset}"`);
    expect(frHtml).toContain('role="alert"');
    expect(enHtml).toContain('role="alert"');
    expect(frHtml).not.toBe(enHtml);
  });

  it('renders role="alert", retry/action/dismiss controls and dark mode styling', () => {
    const html = renderToStaticMarkup(
      React.createElement(ErrorState, {
        preset: 'missingApiKey',
        lang: 'fr',
        onRetry: () => {},
        onDismiss: () => {},
        action: { label: 'Ouvrir les paramètres', onClick: () => {}, icon: Settings },
      })
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="assertive"');
    expect(html).toContain('data-error-preset="missingApiKey"');
    expect(html).toContain(getTranslation('fr').errorState.missingApiKeyTitle);
    expect(html).toContain(getTranslation('fr').errorState.retry);
    expect(html).toContain('Ouvrir les paramètres');
    expect(html).toContain(`aria-label="${getTranslation('fr').errorState.dismiss}"`);
    expect(html).toContain('stroke-width="1.75"');
    expect(html).toContain('dark:bg-rose-950/40');
  });
});

describe('i18n completeness for UI primitives (US-T08)', () => {
  it('defines matching FR and EN keys for toast, emptyState and errorState', () => {
    expect(Object.keys(translations.fr.toast).sort()).toEqual(
      Object.keys(translations.en.toast).sort()
    );
    expect(Object.keys(translations.fr.emptyState).sort()).toEqual(
      Object.keys(translations.en.emptyState).sort()
    );
    expect(Object.keys(translations.fr.errorState).sort()).toEqual(
      Object.keys(translations.en.errorState).sort()
    );
  });
});
