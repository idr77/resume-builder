import { describe, expect, it } from 'vitest';
import type { JobApplication } from '../../types/tracker';
import {
  KNOWN_COMPANY_TYPES,
  KNOWN_CONTRACT_TYPES,
  TRACKER_STATS_MONTH_COUNT,
  computeTrackerStats,
  parseApplicationDate,
} from '../trackerStats';

const makeApp = (overrides: Partial<JobApplication> = {}): JobApplication => ({
  id: 'app-1',
  companyName: 'Acme',
  roleTitle: 'Engineer',
  jobDescription: '',
  appliedDate: '2026-12-01',
  status: 'applied',
  interviewSteps: [],
  ...overrides,
});

// 18 décembre 2026 (date locale), jour UTC 2026-12-18.
const NOW = new Date(2026, 11, 18, 10, 0, 0);

describe('trackerStats — cas vide', () => {
  it('retourne des zéros, des nulls et un volume mensuel nul sur 6 mois pour une liste vide', () => {
    const stats = computeTrackerStats([], NOW);

    expect(stats.total).toBe(0);
    expect(stats.sent).toBe(0);
    expect(stats.draft).toBe(0);
    expect(stats.responded).toBe(0);
    expect(stats.responseRate).toBeNull();
    expect(stats.rejected).toBe(0);
    expect(stats.rejectedWithoutInterview).toBe(0);
    expect(stats.statusBreakdown).toEqual([]);
    expect(stats.funnel.map((stage) => stage.key)).toEqual([
      'draft',
      'applied',
      'interviewing',
      'offer',
      'accepted',
    ]);
    expect(stats.funnel.every((stage) => stage.count === 0)).toBe(true);
    expect(stats.funnel.every((stage) => stage.conversionPercent === null)).toBe(true);
    expect(stats.upcomingInterviews).toBe(0);
    expect(stats.pastInterviews).toBe(0);
    expect(stats.totalInterviewSteps).toBe(0);
    expect(stats.averagePendingAgeDays).toBeNull();
    expect(stats.averageDaysToNextFollowUp).toBeNull();
    expect(stats.contractBreakdown).toEqual([]);
    expect(stats.companyTypeBreakdown).toEqual([]);
    expect(stats.resumeVersionBreakdown).toEqual([]);
    expect(stats.monthlyVolume).toHaveLength(TRACKER_STATS_MONTH_COUNT);
    expect(stats.monthlyVolume).toEqual([
      { month: '2026-07', count: 0 },
      { month: '2026-08', count: 0 },
      { month: '2026-09', count: 0 },
      { month: '2026-10', count: 0 },
      { month: '2026-11', count: 0 },
      { month: '2026-12', count: 0 },
    ]);
    expect(stats.invalidDateCount).toBe(0);
    expect(stats.unknownStatusCount).toBe(0);
  });

  it('tolère une entrée non tableau ou contenant des entrées nulles', () => {
    const stats = computeTrackerStats(
      [null as unknown as JobApplication, makeApp({ id: 'ok' })],
      NOW
    );
    expect(stats.total).toBe(1);
    expect(stats.sent).toBe(1);

    const notArray = computeTrackerStats(undefined as unknown as JobApplication[], NOW);
    expect(notArray.total).toBe(0);
  });
});

