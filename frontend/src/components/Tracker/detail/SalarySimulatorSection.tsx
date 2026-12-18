import type { FeatureKey } from '../../../types/billing';
import { Calculator, Loader2, Sparkles } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { EmptyState } from '../../Common/EmptyState';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import { MODAL_INPUT_CLASS, MODAL_LABEL_CLASS } from '../../Common/Modal';
import { ProBadge } from '../../Billing/ProBadge';
import { CARD_CLASS, COMPACT_SELECT_CLASS, SUB_PANEL_CLASS } from './applicationDetailStyles';
import { getTranslation } from '../../../i18n/translations';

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
  const t = getTranslation(language).trackerDetail;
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
              {t.salaryTjmSimulator}
            </span>
          </h3>
          <p className="text-caption text-ink-muted dark:text-gray-400 mt-0.5">
            {t.compareExpectationsAgainstOfferEstimate}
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
              ? t.analyzing
              : t.estimateAi}
          </span>
          {!canUseFeature('salary_estimate') && <ProBadge />}
        </button>
      </div>

      {/* Inputs Panel */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor="comp-contract-type" className={MODAL_LABEL_CLASS}>
            {t.contractType}
          </label>
          <select
            id="comp-contract-type"
            value={compContractType}
            onChange={(e) =>
              setCompContractType(e.target.value as 'cdi' | 'freelance' | '')
            }
            className={`w-full ${COMPACT_SELECT_CLASS} py-2`}
          >
            <option value="">-- {t.select} --</option>
            <option value="cdi">CDI</option>
            <option value="freelance">Freelance (TJM)</option>
          </select>
        </div>

        <div>
          <label htmlFor="comp-company-type" className={MODAL_LABEL_CLASS}>
            {t.companyType}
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
            <option value="">-- {t.select} --</option>
            <option value="startup">Startup</option>
            <option value="scaleup">Scaleup</option>
            <option value="pme">PME</option>
            <option value="esn">ESN / ESN Digitale</option>
            <option value="grand_groupe">Grand Groupe</option>
          </select>
        </div>

        <div>
          <label htmlFor="comp-location" className={MODAL_LABEL_CLASS}>
            {t.jobLocation}
          </label>
          <input
            id="comp-location"
            type="text"
            value={compLocation}
            onChange={(e) => setCompLocation(e.target.value)}
            placeholder={t.londonRemote}
            className={MODAL_INPUT_CLASS}
          />
        </div>
      </div>

      {compContractType === 'cdi' && (
        <div className={`${SUB_PANEL_CLASS} p-3.5 space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="comp-salary-expectation" className={MODAL_LABEL_CLASS}>
                {t.myExpectationsAnnualGross}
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
                {t.companyOfferAnnualGross}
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
                {t.offerVsExpectationGap}
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  compDelta >= 0 ? 'text-status-success' : 'text-status-warning'
                }`}
              >
                {compDelta >= 0 ? `+${compDelta}` : compDelta} € / {t.yr}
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
                {t.myDesiredTjmDay}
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
                {t.companyTjmOfferDay}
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
                {t.offerVsTargetTjmGap}
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  compDelta >= 0 ? 'text-status-success' : 'text-status-warning'
                }`}
              >
                {compDelta >= 0 ? `+${compDelta}` : compDelta} € / {t.day}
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
              {t.aiComparativeAnalysisValuation}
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
              title={t.noEstimationGeneratedYet}
              description={
                t.fillExpectationsClickEstimateAiMarketRange
              }
            />
          )}
        </div>
      ) : (
        <EmptyState
          compact
          icon={Calculator}
          lang={language}
          title={t.selectContractType}
          description={
            t.chooseCdiFreelanceTjmAboveEnterExpectations
          }
        />
      )}
    </section>
  );
}
