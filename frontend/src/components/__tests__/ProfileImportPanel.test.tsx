// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileImportPanel from '../Form/ProfileImportPanel';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import type { AiExtractedDocument } from '../../utils/aiDocumentImportService';
import {
  fetchGitHubProfile,
  parseLinkedInExportFile,
  ProfileImportError,
} from '../../utils/profileImport';

vi.mock('../../utils/profileImport', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/profileImport')>();
  return {
    ...actual,
    fetchGitHubProfile: vi.fn(),
    parseLinkedInExportFile: vi.fn(),
  };
});

const mockedFetchGitHub = vi.mocked(fetchGitHubProfile);
const mockedParseLinkedIn = vi.mocked(parseLinkedInExportFile);

const extractedDoc: AiExtractedDocument = {
  documentType: 'cv',
  personalInfo: {
    fullName: 'Jane Doe',
    jobTitle: 'Platform Engineer',
    location: 'Paris, France',
    portfolio: 'https://janedoe.dev',
  },
  summary: 'Engineer focused on developer tooling.',
  skills: ['TypeScript', 'React'],
  dossierSkills: ['TypeScript', 'React'],
  functionalSkills: [],
  experiences: [
    {
      company: 'Acme Corp',
      role: 'Senior Engineer',
      location: 'Paris',
      startDate: '2022',
      endDate: '',
      current: true,
      description: 'Built platform tools',
      detailedDescription: '',
      missions: [],
    },
  ],
  projects: [
    {
      name: 'janedoe/tool',
      period: '2025',
      description: 'A useful tool',
      technicalEnvironment: 'TypeScript',
      link: 'https://github.com/janedoe/tool',
    },
  ],
  education: [
    {
      school: 'University of Paris',
      degree: 'Master',
      startDate: '2014',
      endDate: '2016',
      description: '',
    },
  ],
  languages: [{ name: 'French', level: 2 }],
  interests: [],
};

const makeResume = (): ResumeData => ({
  ...initialResumeState,
  personalInfo: {
    ...initialResumeState.personalInfo,
    fullName: 'Existing Name',
    jobTitle: '',
    email: 'existing@example.com',
    phone: '',
    location: '',
    linkedin: '',
    portfolio: '',
  },
  summary: '',
  experience: [],
  education: [],
  skills: [],
  dossierSkills: [],
  functionalSkills: [],
  projects: [],
  resumeLanguages: [],
  interests: [],
});

beforeEach(() => {
  mockedFetchGitHub.mockReset();
  mockedParseLinkedIn.mockReset();
});

afterEach(() => {
  cleanup();
});

