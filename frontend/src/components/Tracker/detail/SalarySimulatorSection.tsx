import type { FeatureKey } from '../../../types/billing';
import { Calculator, Loader2, Sparkles } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { EmptyState } from '../../Common/EmptyState';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import { MODAL_INPUT_CLASS, MODAL_LABEL_CLASS } from '../../Common/Modal';
import { ProBadge } from '../../Billing/ProBadge';
import { CARD_CLASS, COMPACT_SELECT_CLASS, SUB_PANEL_CLASS } from './applicationDetailStyles';

interface Props {
  isFrench: boolean;
  language: 'en' | 'fr';
  canUseFeature: (feature: FeatureKey) => boolean;
  handleGenerateSalaryEstimate: () => Promise<void>;
  isEstimatingSalary: boolean;
  compContractType: 'cdi' | 'freelance' | '';
  setCompContractType: (value: 'cdi' | 'freelance' | '') => void;
  compCompanyType: 'startup' | 'scaleup' | 'pme' | 'esn' | 'grand_groupe' | '';
  setCompCompanyType: (value: 'startup' | 'scaleup' | 'pme' | 'esn' | 'grand_groupe' | '') => void;
  compLocation: string;
  setCompLocation: (value: string) => void;
  compSalaryExpectation: number | undefined;
  setCompSalaryExpectation: (value: number | undefined) => void;
  compSalaryOffer: number | undefined;
  setCompSalaryOffer: (value: number | undefined) => void;
  compTjmExpectation: number | undefined;
  setCompTjmExpectation: (value: number | undefined) => void;
  compTjmOffer: number | undefined;
  setCompTjmOffer: (value: number | undefined) => void;
  compDelta: number | null;
  compSalaryEstimateAiResult: string;
}

