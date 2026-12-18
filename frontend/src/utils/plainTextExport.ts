import type { Experience, ResumeData } from '../types/resume';
import { getTranslation } from '../i18n/translations';
import { buildResumeExportFileName } from './docxExport';

/**
 * Génération TXT du CV (Lot 11) : sortie brute UTF-8, structurée par sections,
 * sans mise en forme Markdown résiduelle, adaptée aux ATS et à la copie rapide.
 */

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    .trim();
}

function formatDateRange(startDate: string | undefined, endDate: string | undefined): string {
  const start = (startDate ?? '').trim();
  const end = (endDate ?? '').trim();
  if (start && end && end !== start) return `${start} - ${end}`;
  return start || end;
}

function descriptionLines(description: string | undefined): string[] {
  const lines: string[] = [];
  for (const rawLine of (description ?? '').split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const match = rawLine.match(/^(\s*)([-*•])\s+(.*)$/);
    if (match) {
      const indent = match[1].length >= 2 ? '  ' : '';
      lines.push(`${indent}- ${stripInlineMarkdown(match[3])}`);
    } else {
      lines.push(stripInlineMarkdown(rawLine));
    }
  }
  return lines;
}

function headingBlock(title: string): string[] {
  const label = title.toUpperCase();
  return [label, '='.repeat(label.length)];
}

function experienceBlock(exp: Experience): string[] {
  const lines: string[] = [];
  const role = exp.role?.trim();
  if (role) lines.push(role);
  const companyLine = [exp.company?.trim(), exp.location?.trim()].filter(Boolean).join(' - ');
  if (companyLine) lines.push(companyLine);
  const dates = formatDateRange(exp.startDate, exp.endDate);
  if (dates) lines.push(dates);
  lines.push(...descriptionLines(exp.description));

  const missions = (exp.missions ?? []).filter(
    (mission) => mission.title?.trim() || mission.description?.trim() || (mission.tasks ?? []).length > 0
  );
  for (const mission of missions) {
    const title = mission.title?.trim();
    if (title) {
      const period = mission.period?.trim();
      lines.push(`  ${period ? `${title} (${period})` : title}`);
    }
    for (const line of descriptionLines(mission.description)) {
      lines.push(`  ${line.startsWith('- ') ? line : `- ${line}`}`);
    }
    for (const task of mission.tasks ?? []) {
      const taskTitle = task.title?.trim();
      if (taskTitle) lines.push(`  - ${stripInlineMarkdown(taskTitle)}`);
      for (const subtask of task.subtasks ?? []) {
        if (subtask.trim()) lines.push(`    - ${stripInlineMarkdown(subtask)}`);
      }
    }
  }
  return lines;
}

/**
 * Construit le contenu texte brut du CV (accents conservés, séparateurs de sections).
 */
export function buildResumePlainText(rawData: ResumeData): string {
  const data: ResumeData = {
    ...rawData,
    experience: (rawData.experience ?? []).filter((e) => e.showInCv !== false),
    education: (rawData.education ?? []).filter((e) => e.showInCv !== false),
  };
  const tr = getTranslation(data.language);
  const labels = tr.preview.pdfTemplate;
  const dossier = tr.preview.dossier;
  const info = data.personalInfo;

  const blocks: string[][] = [];

  const header: string[] = [];
  const fullName = info.fullName?.trim();
  if (fullName) header.push(fullName);
  const jobTitle = info.jobTitle?.trim();
  if (jobTitle) header.push(jobTitle);
  const contacts = [info.email, info.phone, info.location, info.linkedin, info.portfolio]
    .map((value) => (value ?? '').trim())
    .filter(Boolean);
  if (contacts.length > 0) header.push(contacts.join(' | '));
  if (header.length > 0) blocks.push(header);

  const summary = data.summary?.trim();
  if (summary) {
    blocks.push([...headingBlock(labels.professionalSummary), ...summary.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)]);
  }

  if (data.experience.length > 0) {
    const lines: string[] = [];
    data.experience.forEach((exp, index) => {
      if (index > 0) lines.push('');
      lines.push(...experienceBlock(exp));
    });
    blocks.push([...headingBlock(labels.professionalExperience), ...lines]);
  }

  if (data.education.length > 0) {
    const lines: string[] = [];
    data.education.forEach((edu, index) => {
      if (index > 0) lines.push('');
      const degree = edu.degree?.trim();
      if (degree) lines.push(degree);
      const school = edu.school?.trim();
      if (school) lines.push(school);
      const dates = formatDateRange(edu.startDate, edu.endDate);
      if (dates) lines.push(dates);
      lines.push(...descriptionLines(edu.description));
    });
    blocks.push([...headingBlock(labels.education), ...lines]);
  }

  const skills = (data.skills ?? []).map((skill) => skill.name?.trim()).filter(Boolean);
  if (skills.length > 0) {
    blocks.push([...headingBlock(labels.skills), skills.join(', ')]);
  }

  const languages = (data.resumeLanguages ?? []).filter((lang) => lang.name?.trim());
  if (languages.length > 0) {
    const lines = languages.map((lang) => {
      const level = lang.level === 3 ? labels.levelFluent : lang.level === 2 ? labels.levelIntermediate : labels.levelBasic;
      return `${lang.name.trim()} - ${level}`;
    });
    blocks.push([...headingBlock(labels.languages), ...lines]);
  }

  const projects = (data.projects ?? []).filter(
    (project) => project.name?.trim() || project.description?.trim()
  );
  if (projects.length > 0) {
    const lines: string[] = [];
    projects.forEach((project, index) => {
      if (index > 0) lines.push('');
      const name = project.name?.trim();
      if (name) {
        const period = project.period?.trim();
        lines.push(period ? `${name} (${period})` : name);
      }
      lines.push(...descriptionLines(project.description));
      const link = project.link?.trim();
      if (link) lines.push(link);
      const env = project.technicalEnvironment?.trim();
      if (env) lines.push(env);
    });
    blocks.push([...headingBlock(dossier.projects), ...lines]);
  }

  const interests = (data.interests ?? []).map((interest) => interest.name?.trim()).filter(Boolean);
  if (interests.length > 0) {
    blocks.push([...headingBlock(labels.interests), interests.join(', ')]);
  }

  return blocks.map((block) => block.join('\n')).join('\n\n') + '\n';
}

/**
 * Nom de fichier TXT propre (ex. `CV_Jane_Doe.txt`).
 */
export function buildResumeTxtFileName(data: ResumeData): string {
  return buildResumeExportFileName(data, 'txt');
}
