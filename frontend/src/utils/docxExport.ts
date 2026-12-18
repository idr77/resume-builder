import { zipSync, strToU8 } from 'fflate';
import type { Experience, Mission, ResumeData } from '../types/resume';
import { getTranslation } from '../i18n/translations';

/**
 * Génération DOCX côté client (Lot 11) sans dépendance supplémentaire :
 * `fflate` (déjà utilisé pour lire les .docx importés) assemble une archive
 * OpenXML minimale et valide (`[Content_Types].xml`, `_rels/.rels`,
 * `word/document.xml`, `word/styles.xml`).
 *
 * Le contenu est aligné sur la vue CV du Studio PDF : mêmes filtres
 * (`showInCv`, `pdfFilter` en amont) et mêmes libellés i18n
 * (`preview.pdfTemplate` / `preview.dossier`) pour un rendu FR/EN cohérent.
 */

const INVALID_XML_CHAR_CODES = new Set([0xfffe, 0xffff]);

function stripInvalidXmlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    const isControl = code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d;
    if (!isControl && !INVALID_XML_CHAR_CODES.has(code)) out += value[i];
  }
  return out;
}

/**
 * Échappe une chaîne pour insertion dans un texte ou attribut XML.
 * Supprime au passage les caractères de contrôle interdits en XML 1.0.
 */
export function escapeXml(value: string | undefined | null): string {
  return stripInvalidXmlChars(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

/**
 * Découpe un texte au format Markdown léger (`**gras**`, `*italique*`,
 * `__souligné__`, `_italique_`) en segments stylés, comme le fait le template PDF.
 */
export function parseInlineRuns(text: string): InlineRun[] {
  if (!text) return [];
  const parts = text.split(/(\*\*.*?\*\*|__.*?__|\*.*?\*|_.*?_)/g);
  const runs: InlineRun[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      runs.push({ text: part.slice(2, -2), bold: true });
    } else if (part.startsWith('__') && part.endsWith('__') && part.length >= 4) {
      runs.push({ text: part.slice(2, -2), underline: true });
    } else if (
      ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) &&
      part.length >= 2
    ) {
      runs.push({ text: part.slice(1, -1), italic: true });
    } else {
      runs.push({ text: part });
    }
  }
  return runs.filter((run) => run.text.length > 0);
}

