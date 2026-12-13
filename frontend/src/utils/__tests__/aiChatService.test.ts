import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  AI_ECO_MODE_STORAGE_KEY,
  ECO_MODE_HISTORY_LIMIT,
  buildAiChatSystemPrompt,
  buildChatPromptWithHistory,
  buildCurrentTurnPrompt,
  compactTextForEcoMode,
  formatAttachmentHistorySummary,
  getAiEcoMode,
  restoreClearedChatMessages,
  sendAiChatMessage,
  setAiEcoMode,
  summarizeJsonAndCodeBlocks,
  toChatMessageAttachment,
  type ChatMessage,
} from '../aiChatService';
import type { ProcessedChatAttachment } from '../chatAttachmentService';
import { initialResumeState, type ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('aiChatService', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const sampleResume: ResumeData = {
    ...initialResumeState,
    language: 'fr',
    personalInfo: {
      fullName: 'Alexandre Dupont',
      jobTitle: 'Développeur Full Stack Senior',
      email: 'alex@example.com',
      phone: '0601020304',
      location: 'Paris, France',
    },
    summary: 'Expert React et Spring Boot avec 7 ans d’expérience.',
    skills: [
      { id: '1', name: 'TypeScript' },
      { id: '2', name: 'React' },
      { id: '3', name: 'Java' },
    ],
    experience: [
      {
        id: 'exp-1',
        company: 'Fintech Paris',
        role: 'Lead Dev Front',
        startDate: '2022',
        endDate: '2026',
        current: true,
        description: 'Refonte de la plateforme web.',
      },
    ],
  };

  it('generates system prompt including candidate CV data', () => {
    const prompt = buildAiChatSystemPrompt(sampleResume);
    expect(prompt).toContain('Alexandre Dupont');
    expect(prompt).toContain('Développeur Full Stack Senior');
    expect(prompt).toContain('TypeScript, React, Java');
    expect(prompt).toContain('Fintech Paris');
    expect(prompt).toContain('ESTIMATION SALARIALE & TJM');
  });

  it('incorporates targeted job application context into system prompt', () => {
    const mockApp: JobApplication = {
      id: 'app-1',
      companyName: 'Acme Corp',
      roleTitle: 'Architecte Cloud',
      jobDescription: 'Nous cherchons un Architecte Cloud AWS et Kubernetes.',
      appliedDate: '2026-05-01',
      status: 'interviewing',
      interviewSteps: [],
      salaryExpectation: 80000,
      tjmExpectation: 750,
      contractType: 'freelance',
      companyType: 'scaleup',
    };

    const prompt = buildAiChatSystemPrompt(sampleResume, mockApp);
    expect(prompt).toContain('Acme Corp');
    expect(prompt).toContain('Architecte Cloud');
    expect(prompt).toContain('Kubernetes');
    expect(prompt).toContain('750 €/jour');
    expect(prompt).toContain('80000 € brut/an');
  });

  it('formats chat history correctly into user prompt', () => {
    const history: ChatMessage[] = [
      {
        id: '1',
        role: 'user',
        content: 'Quel est mon point fort ?',
        timestamp: '2026-05-01T10:00:00Z',
      },
      {
        id: '2',
        role: 'assistant',
        content: 'Votre expertise React et Lead Dev.',
        timestamp: '2026-05-01T10:01:00Z',
      },
    ];

    const prompt = buildChatPromptWithHistory(history, 'Et mon salaire ?');
    expect(prompt).toContain('Quel est mon point fort ?');
    expect(prompt).toContain('Votre expertise React et Lead Dev.');
    expect(prompt).toContain('Et mon salaire ?');
  });

  it('handles empty chat history gracefully', () => {
    const prompt = buildChatPromptWithHistory([], 'Question directe');
    expect(prompt).toBe('Question directe');
  });

  it('restores cleared chat messages on Undo without losing new messages or duplicating IDs (US-F20)', () => {
    const previous: ChatMessage[] = [
      { id: 'm1', role: 'user', content: 'Bonjour', timestamp: '2026-12-13T01:00:00Z' },
      { id: 'm2', role: 'assistant', content: 'Salut !', timestamp: '2026-12-13T01:00:01Z' },
    ];

    // Restoring when conversation is still empty
    expect(restoreClearedChatMessages([], previous)).toEqual(previous);

    // Restoring after user sent a follow-up message during the Undo window
    const newer: ChatMessage[] = [
      { id: 'm3', role: 'user', content: 'Nouvelle question', timestamp: '2026-12-13T01:00:05Z' },
    ];
    expect(restoreClearedChatMessages(newer, previous).map((m) => m.id)).toEqual([
      'm1',
      'm2',
      'm3',
    ]);

    // Deduplicates if an ID already exists
    expect(restoreClearedChatMessages([previous[0], newer[0]], previous).map((m) => m.id)).toEqual([
      'm2',
      'm1',
      'm3',
    ]);
  });

  it('enables Eco Mode by default and persists toggle state in localStorage (US-F24)', () => {
    expect(localStorage.getItem(AI_ECO_MODE_STORAGE_KEY)).toBeNull();
    expect(getAiEcoMode()).toBe(true);

    setAiEcoMode(false);
    expect(localStorage.getItem(AI_ECO_MODE_STORAGE_KEY)).toBe('false');
    expect(getAiEcoMode()).toBe(false);

    setAiEcoMode(true);
    expect(localStorage.getItem(AI_ECO_MODE_STORAGE_KEY)).toBe('true');
    expect(getAiEcoMode()).toBe(true);
  });

  it('truncates API history to the last 6 messages in Eco Mode while preserving CV and offer context (US-F24)', () => {
    const history: ChatMessage[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `msg-${idx + 1}`,
      role: idx % 2 === 0 ? 'user' : 'assistant',
      content: `Message historique numéro ${idx + 1}`,
      timestamp: `2026-12-13T03:0${idx}:00Z`,
    }));

    expect(ECO_MODE_HISTORY_LIMIT).toBe(6);

    // Default Eco Mode enabled -> only last 6 messages (5..10) are kept
    const ecoPrompt = buildChatPromptWithHistory(history, 'Question actuelle');
    for (let i = 1; i <= 4; i++) {
      expect(ecoPrompt).not.toContain(`Message historique numéro ${i}\n`);
      expect(ecoPrompt).not.toContain(`Message historique numéro ${i}\r`);
      expect(ecoPrompt).not.toMatch(new RegExp(`Message historique numéro ${i}(?!\\d)`));
    }
    for (let i = 5; i <= 10; i++) {
      expect(ecoPrompt).toContain(`Message historique numéro ${i}`);
    }
    expect(ecoPrompt).toContain('Question actuelle');

    // Eco Mode disabled -> extended history (> 6 messages) is kept
    const standardPrompt = buildChatPromptWithHistory(history, 'Question actuelle', { ecoMode: false });
    for (let i = 1; i <= 10; i++) {
      expect(standardPrompt).toContain(`Message historique numéro ${i}`);
    }

    // System prompt keeps full CV & target job offer context in Eco Mode
    const mockApp: JobApplication = {
      id: 'app-eco',
      companyName: 'EcoTech',
      roleTitle: 'Staff Engineer',
      jobDescription: 'TypeScript, React, Kubernetes et architecture distribuée.',
      appliedDate: '2026-12-13',
      status: 'applied',
      interviewSteps: [],
      salaryExpectation: 85000,
    };
    const sysPrompt = buildAiChatSystemPrompt(sampleResume, mockApp, { ecoMode: true });
    expect(sysPrompt).toContain('Alexandre Dupont');
    expect(sysPrompt).toContain('EcoTech');
    expect(sysPrompt).toContain('Staff Engineer');
    expect(sysPrompt).toContain('Kubernetes');
    expect(sysPrompt).toContain('85000 € brut/an');
  });

  it('replaces old JSON blocks and verbose raw texts with short textual summaries in Eco Mode (US-F24)', () => {
    const largeResumeJson = JSON.stringify(
      {
        personalInfo: { fullName: 'Alexandre Dupont', jobTitle: 'Lead Dev' },
        skills: ['TypeScript', 'React', 'Java', 'Docker', 'Kubernetes'],
        experience: [{ company: 'Fintech Paris', role: 'Lead Dev Front' }],
        education: [{ school: 'EPITA', degree: 'Ingénieur' }],
      },
      null,
      2
    );

    const fencedMsg = `Voici mon profil brut :\n\`\`\`json\n${largeResumeJson}\n\`\`\`\nPeux-tu l'analyser ?`;
    const summarizedFenced = summarizeJsonAndCodeBlocks(fencedMsg, 'fr');
    expect(summarizedFenced).toContain('[Bloc JSON résumé');
    expect(summarizedFenced).toContain('personalInfo');
    expect(summarizedFenced).not.toContain('"EPITA"');
    expect(summarizedFenced.length).toBeLessThan(fencedMsg.length);

    const rawJsonMsg = `Payload envoyé : ${JSON.stringify({
      company: 'Acme',
      role: 'Architect',
      stack: ['AWS', 'Terraform', 'Go', 'Kubernetes', 'Postgres'],
      details: 'Longue description technique structurée en JSON pour tester la détection sans backticks.',
    })} merci !`;
    const summarizedRaw = summarizeJsonAndCodeBlocks(rawJsonMsg, 'fr');
    expect(summarizedRaw).toContain('[Bloc JSON résumé');
    expect(summarizedRaw).toContain('company');
    expect(summarizedRaw).not.toContain('"Postgres"');

    const longRawText = `${'Expérience significative en architecture cloud distribuée et optimisation des coûts. '.repeat(20)}`;
    const compactedText = compactTextForEcoMode(longRawText, { language: 'fr', maxChars: 240 });
    expect(compactedText.length).toBeLessThanOrEqual(240);
    expect(compactedText).toContain('[résumé éco');

    // In buildChatPromptWithHistory, old history messages are summarized while newMessage stays intact
    const history: ChatMessage[] = [
      { id: 'h1', role: 'user', content: fencedMsg, timestamp: '2026-12-13T03:00:00Z' },
      { id: 'h2', role: 'assistant', content: longRawText, timestamp: '2026-12-13T03:01:00Z' },
    ];
    const promptWithEco = buildChatPromptWithHistory(history, 'Nouvelle question précise', { ecoMode: true });
    expect(promptWithEco).toContain('[Bloc JSON résumé');
    expect(promptWithEco).toContain('[résumé éco');
    expect(promptWithEco).toContain('Nouvelle question précise');
    expect(promptWithEco.length).toBeLessThan(fencedMsg.length + longRawText.length);
  });

  it('applies persisted Eco Mode during sendAiChatMessage API requests (US-F24)', async () => {
    localStorage.setItem('gemini_api_key', 'test-key-123');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Réponse concise.' }] } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const history: ChatMessage[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `m-${idx + 1}`,
      role: idx % 2 === 0 ? 'user' : 'assistant',
      content: `Tour #${idx + 1}`,
      timestamp: '2026-12-13T03:00:00Z',
    }));

    const reply = await sendAiChatMessage({
      resumeData: { ...sampleResume, targetJobDescription: 'Poste TypeScript Senior' },
      history,
      userMessage: 'Quel est mon gap principal ?',
      isCloudConnected: false,
    });

    expect(reply).toBe('Réponse concise.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    const sentText: string = body.contents[0].parts[0].text;

    // Preserves CV + offer context
    expect(sentText).toContain('Alexandre Dupont');
    expect(sentText).toContain('Poste TypeScript Senior');
    // Truncated to last 6 messages (3..8), omitting 1 and 2
    expect(sentText).not.toMatch(/Tour #1(?!\d)/);
    expect(sentText).not.toMatch(/Tour #2(?!\d)/);
    expect(sentText).toContain('Tour #3');
    expect(sentText).toContain('Tour #8');
    expect(sentText).toContain('Quel est mon gap principal ?');
  });

  it('sends extracted document text and compressed image inlineData on current turn, then summarizes/purges attachments in Eco Mode rolling history (US-F25)', async () => {
    localStorage.setItem('gemini_api_key', 'test-key-123');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Analyse effectuée.' }] } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const docAttachment: ProcessedChatAttachment = {
      id: 'att-doc-1',
      name: 'offre-staff.pdf',
      kind: 'document',
      extension: 'pdf',
      mimeType: 'application/pdf',
      originalBytes: 180_000,
      processedBytes: 240,
      extractedText: 'Poste Staff Engineer Kubernetes Terraform FinOps Paris 95k',
      extractedChars: 58,
      truncated: false,
      summary: '[Document joint : offre-staff.pdf (PDF, 176 Ko → 58 car.)]',
    };

    const imgAttachment: ProcessedChatAttachment = {
      id: 'att-img-1',
      name: 'capture-offre.png',
      kind: 'image',
      extension: 'png',
      mimeType: 'image/jpeg',
      originalBytes: 1_200_000,
      processedBytes: 85_000,
      width: 1200,
      height: 800,
      dataUrl: 'data:image/jpeg;base64,ZmFrZS1qcGVnLWJhc2U2NA==',
      base64Data: 'ZmFrZS1qcGVnLWJhc2U2NA==',
      summary: '[Image jointe : capture-offre.png (1200×800 px, 83 Ko)]',
    };

    // Turn 1: current turn includes extracted doc text + image inlineData
    await sendAiChatMessage({
      resumeData: sampleResume,
      history: [],
      userMessage: 'Analyse cette offre.',
      attachments: [docAttachment, imgAttachment],
      ecoMode: true,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const turn1Body = JSON.parse(fetchMock.mock.calls[0][1].body);
    const turn1Parts = turn1Body.contents[0].parts;
    expect(turn1Parts[0].text).toContain('Poste Staff Engineer Kubernetes Terraform FinOps Paris 95k');
    expect(turn1Parts[0].text).toContain('capture-offre.png');
    expect(turn1Parts[1]).toEqual({
      inlineData: {
        mimeType: 'image/jpeg',
        data: 'ZmFrZS1qcGVnLWJhc2U2NA==',
      },
    });

    // Stored message metadata strips raw image binaries
    const storedDoc = toChatMessageAttachment(docAttachment);
    const storedImg = toChatMessageAttachment(imgAttachment);
    expect('base64Data' in storedImg).toBe(false);
    expect('dataUrl' in storedImg).toBe(false);

    // Turn 2 in Eco Mode: history summarizes/purges previous turn's attachment payload
    const historyAfterTurn1: ChatMessage[] = [
      {
        id: 'u1',
        role: 'user',
        content: 'Analyse cette offre.',
        timestamp: '2026-12-13T03:05:00Z',
        attachments: [storedDoc, storedImg],
      },
      {
        id: 'a1',
        role: 'assistant',
        content: 'Voici les points clés.',
        timestamp: '2026-12-13T03:05:05Z',
      },
    ];

    await sendAiChatMessage({
      resumeData: sampleResume,
      history: historyAfterTurn1,
      userMessage: 'Quel TJM demander ?',
      ecoMode: true,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const turn2Body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const turn2Parts = turn2Body.contents[0].parts;
    expect(turn2Parts).toHaveLength(1);
    expect(turn2Parts[0].text).not.toContain('Poste Staff Engineer Kubernetes Terraform FinOps Paris 95k');
    expect(turn2Parts[0].text).not.toContain('ZmFrZS1qcGVnLWJhc2U2NA==');
    expect(turn2Parts[0].text).toContain(formatAttachmentHistorySummary(storedDoc, 'fr'));
    expect(turn2Parts[0].text).toContain(formatAttachmentHistorySummary(storedImg, 'fr'));
    expect(turn2Parts[0].text).toContain('Quel TJM demander ?');

    // Standard mode (ecoMode: false) preserves document text in history while still purging image binaries
    const standardHistoryPrompt = buildChatPromptWithHistory(historyAfterTurn1, 'Question suite', {
      ecoMode: false,
      language: 'fr',
    });
    expect(standardHistoryPrompt).toContain('Poste Staff Engineer Kubernetes Terraform FinOps Paris 95k');
    expect(standardHistoryPrompt).toContain('Image jointe purgée');

    // Inline [DOCUMENT JOINT : ...] blocks in raw text are also summarized by compactTextForEcoMode
    const rawInlinePrompt = buildCurrentTurnPrompt('Voici', [docAttachment], 'fr');
    const compactedInline = compactTextForEcoMode(rawInlinePrompt, { language: 'fr', maxChars: 240 });
    expect(compactedInline).toContain('[Document joint résumé');
    expect(compactedInline).not.toContain('FinOps Paris 95k');
  });
});
