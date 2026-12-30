import type { Language } from '../../types/resume';

/**
 * Contenu bilingue de la landing page marketing publique.
 * Toutes les fonctionnalités citées proviennent de `docs/FEATURES.md` et des
 * tarifs réels de `UpgradeModal` / `PlanEntitlementsService` (Free vs Pro).
 */

export type BillingCycle = 'monthly' | 'quarterly' | 'yearly';

export type LandingFeatureId =
  | 'editor'
  | 'ats'
  | 'ai'
  | 'pdf'
  | 'tracker'
  | 'coach'
  | 'sync'
  | 'i18n';

export interface LandingCopy {
  languageName: string;
  header: {
    homeLabel: string;
    login: string;
    cta: string;
    themeToLight: string;
    themeToDark: string;
    switchLanguage: string;
  };
  nav: {
    features: string;
    preview: string;
    pricing: string;
    faq: string;
  };
  hero: {
    badge: string;
    titleLead: string;
    titleAccent: string;
    description: string;
    primaryCta: string;
    secondaryCta: string;
    note: string;
    stats: Array<{ value: string; label: string }>;
  };
  mockup: {
    ariaLabel: string;
    windowTitle: string;
    editorLabel: string;
    candidateName: string;
    candidateRole: string;
    experienceLabel: string;
    experienceRole: string;
    experienceMeta: string;
    experienceBullets: string[];
    skillsLabel: string;
    skills: string[];
    scoreLabel: string;
    scoreCaption: string;
    keywordsLabel: string;
    foundLabel: string;
    missingLabel: string;
    foundKeywords: string[];
    missingKeywords: string[];
    exportTitle: string;
    exportDetail: string;
  };
  features: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: Array<{ id: LandingFeatureId; title: string; description: string }>;
  };
  preview: {
    eyebrow: string;
    title: string;
    subtitle: string;
    pdf: {
      title: string;
      description: string;
      points: string[];
      visual: {
        ariaLabel: string;
        name: string;
        role: string;
        contact: string;
        summaryTitle: string;
        summary: string;
        experienceTitle: string;
        experienceRole: string;
        experienceMeta: string;
        experienceBullets: string[];
        skillsTitle: string;
        skills: string[];
        chips: string[];
        pageLabel: string;
      };
    };
    tracker: {
      title: string;
      description: string;
      points: string[];
      visual: {
        ariaLabel: string;
        title: string;
        kpis: Array<{ value: string; label: string }>;
        items: Array<{
          role: string;
          company: string;
          status: string;
          tone: 'info' | 'success' | 'warning';
        }>;
        followUp: string;
      };
    };
    ai: {
      title: string;
      description: string;
      points: string[];
      visual: {
        ariaLabel: string;
        title: string;
        userMessage: string;
        aiMessage: string;
        suggestions: string[];
      };
    };
  };
  pricing: {
    eyebrow: string;
    title: string;
    subtitle: string;
    popular: string;
    freeName: string;
    freePrice: string;
    freePeriod: string;
    freeDescription: string;
    freeCta: string;
    freeFeaturesTitle: string;
    freeFeatures: string[];
    proName: string;
    proDescription: string;
    proCta: string;
    proFeaturesTitle: string;
    proFeatures: string[];
    cycles: Array<{
      id: BillingCycle;
      label: string;
      price: string;
      perMonth: string;
      badge?: string;
    }>;
    proNote: string;
    footnote: string;
    billingGroupLabel: string;
  };
  faq: {
    eyebrow: string;
    title: string;
    items: Array<{ question: string; answer: string }>;
  };
  finalCta: {
    title: string;
    description: string;
    primary: string;
    secondary: string;
  };
  footer: {
    tagline: string;
    rights: string;
    product: string;
    account: string;
  };
}

