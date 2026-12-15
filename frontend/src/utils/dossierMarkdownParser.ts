import type {
  Education,
  Experience,
  Mission,
  Project,
  ResumeData,
  ResumeLanguage,
} from '../types/resume';

export interface ParsedDossierResult {
  fullName?: string;
  jobTitle?: string;
  yearsOfExperience?: string;
  location?: string;
  email?: string;
  phone?: string;
  summary?: string;
  skills: string[];
  functionalSkills: string[];
  experiences: Array<{
    company: string;
    role: string;
    startDate: string;
    endDate: string;
    current: boolean;
    location?: string;
    detailedDescription: string;
    technicalEnvironment?: string;
    functionalEnvironment?: string;
    missions?: Array<{
      title: string;
      period?: string;
      description: string;
      tasks?: Array<{
        title: string;
        subtasks?: string[];
      }>;
      technicalEnvironment?: string;
      functionalEnvironment?: string;
    }>;
  }>;
  projects: Array<{
    name: string;
    period?: string;
    description: string;
    technicalEnvironment?: string;
    functionalEnvironment?: string;
  }>;
  education: Array<{
    school: string;
    degree: string;
    startDate: string;
    endDate: string;
    description: string;
  }>;
  languages: Array<{
    name: string;
    level: number;
  }>;
}

export interface DossierImportStats {
  experiencesUpdated: number;
  experiencesAdded: number;
  skillsAdded: number;
  functionalSkillsAdded: number;
  projectsAdded: number;
  educationAdded: number;
  languagesAdded: number;
  summaryUpdated: boolean;
  yearsUpdated: boolean;
}

type SectionKey =
  | 'header'
  | 'summary'
  | 'skills'
  | 'functionalSkills'
  | 'experience'
  | 'projects'
  | 'education'
  | 'languages'
  | 'other';

function normalizeHeading(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifySection(heading: string): SectionKey {
  const norm = normalizeHeading(heading);
  if (
    norm.includes('competences fonctionnelles') ||
    norm.includes('domaines fonctionnels') ||
    norm.includes('functional skills')
  ) {
    return 'functionalSkills';
  }
  if (
    norm.includes('competences') ||
    norm.includes('stack') ||
    norm.includes('technologies') ||
    norm.includes('outils') ||
    norm.includes('skills')
  ) {
    return 'skills';
  }
  if (
    norm.includes('experience') ||
    norm.includes('missions') ||
    norm.includes('parcours professionnel')
  ) {
    return 'experience';
  }
  if (norm.includes('projet') || norm.includes('project')) {
    return 'projects';
  }
  if (
    norm.includes('formation') ||
    norm.includes('diplome') ||
    norm.includes('education') ||
    norm.includes('etudes')
  ) {
    return 'education';
  }
  if (norm.includes('langue') || norm.includes('language')) {
    return 'languages';
  }
  if (
    norm.includes('profil') ||
    norm.includes('synthese') ||
    norm.includes('resume') ||
    norm.includes('presentation') ||
    norm.includes('summary') ||
    norm.includes('a propos')
  ) {
    return 'summary';
  }
  return 'other';
}

const EXACT_PLAIN_HEADINGS: Record<string, SectionKey> = {
  profil: 'summary',
  synthese: 'summary',
  resume: 'summary',
  presentation: 'summary',
  'a propos': 'summary',
  summary: 'summary',
  'competences techniques': 'skills',
  competences: 'skills',
  'technical skills': 'skills',
  skills: 'skills',
  'competences fonctionnelles': 'functionalSkills',
  'functional skills': 'functionalSkills',
  'experiences professionnelles': 'experience',
  'experience professionnelle': 'experience',
  experiences: 'experience',
  'professional experience': 'experience',
  experience: 'experience',
  projets: 'projects',
  'projets personnels': 'projects',
  projects: 'projects',
  formations: 'education',
  formation: 'education',
  diplomes: 'education',
  education: 'education',
  langues: 'languages',
  languages: 'languages',
};

function classifyExactPlainHeading(heading: string): SectionKey {
  const norm = normalizeHeading(heading);
  return EXACT_PLAIN_HEADINGS[norm] || 'other';
}

function stripMarkdownBold(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^\*\*+\s*|\s*\*\*+$/g, '')
    .trim();
}

