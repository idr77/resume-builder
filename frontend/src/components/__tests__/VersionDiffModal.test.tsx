// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialResumeState, type ResumeData } from '../../types/resume';
import type { SavedVersion } from '../../utils/apiService';
import { CURRENT_VERSION_OPTION_ID, VersionDiffModal } from '../Form/VersionDiffModal';

afterEach(() => {
  cleanup();
});

function makeData(overrides: Partial<ResumeData> = {}): ResumeData {
  return JSON.parse(JSON.stringify({ ...initialResumeState, ...overrides })) as ResumeData;
}

function makeVersion(id: string, name: string, data: ResumeData): SavedVersion {
  return { id, name, updatedAt: '2026-01-02T10:00:00.000Z', data };
}

describe('VersionDiffModal — comparaison de versions', () => {
  const base = makeData();
  const modified = makeData({
    personalInfo: { ...base.personalInfo, fullName: 'Ada Lovelace' },
    skills: [...base.skills, { id: 'sk-9', name: 'Docker' }],
  });
  const versions = [
    makeVersion('v-2', 'Recent Version', base),
    makeVersion('v-1', 'Previous Version', modified),
  ];

  it('affiche la modale, les sélecteurs par défaut et les différences', () => {
    render(
      <VersionDiffModal
        isOpen
        onClose={vi.fn()}
        language="fr"
        versions={versions}
        currentData={base}
        activeVersion={{ id: 'v-2', name: 'Recent Version', isLocked: false }}
        initialCompareVersionId="v-1"
      />
    );

    expect(screen.getByRole('dialog', { name: 'Comparer les versions' })).toBeInTheDocument();
    const selectA = screen.getByTestId('version-diff-select-a') as HTMLSelectElement;
    const selectB = screen.getByTestId('version-diff-select-b') as HTMLSelectElement;
    expect(selectA.value).toBe('v-2');
    expect(selectB.value).toBe('v-1');

    expect(screen.getByTestId('version-diff-section-identity')).toBeInTheDocument();
    expect(screen.getByText('Nom complet')).toBeInTheDocument();
    expect(screen.getByText(/Jane Doe → Ada Lovelace/)).toBeInTheDocument();
    expect(screen.getByText('Docker')).toBeInTheDocument();
  });

  it('affiche l’état vide quand les versions sont identiques', () => {
    render(
      <VersionDiffModal
        isOpen
        onClose={vi.fn()}
        language="en"
        versions={versions}
        currentData={base}
        activeVersion={{ id: 'v-2', name: 'Recent Version', isLocked: false }}
        initialCompareVersionId="v-2"
      />
    );

    expect(screen.getByTestId('version-diff-empty')).toBeInTheDocument();
    expect(screen.getByText('No differences')).toBeInTheDocument();
    expect(screen.queryByTestId('version-diff-sections')).not.toBeInTheDocument();
  });

  it('permet de changer la version comparée via les sélecteurs', () => {
    render(
      <VersionDiffModal
        isOpen
        onClose={vi.fn()}
        language="fr"
        versions={versions}
        currentData={base}
        activeVersion={{ id: 'v-2', name: 'Recent Version', isLocked: false }}
        initialCompareVersionId="v-1"
      />
    );

    const selectA = screen.getByTestId('version-diff-select-a') as HTMLSelectElement;
    fireEvent.change(selectA, { target: { value: CURRENT_VERSION_OPTION_ID } });
    expect(selectA.value).toBe(CURRENT_VERSION_OPTION_ID);
    expect(screen.getByTestId('version-diff-sections')).toBeInTheDocument();

    const selectB = screen.getByTestId('version-diff-select-b') as HTMLSelectElement;
    fireEvent.change(selectB, { target: { value: CURRENT_VERSION_OPTION_ID } });
    expect(screen.getByTestId('version-diff-empty')).toBeInTheDocument();
  });

  it('appelle onClose depuis le bouton Fermer', () => {
    const onClose = vi.fn();
    render(
      <VersionDiffModal
        isOpen
        onClose={onClose}
        language="fr"
        versions={versions}
        currentData={base}
        activeVersion={null}
        initialCompareVersionId="v-1"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