const FR: LandingCopy = {
  languageName: 'Français',
  header: {
    homeLabel: 'ResumeBuilder — accueil',
    login: 'Se connecter',
    cta: 'Essai gratuit',
    themeToLight: 'Passer en thème clair',
    themeToDark: 'Passer en thème sombre',
    switchLanguage: 'Switch to English',
  },
  nav: {
    features: 'Fonctionnalités',
    preview: 'Aperçu',
    pricing: 'Tarifs',
    faq: 'FAQ',
  },
  hero: {
    badge: 'Éditeur de CV ATS · Optimisation IA · Suivi de candidatures',
    titleLead: 'Un CV qui passe les ATS.',
    titleAccent: 'Et qui convainc les recruteurs.',
    description:
      'ResumeBuilder rédige, score et adapte votre CV à chaque offre, génère lettres de motivation et dossiers de compétences, puis pilote vos candidatures — en local hors ligne ou synchronisé dans le cloud.',
    primaryCta: 'Commencer gratuitement',
    secondaryCta: 'Découvrir les tarifs',
    note: 'Plan Free sans carte bancaire · Mode local disponible · Export PDF sans filigrane',
    stats: [
      { value: '4', label: 'modes de travail unifiés' },
      { value: '3', label: 'documents : CV, dossier, lettre' },
      { value: 'PDF · DOCX · TXT', label: 'exports lisibles par les ATS' },
    ],
  },
  mockup: {
    ariaLabel:
      'Aperçu de l’application ResumeBuilder : éditeur de CV à gauche, score de matching ATS et mots-clés de l’offre à droite.',
    windowTitle: 'ResumeBuilder — Éditeur de CV',
    editorLabel: 'Éditeur de CV',
    candidateName: 'Camille Laurent',
    candidateRole: 'Senior Product Engineer',
    experienceLabel: 'Expériences',
    experienceRole: 'Senior Product Engineer',
    experienceMeta: 'Acme Studio · 2022 — aujourd’hui',
    experienceBullets: [
      'Refonte de la plateforme de facturation (React, TypeScript)',
      'Mise en place de la CI/CD et des tests automatisés',
    ],
    skillsLabel: 'Compétences',
    skills: ['React', 'TypeScript', 'CI/CD', 'Tests'],
    scoreLabel: 'Matching ATS',
    scoreCaption: '14 mots-clés clés couverts sur 16',
    keywordsLabel: 'Mots-clés de l’offre ciblée',
    foundLabel: 'Présents',
    missingLabel: 'À ajouter',
    foundKeywords: ['React', 'TypeScript', 'CI/CD', 'Tests'],
    missingKeywords: ['Kubernetes'],
    exportTitle: 'Export PDF prêt',
    exportDetail: '1 page · texte sélectionnable',
  },
  features: {
    eyebrow: 'Fonctionnalités',
    title: 'Tout le parcours de candidature, dans un seul espace de travail',
    subtitle:
      'Quatre modes complémentaires — Éditeur, Matching ATS, Aperçu & Export, Candidatures — pensés pour desktop et mobile.',
    items: [
      {
        id: 'editor',
        title: 'Éditeur structuré & versions',
        description:
          'Sections complètes, photo compressée, annuler/rétablir global, versions verrouillables et comparables, import/export JSON.',
      },
      {
        id: 'ats',
        title: 'Matching ATS en temps réel',
        description:
          'Score pondéré must-have / nice-to-have, synonymes gérés, import d’une offre par URL et mise en évidence des mots-clés manquants.',
      },
      {
        id: 'ai',
        title: 'IA multi-fournisseurs',
        description:
          'Google Gemini, OpenAI compatible, Groq ou Anthropic Claude : réécriture ciblée, optimisation globale et traduction FR ↔ EN.',
      },
      {
        id: 'pdf',
        title: 'Studio PDF & exports',
        description:
          'CV, dossier de compétences et lettre de motivation en PDF vectoriel sélectionnable, plus exports DOCX et TXT 100 % ATS.',
      },
      {
        id: 'tracker',
        title: 'Suivi des candidatures',
        description:
          'Pipeline complet, étapes d’entretien, relances avec export .ics, statistiques KPI et taux de réponse.',
      },
      {
        id: 'coach',
        title: 'Coach carrière IA',
        description:
          'Assistant contextuel sur votre CV et votre offre, préparation d’entretien, simulateur salaire CDI / TJM freelance.',
      },
      {
        id: 'sync',
        title: 'Local-first & Cloud',
        description:
          'Utilisable hors ligne en localStorage, synchronisé dans PostgreSQL avec résolution des conflits et compte conforme RGPD.',
      },
      {
        id: 'i18n',
        title: 'Bilingue & accessible',
        description:
          'Interface FR / EN, thème clair et sombre, navigation clavier et contrastes vérifiés.',
      },
    ],
  },
  preview: {
    eyebrow: 'Aperçu',
    title: 'Des documents prêts à envoyer, pas des maquettes',
    subtitle:
      'Chaque aperçu ci-dessous reflète une fonctionnalité réelle de l’application, rendue en HTML et SVG légers.',
    pdf: {
      title: 'Studio PDF',
      description:
        'Plusieurs templates, palettes et réglages d’espacement, sélection fine du contenu à imprimer, compteur de pages réel et profil marché FR / international. Le PDF conserve une couche texte sélectionnable, sans image ni texte caché.',
      points: [
        'CV, dossier de compétences et lettre de motivation',
        'Export DOCX et TXT sans perte de structure',
        'Alerte de pagination et option photo selon le marché',
        'Les 3 documents restent cohérents avec la même sélection de contenu',
      ],
      visual: {
        ariaLabel: 'Aperçu d’une page de CV générée par le Studio PDF.',
        name: 'Camille Laurent',
        role: 'Senior Product Engineer',
        contact: 'Paris · camille.laurent@example.com',
        summaryTitle: 'Profil',
        summary:
          'Ingénieure produit avec 8 ans d’expérience sur des plateformes SaaS, spécialisée dans les architectures React et TypeScript.',
        experienceTitle: 'Expériences',
        experienceRole: 'Senior Product Engineer — Acme Studio',
        experienceMeta: '2022 — aujourd’hui',
        experienceBullets: [
          'Refonte de la plateforme de facturation (React, TypeScript)',
          'Mise en place de la CI/CD et des tests automatisés',
        ],
        skillsTitle: 'Compétences',
        skills: ['React', 'TypeScript', 'CI/CD', 'Tests', 'PostgreSQL', 'Design system'],
        chips: ['PDF', 'DOCX', 'TXT'],
        pageLabel: 'Page 1 / 1',
      },
    },
    tracker: {
      title: 'Suivi des candidatures',
      description:
        'Centralisez candidatures, versions de CV associées, lettres et étapes d’entretien. Les relances sont signalées, exportables en .ics et résumées dans une vue Statistiques en barres CSS pures.',
      points: [
        'Statuts, relances et notes d’entretien horodatées',
        'Taux de réponse, entonnoir et volume mensuel sur 6 mois',
        'Préparation d’entretien IA en 4 sections',
      ],
      visual: {
        ariaLabel:
          'Aperçu du suivi de candidatures : indicateurs clés et liste de candidatures avec statuts.',
        title: 'Candidatures',
        kpis: [
          { value: '12', label: 'envoyées' },
          { value: '38 %', label: 'taux de réponse' },
          { value: '3', label: 'entretiens à venir' },
        ],
        items: [
          {
            role: 'Senior Product Engineer',
            company: 'Acme Studio',
            status: 'Entretien',
            tone: 'info',
          },
          {
            role: 'Frontend Lead',
            company: 'Northwind',
            status: 'Offre',
            tone: 'success',
          },
          {
            role: 'Engineering Manager',
            company: 'Globex',
            status: 'Relance',
            tone: 'warning',
          },
        ],
        followUp: 'Relance prévue demain',
      },
    },
    ai: {
      title: 'Coach carrière IA',
      description:
        'Une bulle de chat contextuelle : elle connaît votre CV actif, le diagnostic ATS, l’offre ciblée et la candidature ouverte. Le mode Action applique directement les modifications proposées, avec annulation en un clic.',
      points: [
        'Suggestions rapides adaptées à l’étape de candidature',
        'Pièces jointes PDF, DOCX ou capture d’offre analysées',
        'Historique de conversations conservé par utilisateur',
      ],
      visual: {
        ariaLabel: 'Aperçu de l’assistant carrière IA avec une question et une réponse suggérée.',
        title: 'Assistant carrière',
        userMessage: 'Comment négocier mon TJM pour une mission freelance à Paris ?',
        aiMessage:
          'Votre profil cible un TJM de 620 à 680 € / jour. Mettez en avant la refonte de la plateforme de facturation et proposez un forfait de 20 jours pour rassurer sur le volume.',
        suggestions: ['Estimer mon salaire', 'Préparer l’entretien', 'Relancer l’entreprise'],
      },
    },
  },
  pricing: {
    eyebrow: 'Tarifs',
    title: 'Commencez gratuitement, passez Pro quand le volume arrive',
    subtitle:
      'Le plan Free couvre le parcours essentiel sans carte bancaire. Le plan Pro débloque les templates avancés, l’IA de rédaction et le suivi illimité.',
    popular: 'Populaire',
    freeName: 'Free',
    freePrice: '0 €',
    freePeriod: 'pour toujours',
    freeDescription: 'Pour créer un CV ATS solide et tester le matching.',
    freeCta: 'Commencer gratuitement',
    freeFeaturesTitle: 'Inclus dans Free',
    freeFeatures: [
      'Export PDF ATS « Classic » illimité, sans filigrane',
      '2 palettes de couleurs (slate, navy)',
      '2 versions de CV et 5 candidatures synchronisées',
      '30 000 jetons IA découverte par compte',
      'Extraction ATS, réécriture ciblée et chat texte',
      'Clé API personnelle (BYOK) : aucune limite de jetons sur le périmètre Free',
    ],
    proName: 'Pro',
    proDescription: 'Pour candidater en série et personnaliser chaque envoi.',
    proCta: 'Passer Pro',
    proFeaturesTitle: 'Tout le plan Free, plus',
    proFeatures: [
      'Templates Modern & Executive, 5 palettes de couleurs',
      'Versions de CV et candidatures illimitées',
      '500 000 jetons IA par mois, renouvelés automatiquement',
      'Optimisation globale et traduction FR ↔ EN',
      'Lettre de motivation, préparation d’entretien et conseiller ATS IA',
      'Simulateur salarial CDI / TJM et estimation de valeur du profil',
      'Dossier de compétences, section Projets et partage public en lecture seule',
      'Analyse « Skill Gap » agrégée et synchronisation Cloud multi-appareils (Veille, CRM, Messages, Simulateur)',
      'Pièces jointes multimodales dans le chat et modèle Gemini 4 Argon',
    ],
    cycles: [
      { id: 'monthly', label: 'Mensuel', price: '9,99 €', perMonth: 'par mois' },
      {
        id: 'quarterly',
        label: '3 mois',
        price: '24,99 €',
        perMonth: '8,33 € / mois',
        badge: 'Populaire',
      },
      {
        id: 'yearly',
        label: 'Annuel',
        price: '79,00 €',
        perMonth: '6,58 € / mois',
        badge: '-34 %',
      },
    ],
    proNote: 'Sans engagement : changez de formule à tout moment depuis votre compte.',
    footnote:
      'Le plan Free reste sans limite de jetons si vous utilisez votre propre clé API. Les tarifs Pro sont ceux affichés dans l’application.',
    billingGroupLabel: 'Choix de la formule Pro',
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Questions fréquentes',
    items: [
      {
        question: 'Puis-je utiliser ResumeBuilder sans compte ?',
        answer:
          'Oui. L’application fonctionne en mode local : vos CV et candidatures restent dans le stockage de votre navigateur, sans serveur. La synchronisation cloud et les fonctions IA via clé serveur nécessitent un compte.',
      },
      {
        question: 'Dois-je fournir ma propre clé API IA ?',
        answer:
          'Ce n’est pas obligatoire. Un compte Free inclut 30 000 jetons découverte et un compte Pro 500 000 jetons par mois via la clé serveur. Vous pouvez aussi brancher votre clé Gemini, OpenAI compatible, Groq ou Anthropic, stockée chiffrée en AES-256-GCM côté cloud.',
      },
      {
        question: 'Le PDF est-il vraiment lisible par les robots ATS ?',
        answer:
          'Oui : le PDF est généré en texte vectoriel sélectionnable avec @react-pdf/renderer, sans capture d’écran, sans texte caché ni placeholder. Les exports DOCX et TXT utilisent la même sélection de contenu.',
      },
      {
        question: 'Que deviennent mes données personnelles ?',
        answer:
          'Vous pouvez exporter l’intégralité de vos données au format JSON et supprimer définitivement votre compte à tout moment depuis les paramètres, avec vérification du mot de passe et suppression en cascade.',
      },
      {
        question: 'Le plan Free est-il limité dans le temps ?',
        answer:
          'Non. Le plan Free reste gratuit : export PDF Classic illimité et sans filigrane, 2 versions de CV et 5 candidatures synchronisées. Le plan Pro est disponible au mois, au trimestre ou à l’année.',
      },
    ],
  },
  finalCta: {
    title: 'Prêt à décrocher plus d’entretiens ?',
    description:
      'Créez votre compte gratuit ou ouvrez l’éditeur directement en mode local. Aucune carte bancaire demandée.',
    primary: 'Créer mon compte gratuit',
    secondary: 'Se connecter',
  },
  footer: {
    tagline: 'CV compatible ATS, optimisation IA et suivi de candidatures.',
    rights: '© 2026 ResumeBuilder. Tous droits réservés.',
    product: 'Produit',
    account: 'Compte',
  },
};

