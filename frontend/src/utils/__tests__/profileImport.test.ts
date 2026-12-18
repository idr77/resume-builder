// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import {
  fetchGitHubProfile,
  importProfileFromFile,
  normalizeGitHubUsername,
  parseLinkedInCsv,
  parseLinkedInExportFile,
  parseLinkedInZip,
  ProfileImportError,
  type ProfileImportErrorCode,
} from '../profileImport';

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};

const expectErrorCode = async (
  promise: Promise<unknown>,
  code: ProfileImportErrorCode
): Promise<void> => {
  try {
    await promise;
    throw new Error('Expected ProfileImportError to be thrown');
  } catch (err) {
    expect(err).toBeInstanceOf(ProfileImportError);
    expect((err as ProfileImportError).code).toBe(code);
    expect((err as ProfileImportError).name).toBe('ProfileImportError');
  }
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('parseLinkedInZip', () => {
  it('mappe profil, expériences, formations et compétences depuis un export ZIP', () => {
    const profileCsv = [
      '\uFEFFFirst Name,Last Name,Headline,Geo Location,Summary,Email Address,Phone Numbers,Public Profile URL',
      'Jane,Doe,"Senior Engineer, Platform","Paris, France","Building ""great"" tools',
      'across teams",jane@example.com,+33 6 00 00 00 00,https://linkedin.com/in/janedoe',
    ].join('\n');

    const positionsCsv = [
      'Company Name,Title,Description,Location,Started On,Finished On',
      'Acme Corp,Senior Engineer,"Led migration, mentored team",Paris,Jan 2022,',
      'Beta SAS,Engineer,Backend APIs,Lyon,2019,Dec 2021',
    ].join('\n');

    const educationCsv = [
      'School Name,Degree Name,Field Of Study,Start Date,End Date,Notes',
      'University of Paris,Master,Computer Science,2014,2016,"Graduated with honors"',
    ].join('\n');

    const skillsCsv = [
      'Name',
      'TypeScript',
      'React',
      'TypeScript',
      '"Node.js, APIs"',
    ].join('\n');

    const languagesCsv = ['Name,Proficiency', 'French,Native or bilingual', 'English,Professional working'].join('\n');

    const archive = zipSync({
      'Basic_LinkedInDataExport/Profile.csv': strToU8(profileCsv),
      'Basic_LinkedInDataExport/Positions.csv': strToU8(positionsCsv),
      'Basic_LinkedInDataExport/Education.csv': strToU8(educationCsv),
      'Basic_LinkedInDataExport/Skills.csv': strToU8(skillsCsv),
      'Basic_LinkedInDataExport/Languages.csv': strToU8(languagesCsv),
      'Basic_LinkedInDataExport/README.txt': strToU8('ignored'),
    });

    const doc = parseLinkedInZip(toArrayBuffer(archive));

    expect(doc.documentType).toBe('cv');
    expect(doc.personalInfo.fullName).toBe('Jane Doe');
    expect(doc.personalInfo.jobTitle).toBe('Senior Engineer, Platform');
    expect(doc.personalInfo.location).toBe('Paris, France');
    expect(doc.personalInfo.email).toBe('jane@example.com');
    expect(doc.personalInfo.phone).toBe('+33 6 00 00 00 00');
    expect(doc.personalInfo.linkedin).toBe('https://linkedin.com/in/janedoe');
    expect(doc.summary).toContain('Building "great" tools');
    expect(doc.summary).toContain('across teams');

    expect(doc.experiences).toHaveLength(2);
    expect(doc.experiences[0]).toMatchObject({
      company: 'Acme Corp',
      role: 'Senior Engineer',
      location: 'Paris',
      startDate: 'Jan 2022',
      endDate: '',
      current: true,
      description: 'Led migration, mentored team',
    });
    expect(doc.experiences[1]).toMatchObject({
      company: 'Beta SAS',
      role: 'Engineer',
      startDate: '2019',
      endDate: 'Dec 2021',
      current: false,
    });

    expect(doc.education).toEqual([
      {
        school: 'University of Paris',
        degree: 'Master',
        startDate: '2014',
        endDate: '2016',
        description: 'Graduated with honors',
      },
    ]);

    expect(doc.skills).toEqual(['TypeScript', 'React', 'Node.js, APIs']);
    expect(doc.dossierSkills).toEqual(['TypeScript', 'React', 'Node.js, APIs']);
    expect(doc.languages).toEqual([
      { name: 'French', level: 2 },
      { name: 'English', level: 2 },
    ]);
    expect(doc.projects).toEqual([]);
    expect(doc.functionalSkills).toEqual([]);
  });

  it('lève invalidZip pour une archive corrompue', () => {
    const garbage = strToU8('not a zip file');
    expect(() => parseLinkedInZip(toArrayBuffer(garbage))).toThrow(ProfileImportError);
    try {
      parseLinkedInZip(toArrayBuffer(garbage));
    } catch (err) {
      expect((err as ProfileImportError).code).toBe('invalidZip');
    }
  });

  it('lève noLinkedInData quand aucune donnée exploitable n\'est présente', () => {
    const archive = zipSync({
      'export/README.txt': strToU8('hello'),
      'export/Connections.csv': strToU8('First Name,Last Name\nJohn,Smith'),
    });
    expect(() => parseLinkedInZip(toArrayBuffer(archive))).toThrowError(ProfileImportError);
    try {
      parseLinkedInZip(toArrayBuffer(archive));
    } catch (err) {
      expect((err as ProfileImportError).code).toBe('noLinkedInData');
    }
  });
});

describe('parseLinkedInCsv', () => {
  it('parse un Positions.csv simple', () => {
    const csv = [
      'Company Name,Title,Location,Started On,Finished On,Description',
      'Globex,Developer,Remote,2021,Present,Frontend work',
      'Initech,Intern,Paris,2020,2021,Testing',
    ].join('\n');

    const doc = parseLinkedInCsv('Positions.csv', csv);
    expect(doc.experiences).toHaveLength(2);
    expect(doc.experiences[0].current).toBe(true);
    expect(doc.experiences[0].company).toBe('Globex');
    expect(doc.experiences[1].current).toBe(false);
  });

  it('parse un Profile.csv simple et des Skills.csv', () => {
    const profile = parseLinkedInCsv(
      'Profile.csv',
      'First Name,Last Name,Headline,Geo Location,Summary\nAda,Lovelace,Analyst,London,Math enthusiast'
    );
    expect(profile.personalInfo.fullName).toBe('Ada Lovelace');
    expect(profile.personalInfo.jobTitle).toBe('Analyst');
    expect(profile.summary).toBe('Math enthusiast');

    const skills = parseLinkedInCsv('Skills.csv', 'Name\nGo\nRust');
    expect(skills.skills).toEqual(['Go', 'Rust']);
  });

  it('parse un Education.csv simple', () => {
    const education = parseLinkedInCsv(
      'Education.csv',
      'School Name,Degree Name,Start Date,End Date\nMIT,PhD,2010,2014'
    );
    expect(education.education[0]).toMatchObject({
      school: 'MIT',
      degree: 'PhD',
      startDate: '2010',
      endDate: '2014',
    });
  });

  it('lève unsupportedFile pour un CSV non reconnu', () => {
    expect(() => parseLinkedInCsv('unknown.csv', 'Foo,Bar\n1,2')).toThrow(ProfileImportError);
    try {
      parseLinkedInCsv('unknown.csv', 'Foo,Bar\n1,2');
    } catch (err) {
      expect((err as ProfileImportError).code).toBe('unsupportedFile');
    }
  });
});

describe('parseLinkedInExportFile / importProfileFromFile', () => {
  it('valide la taille, le fichier vide et l\'extension', async () => {
    const huge = { size: 10 * 1024 * 1024 + 1, name: 'huge.zip' } as File;
    await expectErrorCode(parseLinkedInExportFile(huge), 'fileTooLarge');

    const empty = new File([], 'empty.zip');
    await expectErrorCode(parseLinkedInExportFile(empty), 'emptyFile');

    const pdf = new File([strToU8('pdf')], 'cv.pdf');
    await expectErrorCode(parseLinkedInExportFile(pdf), 'unsupportedFile');
  });

  it('importe un fichier CSV via importProfileFromFile', async () => {
    const csv = 'Company Name,Title,Location,Started On,Finished On,Description\nGlobex,Dev,Remote,2021,Present,Work';
    const file = new File([csv], 'Positions.csv', { type: 'text/csv' });
    const doc = await importProfileFromFile(file);
    expect(doc.experiences[0].company).toBe('Globex');
  });
});

describe('fetchGitHubProfile', () => {
  const userPayload = {
    login: 'octocat',
    name: 'The Octocat',
    bio: 'Builder of things',
    location: 'San Francisco',
    blog: 'octocat.dev',
    html_url: 'https://github.com/octocat',
  };

  const reposPayload = [
    {
      name: 'alpha',
      description: 'Main project',
      html_url: 'https://github.com/octocat/alpha',
      fork: false,
      language: 'TypeScript',
      topics: ['react', 'web'],
      stargazers_count: 50,
      updated_at: '2025-05-02T10:00:00Z',
      created_at: '2021-01-01T10:00:00Z',
    },
    {
      name: 'beta',
      description: 'Second project',
      html_url: 'https://github.com/octocat/beta',
      fork: false,
      language: 'TypeScript',
      topics: ['cli'],
      stargazers_count: 10,
      updated_at: '2024-03-02T10:00:00Z',
      created_at: '2020-01-01T10:00:00Z',
    },
    {
      name: 'gamma',
      description: 'Third project',
      html_url: 'https://github.com/octocat/gamma',
      fork: false,
      language: 'Go',
      topics: ['web', 'backend'],
      stargazers_count: 5,
      updated_at: '2023-03-02T10:00:00Z',
      created_at: '2019-01-01T10:00:00Z',
    },
    {
      name: 'forked-repo',
      description: 'Fork should be ignored',
      html_url: 'https://github.com/other/forked-repo',
      fork: true,
      language: 'Rust',
      topics: ['forks'],
      stargazers_count: 999,
      updated_at: '2026-01-01T10:00:00Z',
      created_at: '2018-01-01T10:00:00Z',
    },
  ];

  it('normalise le pseudo GitHub', () => {
    expect(normalizeGitHubUsername('  @octocat ')).toBe('octocat');
    expect(normalizeGitHubUsername('https://github.com/octocat/')).toBe('octocat');
    expect(normalizeGitHubUsername('github.com/octocat/repo')).toBe('octocat');
    expect(normalizeGitHubUsername('')).toBe('');
  });

  it('mappe le profil, les compétences et les projets GitHub', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => userPayload })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => reposPayload });
    vi.stubGlobal('fetch', fetchMock);

    const doc = await fetchGitHubProfile('@octocat');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.github.com/users/octocat');
    expect(fetchMock.mock.calls[1][0]).toContain('/users/octocat/repos');

    expect(doc.documentType).toBe('cv');
    expect(doc.personalInfo.fullName).toBe('The Octocat');
    expect(doc.personalInfo.location).toBe('San Francisco');
    expect(doc.personalInfo.portfolio).toBe('https://octocat.dev');
    expect(doc.summary).toBe('Builder of things');
    expect(doc.experiences).toEqual([]);
    expect(doc.education).toEqual([]);
    expect(doc.languages).toEqual([]);
    expect(doc.functionalSkills).toEqual([]);

    // TypeScript (2) avant Go (1), topics dédupliqués et ajoutés ensuite.
    expect(doc.skills.slice(0, 2)).toEqual(['TypeScript', 'Go']);
    expect(doc.skills).toContain('react');
    expect(doc.skills).toContain('cli');
    expect(doc.skills).toContain('backend');
    expect(doc.skills.filter((s) => s === 'web')).toHaveLength(1);
    expect(doc.skills).not.toContain('Rust');
    expect(doc.dossierSkills).toEqual(doc.skills);

    expect(doc.projects).toHaveLength(3);
    expect(doc.projects.map((p) => p.name)).toEqual(['alpha', 'beta', 'gamma']);
    expect(doc.projects[0]).toMatchObject({
      name: 'alpha',
      period: '2025',
      description: 'Main project',
      link: 'https://github.com/octocat/alpha',
      technicalEnvironment: 'TypeScript',
    });
    expect(doc.projects[2].technicalEnvironment).toBe('Go');
  });

  it('utilise le login si le nom est absent et préfixe https au site web', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ login: 'octocat', name: null, bio: null, location: null, blog: 'http://example.com' }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => [] });
    vi.stubGlobal('fetch', fetchMock);

    const doc = await fetchGitHubProfile('octocat');
    expect(doc.personalInfo.fullName).toBe('octocat');
    expect(doc.personalInfo.portfolio).toBe('http://example.com');
    expect(doc.summary).toBe('');
  });

  it('gère 404 -> githubNotFound', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({ message: 'Not Found' }) })
    );
    await expectErrorCode(fetchGitHubProfile('ghost'), 'githubNotFound');
  });

  it('gère 403/429 -> githubRateLimit', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ message: 'rate limit' }) })
    );
    await expectErrorCode(fetchGitHubProfile('octocat'), 'githubRateLimit');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({ message: 'too many' }) })
    );
    await expectErrorCode(fetchGitHubProfile('octocat'), 'githubRateLimit');
  });

  it('gère les erreurs réseau et les autres statuts', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expectErrorCode(fetchGitHubProfile('octocat'), 'githubNetwork');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    );
    await expectErrorCode(fetchGitHubProfile('octocat'), 'fetchFailed');
  });

  it('lève githubNotFound pour un pseudo vide', async () => {
    await expectErrorCode(fetchGitHubProfile('   '), 'githubNotFound');
  });
});
