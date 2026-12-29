import { describe, expect, it } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import {
  applyJobOfferImport,
  applyJobOfferToWishlistDraft,
  formatImportedJobDescription,
  mapExtractedJobOffer,
  normalizeJobOfferUrl,
  resolveJobOfferImportErrorMessage,
} from '../jobOfferImport';

const baseResume: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  targetJobDescription: 'Ancienne offre',
  targetJobTitle: '',
};

describe('Job offer URL import helpers (Lot 10)', () => {
  describe('normalizeJobOfferUrl', () => {
    it('accepts http/https URLs and trims whitespace', () => {
      expect(normalizeJobOfferUrl('  https://jobs.example.com/offer?id=42  ')).toBe(
        'https://jobs.example.com/offer?id=42'
      );
      expect(normalizeJobOfferUrl('http://example.com')).toBe('http://example.com/');
    });

    it('rejects empty, malformed, non-http and credential-bearing URLs', () => {
      expect(normalizeJobOfferUrl('')).toBeNull();
      expect(normalizeJobOfferUrl('   ')).toBeNull();
      expect(normalizeJobOfferUrl('pas une url')).toBeNull();
      expect(normalizeJobOfferUrl('ftp://jobs.example.com/offer')).toBeNull();
      expect(normalizeJobOfferUrl('javascript:alert(1)')).toBeNull();
      expect(normalizeJobOfferUrl('file:///etc/passwd')).toBeNull();
      expect(normalizeJobOfferUrl('https://user:pass@jobs.example.com/offer')).toBeNull();
    });
  });

  describe('mapExtractedJobOffer', () => {
    it('maps backend payload fields and falls back to the requested URL', () => {
      const offer = mapExtractedJobOffer(
        {
          title: ' Développeur Full-Stack ',
          company: 'Acme',
          location: 'Paris',
          description: '  Missions détaillées  ',
        },
        'https://jobs.example.com/offer'
      );

      expect(offer).toEqual({
        title: 'Développeur Full-Stack',
        company: 'Acme',
        location: 'Paris',
        description: 'Missions détaillées',
        sourceUrl: 'https://jobs.example.com/offer',
      });
    });

    it('ignores blank optional fields and keeps explicit sourceUrl', () => {
      const offer = mapExtractedJobOffer(
        {
          title: '   ',
          company: null,
          description: 'Texte utile',
          sourceUrl: 'https://jobs.example.com/final',
        },
        'https://jobs.example.com/offer'
      );

      expect(offer.title).toBeUndefined();
      expect(offer.company).toBeUndefined();
      expect(offer.location).toBeUndefined();
      expect(offer.sourceUrl).toBe('https://jobs.example.com/final');
    });

    it('throws EMPTY_JOB_OFFER_EXTRACTION when description is missing or blank', () => {
      expect(() => mapExtractedJobOffer({ title: 'X' }, 'https://a.example.com')).toThrow(
        'EMPTY_JOB_OFFER_EXTRACTION'
      );
      expect(() =>
        mapExtractedJobOffer({ description: '   ' }, 'https://a.example.com')
      ).toThrow('EMPTY_JOB_OFFER_EXTRACTION');
      expect(() => mapExtractedJobOffer(null, 'https://a.example.com')).toThrow(
        'EMPTY_JOB_OFFER_EXTRACTION'
      );
    });
  });

  describe('formatImportedJobDescription', () => {
    it('prefixes detected metadata before the description', () => {
      const text = formatImportedJobDescription({
        title: 'Lead Frontend',
        company: 'TechNova',
        location: 'Lyon',
        description: 'Description du poste',
        sourceUrl: 'https://jobs.example.com/offer',
      });

      expect(text).toBe('Lead Frontend — TechNova — Lyon\n\nDescription du poste');
    });

    it('returns only the description when no metadata is detected', () => {
      const text = formatImportedJobDescription({
        description: 'Description seule',
        sourceUrl: 'https://jobs.example.com/offer',
      });

      expect(text).toBe('Description seule');
    });
  });

  describe('applyJobOfferImport', () => {
    it('fills targetJobDescription and targetJobTitle when empty', () => {
      const next = applyJobOfferImport(baseResume, {
        title: 'Développeur React',
        company: 'Acme',
        description: 'Missions React et TypeScript',
        sourceUrl: 'https://jobs.example.com/offer',
      });

      expect(next.targetJobDescription).toBe(
        'Développeur React — Acme\n\nMissions React et TypeScript'
      );
      expect(next.targetJobTitle).toBe('Développeur React');
      expect(next.personalInfo).toBe(baseResume.personalInfo);
      expect(next.language).toBe('fr');
    });

    it('preserves an existing targetJobTitle', () => {
      const next = applyJobOfferImport(
        { ...baseResume, targetJobTitle: 'Titre existant' },
        {
          title: 'Nouveau titre',
          description: 'Description',
          sourceUrl: 'https://jobs.example.com/offer',
        }
      );

      expect(next.targetJobTitle).toBe('Titre existant');
      expect(next.targetJobDescription).toContain('Nouveau titre');
    });
  });

  describe('applyJobOfferToWishlistDraft', () => {
    it('maps all extracted fields onto an empty wishlist draft', () => {
      const draft = {
        companyName: '',
        roleTitle: '',
        location: '',
        contractType: '' as const,
        remote: '' as const,
        salary: '',
        sourceUrl: '',
        notes: '',
        jobDescription: '',
      };

      const next = applyJobOfferToWishlistDraft(draft, {
        company: 'Acme Corp',
        title: 'Senior Frontend Engineer',
        location: 'Paris',
        sourceUrl: 'https://jobs.example.com/offer/42',
        description: '  Build accessible React apps.  ',
      });

      expect(next).toEqual({
        companyName: 'Acme Corp',
        roleTitle: 'Senior Frontend Engineer',
        location: 'Paris',
        contractType: '',
        remote: '',
        salary: '',
        sourceUrl: 'https://jobs.example.com/offer/42',
        notes: '',
        jobDescription: 'Build accessible React apps.',
      });
      expect(draft.companyName).toBe('');
    });

    it('preserves existing draft fields when extracted metadata is missing or blank', () => {
      const draft = {
        companyName: 'Existing Co',
        roleTitle: 'Staff Engineer',
        location: 'Lyon',
        sourceUrl: 'https://existing.example.com/job',
        jobDescription: 'Old description',
      };

      const next = applyJobOfferToWishlistDraft(draft, {
        company: '   ',
        title: undefined,
        location: '',
        sourceUrl: '',
        description: 'Updated description from page',
      });

      expect(next).toEqual({
        companyName: 'Existing Co',
        roleTitle: 'Staff Engineer',
        location: 'Lyon',
        sourceUrl: 'https://existing.example.com/job',
        jobDescription: 'Updated description from page',
      });
    });

    it('preserves extra draft properties untouched', () => {
      const draft = {
        companyName: '',
        roleTitle: '',
        location: '',
        contractType: 'cdi' as const,
        remote: 'hybrid' as const,
        salary: '70 k€',
        sourceUrl: '',
        notes: 'Referred by Alex',
        jobDescription: '',
      };

      const next = applyJobOfferToWishlistDraft(draft, {
        company: 'Beta',
        title: 'Frontend Dev',
        sourceUrl: 'https://beta.example.com/jobs/1',
        description: 'TypeScript & React',
      });

      expect(next.contractType).toBe('cdi');
      expect(next.remote).toBe('hybrid');
      expect(next.salary).toBe('70 k€');
      expect(next.notes).toBe('Referred by Alex');
      expect(next.companyName).toBe('Beta');
      expect(next.roleTitle).toBe('Frontend Dev');
      expect(next.location).toBe('');
      expect(next.sourceUrl).toBe('https://beta.example.com/jobs/1');
      expect(next.jobDescription).toBe('TypeScript & React');
    });
  });

  describe('resolveJobOfferImportErrorMessage', () => {
    const messages = {
      generic: 'Une erreur est survenue.',
      emptyResult: 'Aucun texte exploitable.',
      manualFallback: 'Vous pouvez coller le texte manuellement.',
    };

    it('always invites the user to paste the offer manually on technical errors', () => {
      const message = resolveJobOfferImportErrorMessage(new TypeError('Failed to fetch'), messages);
      expect(message).toBe(
        'Une erreur est survenue. Vous pouvez coller le texte manuellement.'
      );
      expect(message).not.toContain('Failed to fetch');
    });

    it('maps empty extraction sentinel to a dedicated message', () => {
      expect(
        resolveJobOfferImportErrorMessage(new Error('EMPTY_JOB_OFFER_EXTRACTION'), messages)
      ).toBe('Aucun texte exploitable. Vous pouvez coller le texte manuellement.');
    });

    it('keeps clear server error messages and appends the manual fallback', () => {
      expect(
        resolveJobOfferImportErrorMessage(
          new Error('Le site distant a répondu avec le code HTTP 403.'),
          messages
        )
      ).toBe(
        'Le site distant a répondu avec le code HTTP 403. Vous pouvez coller le texte manuellement.'
      );
    });

    it('falls back to the generic message for empty or unknown errors', () => {
      expect(resolveJobOfferImportErrorMessage(null, messages)).toBe(
        'Une erreur est survenue. Vous pouvez coller le texte manuellement.'
      );
      expect(resolveJobOfferImportErrorMessage('  ', messages)).toBe(
        'Une erreur est survenue. Vous pouvez coller le texte manuellement.'
      );
    });
  });
});