describe('ProfileImportPanel', () => {
  it('rend les onglets LinkedIn et GitHub et permet de changer d\'onglet', () => {
    render(
      <ProfileImportPanel
        currentResume={makeResume()}
        onApplyImport={vi.fn()}
        language="fr"
      />
    );

    const linkedinTab = screen.getByRole('tab', { name: /Export LinkedIn/i });
    const githubTab = screen.getByRole('tab', { name: /Profil GitHub/i });
    expect(linkedinTab).toHaveAttribute('aria-selected', 'true');
    expect(githubTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByText(/Choisir un fichier d'export LinkedIn/i)).toBeInTheDocument();

    fireEvent.click(githubTab);
    expect(githubTab).toHaveAttribute('aria-selected', 'true');
    expect(linkedinTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByLabelText('Pseudo GitHub')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importer depuis GitHub/i })).toBeDisabled();
  });

  it('importe un profil GitHub, affiche la prévisualisation et applique en fusion', async () => {
    mockedFetchGitHub.mockResolvedValue(extractedDoc);
    const onApplyImport = vi.fn();
    const pushToast = vi.fn();
    const resume = makeResume();

    render(
      <ProfileImportPanel
        currentResume={resume}
        onApplyImport={onApplyImport}
        language="fr"
        pushToast={pushToast}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Profil GitHub/i }));
    fireEvent.change(screen.getByLabelText('Pseudo GitHub'), { target: { value: 'janedoe' } });
    fireEvent.click(screen.getByRole('button', { name: /Importer depuis GitHub/i }));

    await waitFor(() => expect(mockedFetchGitHub).toHaveBeenCalledWith('janedoe'));

    expect(await screen.findByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Platform Engineer')).toBeInTheDocument();
    expect(screen.getByText('Paris, France')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Appliquer à mon CV/i }));

    expect(onApplyImport).toHaveBeenCalledTimes(1);
    const [nextResume, stats] = onApplyImport.mock.calls[0] as [
      ResumeData,
      Record<string, unknown>,
    ];
    expect(nextResume.personalInfo.fullName).toBe('Existing Name');
    expect(nextResume.personalInfo.jobTitle).toBe('Platform Engineer');
    expect(nextResume.personalInfo.portfolio).toBe('https://janedoe.dev');
    expect(nextResume.experience).toHaveLength(1);
    expect(nextResume.experience[0].company).toBe('Acme Corp');
    expect(nextResume.skills.map((s) => s.name)).toEqual(['TypeScript', 'React']);
    expect(nextResume.projects?.[0].name).toBe('janedoe/tool');
    expect(stats.experiencesAdded).toBe(1);
    expect(stats.projectsAdded).toBe(1);
    expect(stats.skillsAdded).toBe(2);

    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Profil importé dans votre CV.', variant: 'success' })
    );
  });

  it('applique en mode remplacement lorsque le radio est sélectionné', async () => {
    mockedFetchGitHub.mockResolvedValue(extractedDoc);
    const onApplyImport = vi.fn();
    const resume = makeResume();

    render(
      <ProfileImportPanel
        currentResume={resume}
        onApplyImport={onApplyImport}
        language="fr"
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Profil GitHub/i }));
    fireEvent.change(screen.getByLabelText('Pseudo GitHub'), { target: { value: 'janedoe' } });
    fireEvent.click(screen.getByRole('button', { name: /Importer depuis GitHub/i }));
    await screen.findByText('Jane Doe');

    fireEvent.click(screen.getByLabelText(/Remplacer mon CV/i));
    fireEvent.click(screen.getByRole('button', { name: /Appliquer à mon CV/i }));

    expect(onApplyImport).toHaveBeenCalledTimes(1);
    const [nextResume] = onApplyImport.mock.calls[0] as [ResumeData];
    expect(nextResume.personalInfo.fullName).toBe('Jane Doe');
    expect(nextResume.personalInfo.email).toBe('existing@example.com');
    expect(nextResume.experience[0].company).toBe('Acme Corp');
  });

  it('affiche une erreur pédagogique pour un utilisateur GitHub introuvable', async () => {
    mockedFetchGitHub.mockRejectedValue(new ProfileImportError('githubNotFound'));
    const onApplyImport = vi.fn();

    render(
      <ProfileImportPanel
        currentResume={makeResume()}
        onApplyImport={onApplyImport}
        language="fr"
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Profil GitHub/i }));
    fireEvent.change(screen.getByLabelText('Pseudo GitHub'), { target: { value: 'ghost' } });
    fireEvent.click(screen.getByRole('button', { name: /Importer depuis GitHub/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Utilisateur GitHub introuvable.');
    expect(onApplyImport).not.toHaveBeenCalled();
  });

  it('importe un export LinkedIn et affiche les champs détectés', async () => {
    mockedParseLinkedIn.mockResolvedValue(extractedDoc);

    render(
      <ProfileImportPanel
        currentResume={makeResume()}
        onApplyImport={vi.fn()}
        language="fr"
      />
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(input.accept).toBe('.zip,.csv');

    const file = new File(['content'], 'export.csv', { type: 'text/csv' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(mockedParseLinkedIn).toHaveBeenCalled());
    expect(await screen.findByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('export.csv')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Appliquer à mon CV/i })).toBeInTheDocument();
  });

  it('affiche une erreur d\'import LinkedIn dans une zone role=alert', async () => {
    mockedParseLinkedIn.mockRejectedValue(new ProfileImportError('noLinkedInData'));

    render(
      <ProfileImportPanel
        currentResume={makeResume()}
        onApplyImport={vi.fn()}
        language="fr"
      />
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['content'], 'export.zip', { type: 'application/zip' });
    fireEvent.change(input, { target: { files: [file] } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Aucune donnée de profil exploitable dans cet export LinkedIn.'
    );
  });

  it('rend les libellés en anglais', () => {
    render(
      <ProfileImportPanel
        currentResume={makeResume()}
        onApplyImport={vi.fn()}
        language="en"
      />
    );

    expect(screen.getByText('Import online profile')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /LinkedIn export/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /GitHub profile/i })).toBeInTheDocument();
    expect(screen.getByText('Accepted formats: .zip, .csv')).toBeInTheDocument();
  });
});
