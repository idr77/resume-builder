import type { Education, Experience, ResumeLanguage } from '../../../types/resume';
import { getTranslation } from '../../../i18n/translations';

export type FormTranslation = ReturnType<typeof getTranslation>['form'];
export type ArrayField = 'experience' | 'education' | 'resumeLanguages';
export type ArrayItem = Experience | Education | ResumeLanguage;
