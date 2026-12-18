import { describe, it, expect } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import { createDefaultPdfSelection, filterResumeDataForPdf } from '../pdfFilter';

describe('pdfFilter', () => {
  const sampleData: ResumeData = {
    ...initialResumeState,
    experience: [
      { ...initialResumeState.experience[0], id: 'exp-1', company: 'ALTEN' },
      { ...initialResumeState.experience[0], id: 'exp-2', company: 'THALES' },
    ],
    projects: [
      { id: 'proj-1', name: 'Resume Builder', description: 'App CV', period: '2026' },
      { id: 'proj-2', name: 'Ticket Manager', description: 'App Tickets', period: '2025' },
    ],
    education: [
      { ...initialResumeState.education[0], id: 'edu-1', school: 'UPEM' },
      { ...initialResumeState.education[0], id: 'edu-2', school: 'Lycée' },
    ],
  };

  it('createDefaultPdfSelection includes all experience, project, and education IDs', () => {
    const sel = createDefaultPdfSelection(sampleData);
    expect(sel.experienceIds).toEqual(['exp-1', 'exp-2']);
    expect(sel.projectIds).toEqual(['proj-1', 'proj-2']);
    expect(sel.educationIds).toEqual(['edu-1', 'edu-2']);
  });

  it('filterResumeDataForPdf filters non-destructively without mutating original data', () => {
    const filtered = filterResumeDataForPdf(sampleData, {
      experienceIds: ['exp-1'],
      projectIds: ['proj-2'],
      educationIds: ['edu-1'],
    });

    expect(filtered.experience.map((e) => e.id)).toEqual(['exp-1']);
    expect(filtered.projects?.map((p) => p.id)).toEqual(['proj-2']);
    expect(filtered.education.map((ed) => ed.id)).toEqual(['edu-1']);

    // Original data must remain untouched
    expect(sampleData.experience).toHaveLength(2);
    expect(sampleData.projects).toHaveLength(2);
    expect(sampleData.education).toHaveLength(2);
  });
});