export default function SalarySimulatorSection({
  isFrench,
  language,
  canUseFeature,
  handleGenerateSalaryEstimate,
  isEstimatingSalary,
  compContractType,
  setCompContractType,
  compCompanyType,
  setCompCompanyType,
  compLocation,
  setCompLocation,
  compSalaryExpectation,
  setCompSalaryExpectation,
  compSalaryOffer,
  setCompSalaryOffer,
  compTjmExpectation,
  setCompTjmExpectation,
  compTjmOffer,
  setCompTjmOffer,
  compDelta,
  compSalaryEstimateAiResult,
}: Props) {
  return (
    <section
      data-testid="detail-salary-simulator"
      className={`${CARD_CLASS} p-4 sm:p-5 text-xs space-y-4`}
    >
      <div className="flex flex-wrap justify-between items-center gap-2.5 border-b border-border-subtle dark:border-gray-800 pb-3">
        <div>
          <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
            <AppIcon icon={Calculator} size={15} className="text-accent" />
            <span>
              {isFrench
                ? 'Simulateur & estimateur salarial / TJM'
                : 'Salary & TJM simulator'}
            </span>
          </h3>
          <p className="text-caption text-ink-muted dark:text-gray-400 mt-0.5">
            {isFrench
              ? 'Comparez vos attentes à la proposition reçue et estimez la fourchette de marché.'
              : 'Compare your expectations against the offer and estimate market compensation.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerateSalaryEstimate}
          disabled={isEstimatingSalary || !compContractType}
          className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-foreground px-3.5 py-1.5 rounded-[var(--radius-control)] font-semibold text-xs shadow-2xs transition-colors cursor-pointer disabled:bg-surface-muted dark:disabled:bg-gray-800 disabled:text-ink-muted dark:disabled:text-gray-500 disabled:cursor-not-allowed"
        >
          <AppIcon
            icon={isEstimatingSalary ? Loader2 : Sparkles}
            size={13}
            className={isEstimatingSalary ? 'animate-spin' : undefined}
          />
          <span>
            {isEstimatingSalary
              ? isFrench
                ? 'Analyse...'
                : 'Analyzing...'
              : isFrench
              ? 'Estimer avec l’IA'
              : 'Estimate with AI'}
          </span>
          {!canUseFeature('salary_estimate') && <ProBadge />}
        </button>
      </div>

      {/* Inputs Panel */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor="comp-contract-type" className={MODAL_LABEL_CLASS}>
            {isFrench ? 'Type de contrat' : 'Contract type'}
          </label>
          <select
            id="comp-contract-type"
            value={compContractType}
            onChange={(e) =>
              setCompContractType(e.target.value as 'cdi' | 'freelance' | '')
            }
            className={`w-full ${COMPACT_SELECT_CLASS} py-2`}
          >
            <option value="">-- {isFrench ? 'Sélectionner' : 'Select'} --</option>
            <option value="cdi">CDI</option>
            <option value="freelance">Freelance (TJM)</option>
          </select>
        </div>

        <div>
          <label htmlFor="comp-company-type" className={MODAL_LABEL_CLASS}>
            {isFrench ? 'Type d’entreprise' : 'Company type'}
          </label>
          <select
            id="comp-company-type"
            value={compCompanyType}
            onChange={(e) =>
              setCompCompanyType(
                e.target.value as
                  | 'startup'
                  | 'scaleup'
                  | 'pme'
                  | 'esn'
                  | 'grand_groupe'
                  | ''
              )
            }
            className={`w-full ${COMPACT_SELECT_CLASS} py-2`}
          >
            <option value="">-- {isFrench ? 'Sélectionner' : 'Select'} --</option>
            <option value="startup">Startup</option>
            <option value="scaleup">Scaleup</option>
            <option value="pme">PME</option>
            <option value="esn">ESN / ESN Digitale</option>
            <option value="grand_groupe">Grand Groupe</option>
          </select>
        </div>

        <div>
          <label htmlFor="comp-location" className={MODAL_LABEL_CLASS}>
            {isFrench ? 'Localisation du poste' : 'Job location'}
          </label>
          <input
            id="comp-location"
            type="text"
            value={compLocation}
            onChange={(e) => setCompLocation(e.target.value)}
            placeholder={isFrench ? 'ex : Paris, Remote...' : 'e.g. London, Remote...'}
            className={MODAL_INPUT_CLASS}
          />
        </div>
      </div>

      {compContractType === 'cdi' && (
        <div className={`${SUB_PANEL_CLASS} p-3.5 space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="comp-salary-expectation" className={MODAL_LABEL_CLASS}>
                {isFrench
                  ? 'Mes attentes (annuel brut €)'
                  : 'My expectations (annual gross €)'}
              </label>
              <input
                id="comp-salary-expectation"
                type="number"
                value={compSalaryExpectation ?? ''}
                onChange={(e) =>
                  setCompSalaryExpectation(
                    e.target.value ? Number(e.target.value) : undefined
                  )
                }
                placeholder="ex : 55000"
                className={MODAL_INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="comp-salary-offer" className={MODAL_LABEL_CLASS}>
                {isFrench
                  ? 'Proposition entreprise (annuel brut €)'
                  : 'Company offer (annual gross €)'}
              </label>
              <input
                id="comp-salary-offer"
                type="number"
                value={compSalaryOffer ?? ''}
                onChange={(e) =>
                  setCompSalaryOffer(e.target.value ? Number(e.target.value) : undefined)
                }
                placeholder="ex : 52000"
                className={MODAL_INPUT_CLASS}
              />
            </div>
          </div>
          {compDelta !== null && (
            <div className="flex items-center justify-between text-xs pt-2 border-t border-border-subtle dark:border-gray-800">
              <span className="text-ink-muted dark:text-gray-400">
                {isFrench ? 'Écart proposition / attente :' : 'Offer vs expectation gap:'}
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  compDelta >= 0 ? 'text-status-success' : 'text-status-warning'
                }`}
              >
                {compDelta >= 0 ? `+${compDelta}` : compDelta} € / {isFrench ? 'an' : 'yr'}
              </span>
            </div>
          )}
        </div>
      )}

      {compContractType === 'freelance' && (
        <div className={`${SUB_PANEL_CLASS} p-3.5 space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="comp-tjm-expectation" className={MODAL_LABEL_CLASS}>
                {isFrench ? 'Mon TJM souhaité (€/jour)' : 'My desired TJM (€/day)'}
              </label>
              <input
                id="comp-tjm-expectation"
                type="number"
                value={compTjmExpectation ?? ''}
                onChange={(e) =>
                  setCompTjmExpectation(e.target.value ? Number(e.target.value) : undefined)
                }
                placeholder="ex : 600"
                className={MODAL_INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="comp-tjm-offer" className={MODAL_LABEL_CLASS}>
                {isFrench ? 'Proposition de TJM (€/jour)' : 'Company TJM offer (€/day)'}
              </label>
              <input
                id="comp-tjm-offer"
                type="number"
                value={compTjmOffer ?? ''}
                onChange={(e) =>
                  setCompTjmOffer(e.target.value ? Number(e.target.value) : undefined)
                }
                placeholder="ex : 550"
                className={MODAL_INPUT_CLASS}
              />
            </div>
          </div>
          {compDelta !== null && (
            <div className="flex items-center justify-between text-xs pt-2 border-t border-border-subtle dark:border-gray-800">
              <span className="text-ink-muted dark:text-gray-400">
                {isFrench ? 'Écart TJM proposé / souhaité :' : 'Offer vs target TJM gap:'}
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  compDelta >= 0 ? 'text-status-success' : 'text-status-warning'
                }`}
              >
                {compDelta >= 0 ? `+${compDelta}` : compDelta} € / {isFrench ? 'jour' : 'day'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* AI Estimation Result Panel */}
      {compContractType ? (
        <div className="space-y-2.5 pt-2 border-t border-border-subtle dark:border-gray-800">
          <h4 className="font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-1.5">
            <AppIcon icon={Sparkles} size={14} className="text-accent" />
            <span>
              {isFrench
                ? 'Analyse comparative & estimation IA'
                : 'AI comparative analysis & valuation'}
            </span>
          </h4>

          {compSalaryEstimateAiResult ? (
            <div className={`${SUB_PANEL_CLASS} p-4 max-h-96 overflow-y-auto`}>
              <MarkdownRenderer content={compSalaryEstimateAiResult} />
            </div>
          ) : (
            <EmptyState
              compact
              icon={Calculator}
              lang={language}
              title={isFrench ? 'Aucune estimation générée' : 'No estimation generated yet'}
              description={
                isFrench
                  ? 'Renseignez vos attentes et cliquez sur « Estimer avec l’IA » pour obtenir une simulation nette et des arguments de négociation.'
                  : 'Fill in your expectations and click "Estimate with AI" for a market range and negotiation strategy.'
              }
            />
          )}
        </div>
      ) : (
        <EmptyState
          compact
          icon={Calculator}
          lang={language}
          title={isFrench ? 'Sélectionnez un type de contrat' : 'Select a contract type'}
          description={
            isFrench
              ? 'Choisissez CDI ou Freelance (TJM) pour renseigner vos attentes et lancer la simulation.'
              : 'Choose CDI or Freelance (TJM) above to enter expectations and run the simulator.'
          }
        />
      )}
    </section>
  );
}
