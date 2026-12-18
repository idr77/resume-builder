// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import type { ComparableOffer } from '../../utils/offerComparator';
import OfferComparatorView from '../Tracker/OfferComparatorView';

afterEach(() => {
  cleanup();
});

const reactOnlyResume: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  summary: '',
  experience: [],
  education: [],
  skills: [{ id: 'sk-react', name: 'React' }],
  resumeLanguages: [],
  interests: [],
  targetJobDescription: '',
};

const offers: ComparableOffer[] = [
  {
    id: 'offer-a',
    source: 'wishlist',
    companyName: 'Acme',
    roleTitle: 'Frontend Engineer',
    jobDescription: 'We need React and TypeScript.',
    location: 'Paris',
    contractType: 'cdi',
    remote: 'hybrid',
    salary: '50 000 € / an',
  },
  {
    id: 'offer-b',
    source: 'application',
    companyName: 'Doctolib',
    roleTitle: 'Lead React',
    jobDescription: 'React',
    location: 'Lyon',
    contractType: 'freelance',
    remote: 'onsite',
    salary: '600 € / j',
    status: 'interviewing',
  },
  {
    id: 'offer-c',
    source: 'wishlist',
    companyName: 'Alan',
    roleTitle: 'Frontend',
    jobDescription: '',
    location: 'Remote',
    contractType: 'freelance',
    remote: 'remote',
    salary: '',
  },
  {
    id: 'offer-d',
    source: 'application',
    companyName: 'Qonto',
    roleTitle: 'React Engineer',
    jobDescription: 'React',
    location: 'Paris',
    contractType: 'cdi',
    remote: '',
    salary: '52 000 € / an',
    status: 'applied',
  },
];

const selectOffer = (id: string) => {
  fireEvent.click(screen.getByTestId(`offer-comparator-select-${id}`));
};

