import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  demoResumeState,
  emptyResumeState,
  initialResumeState,
  type ResumeData,
} from '../../types/resume';
import {
  createDemoResumeState,
  createEmptyResumeState,
  isDemoResumeData,
  isEmptyResumeData,
  isPlaceholderResumeData,
  partitionDemoVersions,
} from '../demoData';
import SettingsModal from '../../components/Form/SettingsModal';
import ResumeForm from '../../components/Form/ResumeForm';
import { getTranslation } from '../../i18n/translations';

describe('demoData — empty default vs opt-in demo data', () => {
  it('uses an empty resume as default initial state (no hardcoded Jane Doe)', () => {
    expect(initialResumeState).toBe(emptyResumeState);
    expect(emptyResumeState.personalInfo.fullName).toBe('');
    expect(emptyResumeState.personalInfo.email).toBe('');
    expect(emptyResumeState.experience).toHaveLength(0);
    expect(emptyResumeState.education).toHaveLength(0);
    expect(emptyResumeState.skills).toHaveLength(0);
    expect(emptyResumeState.summary).toBe('');
    expect(isEmptyResumeData(emptyResumeState)).toBe(true);
    expect(isDemoResumeData(emptyResumeState)).toBe(false);
  });

  it('keeps demo data isolated and creates fresh clones preserving the UI language', () => {
    const demoFr = createDemoResumeState('fr');
    expect(demoFr.language).toBe('fr');
    expect(demoFr.personalInfo.fullName).toBe('Jane Doe');
    expect(demoFr.personalInfo.email).toBe('jane.doe@example.com');
    expect(isDemoResumeData(demoFr)).toBe(true);

    demoFr.personalInfo.fullName = 'Modified';
    expect(demoResumeState.personalInfo.fullName).toBe('Jane Doe');

    const emptyFr = createEmptyResumeState('fr');
    expect(emptyFr.language).toBe('fr');
    expect(isEmptyResumeData(emptyFr)).toBe(true);
    expect(emptyFr).not.toBe(emptyResumeState);
  });

  it('detects demo placeholders and user-entered content reliably', () => {
    const realUser: ResumeData = {
      ...createEmptyResumeState('fr'),
      personalInfo: {
        ...emptyResumeState.personalInfo,
        fullName: 'Jane Doe',
        email: 'jane.doe@company.tld',
      },
    };
    expect(isDemoResumeData(realUser)).toBe(false);
    expect(isEmptyResumeData(realUser)).toBe(false);

    const withSummary: ResumeData = {
      ...createEmptyResumeState('en'),
      summary: 'Développeuse front-end',
    };
    expect(isEmptyResumeData(withSummary)).toBe(false);
    expect(isPlaceholderResumeData(withSummary)).toBe(false);
    expect(isPlaceholderResumeData(createEmptyResumeState('fr'))).toBe(true);
    expect(isPlaceholderResumeData(createDemoResumeState('fr'))).toBe(true);
    expect(isEmptyResumeData(null)).toBe(true);
  });

  it('partitions demo versions from real versions (including mixed cloud accounts)', () => {
    const realData = {
      ...createEmptyResumeState('fr'),
      personalInfo: {
        ...emptyResumeState.personalInfo,
        fullName: 'Camille Martin',
        email: 'camille@example.com',
      },
    };
    const versions = [
      { id: 'real-1', data: realData },
      { id: 'demo-1', data: createDemoResumeState('fr') },
      { id: 'real-2', data: { ...realData, summary: 'Autre version' } },
    ];
    const { kept, removed } = partitionDemoVersions(versions);
    expect(kept.map((v) => v.id)).toEqual(['real-1', 'real-2']);
    expect(removed.map((v) => v.id)).toEqual(['demo-1']);
  });

  it('exposes the demo toggle in SettingsModal and the empty-state CTA in ResumeForm', () => {
    const enDemo = getTranslation('en').demo;
    const frDemo = getTranslation('fr').demo;

    const idleSettings = renderToStaticMarkup(
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        language: 'fr',
        isDemoMode: false,
        onEnterDemoMode: () => {},
        onExitDemoMode: () => {},
      })
    );
    expect(idleSettings).toContain('data-testid="settings-demo-toggle"');
    expect(idleSettings).toContain(frDemo.loadButton);

    const activeSettings = renderToStaticMarkup(
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        language: 'en',
        isDemoMode: true,
        onEnterDemoMode: () => {},
        onExitDemoMode: () => {},
      })
    );
    expect(activeSettings).toContain(enDemo.exitButtonSettings);
    expect(activeSettings).toContain(enDemo.activeBadge);

    const emptyForm = renderToStaticMarkup(
      React.createElement(ResumeForm, {
        data: createEmptyResumeState('fr'),
        onChange: () => {},
        activeVersion: null,
        setActiveVersion: () => {},
        isDemoMode: false,
        onEnterDemoMode: () => {},
      })
    );
    expect(emptyForm).toContain('data-testid="empty-resume-demo-cta"');
    expect(emptyForm).toContain(getTranslation('fr').demo.emptyCta);

    const filledForm = renderToStaticMarkup(
      React.createElement(ResumeForm, {
        data: createDemoResumeState('fr'),
        onChange: () => {},
        activeVersion: { id: 'v1', name: 'CV' },
        setActiveVersion: () => {},
        onOpenVersions: () => {},
        isDemoMode: true,
        onEnterDemoMode: () => {},
      })
    );
    expect(filledForm).not.toContain('data-testid="empty-resume-demo-cta"');
  });
});
