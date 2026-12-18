import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import {
  buildDocxBytes,
  buildDocxDocumentXml,
  buildDocxEntries,
  buildResumeExportFileName,
  escapeXml,
  parseInlineRuns,
} from '../docxExport';
import { buildResumePlainText, buildResumeTxtFileName } from '../plainTextExport';
import { filterResumeDataForPdf } from '../pdfFilter';

/**
 * Vérificateur XML minimal : pile de balises (gère auto-fermantes, déclarations,
 * commentaires et CDATA) pour garantir un `word/document.xml` bien formé.
 */
function assertWellFormedXml(xml: string): void {
  const tokens = xml.match(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\/[^>]+>|<[^>]+>/g) ?? [];
  const stack: string[] = [];
  for (const token of tokens) {
    if (token.startsWith('<?') || token.startsWith('<!--') || token.startsWith('<![CDATA[')) continue;
    if (token.startsWith('</')) {
      const name = token.slice(2, -1).trim();
      expect(stack.pop(), `balise fermante inattendue </${name}>`).toBe(name);
    } else if (token.endsWith('/>')) {
      continue;
    } else {
      const name = token.slice(1, -1).trim().split(/\s+/)[0];
      stack.push(name);
    }
  }
  expect(stack).toEqual([]);
}

function createResume(): ResumeData {
  return {
    ...initialResumeState,
    language: 'fr',
    personalInfo: {
      ...initialResumeState.personalInfo,
      fullName: 'Jean Dupont',
      jobTitle: 'Développeur <Full Stack> & QA',
      email: 'jean.dupont@example.com',
      phone: '+33 6 12 34 56 78',
      location: 'Paris, France',
      linkedin: 'linkedin.com/in/jeandupont',
      portfolio: 'jeandupont.dev',
    },
    summary: 'Ingénieur logiciel avec 8 ans d’expérience ≤ 2026.',
    experience: [
      {
        id: 'exp-1',
        company: 'R&D "Solutions" <Paris>',
        role: 'Développeur Senior',
        location: 'Paris',
        startDate: '2020',
        endDate: '2024',
        current: false,
        description: '- Conception d’API **REST** & GraphQL\n- Migration cloud (< 3 mois)\n* Encadrement de 4 développeurs',
        missions: [
          {
            id: 'mis-1',
            title: 'Mission Refonte',
            period: '2021 - 2022',
            description: '- Refonte du portail client',
            tasks: [
              { id: 'task-1', title: 'Audit technique', subtasks: ['Cartographie des flux'] },
            ],
          },
        ],
      },
      {
        id: 'exp-2',
        company: 'Entreprise Masquée',
        role: 'Rôle masqué du CV',
        startDate: '2010',
        endDate: '2012',
        current: false,
        description: '- Ne doit pas apparaître',
        showInCv: false,
      },
    ],
    education: [
      {
        id: 'edu-1',
        school: 'Université Paris-Est',
        degree: 'Master Génie Logiciel',
        startDate: '2012',
        endDate: '2014',
        description: 'Mention très bien.',
      },
      {
        id: 'edu-2',
        school: 'Formation masquée',
        degree: 'Diplôme masqué',
        startDate: '2008',
        endDate: '2010',
        description: '',
        showInCv: false,
      },
    ],
    skills: [
      { id: 'sk-1', name: 'React' },
      { id: 'sk-2', name: 'TypeScript' },
      { id: 'sk-3', name: '   ' },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'Resume Builder',
        period: '2026',
        description: '- Export DOCX/TXT côté client',
        link: 'github.com/idr77/resume-builder',
        technicalEnvironment: 'React 19, TypeScript, fflate',
      },
    ],
    resumeLanguages: [
      { id: 'lang-1', name: 'Français', level: 3 },
      { id: 'lang-2', name: 'Anglais', level: 2 },
    ],
    interests: [
      { id: 'int-1', name: 'Musique' },
      { id: 'int-2', name: '  ' },
    ],
  };
}

