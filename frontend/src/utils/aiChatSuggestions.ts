import type { JobApplication } from '../types/tracker';
import type { AiChatMode } from './aiChatActionService';

export interface ChatSuggestionSpec {
  /** Stable identifier used by the widget to pick the icon. */
  id: string;
  label: string;
  prompt: string;
}

/**
 * Retourne les suggestions rapides contextuelles de l'assistant IA.
 * En mode Conseil, elles s'adaptent au statut de la candidature ouverte (ou au
 * portefeuille global sans candidature ouverte). En mode Action, elles couvrent
 * l'édition directe du CV / DC / candidature.
 */
export function getChatSuggestions(
  mode: AiChatMode,
  isFr: boolean,
  application?: JobApplication | null
): ChatSuggestionSpec[] {
  if (mode === 'action') {
    const list: ChatSuggestionSpec[] = [
      {
        id: 'improve-summary',
        label: isFr ? 'Améliorer le résumé' : 'Improve summary',
        prompt: isFr
          ? 'Réécris et améliore mon résumé professionnel pour qu’il soit plus percutant et orienté résultats.'
          : 'Rewrite and improve my professional summary to be more impactful and results-oriented.',
      },
      {
        id: 'add-ats-keywords',
        label: isFr ? 'Ajouter mots-clés ATS' : 'Add ATS keywords',
        prompt: isFr
          ? 'Ajoute à mes compétences CV et DC les mots-clés pertinents de l’offre ciblée qui me manquent.'
          : 'Add the relevant missing keywords from the target job offer to my CV and Dossier skills.',
      },
      {
        id: 'enrich-experience',
        label: isFr ? 'Enrichir dernière expérience' : 'Enrich latest experience',
        prompt: isFr
          ? 'Enrichis la description CV et le contexte DC de ma dernière expérience avec des réalisations concrètes.'
          : 'Enrich the CV description and Dossier context of my latest experience with concrete achievements.',
      },
    ];
    if (application) {
      if (application.status === 'accepted') {
        list.push({
          id: 'career-tracking-goals',
          label: isFr ? 'Ajouter objectifs carrière' : 'Add career goals',
          prompt: isFr
            ? 'Ajoute au suivi de carrière de cette candidature des objectifs de carrière concrets et les compétences à développer associées.'
            : 'Add concrete career goals and related skills to develop to this application’s career tracking.',
        });
      } else {
        list.push({
          id: 'application-notes',
          label: isFr ? 'Enrichir notes candidature' : 'Update application notes',
          prompt: isFr
            ? 'Ajoute dans les notes de la candidature ouverte une synthèse structurée de mes 3 meilleurs arguments pour ce poste.'
            : 'Append a structured summary of my top 3 talking points for this role to the open application notes.',
        });
      }
    }
    return list;
  }

  // Coach mode
  if (!application) {
    return [
      {
        id: 'portfolio-review',
        label: isFr ? 'Faire le point' : 'Search check-in',
        prompt: isFr
          ? 'Fais le point sur ma recherche : où j’en suis dans mon portefeuille de candidatures, quelles relances faire et où concentrer mon énergie ?'
          : 'Give me a check-in on my search: where my applications portfolio stands, which follow-ups to send and where to focus.',
      },
      {
        id: 'priorities',
        label: isFr ? 'Priorités de la semaine' : 'Weekly priorities',
        prompt: isFr
          ? 'À partir de mon portefeuille de candidatures, quelles sont les 3 actions prioritaires à faire cette semaine ?'
          : 'Based on my applications portfolio, what are the top 3 actions for this week?',
      },
      baseSkillsPrompt(isFr),
      {
        id: 'salary-estimate',
        label: isFr ? 'Estimer salaire / TJM' : 'Salary / Rate estimate',
        prompt: isFr
          ? 'Peux-tu estimer mon salaire de marché réaliste (en CDI brut/net) et mon TJM freelance pour ce profil en 2026, avec des arguments de négociation ?'
          : 'Can you estimate my realistic market salary (gross/net) and freelance daily rate for this profile in 2026, with negotiation arguments?',
      },
    ];
  }

  const baseGaps: ChatSuggestionSpec = {
    id: 'skills-gaps',
    label: isFr ? 'Compétences à ajouter' : 'Skills to add',
    prompt: isFr
      ? 'Quelles compétences clés me manquent ou devrais-je valoriser davantage pour correspondre à cette offre ou ce poste ?'
      : 'Which key skills am I missing or should I highlight more to match this offer or role?',
  };
  const baseSalary: ChatSuggestionSpec = {
    id: 'salary-estimate',
    label: isFr ? 'Estimer salaire / TJM' : 'Salary / Rate estimate',
    prompt: isFr
      ? 'Peux-tu estimer mon salaire de marché réaliste (en CDI brut/net) et mon TJM freelance pour ce profil et cette offre en 2026, avec des arguments de négociation ?'
      : 'Can you estimate my realistic market salary (gross/net) and freelance daily rate for this profile and offer in 2026, with negotiation arguments?',
  };
  const baseStrengths: ChatSuggestionSpec = {
    id: 'strengths-gaps',
    label: isFr ? 'Forces & Faiblesses' : 'Strengths & Gaps',
    prompt: isFr
      ? 'Fais une analyse rapide de mes points forts et axes d’amélioration par rapport à cette offre/ce rôle.'
      : 'Give me a quick analysis of my strengths and improvement areas against this offer/role.',
  };

  if (application.status === 'applied') {
    return [
      {
        id: 'follow-up-message',
        label: isFr ? 'Rédiger une relance' : 'Draft follow-up',
        prompt: isFr
          ? 'Rédige un message de relance court et professionnel pour cette candidature en t’appuyant sur mon historique d’échange.'
          : 'Write a short, professional follow-up message for this application based on my exchange history.',
      },
      baseSkillsPrompt(isFr),
      baseSalary,
      baseStrengths,
    ];
  }

  if (application.status === 'interviewing') {
    return [
      {
        id: 'interview-pitch',
        label: isFr ? 'Arguments d’entretien' : 'Interview talking points',
        prompt: isFr
          ? 'Quels sont les 3 meilleurs arguments concrets (réalisations chiffrées de mon CV) à préparer pour l’entretien d’embauche ?'
          : 'What are the top 3 concrete talking points (quantified achievements from my resume) to prepare for the interview?',
      },
      {
        id: 'interview-questions',
        label: isFr ? 'Questions à poser' : 'Questions to ask',
        prompt: isFr
          ? 'Quelles questions pertinentes poser lors du prochain entretien pour évaluer précisément le poste et l’équipe ?'
          : 'What relevant questions should I ask in the next interview to accurately assess the role and team?',
      },
      baseSalary,
      baseGaps,
    ];
  }

  if (application.status === 'offer') {
    return [
      {
        id: 'negotiate-offer',
        label: isFr ? 'Négocier l’offre' : 'Negotiate the offer',
        prompt: isFr
          ? 'Prépare ma négociation pour cette offre reçue : marge de manœuvre, arguments chiffrés et réponse type.'
          : 'Prepare my negotiation for this offer: room for maneuver, quantified arguments and a ready-to-use reply.',
      },
      baseSalary,
      baseStrengths,
      baseGaps,
    ];
  }

  if (application.status === 'rejected') {
    return [
      {
        id: 'rejection-debrief',
        label: isFr ? 'Débrief du refus' : 'Rejection debrief',
        prompt: isFr
          ? 'Fais un débrief de ce refus à partir des étapes d’entretien et des notes : causes probables, enseignements et axes pour ma prochaine candidature.'
          : 'Debrief this rejection from the interview steps and notes: likely causes, lessons learned and improvement areas for my next application.',
      },
      baseGaps,
      baseStrengths,
      baseSalary,
    ];
  }

  if (application.status === 'accepted') {
    return [
      {
        id: 'career-review',
        label: isFr ? 'Bilan de carrière' : 'Career review',
        prompt: isFr
          ? 'Fais un bilan de carrière sur ce poste accepté à partir de mon suivi de carrière et propose les prochaines priorités.'
          : 'Produce a career review for this accepted role from my career tracking and suggest next priorities.',
      },
      {
        id: 'renegotiation',
        label: isFr ? 'Préparer la renégociation' : 'Prepare renegotiation',
        prompt: isFr
          ? 'Prépare ma renégociation salariale / TJM à partir de mes réalisations et compétences développées en poste.'
          : 'Prepare my salary / daily rate renegotiation from my achievements and skills developed in the role.',
      },
      baseGaps,
      baseSalary,
    ];
  }

  // draft or unknown status
  return [
    baseGaps,
    baseStrengths,
    baseSalary,
  ];
}

function baseSkillsPrompt(isFr: boolean): ChatSuggestionSpec {
  return {
    id: 'skills-gaps',
    label: isFr ? 'Compétences à ajouter' : 'Skills to add',
    prompt: isFr
      ? 'Quelles compétences clés me manquent ou devrais-je valoriser davantage pour correspondre à cette offre ou ce poste ?'
      : 'Which key skills am I missing or should I highlight more to match this offer or role?',
  };
}
