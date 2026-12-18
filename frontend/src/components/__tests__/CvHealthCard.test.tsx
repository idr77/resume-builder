// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CvHealthCard from '../Preview/CvHealthCard';
import { computeCvHealthScore } from '../../utils/cvHealthScore';
import type { ResumeData } from '../../types/resume';

afterEach(() => {
  cleanup();
});

const buildCompleteResume = (): ResumeData => ({
  language: 'en',
  personalInfo: {
    fullName: 'Alex Martin',
    jobTitle: 'Senior Software Engineer',
    email: 'alex.martin@example.com',
    phone: '+33 6 12 34 56 78',
    location: 'Paris, France',
    linkedin: 'linkedin.com/in/alexmartin',
    portfolio: 'alexmartin.dev',
  },
  summary:
    'Results-driven software engineer with eight years of experience designing, building, and operating scalable web platforms for international product teams. I lead cross-functional delivery, improve reliability and performance, mentor engineers, and align technical decisions with measurable business outcomes across cloud environments every single quarter.',
  experience: [
    {
      id: 'exp-1',
      company: 'Tech Corp',
      role: 'Senior Software Engineer',
      startDate: '2020',
      endDate: 'Present',
      current: true,
      description:
        '• Developed and deployed a resilient microservices platform that improved checkout performance by 40% for millions of customers.\n• Led a team of 6 engineers and coordinated architecture reviews across three product squads to deliver quarterly roadmap milestones.\n• Optimized cloud infrastructure costs and reduced monthly spending by 25% while maintaining high availability targets.',
      detailedDescription:
        'Owned platform reliability, observability, incident response, and technical documentation for the shared engineering organization.',
    },
    {
      id: 'exp-2',
      company: 'Cloud Studio',
      role: 'Software Engineer',
      startDate: '2017',
      endDate: '2020',
      current: false,
      description:
        '• Built internal developer tooling adopted by 120 engineers across five teams to standardize release workflows.\n• Managed the migration of legacy services to Kubernetes with zero downtime and improved deployment frequency by 60%.',
    },
    {
      id: 'exp-3',
      company: 'Data Works',
      role: 'Backend Developer',
      startDate: '2014',
      endDate: '2017',
      current: false,
      description:
        '• Spearheaded the design of a public API gateway serving 2000 requests per second with predictable latency.\n• Established automated testing practices that reduced production incidents by 35% within six months.\n• Negotiated vendor contracts and facilitated weekly planning sessions with stakeholders and designers.',
    },
  ],
  education: [
    {
      id: 'edu-1',
      school: 'University of Paris',
      degree: 'M.Sc. Computer Science',
      startDate: '2012',
      endDate: '2014',
      description:
        'Graduated with honors and focused on distributed systems, algorithms, software architecture, and database engineering through several research projects.',
    },
  ],
  skills: ['React', 'TypeScript', 'Node.js', 'Kubernetes', 'Docker', 'PostgreSQL'].map(
    (name, index) => ({ id: `skill-${index}`, name })
  ),
  dossierSkills: ['AWS', 'Terraform'],
  projects: [
    {
      id: 'project-1',
      name: 'Open Source Metrics',
      description:
        'Built an open source analytics toolkit that helps small teams visualize hiring pipelines and candidate progress.',
      technicalEnvironment: 'TypeScript, Node.js, PostgreSQL',
    },
    {
      id: 'project-2',
      name: 'Finance Dashboard',
      description:
        'Designed a personal finance dashboard using TypeScript and PostgreSQL with automated monthly reporting and budget alerts.',
      technicalEnvironment: 'React, TypeScript',
    },
  ],
  resumeLanguages: [
    { id: 'lang-1', name: 'English', level: 3 },
    { id: 'lang-2', name: 'French', level: 2 },
  ],
  interests: [
    { id: 'int-1', name: 'Open Source' },
    { id: 'int-2', name: 'Running' },
  ],
});