const EN: LandingCopy = {
  languageName: 'English',
  header: {
    homeLabel: 'ResumeBuilder — home',
    login: 'Log in',
    cta: 'Start free',
    themeToLight: 'Switch to light theme',
    themeToDark: 'Switch to dark theme',
    switchLanguage: 'Passer en français',
  },
  nav: {
    features: 'Features',
    preview: 'Preview',
    pricing: 'Pricing',
    faq: 'FAQ',
  },
  hero: {
    badge: 'ATS resume builder · AI optimization · Application tracker',
    titleLead: 'A resume that passes the ATS.',
    titleAccent: 'And convinces the recruiter.',
    description:
      'ResumeBuilder writes, scores and tailors your resume to every job, generates cover letters and skills dossiers, then tracks your applications — offline in your browser or synced to the cloud.',
    primaryCta: 'Start for free',
    secondaryCta: 'See pricing',
    note: 'Free plan, no credit card · Works offline · Watermark-free PDF export',
    stats: [
      { value: '4', label: 'unified work modes' },
      { value: '3', label: 'documents: resume, dossier, letter' },
      { value: 'PDF · DOCX · TXT', label: 'ATS-friendly exports' },
    ],
  },
  mockup: {
    ariaLabel:
      'ResumeBuilder app preview: resume editor on the left, ATS match score and job keywords on the right.',
    windowTitle: 'ResumeBuilder — Resume editor',
    editorLabel: 'Resume editor',
    candidateName: 'Camille Laurent',
    candidateRole: 'Senior Product Engineer',
    experienceLabel: 'Experience',
    experienceRole: 'Senior Product Engineer',
    experienceMeta: 'Acme Studio · 2022 — present',
    experienceBullets: [
      'Rebuilt the billing platform (React, TypeScript)',
      'Set up CI/CD and automated testing',
    ],
    skillsLabel: 'Skills',
    skills: ['React', 'TypeScript', 'CI/CD', 'Testing'],
    scoreLabel: 'ATS match',
    scoreCaption: '14 key keywords covered out of 16',
    keywordsLabel: 'Keywords from the target job',
    foundLabel: 'Found',
    missingLabel: 'To add',
    foundKeywords: ['React', 'TypeScript', 'CI/CD', 'Testing'],
    missingKeywords: ['Kubernetes'],
    exportTitle: 'PDF export ready',
    exportDetail: '1 page · selectable text',
  },
  features: {
    eyebrow: 'Features',
    title: 'The whole application journey in one workspace',
    subtitle:
      'Four complementary modes — Editor, ATS Matching, Preview & Export, Tracker — designed for desktop and mobile.',
    items: [
      {
        id: 'editor',
        title: 'Structured editor & versions',
        description:
          'Complete sections, compressed photo, global undo/redo, lockable and comparable versions, JSON import/export.',
      },
      {
        id: 'ats',
        title: 'Real-time ATS matching',
        description:
          'Weighted must-have / nice-to-have score, synonym handling, job import by URL and highlighted missing keywords.',
      },
      {
        id: 'ai',
        title: 'Multi-provider AI',
        description:
          'Google Gemini, OpenAI-compatible, Groq or Anthropic Claude: targeted rewrite, global optimization and FR ↔ EN translation.',
      },
      {
        id: 'pdf',
        title: 'PDF studio & exports',
        description:
          'Resume, skills dossier and cover letter as selectable vector PDFs, plus 100% ATS DOCX and TXT exports.',
      },
      {
        id: 'tracker',
        title: 'Application tracker',
        description:
          'Full pipeline, interview steps, follow-ups with .ics export, KPI stats and response rate.',
      },
      {
        id: 'coach',
        title: 'AI career coach',
        description:
          'Context-aware assistant on your resume and job offer, interview prep, permanent / freelance day-rate simulator.',
      },
      {
        id: 'sync',
        title: 'Local-first & Cloud',
        description:
          'Works offline in localStorage, syncs to PostgreSQL with conflict resolution and a GDPR-ready account.',
      },
      {
        id: 'i18n',
        title: 'Bilingual & accessible',
        description: 'FR / EN interface, light and dark themes, keyboard navigation and checked contrast.',
      },
    ],
  },
  preview: {
    eyebrow: 'Preview',
    title: 'Documents ready to send, not mockups',
    subtitle:
      'Every preview below reflects a real feature of the app, rendered with lightweight HTML and SVG.',
    pdf: {
      title: 'PDF studio',
      description:
        'Multiple templates, colour palettes and spacing controls, fine-grained content selection, real page counter and FR / international market profile. The PDF keeps a selectable text layer, with no images or hidden text.',
      points: [
        'Resume, skills dossier and cover letter',
        'DOCX and TXT exports without losing structure',
        'Page-count warning and optional photo by market',
        'All three documents share the same content selection',
      ],
      visual: {
        ariaLabel: 'Preview of a resume page generated by the PDF studio.',
        name: 'Camille Laurent',
        role: 'Senior Product Engineer',
        contact: 'Paris · camille.laurent@example.com',
        summaryTitle: 'Profile',
        summary:
          'Product engineer with 8 years of experience on SaaS platforms, specialised in React and TypeScript architectures.',
        experienceTitle: 'Experience',
        experienceRole: 'Senior Product Engineer — Acme Studio',
        experienceMeta: '2022 — present',
        experienceBullets: [
          'Rebuilt the billing platform (React, TypeScript)',
          'Set up CI/CD and automated testing',
        ],
        skillsTitle: 'Skills',
        skills: ['React', 'TypeScript', 'CI/CD', 'Testing', 'PostgreSQL', 'Design system'],
        chips: ['PDF', 'DOCX', 'TXT'],
        pageLabel: 'Page 1 / 1',
      },
    },
    tracker: {
      title: 'Application tracker',
      description:
        'Keep applications, linked resume versions, letters and interview steps in one place. Follow-ups are flagged, exportable as .ics and summarised in a Statistics view built with pure CSS bars.',
      points: [
        'Statuses, follow-ups and timestamped interview notes',
        'Response rate, funnel and monthly volume over 6 months',
        '4-section AI interview preparation',
      ],
      visual: {
        ariaLabel: 'Application tracker preview: key metrics and a list of applications with statuses.',
        title: 'Applications',
        kpis: [
          { value: '12', label: 'sent' },
          { value: '38%', label: 'response rate' },
          { value: '3', label: 'upcoming interviews' },
        ],
        items: [
          {
            role: 'Senior Product Engineer',
            company: 'Acme Studio',
            status: 'Interview',
            tone: 'info',
          },
          {
            role: 'Frontend Lead',
            company: 'Northwind',
            status: 'Offer',
            tone: 'success',
          },
          {
            role: 'Engineering Manager',
            company: 'Globex',
            status: 'Follow-up',
            tone: 'warning',
          },
        ],
        followUp: 'Follow-up due tomorrow',
      },
    },
    ai: {
      title: 'AI career coach',
      description:
        'A context-aware chat bubble: it knows your active resume, ATS diagnosis, target job and open application. Action mode applies the suggested edits directly, with one-click undo.',
      points: [
        'Quick suggestions tailored to the application stage',
        'PDF, DOCX and job-screenshot attachments analysed',
        'Conversation history kept per user',
      ],
      visual: {
        ariaLabel: 'Preview of the AI career assistant with a question and a suggested answer.',
        title: 'Career assistant',
        userMessage: 'How should I negotiate my day rate for a freelance mission in Paris?',
        aiMessage:
          'Your profile targets €620–680 per day. Highlight the billing platform rebuild and offer a 20-day package to make the commitment easy to approve.',
        suggestions: ['Estimate my salary', 'Prepare the interview', 'Follow up with the company'],
      },
    },
  },
  pricing: {
    eyebrow: 'Pricing',
    title: 'Start free, upgrade to Pro when volume picks up',
    subtitle:
      'The Free plan covers the essential journey with no credit card. Pro unlocks advanced templates, AI writing and unlimited tracking.',
    popular: 'Popular',
    freeName: 'Free',
    freePrice: '€0',
    freePeriod: 'forever',
    freeDescription: 'Build a solid ATS resume and try matching.',
    freeCta: 'Start for free',
    freeFeaturesTitle: 'Included in Free',
    freeFeatures: [
      'Unlimited watermark-free “Classic” ATS PDF export',
      '2 colour palettes (slate, navy)',
      '2 synced resume versions and 5 applications',
      '30,000 discovery AI tokens per account',
      'ATS extraction, targeted rewrite and text chat',
      'Bring your own API key (BYOK): no token cap on Free features',
    ],
    proName: 'Pro',
    proDescription: 'Apply at scale and tailor every single submission.',
    proCta: 'Go Pro',
    proFeaturesTitle: 'Everything in Free, plus',
    proFeatures: [
      'Modern & Executive templates, 5 colour palettes',
      'Unlimited resume versions and applications',
      '500,000 AI tokens per month, renewed automatically',
      'Global optimization and FR ↔ EN translation',
      'AI cover letter, interview prep and ATS advisor',
      'Permanent / day-rate salary simulator and profile value estimate',
      'Skills dossier, Projects section and read-only public sharing',
      'Aggregated Skill Gap analysis and multi-device Cloud sync (Watchlist, CRM, Messages, Simulator)',
      'Multimodal chat attachments and Gemini 4 Argon model',
    ],
    cycles: [
      { id: 'monthly', label: 'Monthly', price: '€9.99', perMonth: 'per month' },
      {
        id: 'quarterly',
        label: '3 months',
        price: '€24.99',
        perMonth: '€8.33 / month',
        badge: 'Popular',
      },
      {
        id: 'yearly',
        label: 'Yearly',
        price: '€79.00',
        perMonth: '€6.58 / month',
        badge: '-34%',
      },
    ],
    proNote: 'No commitment: switch plans at any time from your account.',
    footnote:
      'Free stays unlimited on tokens when you use your own API key. Pro prices match the ones shown in the app.',
    billingGroupLabel: 'Pro billing cycle',
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Frequently asked questions',
    items: [
      {
        question: 'Can I use ResumeBuilder without an account?',
        answer:
          'Yes. The app works in local mode: your resumes and applications stay in your browser storage, with no server. Cloud sync and server-key AI features require an account.',
      },
      {
        question: 'Do I need to bring my own AI API key?',
        answer:
          'No. A Free account includes 30,000 discovery tokens and a Pro account 500,000 tokens per month through the server key. You can also plug in your own Gemini, OpenAI-compatible, Groq or Anthropic key, encrypted with AES-256-GCM in the cloud.',
      },
      {
        question: 'Is the PDF really readable by ATS software?',
        answer:
          'Yes: the PDF is generated as selectable vector text with @react-pdf/renderer, with no screenshots, hidden text or placeholders. DOCX and TXT exports use the same content selection.',
      },
      {
        question: 'What happens to my personal data?',
        answer:
          'You can export all your data as JSON and permanently delete your account at any time from the settings, with password verification and cascading deletion.',
      },
      {
        question: 'Is the Free plan time-limited?',
        answer:
          'No. Free stays free: unlimited watermark-free Classic PDF export, 2 synced resume versions and 5 applications. Pro is available monthly, quarterly or yearly.',
      },
    ],
  },
  finalCta: {
    title: 'Ready to land more interviews?',
    description: 'Create a free account or open the editor directly in local mode. No credit card required.',
    primary: 'Create my free account',
    secondary: 'Log in',
  },
  footer: {
    tagline: 'ATS-friendly resume, AI optimization and application tracking.',
    rights: '© 2026 ResumeBuilder. All rights reserved.',
    product: 'Product',
    account: 'Account',
  },
};

const COPIES: Record<Language, LandingCopy> = { fr: FR, en: EN };

/**
 * Retourne le contenu de la landing pour la langue demandée.
 */
export function getLandingCopy(language: Language): LandingCopy {
  return COPIES[language] ?? FR;
}

/**
 * Détecte la langue initiale de la landing à partir de la langue du navigateur
 * (`fr*` → français, sinon anglais), comme pour la page de partage public.
 */
export function resolveLandingLanguage(navigatorLanguage: string | null | undefined): Language {
  if (navigatorLanguage && navigatorLanguage.toLowerCase().startsWith('fr')) return 'fr';
  return 'en';
}