describe('docxExport — archive ZIP OpenXML', () => {
  it('produit une archive relisible par fflate avec toutes les parties requises', () => {
    const entries = buildDocxEntries(createResume());
    expect(Object.keys(entries).sort()).toEqual(
      [
        '[Content_Types].xml',
        '_rels/.rels',
        'word/_rels/document.xml.rels',
        'word/styles.xml',
        'word/document.xml',
      ].sort()
    );

    const bytes = buildDocxBytes(createResume());
    // Signature ZIP locale "PK\x03\x04"
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);

    const unzipped = unzipSync(bytes);
    expect(Object.keys(unzipped).sort()).toEqual(Object.keys(entries).sort());
    const documentXml = strFromU8(unzipped['word/document.xml']);
    expect(documentXml).toContain('<w:document');
    expect(documentXml).toContain('</w:document>');

    const contentTypes = strFromU8(unzipped['[Content_Types].xml']);
    expect(contentTypes).toContain('word/document.xml');
    expect(contentTypes).toContain('word/styles.xml');

    const rels = strFromU8(unzipped['_rels/.rels']);
    expect(rels).toContain('Target="word/document.xml"');

    const styles = strFromU8(unzipped['word/styles.xml']);
    expect(styles).toContain('w:styleId="Heading1"');
    expect(styles).toContain('w:styleId="Normal"');
  });

  it('génère un XML bien formé pour toutes les parties', () => {
    const unzipped = unzipSync(buildDocxBytes(createResume()));
    for (const [name, data] of Object.entries(unzipped)) {
      expect(name.endsWith('.xml') || name.endsWith('.rels')).toBe(true);
      assertWellFormedXml(strFromU8(data));
    }
  });

  it('inclut toutes les sections du CV avec les libellés FR', () => {
    const xml = buildDocxDocumentXml(createResume());
    expect(xml).toContain('Jean Dupont');
    expect(xml).toContain('Développeur &lt;Full Stack&gt; &amp; QA');
    expect(xml).toContain('PROFIL PROFESSIONNEL');
    expect(xml).toContain('PARCOURS PROFESSIONNEL');
    expect(xml).toContain('Formation');
    expect(xml).toContain('Compétences');
    expect(xml).toContain('Langues');
    expect(xml).toContain('Projets');
    expect(xml).toContain('Centres d&apos;intérêt');
    expect(xml).toContain('Développeur Senior');
    expect(xml).toContain('R&amp;D &quot;Solutions&quot; &lt;Paris&gt;');
    expect(xml).toContain('2020 - 2024');
    expect(xml).toContain('Master Génie Logiciel');
    expect(xml).toContain('Université Paris-Est');
    expect(xml).toContain('React, TypeScript');
    expect(xml).toContain('Français - Courant');
    expect(xml).toContain('Anglais - Intermédiaire');
    expect(xml).toContain('Resume Builder (2026)');
    expect(xml).toContain('Musique');
    expect(xml).toContain('github.com/idr77/resume-builder');
  });

  it('échappe les caractères spéciaux et conserve les accents et symboles ≤', () => {
    const xml = buildDocxDocumentXml(createResume());
    expect(xml).toContain('expérience ≤ 2026');
    expect(xml).toContain('(&lt; 3 mois)');
    expect(xml).toContain('Conception d’API ');
    expect(xml).toContain('&amp; GraphQL');
    expect(xml).not.toContain('<Full Stack>');
    expect(xml).not.toContain('R&D "Solutions"');
    expect(escapeXml(`a < b & c > d "e" 'f'`)).toBe('a &lt; b &amp; c &gt; d &quot;e&quot; &apos;f&apos;');
    // Caractères de contrôle interdits en XML 1.0 retirés
    expect(escapeXml('ok\u0000\u0007\u000Bvalue')).toBe('okvalue');
  });

  it('masque les expériences et formations showInCv=false et gère missions/tâches', () => {
    const xml = buildDocxDocumentXml(createResume());
    expect(xml).not.toContain('Entreprise Masquée');
    expect(xml).not.toContain('Rôle masqué du CV');
    expect(xml).not.toContain('Formation masquée');
    expect(xml).not.toContain('Diplôme masqué');
    expect(xml).toContain('Mission Refonte (2021 - 2022)');
    expect(xml).toContain('Audit technique');
    expect(xml).toContain('Cartographie des flux');
  });

  it('respecte la sélection de contenu du Studio PDF (pdfFilter)', () => {
    const data = createResume();
    const filtered = filterResumeDataForPdf(data, {
      experienceIds: ['exp-1'],
      projectIds: [],
      educationIds: ['edu-1'],
    });
    const xml = buildDocxDocumentXml(filtered);
    expect(xml).toContain('Développeur Senior');
    expect(xml).not.toContain('Resume Builder');
    expect(xml).toContain('Master Génie Logiciel');
  });

  it('parse les segments Markdown légers en runs stylés', () => {
    expect(parseInlineRuns('Un **gras**, un *italique* et __souligné__')).toEqual([
      { text: 'Un ' },
      { text: 'gras', bold: true },
      { text: ', un ' },
      { text: 'italique', italic: true },
      { text: ' et ' },
      { text: 'souligné', underline: true },
    ]);
  });

  it('produit un nom de fichier propre', () => {
    const data = createResume();
    expect(buildResumeExportFileName(data, 'docx')).toBe('CV_Jean_Dupont.docx');
    expect(buildResumeTxtFileName(data)).toBe('CV_Jean_Dupont.txt');
    expect(
      buildResumeExportFileName(
        { ...data, personalInfo: { ...data.personalInfo, fullName: 'Jean/Luc: Dupont ' } },
        'docx'
      )
    ).toBe('CV_Jean_Luc_Dupont.docx');
    expect(
      buildResumeExportFileName({ ...data, personalInfo: { ...data.personalInfo, fullName: '   ' } }, 'txt')
    ).toBe('CV.txt');
  });
});