const buildIncompleteResume = (): ResumeData => ({
  language: 'fr',
  personalInfo: {
    fullName: 'Marie Dupont',
    jobTitle: '',
    email: '',
    phone: '',
    location: 'Paris',
  },
  summary: '',
  experience: [],
  education: [],
  skills: [],
  resumeLanguages: [],
  interests: [],
});

describe('Preview/CvHealthCard', () => {
  it('affiche le score, le niveau, la checklist et la progression accessible en anglais', () => {
    const onEditSection = vi.fn();
    render(
      <CvHealthCard
        resumeData={buildCompleteResume()}
        language="en"
        onEditSection={onEditSection}
      />
    );

    expect(screen.getByRole('heading', { name: 'Resume health score' })).toBeInTheDocument();
    expect(screen.getByTestId('cv-health-score')).toHaveTextContent('100');
    expect(screen.getByText('/100')).toBeInTheDocument();
    expect(screen.getByText('Excellent')).toBeInTheDocument();
    expect(screen.getByText('Actionable checklist')).toBeInTheDocument();

    const progressbar = screen.getByRole('progressbar', { name: 'Health score' });
    expect(progressbar).toHaveAttribute('aria-valuenow', '100');
    expect(progressbar).toHaveAttribute('aria-valuemin', '0');
    expect(progressbar).toHaveAttribute('aria-valuemax', '100');

    expect(screen.getAllByText('Email address').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Work experience').length).toBeGreaterThan(0);
    expect(screen.getByText('All checks passed.')).toBeInTheDocument();
    expect(screen.getByText('No missing keyword detected.')).toBeInTheDocument();
    expect(screen.getAllByText('OK').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Edit resume' }));
    expect(onEditSection).toHaveBeenCalledTimes(1);
    expect(onEditSection).toHaveBeenCalledWith('personalInfo');
  });

  it('affiche les conseils pour les contrôles en échec et appelle onEditSection avec la première section à corriger', () => {
    const onEditSection = vi.fn();
    const resume = buildIncompleteResume();
    const expected = computeCvHealthScore(resume);
    render(
      <CvHealthCard resumeData={resume} language="fr" onEditSection={onEditSection} />
    );

    expect(screen.getByRole('heading', { name: 'Santé du CV' })).toBeInTheDocument();
    expect(screen.getByTestId('cv-health-score')).toHaveTextContent(String(expected.score));
    expect(screen.getByText('Incomplet')).toBeInTheDocument();
    expect(screen.getAllByText('À corriger').length).toBeGreaterThan(0);

    expect(
      screen.getByText('Ajoutez une adresse email professionnelle.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Ajoutez au moins une expérience professionnelle.')
    ).toBeInTheDocument();
    expect(screen.getByText('Mots-clés suggérés')).toBeInTheDocument();
    expect(screen.getByText('Aucun mot-clé manquant détecté.')).toBeInTheDocument();

    const progressbar = screen.getByRole('progressbar', { name: 'Score de santé' });
    expect(progressbar).toHaveAttribute('aria-valuenow', String(expected.score));

    fireEvent.click(screen.getByRole('button', { name: 'Modifier le CV' }));
    expect(onEditSection).toHaveBeenCalledTimes(1);
    expect(onEditSection).toHaveBeenCalledWith('experience');
  });

  it('affiche les mots-clés suggérés lorsqu’une offre cible est renseignée', () => {
    const resume: ResumeData = {
      ...buildCompleteResume(),
      targetJobDescription:
        'We are looking for a platform engineer with Kubernetes, Docker, Terraform, AWS and Ansible experience.',
    };
    render(<CvHealthCard resumeData={resume} language="en" />);

    expect(screen.getByText('Suggested keywords')).toBeInTheDocument();
    expect(screen.getByText('ansible')).toBeInTheDocument();
    expect(screen.queryByText('No missing keyword detected.')).not.toBeInTheDocument();
  });

  it('n’affiche pas de bouton d’édition si onEditSection n’est pas fourni', () => {
    render(<CvHealthCard resumeData={buildIncompleteResume()} language="fr" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
