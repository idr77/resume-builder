export interface PersonalInfo {
  fullName: string;
  jobTitle: string;
  email: string;
  phone: string;
  location: string;
  linkedin?: string;
  portfolio?: string;
  photoUrl?: string; // Newly added
  yearsOfExperience?: string; // For Dossier de compétences (e.g. "9 ans")
}

export interface MissionTask {
  id: string;
  title: string;
  subtasks?: string[];
}

export interface Mission {
  id: string;
  title: string;
  period?: string;
  description: string;
  tasks?: MissionTask[];
  technicalEnvironment?: string;
  functionalEnvironment?: string;
}

export interface Experience {
  id: string; // Unique identifier for mapping
  company: string;
  role: string;
  location?: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
  detailedDescription?: string; // Description détaillée pour le Dossier de compétences
  technicalEnvironment?: string; // Environnement technique / Outils & Méthodes
  functionalEnvironment?: string; // Environnement fonctionnel / Contexte métier
  missions?: Mission[]; // Sous-missions détaillées au sein d'une même expérience (ESN / Conseil)
  showInCv?: boolean; // Si false, visible uniquement dans l'éditeur et le DC (pas dans le CV PDF)
}

export interface Project {
  id: string;
  name: string;
  period?: string;
  description: string;
  technicalEnvironment?: string;
  functionalEnvironment?: string;
  link?: string;
}

export interface Education {
  id: string;
  school: string;
  degree: string;
  startDate: string;
  endDate: string;
  description: string;
  showInCv?: boolean; // Si false, visible uniquement dans l'éditeur et le DC (pas dans le CV PDF)
}

export interface Skill {
  id: string;
  name: string;
}

export interface Interest {
  id: string;
  name: string;
}

export interface ResumeLanguage {
  id: string;
  name: string;
  level: number; // 1 to 3
}

export type Language = 'en' | 'fr';

export type MarketProfile = 'fr' | 'international';

export interface ResumeStyleSettings {
  template: 'classic' | 'modern' | 'executive';
  themeColor: 'slate' | 'navy' | 'emerald' | 'indigo' | 'burgundy';
  fontFamily: 'Helvetica' | 'Times-Roman' | 'Courier';
  fontSize: 'small' | 'medium' | 'large';
  /** Affiche la photo du CV (défaut rétrocompatible : true, masquée par défaut en profil international). */
  showPhoto?: boolean;
  /** Profil marché ciblé (défaut rétrocompatible : 'fr'). */
  marketProfile?: MarketProfile;
}

export interface ResumeData {
  language: Language;
  personalInfo: PersonalInfo;
  summary: string;
  experience: Experience[];
  education: Education[];
  skills: Skill[];
  dossierSkills?: string[]; // Compétences techniques exhaustives (Dossier de compétences, n'encombre pas le CV)
  functionalSkills?: string[]; // Compétences fonctionnelles (Dossier de compétences)
  projects?: Project[]; // Projets personnels / universitaires (Dossier de compétences)
  resumeLanguages: ResumeLanguage[];
  interests: Interest[]; // Newly added
  targetJobDescription?: string; // Newly added for ATS Optimizer
  targetJobTitle?: string; // Detected job title imported from a URL (ATS Optimizer)
  coverLetter?: string; // Motivation letter text
  styleSettings?: ResumeStyleSettings; // Newly added for templates
}

const defaultStyleSettings: NonNullable<ResumeData['styleSettings']> = {
  template: 'classic',
  themeColor: 'slate',
  fontFamily: 'Helvetica',
  fontSize: 'medium',
};

/**
 * État initial vierge d'un nouveau CV. C'est ce state qui doit être utilisé par défaut
 * (nouveau compte, mode hors ligne sans données, fallback de synchronisation).
 */
export const emptyResumeState: ResumeData = {
  language: 'en',
  personalInfo: {
    fullName: '',
    jobTitle: '',
    email: '',
    phone: '',
    location: '',
    linkedin: '',
    portfolio: '',
    photoUrl: '',
  },
  summary: '',
  experience: [],
  education: [],
  skills: [],
  dossierSkills: [],
  functionalSkills: [],
  projects: [],
  resumeLanguages: [],
  interests: [],
  targetJobDescription: '',
  styleSettings: { ...defaultStyleSettings },
};

/**
 * Jeu de données de démonstration. Volontairement isolé de l'état initial :
 * il n'est chargé que sur demande explicite via le mode démo (sans écraser les données utilisateur).
 */
export const demoResumeState: ResumeData = {
  language: 'en',
  personalInfo: {
    fullName: 'Jane Doe',
    jobTitle: 'Senior Software Engineer',
    email: 'jane.doe@example.com',
    phone: '+1 (555) 123-4567',
    location: 'San Francisco, CA',
    linkedin: 'linkedin.com/in/janedoe',
    portfolio: 'janedoe.dev',
    photoUrl: ''
  },
  summary: 'Passionate software engineer with over 8 years of experience in building scalable web applications. Adept in React, Node.js, and cloud infrastructure.',
  experience: [
    {
      id: "exp-1",
      company: 'Tech Solutions Inc.',
      role: 'Senior Full Stack Engineer',
      location: 'San Francisco, CA',
      startDate: '2020',
      endDate: 'Present',
      current: true,
      description: '• Spearheaded the development of a microservices architecture.\n• Improved application performance by 40%.\n• Mentored a team of 5 junior developers.'
    }
  ],
  education: [
    {
      id: "edu-1",
      school: 'University of Technology',
      degree: 'B.S. in Computer Science',
      startDate: '2012',
      endDate: '2016',
      description: 'Graduated with Honors. Focused on distributed systems and HCI.'
    }
  ],
  skills: [
    { id: 'sk-1', name: 'React' },
    { id: 'sk-2', name: 'TypeScript' },
    { id: 'sk-3', name: 'Node.js' }
  ],
  resumeLanguages: [
    { id: 'lang-1', name: 'English', level: 3 },
    { id: 'lang-2', name: 'French', level: 2 }
  ],
  interests: [
    { id: 'int-1', name: 'Open Source Software' },
    { id: 'int-2', name: 'Photography' }
  ],
  targetJobDescription: '',
  styleSettings: { ...defaultStyleSettings }
};

/** Alias rétrocompatible : l'état initial d'un CV est désormais vide (plus de données de démo codées en dur). */
export const initialResumeState: ResumeData = emptyResumeState;