function renderRunXml(run: InlineRun): string {
  const props = [
    run.bold ? '<w:b/>' : '',
    run.italic ? '<w:i/>' : '',
    run.underline ? '<w:u w:val="single"/>' : '',
  ].join('');
  const rPr = props ? `<w:rPr>${props}</w:rPr>` : '';
  return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`;
}

type ParagraphStyle = 'Normal' | 'Title' | 'Subtitle' | 'Heading1' | 'Heading2';

function runsXml(text: string, extra?: Partial<InlineRun>): string {
  const runs = parseInlineRuns(text).map((run) => ({ ...run, ...extra }));
  if (runs.length === 0) {
    return renderRunXml({ text: ' ' });
  }
  return runs.map(renderRunXml).join('');
}

function paragraphXml(
  style: ParagraphStyle,
  text: string,
  options?: { bullet?: 'first' | 'second'; extra?: Partial<InlineRun> }
): string {
  const pPrParts: string[] = [];
  if (style !== 'Normal') {
    pPrParts.push(`<w:pStyle w:val="${style}"/>`);
  }
  if (options?.bullet === 'first') {
    pPrParts.push('<w:ind w:left="360" w:hanging="180"/>');
  } else if (options?.bullet === 'second') {
    pPrParts.push('<w:ind w:left="720" w:hanging="180"/>');
  }
  const pPr = pPrParts.length > 0 ? `<w:pPr>${pPrParts.join('')}</w:pPr>` : '';
  const prefix = options?.bullet ? '• ' : '';
  return `<w:p>${pPr}${runsXml(`${prefix}${text}`, options?.extra)}</w:p>`;
}

function splitLines(text: string | undefined): string[] {
  return (text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);
}

/**
 * Transforme une description multi-lignes en paragraphes : les lignes
 * commençant par `-`, `*` ou `•` deviennent des puces (2 espaces = niveau 2).
 */
export function buildDescriptionXml(description: string | undefined): string {
  const paragraphs: string[] = [];
  for (const rawLine of splitLines(description)) {
    const match = rawLine.match(/^(\s*)([-*•])\s+(.*)$/);
    if (match) {
      const level = Math.floor(match[1].length / 2);
      paragraphs.push(paragraphXml('Normal', match[3].trim(), { bullet: level > 0 ? 'second' : 'first' }));
    } else {
      paragraphs.push(paragraphXml('Normal', rawLine.trim()));
    }
  }
  return paragraphs.join('');
}

function formatDateRange(startDate: string | undefined, endDate: string | undefined): string {
  const start = (startDate ?? '').trim();
  const end = (endDate ?? '').trim();
  if (start && end && end !== start) return `${start} - ${end}`;
  return start || end;
}

function buildMissionXml(mission: Mission): string {
  const parts: string[] = [];
  const title = mission.title?.trim();
  if (title) {
    const period = mission.period?.trim();
    parts.push(paragraphXml('Normal', period ? `${title} (${period})` : title, { extra: { bold: true } }));
  }
  const description = mission.description?.trim();
  if (description) {
    parts.push(buildDescriptionXml(description));
  }
  for (const task of mission.tasks ?? []) {
    const taskTitle = task.title?.trim();
    if (taskTitle) {
      parts.push(paragraphXml('Normal', taskTitle, { bullet: 'first' }));
    }
    for (const subtask of task.subtasks ?? []) {
      const subtaskText = subtask.trim();
      if (subtaskText) {
        parts.push(paragraphXml('Normal', subtaskText, { bullet: 'second' }));
      }
    }
  }
  return parts.join('');
}

function buildExperienceXml(exp: Experience): string {
  const parts: string[] = [];
  const role = exp.role?.trim();
  if (role) parts.push(paragraphXml('Heading2', role));

  const company = exp.company?.trim();
  const location = exp.location?.trim();
  const companyLine = [company, location].filter(Boolean).join(' - ');
  if (companyLine) parts.push(paragraphXml('Normal', companyLine, { extra: { bold: true } }));

  const dates = formatDateRange(exp.startDate, exp.endDate);
  if (dates) parts.push(paragraphXml('Normal', dates, { extra: { italic: true } }));

  parts.push(buildDescriptionXml(exp.description));

  const missions = (exp.missions ?? []).filter(
    (mission) => mission.title?.trim() || mission.description?.trim() || (mission.tasks ?? []).length > 0
  );
  for (const mission of missions) {
    parts.push(buildMissionXml(mission));
  }
  return parts.join('');
}

const DOCX_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function buildContentTypesXml(): string {
  return (
    DOCX_HEADER +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>'
  );
}

function buildRootRelsXml(): string {
  return (
    DOCX_HEADER +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>'
  );
}

function buildDocumentRelsXml(): string {
  return (
    DOCX_HEADER +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>'
  );
}

function buildStylesXml(): string {
  return (
    DOCX_HEADER +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr>' +
    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>' +
    '<w:sz w:val="21"/><w:szCs w:val="21"/>' +
    '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:after="40"/></w:pPr><w:rPr><w:b/><w:sz w:val="52"/><w:szCs w:val="52"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr>' +
    '<w:rPr><w:b/><w:caps/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:keepNext/><w:spacing w:before="140" w:after="40"/><w:outlineLvl w:val="1"/></w:pPr>' +
    '<w:rPr><w:b/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr></w:style>' +
    '</w:styles>'
  );
}

/**
 * Construit le XML `word/document.xml` du CV (texte sélectionnable, ATS-friendly,
 * sans image ni canvas), à partir des données filtrées du Studio PDF.
 */
export function buildDocxDocumentXml(rawData: ResumeData): string {
  const data: ResumeData = {
    ...rawData,
    experience: (rawData.experience ?? []).filter((e) => e.showInCv !== false),
    education: (rawData.education ?? []).filter((e) => e.showInCv !== false),
  };
  const tr = getTranslation(data.language);
  const labels = tr.preview.pdfTemplate;
  const dossier = tr.preview.dossier;

  const body: string[] = [];
  const info = data.personalInfo;

  const fullName = info.fullName?.trim();
  if (fullName) body.push(paragraphXml('Title', fullName));
  const jobTitle = info.jobTitle?.trim();
  if (jobTitle) body.push(paragraphXml('Subtitle', jobTitle));

  const contacts = [info.email, info.phone, info.location, info.linkedin, info.portfolio]
    .map((value) => (value ?? '').trim())
    .filter(Boolean);
  if (contacts.length > 0) {
    body.push(paragraphXml('Normal', contacts.join(' | ')));
  }

  const summary = data.summary?.trim();
  if (summary) {
    body.push(paragraphXml('Heading1', labels.professionalSummary));
    for (const line of splitLines(summary)) {
      body.push(paragraphXml('Normal', line.trim()));
    }
  }

  if (data.experience.length > 0) {
    body.push(paragraphXml('Heading1', labels.professionalExperience));
    for (const exp of data.experience) {
      body.push(buildExperienceXml(exp));
    }
  }

  if (data.education.length > 0) {
    body.push(paragraphXml('Heading1', labels.education));
    for (const edu of data.education) {
      const degree = edu.degree?.trim();
      if (degree) body.push(paragraphXml('Heading2', degree));
      const school = edu.school?.trim();
      if (school) body.push(paragraphXml('Normal', school, { extra: { bold: true } }));
      const dates = formatDateRange(edu.startDate, edu.endDate);
      if (dates) body.push(paragraphXml('Normal', dates, { extra: { italic: true } }));
      body.push(buildDescriptionXml(edu.description));
    }
  }

  const skills = (data.skills ?? []).map((skill) => skill.name?.trim()).filter(Boolean);
  if (skills.length > 0) {
    body.push(paragraphXml('Heading1', labels.skills));
    body.push(paragraphXml('Normal', skills.join(', ')));
  }

  const languages = (data.resumeLanguages ?? []).filter((lang) => lang.name?.trim());
  if (languages.length > 0) {
    body.push(paragraphXml('Heading1', labels.languages));
    for (const lang of languages) {
      const level = lang.level === 3 ? labels.levelFluent : lang.level === 2 ? labels.levelIntermediate : labels.levelBasic;
      body.push(paragraphXml('Normal', `${lang.name.trim()} - ${level}`));
    }
  }

  const projects = (data.projects ?? []).filter(
    (project) => project.name?.trim() || project.description?.trim()
  );
  if (projects.length > 0) {
    body.push(paragraphXml('Heading1', dossier.projects));
    for (const project of projects) {
      const name = project.name?.trim();
      if (name) {
        const period = project.period?.trim();
        body.push(paragraphXml('Heading2', period ? `${name} (${period})` : name));
      }
      body.push(buildDescriptionXml(project.description));
      const link = project.link?.trim();
      if (link) body.push(paragraphXml('Normal', link, { extra: { italic: true } }));
      const env = project.technicalEnvironment?.trim();
      if (env) body.push(paragraphXml('Normal', env));
    }
  }

  const interests = (data.interests ?? []).map((interest) => interest.name?.trim()).filter(Boolean);
  if (interests.length > 0) {
    body.push(paragraphXml('Heading1', labels.interests));
    body.push(paragraphXml('Normal', interests.join(', ')));
  }

  const sectPr =
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="851" w:right="851" w:bottom="851" w:left="851" w:header="720" w:footer="720" w:gutter="0"/>' +
    '</w:sectPr>';

  return (
    DOCX_HEADER +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body.join('')}${sectPr}</w:body>` +
    '</w:document>'
  );
}