describe('Tracker/OfferComparatorView — rendu', () => {
  it('affiche un EmptyState quand aucune offre n’est disponible', () => {
    render(
      <OfferComparatorView offers={[]} activeResumeData={reactOnlyResume} language="fr" />
    );

    expect(screen.getByRole('heading', { name: "Comparateur d'offres" })).toBeInTheDocument();
    expect(screen.getByText('Aucune offre à comparer')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Ajoutez des offres à votre veille ou créez des candidatures, puis revenez les comparer côte à côte.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('affiche le message needTwo tant que moins de 2 offres sont sélectionnées', () => {
    render(
      <OfferComparatorView
        offers={offers}
        activeResumeData={reactOnlyResume}
        language="fr"
      />
    );

    expect(screen.getByTestId('offer-comparator-count')).toHaveTextContent(
      '0 sélectionnée(s) (max 3)'
    );
    expect(screen.getByTestId('offer-comparator-need-two')).toHaveTextContent(
      'Sélectionnez au moins 2 offres pour lancer la comparaison.'
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    selectOffer('offer-a');

    expect(screen.getByTestId('offer-comparator-count')).toHaveTextContent(
      '1 sélectionnée(s) (max 3)'
    );
    expect(screen.getByTestId('offer-comparator-need-two')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('affiche le tableau comparatif pour 2 offres avec entreprise, salaire, score ATS et mots-clés manquants', () => {
    render(
      <OfferComparatorView
        offers={offers}
        activeResumeData={reactOnlyResume}
        language="fr"
      />
    );

    selectOffer('offer-a');
    selectOffer('offer-b');

    expect(screen.queryByTestId('offer-comparator-need-two')).not.toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Tableau comparatif des offres' });
    expect(table).toBeInTheDocument();
    expect(table).toHaveTextContent('Acme');
    expect(table).toHaveTextContent('Doctolib');
    expect(table).toHaveTextContent('Frontend Engineer');
    expect(table).toHaveTextContent('Lead React');
    expect(table).toHaveTextContent('50 000 € / an');
    expect(table).toHaveTextContent('600 € / j');
    expect(table).toHaveTextContent('Hybride');
    expect(table).toHaveTextContent('CDI');
    expect(table).toHaveTextContent('Présentiel');
    expect(table).toHaveTextContent('Freelance');
    expect(table).toHaveTextContent('Paris');
    expect(table).toHaveTextContent('Lyon');
    expect(table).toHaveTextContent('Entretien');
    expect(table).toHaveTextContent('Veille');
    expect(table).toHaveTextContent('Candidature');

    // Score ATS local : 50 % pour Acme (React trouvé, TypeScript manquant), 100 % pour Doctolib.
    expect(screen.getByTestId('offer-comparator-ats-offer-a')).toHaveTextContent('50%');
    expect(screen.getByTestId('offer-comparator-ats-offer-b')).toHaveTextContent('100%');

    // Meilleure offre mise en évidence.
    expect(screen.getByTestId('offer-comparator-best-offer-b')).toHaveTextContent(
      'Meilleur score ATS'
    );
    expect(screen.queryByTestId('offer-comparator-best-offer-a')).not.toBeInTheDocument();

    // Mots-clés manquants : TypeScript pour Acme, aucun pour Doctolib.
    expect(screen.getByTestId('offer-comparator-missing-offer-a')).toHaveTextContent('typescript');
    expect(screen.getByTestId('offer-comparator-missing-offer-b')).toHaveTextContent('Aucun');
  });

  it('plafonne la sélection à 3 offres et affiche maxThree à la 4e tentative', () => {
    render(
      <OfferComparatorView
        offers={offers}
        activeResumeData={reactOnlyResume}
        language="fr"
      />
    );

    selectOffer('offer-a');
    selectOffer('offer-b');
    selectOffer('offer-c');

    expect(screen.getByTestId('offer-comparator-count')).toHaveTextContent(
      '3 sélectionnée(s) (max 3)'
    );
    expect(screen.getByRole('table')).toHaveTextContent('Alan');

    selectOffer('offer-d');

    expect(screen.getByTestId('offer-comparator-max-warning')).toHaveTextContent(
      'Vous pouvez comparer 3 offres au maximum à la fois.'
    );
    expect(screen.getByTestId('offer-comparator-select-offer-d')).not.toBeChecked();
    expect(screen.getByTestId('offer-comparator-count')).toHaveTextContent(
      '3 sélectionnée(s) (max 3)'
    );
    expect(screen.queryByTestId('offer-comparator-col-offer-d')).not.toBeInTheDocument();
    expect(screen.getByTestId('offer-comparator-col-offer-a')).toBeInTheDocument();
    expect(screen.getByTestId('offer-comparator-col-offer-b')).toBeInTheDocument();
    expect(screen.getByTestId('offer-comparator-col-offer-c')).toBeInTheDocument();
  });

  it('efface la sélection avec clearSelection', () => {
    render(
      <OfferComparatorView
        offers={offers}
        activeResumeData={reactOnlyResume}
        language="fr"
      />
    );

    selectOffer('offer-a');
    selectOffer('offer-b');
    expect(screen.getByRole('table')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('offer-comparator-clear'));

    expect(screen.getByTestId('offer-comparator-count')).toHaveTextContent(
      '0 sélectionnée(s) (max 3)'
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByTestId('offer-comparator-need-two')).toBeInTheDocument();
    expect(screen.getByTestId('offer-comparator-select-offer-a')).not.toBeChecked();
    expect(screen.getByTestId('offer-comparator-select-offer-b')).not.toBeChecked();
  });

  it('affiche les libellés anglais et des classes dark mode appairées', () => {
    render(
      <OfferComparatorView
        offers={offers}
        activeResumeData={reactOnlyResume}
        language="en"
      />
    );

    expect(screen.getByRole('heading', { name: 'Compare offers' })).toBeInTheDocument();
    expect(screen.getByTestId('offer-comparator-selection').className).toContain(
      'dark:bg-gray-900'
    );
    expect(screen.getByTestId('offer-comparator-selection')).toHaveTextContent('Watchlist');
    expect(screen.getByTestId('offer-comparator-selection')).toHaveTextContent('Application');

    selectOffer('offer-a');
    selectOffer('offer-b');

    const table = screen.getByRole('table', { name: 'Offer comparison table' });
    expect(table).toBeInTheDocument();
    expect(table).toHaveTextContent('Company');
    expect(table).toHaveTextContent('Salary / daily rate');
    expect(table).toHaveTextContent('Best ATS score');
    expect(table).toHaveTextContent('Hybrid');
    expect(table).toHaveTextContent('On-site');
    expect(table).toHaveTextContent('None');
    expect(screen.getByTestId('offer-comparator-table-card').className).toContain(
      'dark:bg-gray-900'
    );
  });
});
