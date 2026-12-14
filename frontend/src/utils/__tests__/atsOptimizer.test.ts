import { describe, it, expect } from 'vitest';
import { extractJDKeywords, extractTargetJobTitle, analyzeResumeMatch } from '../atsOptimizer';
import type { ResumeData } from '../../types/resume';

describe('extractJDKeywords', () => {
  it('should extract known IT skills from text', () => {
    const text = 'We are looking for a Software Engineer proficient in React, TypeScript, and Node.js.';
    const keywords = extractJDKeywords(text);
    
    expect(keywords).toContain('react');
    expect(keywords).toContain('typescript');
    expect(keywords).toContain('node.js');
  });

  it('should return empty array for empty job description', () => {
    expect(extractJDKeywords('')).toEqual([]);
  });
});

describe('extractTargetJobTitle', () => {
  it('should extract title from prefix "Title:"', () => {
    const jd = 'Role: Lead React Developer\nSkills required...';
    expect(extractTargetJobTitle(jd)).toBe('Lead React Developer');
  });

  it('should fallback to first short line if no prefix is found', () => {
    const jd = 'Senior Backend Engineer\nWe are looking for a developer...';
    expect(extractTargetJobTitle(jd)).toBe('Senior Backend Engineer');
  });
});

describe('analyzeResumeMatch', () => {
  const mockResume: ResumeData = {
    language: 'en',
    personalInfo: {
      fullName: 'John Doe',
      jobTitle: 'Software Engineer',
      email: 'john@example.com',
      phone: '123-456',
      location: 'Paris',
      linkedin: 'linkedin.com/john',
      portfolio: 'john.dev'
    },
    summary: 'A passionate developer with years of experience.',
    experience: [
      {
        id: '1',
        company: 'Corp',
        role: 'Developer',
        startDate: '2020',
        endDate: '2022',
        current: false,
        description: '• Developed a cool React app.\n• Optimized the database query time.'
      }
    ],
    education: [],
    skills: [
      { id: '1', name: 'React' },
      { id: '2', name: 'TypeScript' }
    ],
    resumeLanguages: [],
    interests: [],
    targetJobDescription: 'Title: Software Engineer\nReact, Node.js'
  };

  it('should calculate matchScore correctly', () => {
    const result = analyzeResumeMatch(mockResume, ['React', 'Node.js']);
    // Target keywords from JD: react, node.js
    // Found in resume: react (in experience, skills)
    // Missing: node.js
    // Match score: 50%
    expect(result.matchScore).toBe(50);
  });

  it('should detect exact job title match', () => {
    const result = analyzeResumeMatch(mockResume);
    expect(result.titleAnalysis.match).toBe('exact');
  });

  it('should calculate contact completeness score', () => {
    const result = analyzeResumeMatch(mockResume);
    // Has email, phone, linkedin, portfolio = 100/100
    expect(result.contactAnalysis.score).toBe(100);
  });

  it('should scan and count action verbs correctly', () => {
    const result = analyzeResumeMatch(mockResume);
    // Found action verbs in description: "developed", "optimized" (from English actions list)
    expect(result.actionVerbsAnalysis.count).toBe(2);
    expect(result.actionVerbsAnalysis.foundVerbs).toContain('developed');
  });

  it('should support synonym-aware matching (e.g. CI/CD vs Intégration continue, Qualité logicielle vs SonarQube)', () => {
    const customResume: ResumeData = {
      ...mockResume,
      skills: [
        { id: '1', name: 'SonarQube' },
        { id: '2', name: 'Intégration continue' }
      ]
    };
    // Target keywords: 'Qualité logicielle' and 'CI/CD'
    // Even though resume has 'SonarQube' and 'Intégration continue', they are synonyms of target keywords and should match!
    const result = analyzeResumeMatch(customResume, ['Qualité logicielle', 'CI/CD']);
    expect(result.foundKeywords).toContain('Qualité logicielle');
    expect(result.foundKeywords).toContain('CI/CD');
    expect(result.missingKeywords).not.toContain('CI/CD');
    expect(result.matchScore).toBe(100);
  });

  it('should match skills directly in the skills array and support special characters like C++, .NET, C#', () => {
    const customResume: ResumeData = {
      ...mockResume,
      skills: [
        { id: '1', name: 'C++' },
        { id: '2', name: '.NET' },
        { id: '3', name: 'C#' },
        { id: '4', name: 'Tailwind CSS' }
      ]
    };
    const result = analyzeResumeMatch(customResume, ['C++', '.NET', 'C#', 'Tailwind CSS']);
    expect(result.foundKeywords).toContain('C++');
    expect(result.foundKeywords).toContain('.NET');
    expect(result.foundKeywords).toContain('C#');
    expect(result.foundKeywords).toContain('Tailwind CSS');
    expect(result.missingKeywords).not.toContain('C++');
  });

  it('should compute weighted matchScore for must-have (weight 2) vs nice-to-have (weight 1) keywords', () => {
    const customResume: ResumeData = {
      ...mockResume,
      summary: 'Expert en gestion budgétaire et audit financier.'
    };
    const result = analyzeResumeMatch(customResume, [
      { keyword: 'gestion budgétaire', category: 'must-have' }, // weight 2, matched
      { keyword: 'SAP', category: 'nice-to-have' } // weight 1, missing
    ]);
    // 2 / (2 + 1) = 67%
    expect(result.matchScore).toBe(67);
    expect(result.foundKeywords).toEqual(['gestion budgétaire']);
    expect(result.missingKeywords).toEqual(['SAP']);
  });

  it('should match keywords regardless of accents and simple plurals, and detect infinitive/plural action verbs', () => {
    const customResume: ResumeData = {
      ...mockResume,
      language: 'fr',
      summary: 'Capable de gerer des projets complexes, piloter la strategie et developper des solutions.',
      experience: []
    };
    const result = analyzeResumeMatch(customResume, ['Stratégie', 'projet']);
    expect(result.foundKeywords).toContain('Stratégie');
    expect(result.foundKeywords).toContain('projet');
    expect(result.matchScore).toBe(100);
    expect(result.actionVerbsAnalysis.count).toBeGreaterThanOrEqual(3);
  });
});