describe('trackerStats — jeu de données complet', () => {
  const applications: JobApplication[] = [
    makeApp({
      id: 'draft',
      status: 'draft',
      appliedDate: '2026-12-10',
    }),
    makeApp({
      id: 'applied-1',
      status: 'applied',
      appliedDate: '2026-12-01',
      contractType: 'cdi',
      companyType: 'startup',
      resumeVersionId: 'v1',
      nextFollowUpDate: '2026-12-20',
    }),
    makeApp({
      id: 'applied-2',
      status: 'applied',
      appliedDate: '2026-11-20',
      contractType: 'freelance',
      companyType: 'esn',
      resumeVersionId: 'v2',
      nextFollowUpDate: '2026-12-18',
    }),
    makeApp({
      id: 'interviewing',
      status: 'interviewing',
      appliedDate: '2026-11-15',
      contractType: 'cdi',
      companyType: 'pme',
      resumeVersionId: 'v1',
      interviewSteps: [
        { id: 's1', title: 'RH', date: '2026-12-05', status: 'completed', notes: '' },
        { id: 's2', title: 'Tech', date: '2026-12-22', status: 'pending', notes: '' },
      ],
    }),
    makeApp({
      id: 'offer',
      status: 'offer',
      appliedDate: '2026-10-01',
      contractType: 'cdi',
      companyType: 'grand_groupe',
      resumeVersionId: 'v2',
    }),
    makeApp({
      id: 'accepted',
      status: 'accepted',
      appliedDate: '2026-09-15',
      contractType: 'cdi',
      companyType: 'scaleup',
      resumeVersionId: 'v2',
    }),
    makeApp({
      id: 'rejected-no-interview',
      status: 'rejected',
      appliedDate: '2026-08-10',
      contractType: 'freelance',
      companyType: '',
      interviewSteps: [],
    }),
    makeApp({
      id: 'rejected-after-interview',
      status: 'rejected',
      appliedDate: '2026-07-05',
      contractType: 'cdi',
      companyType: 'startup',
      interviewSteps: [
        { id: 's1', title: 'Tech', date: '2026-07-20', status: 'failed', notes: '' },
      ],
    }),
  ];

  const stats = computeTrackerStats(applications, NOW);

  it('compte les totaux, envoyées, réponses et taux de réponse', () => {
    expect(stats.total).toBe(8);
    expect(stats.draft).toBe(1);
    expect(stats.sent).toBe(7);
    expect(stats.responded).toBe(5); // 1 interviewing + 1 offer + 1 accepted + 2 rejected
    expect(stats.responseRate).toBe(71); // round(5 / 7 * 100)
    expect(stats.rejected).toBe(2);
    expect(stats.rejectedWithoutInterview).toBe(1);
    expect(stats.invalidDateCount).toBe(0);
    expect(stats.unknownStatusCount).toBe(0);
  });

  it('construit l’entonnoir avec les taux de conversion étape par étape', () => {
    expect(stats.funnel).toEqual([
      { key: 'draft', count: 1, conversionPercent: null },
      { key: 'applied', count: 7, conversionPercent: null },
      { key: 'interviewing', count: 3, conversionPercent: 43 },
      { key: 'offer', count: 2, conversionPercent: 67 },
      { key: 'accepted', count: 1, conversionPercent: 50 },
    ]);
  });

  it('calcule la répartition par statut', () => {
    expect(stats.statusBreakdown).toEqual([
      { status: 'draft', count: 1, percent: 13 },
      { status: 'applied', count: 2, percent: 25 },
      { status: 'interviewing', count: 1, percent: 13 },
      { status: 'offer', count: 1, percent: 13 },
      { status: 'accepted', count: 1, percent: 13 },
      { status: 'rejected', count: 2, percent: 25 },
    ]);
  });

  it('compte les entretiens à venir, passés et le total des étapes', () => {
    expect(stats.totalInterviewSteps).toBe(3);
    expect(stats.upcomingInterviews).toBe(1);
    expect(stats.pastInterviews).toBe(2);
  });

  it('calcule l’ancienneté moyenne des candidatures en attente et le délai moyen de relance', () => {
    // applied 17 j + applied 28 j + interviewing 33 j + offer 78 j = 156 / 4
    expect(stats.averagePendingAgeDays).toBe(39);
    // relances : 2026-12-20 (2 j) et 2026-12-18 (0 j)
    expect(stats.averageDaysToNextFollowUp).toBe(1);
  });

  it('calcule les répartitions contrat, entreprise et version de CV', () => {
    expect(KNOWN_CONTRACT_TYPES).toEqual(['cdi', 'freelance']);
    expect(stats.contractBreakdown).toEqual([
      { key: 'cdi', count: 5, percent: 63 },
      { key: 'freelance', count: 2, percent: 25 },
    ]);

    expect(KNOWN_COMPANY_TYPES).toContain('grand_groupe');
    expect(stats.companyTypeBreakdown).toEqual([
      { key: 'startup', count: 2, percent: 25 },
      { key: 'scaleup', count: 1, percent: 13 },
      { key: 'pme', count: 1, percent: 13 },
      { key: 'esn', count: 1, percent: 13 },
      { key: 'grand_groupe', count: 1, percent: 13 },
    ]);

    expect(stats.resumeVersionBreakdown).toEqual([
      { key: 'v2', count: 3, percent: 38 },
      { key: 'v1', count: 2, percent: 25 },
    ]);
  });

  it('calcule le volume mensuel sur les 6 derniers mois (mois courant inclus)', () => {
    expect(stats.monthlyVolume).toEqual([
      { month: '2026-07', count: 1 },
      { month: '2026-08', count: 1 },
      { month: '2026-09', count: 1 },
      { month: '2026-10', count: 1 },
      { month: '2026-11', count: 2 },
      { month: '2026-12', count: 2 },
    ]);
  });
});