describe('plainTextExport — contenu TXT', () => {
  it('génère un texte structuré, accentué et sans Markdown résiduel', () => {
    const txt = buildResumePlainText(createResume());
    expect(txt).toContain('Jean Dupont');
    expect(txt).toContain('Développeur <Full Stack> & QA');
    expect(txt).toContain('jean.dupont@example.com | +33 6 12 34 56 78 | Paris, France');
    expect(txt).toContain('PROFIL PROFESSIONNEL\n====================\nIngénieur logiciel avec 8 ans d’expérience ≤ 2026.');
    expect(txt).toContain('PARCOURS PROFESSIONNEL');
    expect(txt).toContain('Développeur Senior');
    expect(txt).toContain('R&D "Solutions" <Paris> - Paris');
    expect(txt).toContain('2020 - 2024');
    expect(txt).toContain('- Conception d’API REST & GraphQL');
    expect(txt).toContain('- Migration cloud (< 3 mois)');
    expect(txt).toContain('FORMATION');
    expect(txt).toContain('Master Génie Logiciel');
    expect(txt).toContain('COMPÉTENCES\n===========');
    expect(txt).toContain('React, TypeScript');
    expect(txt).toContain('Français - Courant');
    expect(txt).toContain('PROJETS');
    expect(txt).toContain('Resume Builder (2026)');
    expect(txt).toContain("CENTRES D'INTÉRÊT");
    expect(txt).toContain('Musique');
    expect(txt).not.toContain('**');
    expect(txt).not.toContain('Conception d’API **REST**');
    expect(txt.endsWith('\n')).toBe(true);
  });

  it('exclut les éléments showInCv=false et les entrées vides', () => {
    const txt = buildResumePlainText(createResume());
    expect(txt).not.toContain('Entreprise Masquée');
    expect(txt).not.toContain('Diplôme masqué');
    expect(txt).toContain('COMPÉTENCES\n===========\nReact, TypeScript\n');
    expect(txt).not.toContain(', \n');
  });

  it('suit la sélection de contenu filtrée par pdfFilter', () => {
    const filtered = filterResumeDataForPdf(createResume(), {
      experienceIds: ['exp-1'],
      projectIds: [],
      educationIds: [],
    });
    const txt = buildResumePlainText(filtered);
    expect(txt).toContain('Développeur Senior');
    expect(txt).not.toContain('Resume Builder');
    expect(txt).not.toContain('FORMATION');
  });

  it('utilise les libellés EN lorsque le CV est en anglais', () => {
    const txt = buildResumePlainText({ ...createResume(), language: 'en' });
    expect(txt).toContain('PROFESSIONAL SUMMARY');
    expect(txt).toContain('EXPERIENCE');
    expect(txt).toContain('SKILLS');
    expect(txt).toContain('EDUCATION');
    expect(txt).toContain('Français - Fluent');
  });
});
