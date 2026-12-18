import { describe, expect, it } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import {
  applyImportedDocumentToResume,
  buildDocumentImportPrompts,
  normalizeAiExtractedDocument,
  tryParseResumeJsonImport,
} from '../aiDocumentImportService';

describe('aiDocumentImportService', () => {
  it('builds structured prompts containing document text and schema instructions', () => {
    const { systemPrompt, userPrompt } = buildDocumentImportPrompts(
      'Dossier de compétences\nJean Dupont\nJava, Spring Boot',
      'fr'
    );

    expect(systemPrompt).toContain('"documentType"');
    expect(systemPrompt).toContain('"detailedDescription"');
    expect(systemPrompt).toContain('"missions"');
    expect(systemPrompt).toContain('"dossierSkills"');
    expect(userPrompt).toContain('Jean Dupont');
  });

  it('normalizes AI JSON response with code fences and nested missions/tasks', () => {
    const rawResponse = `\`\`\`json
    {
      "documentType": "dossier",
      "personalInfo": {
        "fullName": "Alex Martin",
        "jobTitle": "Ingénieur développement logiciel",
        "yearsOfExperience": "9 ans"
      },
      "summary": "Ingénieur backend expérimenté.",
      "skills": ["Java", "Python"],
      "dossierSkills": ["Java", "Python", "Spring Boot", "Docker"],
      "functionalSkills": ["Agile", "Esprit d'équipe"],
      "experiences": [
        {
          "company": "ACME",
          "role": "Consultant",
          "startDate": "02/2025",
          "endDate": "03/2026",
          "current": false,
          "description": "",
          "detailedDescription": "Contexte équipe de 5 personnes.",
          "technicalEnvironment": "Python 3.13, FastAPI, Docker",
          "functionalEnvironment": "Système spatial",
          "missions": [
            {
              "title": "Refonte API",
              "period": "Janv 2026 - Mar 2026",
              "description": "",
              "tasks": [
                {
                  "title": "Architecture en couches",
                  "subtasks": ["Router", "Service"]
                }
              ],
              "technicalEnvironment": "FastAPI, Docker",
              "functionalEnvironment": "Télétravail"
            }
          ]
        }
      ],
      "projects": [
        {
          "name": "Resume Builder",
          "period": "2026",
          "description": "Application bilingue",
          "technicalEnvironment": "React, TypeScript"
        }
      ],
      "education": [
        {
          "school": "Université Paris",
          "degree": "Master 2 Informatique",
          "startDate": "2015",
          "endDate": "2017",
          "description": ""
        }
      ],
      "languages": [
        { "name": "Français", "level": 3 },
        { "name": "Anglais", "level": 2 }
      ],
      "interests": ["Escalade"]
    }
    \`\`\``;

    const normalized = normalizeAiExtractedDocument(rawResponse);
    expect(normalized.documentType).toBe('dossier');
    expect(normalized.personalInfo.fullName).toBe('Alex Martin');
    expect(normalized.personalInfo.yearsOfExperience).toBe('9 ans');
    expect(normalized.experiences).toHaveLength(1);
    expect(normalized.experiences[0].missions[0].tasks[0].subtasks).toEqual(['Router', 'Service']);
    expect(normalized.projects).toHaveLength(1);
    expect(normalized.languages[0].level).toBe(3);
  });

  it('merges DC into existing CV non-destructively without overwriting CV descriptions', () => {
    const current: ResumeData = {
      ...initialResumeState,
      language: 'fr',
      experience: [
        {
          id: 'exp-1',
          company: 'ACME Corp',
          role: 'Lead Developer',
          startDate: '2022',
          endDate: 'Présent',
          current: true,
          description: 'Ma description CV concise',
        },
      ],
    };

    const extracted = normalizeAiExtractedDocument(
      JSON.stringify({
        documentType: 'dossier',
        personalInfo: { yearsOfExperience: '9 ans' },
        skills: ['Java'],
        dossierSkills: ['Java', 'Docker'],
        functionalSkills: ['Agile'],
        experiences: [
          {
            company: 'ACME Corp',
            role: 'Lead Developer',
            startDate: '2022',
            endDate: 'Présent',
            current: true,
            description: 'Autre description',
            detailedDescription: 'Contexte équipe de 8 personnes.',
            technicalEnvironment: 'Java, Docker',
            missions: [
              {
                title: 'Migration Cloud',
                period: '2024',
                description: '',
                tasks: [{ title: 'Conteneurisation', subtasks: [] }],
              },
            ],
          },
          {
            company: 'Nouvelle ESN',
            role: 'Consultant',
            startDate: '2019',
            endDate: '2022',
            current: false,
            description: '',
            detailedDescription: 'Contexte mission bancaire',
            missions: [],
          },
        ],
        projects: [],
        education: [],
        languages: [],
        interests: [],
      })
    );

    const { next, stats } = applyImportedDocumentToResume(current, extracted, 'merge');
    expect(next.personalInfo.yearsOfExperience).toBe('9 ans');
    expect(next.experience[0].description).toBe('Ma description CV concise');
    expect(next.experience[0].detailedDescription).toBe('Contexte équipe de 8 personnes.');
    expect(next.experience[0].missions).toHaveLength(1);
    expect(next.experience[1].showInCv).toBe(false);
    expect(next.dossierSkills).toEqual(['Java', 'Docker']);
    expect(stats.experiencesUpdated).toBe(1);
    expect(stats.experiencesAdded).toBe(1);
    expect(stats.missionsAdded).toBe(1);
  });

  it('replaces profile in replace mode and preserves JSON import compatibility', async () => {
    const extracted = normalizeAiExtractedDocument(
      JSON.stringify({
        documentType: 'cv',
        personalInfo: { fullName: 'Samira Benali', jobTitle: 'Architecte Cloud' },
        summary: 'Architecte AWS & Kubernetes',
        skills: ['AWS', 'Kubernetes'],
        dossierSkills: [],
        functionalSkills: [],
        experiences: [
          {
            company: 'CloudTech',
            role: 'Architecte',
            startDate: '2021',
            endDate: '2026',
            current: true,
            description: '• Conception infra',
            detailedDescription: '',
            missions: [],
          },
        ],
        projects: [],
        education: [],
        languages: [],
        interests: [],
      })
    );

    const { next } = applyImportedDocumentToResume(initialResumeState, extracted, 'replace');
    expect(next.personalInfo.fullName).toBe('Samira Benali');
    expect(next.experience).toHaveLength(1);
    expect(next.experience[0].showInCv).toBe(true);

    const jsonResult = await tryParseResumeJsonImport(
      JSON.stringify(initialResumeState),
      initialResumeState
    );
    expect(jsonResult?.personalInfo.fullName).toBe(initialResumeState.personalInfo.fullName);
  });
});