function splitSkillItems(line: string): string[] {
  const cleaned = stripMarkdownBold(line)
    .replace(/^[-*•]\s*/, '')
    .replace(/^[^:]{2,40}:\s*/, '');
  return cleaned
    .split(/[,;|/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 60);
}

/**
 * Parses a technical/tools environment string (e.g. "Langages : Java 21 | Frameworks : Spring Boot, React")
 * into a flat, deduplicated list of badge labels.
 */
export function parseTechnicalEnvironmentTags(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  const segments = raw.split(/\s*\|\s*/);
  const tags: string[] = [];
  const seen = new Set<string>();

  for (const segment of segments) {
    const withoutCategory = segment.replace(/^[^:]{2,40}:\s*/, '').trim();
    const items = withoutCategory.split(/\s*,\s*/);
    for (const item of items) {
      const cleaned = item.trim();
      if (cleaned.length >= 2 && cleaned.length <= 60) {
        const key = cleaned.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          tags.push(cleaned);
        }
      }
    }
  }
  return tags;
}

/**
 * Splits a single-line task list on commas or semicolons only outside parentheses.
 */
function splitTopLevelTasks(raw: string): string[] {
  const results: string[] = [];
  let depth = 0;
  let current = '';

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;

    if (depth === 0 && (ch === ',' || ch === ';')) {
      const cleaned = current.trim().replace(/\.$/, '').trim();
      if (cleaned) results.push(cleaned);
      current = '';
    } else {
      current += ch;
    }
  }

  const tail = current.trim().replace(/\.$/, '').trim();
  if (tail) results.push(tail);
  return results;
}

function parseDateRange(raw: string): { startDate: string; endDate: string; current: boolean } {
  const cleaned = raw.trim();
  const parts = cleaned.split(/\s*(?:[-–—]|au|à|to)\s*/i);
  if (parts.length >= 2) {
    const startDate = parts[0].trim();
    const endRaw = parts.slice(1).join(' - ').trim();
    const current = /pr[eé]sent|actuel|aujourd|current|en cours/i.test(endRaw);
    return {
      startDate,
      endDate: current ? 'Présent' : endRaw,
      current,
    };
  }
  return { startDate: cleaned, endDate: '', current: false };
}

function parseExperienceHeading(heading: string): {
  company: string;
  role: string;
  startDate: string;
  endDate: string;
  current: boolean;
} {
  let text = stripMarkdownBold(heading).trim();
  let startDate = '';
  let endDate = '';
  let current = false;

  const parenMatch = text.match(/\(([^)]+)\)\s*$/);
  if (parenMatch) {
    const parsedDates = parseDateRange(parenMatch[1]);
    startDate = parsedDates.startDate;
    endDate = parsedDates.endDate;
    current = parsedDates.current;
    text = text.slice(0, parenMatch.index).trim();
  }

  const pipeParts = text.split(/\s*\|\s*/);
  if (pipeParts.length >= 2) {
    const role = pipeParts[0].trim();
    const company = pipeParts[1].trim();
    if (!startDate && pipeParts[2]) {
      const parsedDates = parseDateRange(pipeParts[2]);
      startDate = parsedDates.startDate;
      endDate = parsedDates.endDate;
      current = parsedDates.current;
    }
    return { company, role, startDate, endDate, current };
  }

  const dashParts = text.split(/\s+[—–-]\s+/);
  if (dashParts.length >= 2) {
    const left = dashParts[0].trim();
    const right = dashParts.slice(1).join(' - ').trim();
    const roleKeywords =
      /\b(ing[eé]nieur|consultant|d[eé]veloppeur|architecte|chef|lead|manager|directeur|analyste|technicien|responsable|engineer|developer|senior|junior|stagiaire|alternant|scrum|product)\b/i;
    const leftIsAllCaps = left.length >= 2 && left === left.toUpperCase() && /[A-Z]/.test(left);
    const leftLooksLikeCompany =
      (leftIsAllCaps && !roleKeywords.test(left)) ||
      (!roleKeywords.test(left) && roleKeywords.test(right));

    return {
      company: leftLooksLikeCompany ? left : right,
      role: leftLooksLikeCompany ? right : left,
      startDate,
      endDate,
      current,
    };
  }

  const chezMatch = text.match(/^(.+?)\s+(?:chez|at|@)\s+(.+)$/i);
  if (chezMatch) {
    return {
      role: chezMatch[1].trim(),
      company: chezMatch[2].trim(),
      startDate,
      endDate,
      current,
    };
  }

  return {
    role: text,
    company: '',
    startDate,
    endDate,
    current,
  };
}

/**
 * Parses a Markdown Dossier de Compétences (DC) into structured resume fields.
 */
