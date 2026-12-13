import type { Language } from '../types/resume';

export const translations = {
  en: {
    app: {
      title: 'ResumeT3ch',
      subtitle: 'Fill in your details below. Preview updates automatically.',
      quickImport: '✨ Quick Import Text (MVP)',
      livePreview: 'Live Preview',
      downloadPdf: 'Download PDF',
      generatingPdf: 'Generating PDF...',
      translateResume: 'Translate to',
      translating: 'Translating...',
      translationError: 'Translation failed. Check your API key or try again.',
    },
    form: {
      personalInfo: 'Personal Information',
      fullName: 'Full Name',
      jobTitle: 'Job Title',
      email: 'Email',
      phone: 'Phone',
      location: 'Location',
      linkedin: 'LinkedIn URL',
      portfolio: 'Portfolio/Website',
      photoUpload: 'Photo (Upload or URL)',
      photoPlaceholder: 'Or paste image URL',
      summary: 'Professional Summary',
      summaryPlaceholder: 'A brief overview of your professional background and goals.',
      experience: 'Experience',
      company: 'Company',
      role: 'Role',
      startDate: 'Start Date',
      endDate: 'End Date',
      currentJob: 'Currently works here',
      descriptionBullet: 'Description (Bullet points)',
      addExperience: 'Add Experience',
      education: 'Education',
      school: 'School',
      degree: 'Degree',
      addEducation: 'Add Education',
      skillsInterests: 'Skills & Interests',
      skills: 'Skills (Comma separated)',
      skillsPlaceholder: 'React, TypeScript, Project Management...',
      languages: 'Languages',
      addLanguage: 'Add Language',
      level: 'Level (1-3)',
      interests: 'Interests (Comma separated)',
      interestsPlaceholder: 'Photography, Hiking, Open Source...'
    },
    modal: {
      title: 'Quick Import (Raw Text)',
      description: 'Paste your raw resume text below. This feature will use a simple heuristic to fill out the form for the MVP. Advanced LLM parsing is planned for future updates.',
      placeholder: 'Jane Doe\nSoftware Engineer\njane@example.com\n...',
      cancel: 'Cancel',
      importData: 'Import Data'
    },
    toast: {
      undo: 'Undo',
      close: 'Close notification',
      regionLabel: 'Notifications',
      saved: 'Changes saved',
      copied: 'Copied to clipboard',
      deleted: 'Item deleted',
      restored: 'Action undone'
    },
    emptyState: {
      defaultTitle: 'Nothing here yet',
      defaultDescription: 'Get started by adding your first item.'
    },
    errorState: {
      defaultTitle: 'Something went wrong',
      defaultDescription: 'An unexpected issue occurred. You can retry or check your settings.',
      retry: 'Try again',
      dismiss: 'Dismiss',
      missingApiKeyTitle: 'API key required',
      missingApiKeyDescription: 'Add your Gemini API key in Settings to enable AI features.',
      quotaTitle: 'API quota reached',
      quotaDescription: 'Your AI quota has been reached. Try another model or retry later.',
      networkTitle: 'Connection unavailable',
      networkDescription: 'Unable to reach the server. Check your connection or continue offline.',
      authTitle: 'Authentication required',
      authDescription: 'Check your credentials or sign in again to keep syncing with the Cloud.'
    }
  },
  fr: {
    app: {
      title: 'ResumeT3ch',
      subtitle: 'Remplissez vos informations ci-dessous. L\'aperçu se met à jour automatiquement.',
      quickImport: '✨ Import Rapide (MVP)',
      livePreview: 'Aperçu en direct',
      downloadPdf: 'Télécharger le PDF',
      generatingPdf: 'Génération en cours...',
      translateResume: 'Traduire en',
      translating: 'Traduction...',
      translationError: 'La traduction a échoué. Vérifiez votre clé API.',
    },
    form: {
      personalInfo: 'Contact',
      fullName: 'Nom Complet',
      jobTitle: 'Titre du poste',
      email: 'Email',
      phone: 'Téléphone',
      location: 'Adresse',
      linkedin: 'URL LinkedIn',
      portfolio: 'Portfolio / Site Web',
      photoUpload: 'Photo (Téléchargement ou URL)',
      photoPlaceholder: 'Ou collez l\'URL de l\'image',
      summary: 'Profil',
      summaryPlaceholder: 'Un bref aperçu de votre parcours et de vos objectifs.',
      experience: 'Expérience',
      company: 'Entreprise',
      role: 'Rôle',
      startDate: 'Date de début',
      endDate: 'Date de fin',
      currentJob: 'J\'y travaille actuellement',
      descriptionBullet: 'Description (Points-clés)',
      addExperience: 'Ajouter une expérience',
      education: 'Formation',
      school: 'École',
      degree: 'Diplôme',
      addEducation: 'Ajouter une formation',
      skillsInterests: 'Compétences & Centres d\'intérêt',
      skills: 'Compétences (Séparées par des virgules)',
      skillsPlaceholder: 'Java, Python, Gestion de projet...',
      languages: 'Langues',
      addLanguage: 'Ajouter une langue',
      level: 'Niveau (1-3)',
      interests: 'Centres d\'intérêt (Séparés par des virgules)',
      interestsPlaceholder: 'Nouvelles technologies, Escalade, Natation...'
    },
    modal: {
      title: 'Import Rapide (Texte brut)',
      description: 'Collez le texte brut de votre CV ci-dessous. Cette fonction utilisera une heuristique simple pour remplir le formulaire.',
      placeholder: 'Jean Dupont\nIngénieur Logiciel\njean@exemple.com\n...',
      cancel: 'Annuler',
      importData: 'Importer les données'
    },
    toast: {
      undo: 'Annuler',
      close: 'Fermer la notification',
      regionLabel: 'Notifications',
      saved: 'Modifications enregistrées',
      copied: 'Copié dans le presse-papiers',
      deleted: 'Élément supprimé',
      restored: 'Action annulée'
    },
    emptyState: {
      defaultTitle: 'Aucun élément pour le moment',
      defaultDescription: 'Commencez en ajoutant votre premier élément.'
    },
    errorState: {
      defaultTitle: 'Une erreur est survenue',
      defaultDescription: 'Un problème inattendu s\'est produit. Vous pouvez réessayer ou vérifier vos paramètres.',
      retry: 'Réessayer',
      dismiss: 'Fermer',
      missingApiKeyTitle: 'Clé API requise',
      missingApiKeyDescription: 'Ajoutez votre clé API Gemini dans les Paramètres pour activer les fonctions IA.',
      quotaTitle: 'Quota API atteint',
      quotaDescription: 'Votre quota IA est épuisé. Essayez un autre modèle ou réessayez plus tard.',
      networkTitle: 'Connexion indisponible',
      networkDescription: 'Impossible de joindre le serveur. Vérifiez votre connexion ou continuez hors-ligne.',
      authTitle: 'Authentification requise',
      authDescription: 'Vérifiez vos identifiants ou reconnectez-vous pour synchroniser vos données.'
    }
  }
};

export const getTranslation = (lang: Language) => translations[lang];