describe('trackerStats — dates, statuts exotiques et divisions par zéro', () => {
  it('parse les dates ISO et DD/MM/YYYY et rejette les dates invalides', () => {
    expect(parseApplicationDate('2026-12-18')).toBe(
      parseApplicationDate('18/12/2026')
    );
    expect(parseApplicationDate('5/12/2026')).not.toBeNull();
    expect(parseApplicationDate('31/02/2026')).toBeNull();
    expect(parseApplicationDate('2026-02-30')).toBeNull();
    expect(parseApplicationDate('pas une date')).toBeNull();
    expect(parseApplicationDate('')).toBeNull();
    expect(parseApplicationDate(undefined)).toBeNull();
    expect(parseApplicationDate(null)).toBeNull();
  });

  it('ignore les statuts inconnus et les dates invalides sans planter', () => {
    const stats = computeTrackerStats(
      [
        makeApp({ id: 'ghost', status: 'ghost' as JobApplication['status'] }),
        makeApp({ id: 'missing-status', status: undefined as unknown as JobApplication['status'] }),
        makeApp({ id: 'bad-date', status: 'applied', appliedDate: '2026-02-30' }),
        makeApp({ id: 'empty-date', status: 'applied', appliedDate: '' }),
        makeApp({
          id: 'legacy-dmy',
          status: 'applied',
          appliedDate: '05/12/2026',
        }),
      ],
      NOW
    );

    expect(stats.total).toBe(5);
    expect(stats.unknownStatusCount).toBe(2);
    expect(stats.sent).toBe(3);
    expect(stats.responseRate).toBe(0);
    expect(stats.invalidDateCount).toBe(1);
    // Les trois candidatures de décembre (statut inconnu compris) alimentent le volume ;
    // seule la date héritée DD/MM/YYYY est exploitable pour l'ancienneté.
    expect(stats.monthlyVolume[5]).toEqual({ month: '2026-12', count: 3 });
    // Ancienneté : 13 jours pour le 05/12/2026.
    expect(stats.averagePendingAgeDays).toBe(13);
  });

  it('ne divise jamais par zéro (brouillons seuls, refus seuls, entretiens sans date)', () => {
    const draftsOnly = computeTrackerStats(
      [makeApp({ id: 'd1', status: 'draft' }), makeApp({ id: 'd2', status: 'draft' })],
      NOW
    );
    expect(draftsOnly.sent).toBe(0);
    expect(draftsOnly.responseRate).toBeNull();
    expect(draftsOnly.funnel[1]).toEqual({ key: 'applied', count: 0, conversionPercent: null });
    expect(draftsOnly.funnel[2].conversionPercent).toBeNull();
    expect(draftsOnly.funnel[3].conversionPercent).toBeNull();
    expect(draftsOnly.funnel[4].conversionPercent).toBeNull();

    const rejectedOnly = computeTrackerStats(
      [makeApp({ id: 'r1', status: 'rejected', appliedDate: '2026-11-01' })],
      NOW
    );
    expect(rejectedOnly.responseRate).toBe(100);
    expect(rejectedOnly.rejectedWithoutInterview).toBe(1);
    expect(rejectedOnly.funnel[2]).toEqual({
      key: 'interviewing',
      count: 0,
      conversionPercent: 0,
    });
    expect(rejectedOnly.funnel[3].conversionPercent).toBeNull();
    expect(rejectedOnly.averagePendingAgeDays).toBeNull();

    const undatedSteps = computeTrackerStats(
      [
        makeApp({
          id: 'u1',
          status: 'interviewing',
          appliedDate: '2027-01-05', // date future : ignorée pour l'ancienneté
          interviewSteps: [
            { id: 'p', title: 'Tech', status: 'pending', notes: '' },
            { id: 'c', title: 'RH', status: 'completed', notes: '' },
          ],
          nextFollowUpDate: '2026-12-01', // relance passée : ignorée pour le délai
        }),
      ],
      NOW
    );
    expect(undatedSteps.averagePendingAgeDays).toBeNull();
    expect(undatedSteps.averageDaysToNextFollowUp).toBeNull();
    expect(undatedSteps.upcomingInterviews).toBe(0);
    expect(undatedSteps.pastInterviews).toBe(1);
    expect(undatedSteps.totalInterviewSteps).toBe(2);
  });

  it('arrondit les moyennes à une décimale et ignore les étapes sans tableau', () => {
    const stats = computeTrackerStats(
      [
        makeApp({
          id: 'a1',
          status: 'applied',
          appliedDate: '2026-12-08', // 10 jours
          interviewSteps: undefined as unknown as JobApplication['interviewSteps'],
        }),
        makeApp({ id: 'a2', status: 'applied', appliedDate: '2026-12-09' }), // 9 jours
      ],
      NOW
    );
    expect(stats.averagePendingAgeDays).toBe(9.5);
    expect(stats.totalInterviewSteps).toBe(0);
  });
});