export function parseDossierMarkdown(markdown: string): ParsedDossierResult {
  const result: ParsedDossierResult = {
    skills: [],
    functionalSkills: [],
    experiences: [],
    projects: [],
    education: [],
    languages: [],
  };

  if (!markdown || !markdown.trim()) {
    return result;
  }

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let currentSection: SectionKey = 'header';
  const summaryLines: string[] = [];

  let currentExp: ParsedDossierResult['experiences'][number] | null = null;
  let currentExpBody: string[] = [];
  let currentMission: NonNullable<ParsedDossierResult['experiences'][number]['missions']>[number] | null = null;
  let currentMissionBody: string[] = [];

  let currentProj: ParsedDossierResult['projects'][number] | null = null;
  let currentProjBody: string[] = [];

  const flushMission = () => {
    if (currentExp && currentMission) {
      currentMission.description = currentMissionBody.join('\n').trim();
      if (
        currentMission.title ||
        currentMission.description ||
        (currentMission.tasks && currentMission.tasks.length > 0)
      ) {
        currentExp.missions = currentExp.missions || [];
        currentExp.missions.push(currentMission);
      }
      currentMission = null;
      currentMissionBody = [];
    }
  };

  const flushExperience = () => {
    flushMission();
    if (currentExp) {
      currentExp.detailedDescription = currentExpBody.join('\n').trim();
      if (
        currentExp.role ||
        currentExp.company ||
        currentExp.detailedDescription ||
        (currentExp.missions && currentExp.missions.length > 0)
      ) {
        result.experiences.push(currentExp);
      }
      currentExp = null;
      currentExpBody = [];
    }
  };

  const flushProject = () => {
    if (currentProj) {
      currentProj.description = currentProjBody.join('\n').trim();
      if (currentProj.name || currentProj.description) {
        result.projects.push(currentProj);
      }
      currentProj = null;
      currentProjBody = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    // H1: Document title
    if (/^#\s+/.test(line) && !/^##/.test(line)) {
      const titleText = stripMarkdownBold(line.replace(/^#\s+/, ''));
      const cleanedTitle = titleText.replace(/^dossier de comp[eé]tences\s*[:—–-]?\s*/i, '').trim();
      if (cleanedTitle && !result.fullName) {
        const parts = cleanedTitle.split(/\s+[—–-]\s+/);
        result.fullName = parts[0].trim();
        if (parts[1] && !result.jobTitle) {
          result.jobTitle = parts[1].trim();
        }
      }
      continue;
    }

    // H2 or exact plain-text main section heading
    const exactPlainSection =
      line.length > 0 &&
      line.length <= 45 &&
      !/^[-*•#]/.test(line) &&
      !line.includes(':')
        ? classifyExactPlainHeading(stripMarkdownBold(line))
        : 'other';

    if ((/^##\s+/.test(line) && !/^###/.test(line)) || exactPlainSection !== 'other') {
      flushExperience();
      flushProject();
      currentSection =
        exactPlainSection !== 'other'
          ? exactPlainSection
          : classifySection(stripMarkdownBold(line.replace(/^##\s+/, '')));
      continue;
    }

    // H3 or plain-text experience heading (e.g. "ALTEN — Consultant expérimenté (02/2025 à 03/2026)")
    const isPlainExpHeading =
      currentSection === 'experience' &&
      !/^[-*•#]/.test(line) &&
      !/^(?:\*\*)?mission\b/i.test(line) &&
      /\(\s*\d{2,4}[^)]*\)\s*$/.test(line) &&
      /\s+[—–-]\s+/.test(line);

    if (/^###\s+/.test(line) || isPlainExpHeading) {
      const subHeading = line.replace(/^###\s+/, '');
      if (currentSection === 'experience') {
        flushExperience();
        const parsed = parseExperienceHeading(subHeading);
        currentExp = {
          ...parsed,
          detailedDescription: '',
        };
      } else if (currentSection === 'projects') {
        flushProject();
        const parenMatch = subHeading.match(/\(([^)]+)\)\s*$/);
        const period = parenMatch ? parenMatch[1].trim() : undefined;
        const name = stripMarkdownBold(
          parenMatch ? subHeading.slice(0, parenMatch.index).trim() : subHeading
        );
        currentProj = {
          name,
          period,
          description: '',
        };
      }
      continue;
    }

    if (!line) {
      if (currentSection === 'experience' && currentExp && currentExpBody.length > 0) {
        currentExpBody.push('');
      } else if (currentSection === 'projects' && currentProj && currentProjBody.length > 0) {
        currentProjBody.push('');
      }
      continue;
    }

    // Header metadata (also applies under "Profil" section)
    if (currentSection === 'header' || currentSection === 'summary') {
      const yearsMatch = line.match(/(?:exp[eé]rience|s[eé]niorit[eé])\s*[:]\s*([^\n|]+)/i);
      if (yearsMatch && !result.yearsOfExperience) {
        result.yearsOfExperience = stripMarkdownBold(yearsMatch[1]);
        continue;
      }
      const roleMatch = line.match(/(?:titre|poste|r[oô]le)\s*[:]\s*([^\n|]+)/i);
      if (roleMatch && !result.jobTitle) {
        result.jobTitle = stripMarkdownBold(roleMatch[1]);
        continue;
      }
      const locMatch = line.match(/(?:localisation|ville|lieu)\s*[:]\s*([^\n|]+)/i);
      if (locMatch && !result.location) {
        result.location = stripMarkdownBold(locMatch[1]);
        continue;
      }
      const nameMatch = line.match(/(?:nom\s*\/\s*pr[eé]nom|nom)\s*[:]\s*([^\n|]+)/i);
      if (nameMatch && !result.fullName) {
        result.fullName = stripMarkdownBold(nameMatch[1]);
        continue;
      }
      if (currentSection === 'header') continue;
    }

    if (currentSection === 'summary') {
      summaryLines.push(rawLine.trim());
      continue;
    }

    if (currentSection === 'skills') {
      const items = splitSkillItems(line);
      result.skills.push(...items);
      continue;
    }

    if (currentSection === 'functionalSkills') {
      const items = splitSkillItems(line);
      result.functionalSkills.push(...items);
      continue;
    }

    if (currentSection === 'experience' && currentExp) {
      const strippedLine = stripMarkdownBold(line.replace(/^#{1,4}\s+/, ''));
      const isMetadataLine =
        /^(?:[-*•]\s*)?(?:\*\*)?(?:environnement\s+(?:technique|fonctionnel)|outils\s*&\s*environnement|contexte\s+fonctionnel|p[eé]riode|dates?|points?\s+cl[eé]s?)(?:\*\*)?\s*[:]/i.test(
          line
        );

      // "Points clés : ..." belongs to the experience context, not the last mission
      if (/^(?:[-*•]\s*)?(?:\*\*)?points?\s+cl[eé]s?(?:\*\*)?\s*[:]/i.test(line)) {
        flushMission();
        currentExpBody.push(rawLine.trimEnd());
        continue;
      }

      // Inline bold mission: "* **Title** (tools or period) : task 1, task 2"
      const inlineBoldMissionMatch =
        !isMetadataLine &&
        line.match(/^(?:[-*•]\s*)?\*\*([^*]+)\*\*\s*(?:\(([^)]+)\))?\s*[:]\s*(.+)$/);

      if (inlineBoldMissionMatch) {
        flushMission();
        const rawTitle = inlineBoldMissionMatch[1].replace(/:\s*$/, '').trim();
        const parenContent = inlineBoldMissionMatch[2]?.trim();
        const inlineBody = inlineBoldMissionMatch[3].trim();
        const looksLikePeriod =
          Boolean(parenContent) &&
          /(?:\d{4}|\d{2}\/\d{4}|janv|f[eé]v|mar|avr|mai|juin|juil|ao[uû]t|sept|oct|nov|d[eé]c|pr[eé]sent)/i.test(
            parenContent || ''
          );
        const parsedTasks = splitTopLevelTasks(stripMarkdownBold(inlineBody)).map((t) => ({
          title: t,
          subtasks: [],
        }));

        currentMission = {
          title: rawTitle,
          period: looksLikePeriod ? parenContent : undefined,
          description: '',
          tasks: parsedTasks,
          technicalEnvironment: !looksLikePeriod && parenContent ? parenContent : undefined,
        };
        continue;
      }

      const isStandaloneBoldHeading =
        /^(?:[-*•]\s*)?\*\*[^*]+\*\*\s*(?:\([^)]+\))?\s*[:.]?\s*$/.test(line) && !isMetadataLine;
      const isShortColonHeading =
        !/^[-*•#]/.test(line) &&
        !isMetadataLine &&
        line.length <= 90 &&
        /[:]\s*$/.test(line) &&
        !/[.!?]$/.test(line.slice(0, -1));
      const isMissionHeading =
        !isMetadataLine &&
        (/^####\s+/.test(line) ||
          /^(?:[-*•]\s*)?\*\*mission\b/i.test(line) ||
          /^mission\s+(?:chez|à|au|en|pour|:|\(|[-–—])/i.test(strippedLine) ||
          isStandaloneBoldHeading ||
          isShortColonHeading);

      if (isMissionHeading) {
        flushMission();
        const cleanedHeading = strippedLine.replace(/:\s*$/, '').trim();
        const parenMatch = cleanedHeading.match(/\(([^)]+)\)\s*$/);
        const period = parenMatch ? parenMatch[1].trim() : undefined;
        const title = (
          parenMatch ? cleanedHeading.slice(0, parenMatch.index).trim() : cleanedHeading
        ).replace(/^[-*•]\s*/, '');
        currentMission = {
          title,
          period,
          description: '',
          tasks: [],
        };
        continue;
      }

      const techEnvMatch = line.match(
        /^(?:[-*•]\s*)?(?:\*\*)?(?:environnement technique|outils\s*&\s*environnement)(?:\*\*)?\s*[:]\s*(.+)$/i
      );
      if (techEnvMatch) {
        if (currentMission) {
          currentMission.technicalEnvironment = stripMarkdownBold(techEnvMatch[1]);
        } else {
          currentExp.technicalEnvironment = stripMarkdownBold(techEnvMatch[1]);
        }
        continue;
      }
      const funcEnvMatch = line.match(
        /^(?:[-*•]\s*)?(?:\*\*)?(?:environnement fonctionnel|contexte fonctionnel)(?:\*\*)?\s*[:]\s*(.+)$/i
      );
      if (funcEnvMatch) {
        if (currentMission) {
          currentMission.functionalEnvironment = stripMarkdownBold(funcEnvMatch[1]);
        } else {
          currentExp.functionalEnvironment = stripMarkdownBold(funcEnvMatch[1]);
        }
        continue;
      }
      const datesMatch = line.match(/^(?:[-*•]\s*)?(?:\*\*)?(?:p[eé]riode|dates?)(?:\*\*)?\s*[:]\s*(.+)$/i);
      if (datesMatch && !currentExp.startDate && !currentMission) {
        const parsedDates = parseDateRange(stripMarkdownBold(datesMatch[1]));
        currentExp.startDate = parsedDates.startDate;
        currentExp.endDate = parsedDates.endDate;
        currentExp.current = parsedDates.current;
        continue;
      }

      if (currentMission) {
        const indentMatch = rawLine.match(/^(\s*)/);
        const indent = indentMatch ? indentMatch[1].length : 0;
        const bulletMatch = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
        if (bulletMatch) {
          const itemText = stripMarkdownBold(bulletMatch[1]);
          currentMission.tasks = currentMission.tasks || [];
          if (indent >= 2 && currentMission.tasks.length > 0) {
            const lastTask = currentMission.tasks[currentMission.tasks.length - 1];
            lastTask.subtasks = lastTask.subtasks || [];
            lastTask.subtasks.push(itemText);
          } else {
            currentMission.tasks.push({ title: itemText, subtasks: [] });
          }
        } else {
          currentMissionBody.push(rawLine.trimEnd());
        }
      } else {
        currentExpBody.push(rawLine.trimEnd());
      }
      continue;
    }

    if (currentSection === 'projects' && currentProj) {
      const techEnvMatch = line.match(/^(?:[-*•]\s*)?(?:\*\*)?environnement technique(?:\*\*)?\s*[:]\s*(.+)$/i);
      if (techEnvMatch) {
        currentProj.technicalEnvironment = stripMarkdownBold(techEnvMatch[1]);
        continue;
      }
      const funcEnvMatch = line.match(/^(?:[-*•]\s*)?(?:\*\*)?environnement fonctionnel(?:\*\*)?\s*[:]\s*(.+)$/i);
      if (funcEnvMatch) {
        currentProj.functionalEnvironment = stripMarkdownBold(funcEnvMatch[1]);
        continue;
      }
      currentProjBody.push(rawLine.trimEnd());
      continue;
    }

    if (currentSection === 'education') {
      let cleaned = stripMarkdownBold(line.replace(/^[-*•]\s*/, ''));
      let extractedYear = '';
      const yearPrefixMatch = cleaned.match(/^(\d{4}(?:\s*[-–—]\s*\d{4})?)\s*[:]\s*(.+)$/);
      if (yearPrefixMatch) {
        extractedYear = yearPrefixMatch[1].trim();
        cleaned = yearPrefixMatch[2].trim();
      }
      const parts = cleaned.split(/\s+[—–-]\s+|\s*\|\s*/);
      if (parts.length >= 2) {
        result.education.push({
          degree: parts[0].trim(),
          school: parts[1].trim(),
          startDate: '',
          endDate: parts[2] ? parts[2].trim() : extractedYear,
          description: '',
        });
      } else if (cleaned) {
        result.education.push({
          degree: cleaned,
          school: '',
          startDate: '',
          endDate: extractedYear,
          description: '',
        });
      }
      continue;
    }

    if (currentSection === 'languages') {
      const cleaned = stripMarkdownBold(line.replace(/^[-*•]\s*/, ''));
      const parts = cleaned.split(/\s*[:—–-]\s*/);
      const name = parts[0]?.trim();
      if (name) {
        const levelText = (parts[1] || '').toLowerCase();
        let level = 2;
        if (/natif|bilingue|courant|c1|c2|fluent|native/.test(levelText)) level = 3;
        else if (/notions|d[eé]butant|a1|a2|basic/.test(levelText)) level = 1;
        result.languages.push({ name, level });
      }
      continue;
    }
  }

  flushExperience();
  flushProject();

  if (summaryLines.length > 0) {
    result.summary = summaryLines.join('\n').trim();
  }

  // Deduplicate skills
  result.skills = Array.from(new Set(result.skills));
  result.functionalSkills = Array.from(new Set(result.functionalSkills));

  return result;
}

function normKey(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isFuzzyMatch(a: string, b: string): boolean {
  const na = normKey(a);
  const nb = normKey(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 4 && nb.length >= 4 && (na.includes(nb) || nb.includes(na))) return true;
  return false;
}

/**
 * Merges a parsed Markdown Dossier de Compétences into an existing ResumeData profile
 * without destroying existing data.
 */
export function mergeDossierIntoResume(
  current: ResumeData,
  parsed: ParsedDossierResult
): { next: ResumeData; stats: DossierImportStats } {
  const stats: DossierImportStats = {
    experiencesUpdated: 0,
    experiencesAdded: 0,
    skillsAdded: 0,
    functionalSkillsAdded: 0,
    projectsAdded: 0,
    educationAdded: 0,
    languagesAdded: 0,
    summaryUpdated: false,
    yearsUpdated: false,
  };

  const nextPersonalInfo = { ...current.personalInfo };
  if (!nextPersonalInfo.fullName && parsed.fullName) nextPersonalInfo.fullName = parsed.fullName;
  if (!nextPersonalInfo.jobTitle && parsed.jobTitle) nextPersonalInfo.jobTitle = parsed.jobTitle;
  if (!nextPersonalInfo.location && parsed.location) nextPersonalInfo.location = parsed.location;
  if (parsed.yearsOfExperience && !nextPersonalInfo.yearsOfExperience) {
    nextPersonalInfo.yearsOfExperience = parsed.yearsOfExperience;
    stats.yearsUpdated = true;
  }

  let nextSummary = current.summary;
  if (parsed.summary && !current.summary?.trim()) {
    nextSummary = parsed.summary;
    stats.summaryUpdated = true;
  }

  // Merge technical skills into dossierSkills (keeping CV skills concise and untouched)
  const currentDossierSkills = current.dossierSkills || [];
  const existingDossierSkillKeys = new Set(currentDossierSkills.map(normKey));
  const addedDossierSkills: string[] = [];
  for (const skillName of parsed.skills) {
    const key = normKey(skillName);
    if (key && !existingDossierSkillKeys.has(key)) {
      existingDossierSkillKeys.add(key);
      addedDossierSkills.push(skillName);
    }
  }
  stats.skillsAdded = addedDossierSkills.length;

  // Merge functional skills
  const currentFunc = current.functionalSkills || [];
  const existingFuncKeys = new Set(currentFunc.map(normKey));
  const addedFunc: string[] = [];
  for (const f of parsed.functionalSkills) {
    const key = normKey(f);
    if (!existingFuncKeys.has(key)) {
      existingFuncKeys.add(key);
      addedFunc.push(f);
    }
  }
  stats.functionalSkillsAdded = addedFunc.length;

  // Merge experiences
  const nextExperiences: Experience[] = current.experience.map((exp) => ({ ...exp }));
  for (const parsedExp of parsed.experiences) {
    const matchIdx = nextExperiences.findIndex((existing) => {
      if (parsedExp.company && existing.company && isFuzzyMatch(existing.company, parsedExp.company)) {
        return true;
      }
      if (parsedExp.role && existing.role && isFuzzyMatch(existing.role, parsedExp.role)) {
        return true;
      }
      return false;
    });

    if (matchIdx >= 0) {
      const target = nextExperiences[matchIdx];
      let changed = false;
      if (parsedExp.detailedDescription && !target.detailedDescription) {
        target.detailedDescription = parsedExp.detailedDescription;
        changed = true;
      }
      if (parsedExp.technicalEnvironment && !target.technicalEnvironment) {
        target.technicalEnvironment = parsedExp.technicalEnvironment;
        changed = true;
      }
      if (parsedExp.functionalEnvironment && !target.functionalEnvironment) {
        target.functionalEnvironment = parsedExp.functionalEnvironment;
        changed = true;
      }
      if (parsedExp.missions && parsedExp.missions.length > 0) {
        const existingMissions = target.missions || [];
        const existingTitles = new Set(existingMissions.map((m) => normKey(m.title)));
        const addedMissions: Mission[] = [];
        for (const m of parsedExp.missions) {
          if (!existingTitles.has(normKey(m.title))) {
            existingTitles.add(normKey(m.title));
            addedMissions.push({
              id: `mission-dc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              title: m.title,
              period: m.period,
              description: m.description,
              tasks: m.tasks?.map((t) => ({
                id: `task-dc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                title: t.title,
                subtasks: t.subtasks,
              })),
              technicalEnvironment: m.technicalEnvironment,
              functionalEnvironment: m.functionalEnvironment,
            });
          }
        }
        if (addedMissions.length > 0) {
          target.missions = [...existingMissions, ...addedMissions];
          changed = true;
        }
      }
      if (changed) stats.experiencesUpdated += 1;
    } else {
      nextExperiences.push({
        id: `exp-dc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        company: parsedExp.company || 'Entreprise',
        role: parsedExp.role || 'Consultant',
        location: parsedExp.location || '',
        startDate: parsedExp.startDate || '',
        endDate: parsedExp.endDate || '',
        current: parsedExp.current,
        description: parsedExp.detailedDescription,
        detailedDescription: parsedExp.detailedDescription,
        technicalEnvironment: parsedExp.technicalEnvironment,
        functionalEnvironment: parsedExp.functionalEnvironment,
        missions: parsedExp.missions?.map((m) => ({
          id: `mission-dc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: m.title,
          period: m.period,
          description: m.description,
          tasks: m.tasks?.map((t) => ({
            id: `task-dc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: t.title,
            subtasks: t.subtasks,
          })),
          technicalEnvironment: m.technicalEnvironment,
          functionalEnvironment: m.functionalEnvironment,
        })),
        showInCv: current.experience.length === 0,
      });
      stats.experiencesAdded += 1;
    }
  }

  // Merge projects
  const currentProjects = current.projects || [];
  const existingProjKeys = new Set(currentProjects.map((p) => normKey(p.name)));
  const addedProjects: Project[] = [];
  for (const p of parsed.projects) {
    if (!existingProjKeys.has(normKey(p.name))) {
      existingProjKeys.add(normKey(p.name));
      addedProjects.push({
        id: `proj-dc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: p.name,
        period: p.period,
        description: p.description,
        technicalEnvironment: p.technicalEnvironment,
        functionalEnvironment: p.functionalEnvironment,
      });
    }
  }
  stats.projectsAdded = addedProjects.length;

  // Merge education (fuzzy match on degree, school+year, or year+keyword overlap to avoid duplicates)
  const isSameEducation = (
    existing: Education,
    incoming: ParsedDossierResult['education'][number]
  ): boolean => {
    if (isFuzzyMatch(existing.degree, incoming.degree)) return true;
    const sameEndYear =
      Boolean(existing.endDate && incoming.endDate) &&
      (existing.endDate.includes(incoming.endDate) || incoming.endDate.includes(existing.endDate));
    if (sameEndYear) {
      if (existing.school && incoming.school && isFuzzyMatch(existing.school, incoming.school)) {
        return true;
      }
      const existingTokens = new Set(normKey(existing.degree).split(' ').filter((w) => w.length >= 4));
      const incomingTokens = normKey(incoming.degree).split(' ').filter((w) => w.length >= 4);
      if (incomingTokens.some((t) => existingTokens.has(t))) {
        return true;
      }
    }
    return false;
  };

  const addedEdu: Education[] = [];
  for (const e of parsed.education) {
    const alreadyExists = current.education.some((existing) => isSameEducation(existing, e));
    if (!alreadyExists) {
      addedEdu.push({
        id: `edu-dc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        school: e.school,
        degree: e.degree,
        startDate: e.startDate,
        endDate: e.endDate,
        description: e.description,
        showInCv: current.education.length === 0,
      });
    }
  }
  stats.educationAdded = addedEdu.length;

  // Merge languages
  const existingLangKeys = new Set(current.resumeLanguages.map((l) => normKey(l.name)));
  const addedLangs: ResumeLanguage[] = [];
  for (const l of parsed.languages) {
    if (!existingLangKeys.has(normKey(l.name))) {
      existingLangKeys.add(normKey(l.name));
      addedLangs.push({
        id: `lang-dc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: l.name,
        level: l.level,
      });
    }
  }
  stats.languagesAdded = addedLangs.length;

  return {
    next: {
      ...current,
      personalInfo: nextPersonalInfo,
      summary: nextSummary,
      skills: current.skills,
      dossierSkills: [...currentDossierSkills, ...addedDossierSkills],
      functionalSkills: [...currentFunc, ...addedFunc],
      experience: nextExperiences,
      projects: [...currentProjects, ...addedProjects],
      education: [...current.education, ...addedEdu],
      resumeLanguages: [...current.resumeLanguages, ...addedLangs],
    },
    stats,
  };
}

/**
 * Converts a structured ResumeData profile into a clean Markdown Dossier de Compétences (DC).
 */
export function resumeToDossierMarkdown(resume: ResumeData): string {
  const isFr = resume.language === 'fr';
  const lines: string[] = [];

  lines.push(`# ${isFr ? 'Dossier de Compétences' : 'Skills Dossier'} — ${resume.personalInfo.fullName || 'Candidat'}`);
  if (resume.personalInfo.jobTitle) {
    lines.push(`**${isFr ? 'Titre' : 'Title'} :** ${resume.personalInfo.jobTitle}`);
  }
  if (resume.personalInfo.yearsOfExperience) {
    lines.push(`**${isFr ? 'Expérience' : 'Experience'} :** ${resume.personalInfo.yearsOfExperience}`);
  }
  if (resume.personalInfo.location) {
    lines.push(`**${isFr ? 'Localisation' : 'Location'} :** ${resume.personalInfo.location}`);
  }
  lines.push('');

  if (resume.summary?.trim()) {
    lines.push(`## ${isFr ? 'Synthèse' : 'Summary'}`);
    lines.push(resume.summary.trim());
    lines.push('');
  }

  const techSkillsList =
    resume.dossierSkills && resume.dossierSkills.length > 0
      ? resume.dossierSkills
      : resume.skills.map((s) => s.name);

  if (techSkillsList.length > 0) {
    lines.push(`## ${isFr ? 'Compétences Techniques' : 'Technical Skills'}`);
    lines.push(techSkillsList.join(', '));
    lines.push('');
  }

  if (resume.functionalSkills && resume.functionalSkills.length > 0) {
    lines.push(`## ${isFr ? 'Compétences Fonctionnelles' : 'Functional Skills'}`);
    for (const fs of resume.functionalSkills) {
      lines.push(`- ${fs}`);
    }
    lines.push('');
  }

  if (resume.experience.length > 0) {
    lines.push(`## ${isFr ? 'Expériences Professionnelles' : 'Professional Experience'}`);
    for (const exp of resume.experience) {
      const dates = `${exp.startDate} - ${exp.current ? (isFr ? 'Présent' : 'Present') : exp.endDate}`;
      lines.push(`### ${exp.role} — ${exp.company} (${dates})`);
      const desc = exp.detailedDescription || exp.description;
      if (desc?.trim()) lines.push(desc.trim());
      if (exp.technicalEnvironment?.trim()) {
        lines.push(`- **${isFr ? 'Outils & Environnement' : 'Tools & Environment'} :** ${exp.technicalEnvironment.trim()}`);
      }
      if (exp.functionalEnvironment?.trim()) {
        lines.push(`- **${isFr ? 'Contexte fonctionnel' : 'Functional context'} :** ${exp.functionalEnvironment.trim()}`);
      }
      if (exp.missions && exp.missions.length > 0) {
        for (const m of exp.missions) {
          lines.push(`#### ${m.title}${m.period ? ` (${m.period})` : ''}`);
          if (m.description?.trim()) lines.push(m.description.trim());
          if (m.tasks && m.tasks.length > 0) {
            for (const task of m.tasks) {
              lines.push(`- ${task.title}`);
              if (task.subtasks && task.subtasks.length > 0) {
                for (const sub of task.subtasks) {
                  lines.push(`  - ${sub}`);
                }
              }
            }
          }
          if (m.technicalEnvironment?.trim()) {
            lines.push(`- **${isFr ? 'Outils & Environnement' : 'Tools & Environment'} :** ${m.technicalEnvironment.trim()}`);
          }
          if (m.functionalEnvironment?.trim()) {
            lines.push(`- **${isFr ? 'Contexte fonctionnel' : 'Functional context'} :** ${m.functionalEnvironment.trim()}`);
          }
        }
      }
      lines.push('');
    }
  }

  if (resume.projects && resume.projects.length > 0) {
    lines.push(`## ${isFr ? 'Projets' : 'Projects'}`);
    for (const proj of resume.projects) {
      lines.push(`### ${proj.name}${proj.period ? ` (${proj.period})` : ''}`);
      if (proj.description?.trim()) lines.push(proj.description.trim());
      if (proj.technicalEnvironment?.trim()) {
        lines.push(`- **${isFr ? 'Outils & Environnement' : 'Tools & Environment'} :** ${proj.technicalEnvironment.trim()}`);
      }
      if (proj.functionalEnvironment?.trim()) {
        lines.push(`- **${isFr ? 'Contexte fonctionnel' : 'Functional context'} :** ${proj.functionalEnvironment.trim()}`);
      }
      lines.push('');
    }
  }

  if (resume.education.length > 0) {
    lines.push(`## ${isFr ? 'Formations' : 'Education'}`);
    for (const edu of resume.education) {
      lines.push(`- ${edu.degree}${edu.school ? ` — ${edu.school}` : ''}${edu.endDate ? ` (${edu.endDate})` : ''}`);
    }
    lines.push('');
  }

  if (resume.resumeLanguages.length > 0) {
    lines.push(`## ${isFr ? 'Langues' : 'Languages'}`);
    for (const lang of resume.resumeLanguages) {
      lines.push(`- ${lang.name}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}
