import type { FormEvent, RefObject } from 'react';
import { Calendar, CheckCircle2, Clock, ListChecks, Plus, Trash2, XCircle } from 'lucide-react';
import type { InterviewStep } from '../../../types/tracker';
import { AppIcon } from '../../Common/AppIcon';
import { EmptyState } from '../../Common/EmptyState';
import { MODAL_INPUT_CLASS } from '../../Common/Modal';
import { CARD_CLASS } from './applicationDetailStyles';

interface Props {
  isFrench: boolean;
  language: 'en' | 'fr';
  currentSteps: InterviewStep[];
  activeStepId: string | null;
  newStepTitle: string;
  setNewStepTitle: (value: string) => void;
  stepInputRef: RefObject<HTMLInputElement | null>;
  handleAddStep: (e: FormEvent) => void;
  handleSelectStep: (stepId: string) => void;
  handleDeleteStep: (stepId: string) => void;
}

export default function RecruitmentTimelineCard({
  isFrench,
  language,
  currentSteps,
  activeStepId,
  newStepTitle,
  setNewStepTitle,
  stepInputRef,
  handleAddStep,
  handleSelectStep,
  handleDeleteStep,
}: Props) {
  return (
    <section className={`${CARD_CLASS} p-4 text-xs space-y-3`}>
      <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
        <AppIcon icon={ListChecks} size={15} className="text-accent" />
        <span>{isFrench ? 'Étapes de recrutement' : 'Recruitment timeline'}</span>
      </h3>

      <form onSubmit={handleAddStep} className="flex gap-2">
        <input
          ref={stepInputRef}
          type="text"
          value={newStepTitle}
          onChange={(e) => setNewStepTitle(e.target.value)}
          placeholder={isFrench ? 'Ex : Entretien RH, Tech...' : 'e.g. HR Interview, Tech...'}
          aria-label={isFrench ? 'Nouvelle étape de recrutement' : 'New recruitment step'}
          className={MODAL_INPUT_CLASS}
          required
        />
        <button
          type="submit"
          aria-label={isFrench ? 'Ajouter une étape' : 'Add step'}
          className="shrink-0 bg-accent hover:bg-accent-hover text-accent-foreground px-3 rounded-[var(--radius-control)] transition-colors cursor-pointer inline-flex items-center justify-center"
        >
          <AppIcon icon={Plus} size={15} />
        </button>
      </form>

      {currentSteps.length === 0 ? (
        <EmptyState
          compact
          icon={Calendar}
          lang={language}
          title={isFrench ? 'Aucune étape définie' : 'No steps yet'}
          description={
            isFrench
              ? 'Ajoutez votre première étape (RH, Technique, Fit) ci-dessus.'
              : 'Add your first interview step (HR, Technical, Fit) above.'
          }
          action={{
            label: isFrench ? 'Ajouter une étape' : 'Add a step',
            icon: Plus,
            onClick: () => stepInputRef.current?.focus(),
          }}
        />
      ) : (
        <div
          data-testid="detail-interview-timeline"
          className="relative space-y-2 pl-3 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-border-subtle dark:before:bg-gray-800"
        >
          {currentSteps.map((step) => {
            const isActive = step.id === activeStepId;
            const StepIcon =
              step.status === 'completed'
                ? CheckCircle2
                : step.status === 'failed'
                ? XCircle
                : Clock;
            const stepIconColor =
              step.status === 'completed'
                ? 'text-status-success'
                : step.status === 'failed'
                ? 'text-status-danger'
                : 'text-status-warning';

            return (
              <div
                key={step.id}
                onClick={() => handleSelectStep(step.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectStep(step.id);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-pressed={isActive}
                className={`relative p-2.5 rounded-[var(--radius-control)] border cursor-pointer transition-colors duration-[var(--duration-fast)] flex items-center justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isActive
                    ? 'bg-accent-subtle/70 dark:bg-indigo-950/35 border-accent-border dark:border-indigo-800 text-ink-primary dark:text-gray-100'
                    : 'bg-surface-card dark:bg-gray-900 border-border-subtle dark:border-gray-800 hover:bg-surface-subtle dark:hover:bg-gray-800/60 text-ink-secondary dark:text-gray-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AppIcon icon={StepIcon} size={14} className={`${stepIconColor} shrink-0`} />
                  <span className="font-medium truncate">{step.title}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteStep(step.id);
                  }}
                  aria-label={
                    isFrench ? `Supprimer l’étape ${step.title}` : `Delete step ${step.title}`
                  }
                  className="p-1 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-status-danger hover:bg-status-danger-subtle dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0"
                >
                  <AppIcon icon={Trash2} size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