/**
 * Retourne les entrées de l'archive ZIP OpenXML du CV.
 */
export function buildDocxEntries(rawData: ResumeData): Record<string, Uint8Array> {
  return {
    '[Content_Types].xml': strToU8(buildContentTypesXml()),
    '_rels/.rels': strToU8(buildRootRelsXml()),
    'word/_rels/document.xml.rels': strToU8(buildDocumentRelsXml()),
    'word/styles.xml': strToU8(buildStylesXml()),
    'word/document.xml': strToU8(buildDocxDocumentXml(rawData)),
  };
}

/**
 * Génère les octets du fichier `.docx` (archive ZIP OpenXML).
 */
export function buildDocxBytes(rawData: ResumeData): Uint8Array {
  return zipSync(buildDocxEntries(rawData), { level: 6 });
}

/**
 * Nom de fichier propre et portable pour un export CV
 * (ex. `CV_Jane_Doe.docx`, `CV_Jean_Dupont.txt`).
 */
export function buildResumeExportFileName(data: ResumeData, extension: 'docx' | 'txt'): string {
  const rawName = (data.personalInfo?.fullName ?? '').trim();
  const cleaned = stripInvalidXmlChars(rawName)
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned ? `CV_${cleaned}.${extension}` : `CV.${extension}`;
}
