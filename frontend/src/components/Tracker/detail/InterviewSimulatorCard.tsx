import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Loader2,
  MessageSquare,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type { ResumeData } from '../../../types/resume';
import type { ToastInput } from '../../../utils/toastQueue';
import { getTranslation } from '../../../i18n/translations';
import { AppIcon } from '../../Common/AppIcon';
import { EmptyState } from '../../Common/EmptyState';
import { CARD_CLASS, SUB_PANEL_CLASS } from './applicationDetailStyles';
import {
  buildSimulatorSessionKey,
  clearSimulatorSession,
  evaluateStarAnswer,
  generateInterviewQuestions,
  generateLocalInterviewQuestions,
  loadSimulatorSession,
  saveSimulatorSession,
  type SimulatorQuestionCategory,
  type SimulatorSession,
  type StarDimensionKey,
} from '../../../utils/interviewSimulator';
import { getActiveApiKey } from '../../../utils/llmApiService';
import { apiService } from '../../../utils/apiService';
import {
  pushInterviewSimulatorToCloud,
  readLocalSimulatorSessions,
} from '../../../utils/toolkitSync';

export interface InterviewSimulatorCardProps {
  applicationId: string;
  stepId?: string | null;
  stepTitle?: string;
  companyName: string;
  roleTitle: string;
  jobDescription: string;
  resumeData: ResumeData;
  language: 'en' | 'fr';
  pushToast?: (input: ToastInput) => string;
}

interface SpeechAlternativeLike {
  transcript?: string;
}

interface SpeechResultLike {
  0?: SpeechAlternativeLike;
  isFinal?: boolean;
  length?: number;
}

interface SpeechResultEventLike {
  results: ArrayLike<SpeechResultLike>;
  resultIndex?: number;
}

interface SpeechErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((event: SpeechResultEventLike) => void) | null;
  onerror: ((event: SpeechErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const getSpeechRecognitionConstructor = (): SpeechRecognitionConstructor | null => {
  if (typeof window === 'undefined') return null;
  const speechWindow = window as SpeechWindow;
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
};

const isAiLikelyConfigured = (): boolean => {
  try {
    return Boolean(getActiveApiKey()) || apiService.isLoggedIn();
  } catch {
    return false;
  }
};

const CATEGORY_ICON_TINT: Record<SimulatorQuestionCategory, string> = {
  motivation: 'text-accent',
  technical: 'text-sky-600 dark:text-sky-400',
  behavioral: 'text-emerald-600 dark:text-emerald-400',
  situational: 'text-amber-600 dark:text-amber-400',
  role: 'text-violet-600 dark:text-violet-400',
};

interface InterviewSimulatorCardInnerProps
  extends Omit<InterviewSimulatorCardProps, 'applicationId' | 'stepId'> {
  sessionKey: string;
}

export default function InterviewSimulatorCard({
  applicationId,
  stepId,
  ...rest
}: InterviewSimulatorCardProps) {
  const sessionKey = useMemo(
    () => buildSimulatorSessionKey(applicationId, stepId ?? undefined),
    [applicationId, stepId]
  );

  // Remount the inner card whenever the application/step key changes so the
  // persisted session for that key is loaded fresh from localStorage.
  return (
    <InterviewSimulatorCardInner
      key={sessionKey}
      sessionKey={sessionKey}
      stepTitle={rest.stepTitle}
      companyName={rest.companyName}
      roleTitle={rest.roleTitle}
      jobDescription={rest.jobDescription}
      resumeData={rest.resumeData}
      language={rest.language}
      pushToast={rest.pushToast}
    />
  );
}

function InterviewSimulatorCardInner({
  sessionKey,
  stepTitle,
  companyName,
  roleTitle,
  jobDescription,
  resumeData,
  language,
  pushToast,
}: InterviewSimulatorCardInnerProps) {
  const t = getTranslation(language).interviewSimulator;

  const [session, setSession] = useState<SimulatorSession | null>(() =>
    loadSimulatorSession(sessionKey)
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerDraft, setAnswerDraft] = useState<string>(() => {
    const initial = loadSimulatorSession(sessionKey);
    if (!initial) return '';
    const firstQuestion = initial.questions[0];
    return firstQuestion ? initial.answers[firstQuestion.id] || '' : '';
  });
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [oralError, setOralError] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechCtor] = useState<SpeechRecognitionConstructor | null>(() =>
    getSpeechRecognitionConstructor()
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const speechSupported = speechCtor !== null;

  const stopListening = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors.
      }
    }
    setListening(false);
  }, []);

  useEffect(
    () => () => {
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        try {
          recognition.abort?.();
        } catch {
          // Ignore abort errors.
        }
      }
    },
    []
  );

  const handleGenerate = async () => {
    if (loading) return;
    setLoading(true);
    setNotice(null);
    setValidationError(null);
    setOralError(false);
    const aiConfigured = isAiLikelyConfigured();
    const input = {
      companyName,
      roleTitle,
      jobDescription,
      resumeData,
      stepTitle,
      language,
    };

    try {
      const result = await generateInterviewQuestions(input);
      const nextSession: SimulatorSession = {
        questions: result.questions,
        answers: {},
        feedbacks: {},
        source: result.source,
        updatedAt: new Date().toISOString(),
      };
      saveSimulatorSession(sessionKey, nextSession);
      pushInterviewSimulatorToCloud(readLocalSimulatorSessions());
      setSession(nextSession);
      setCurrentIndex(0);
      setAnswerDraft('');
      if (result.source === 'local') {
        setNotice(aiConfigured ? t.aiError : t.localFallbackNotice);
      }
    } catch {
      // Defensive fallback: never leave the user without questions.
      const questions = generateLocalInterviewQuestions(input);
      const nextSession: SimulatorSession = {
        questions,
        answers: {},
        feedbacks: {},
        source: 'local',
        updatedAt: new Date().toISOString(),
      };
      saveSimulatorSession(sessionKey, nextSession);
      pushInterviewSimulatorToCloud(readLocalSimulatorSessions());
      setSession(nextSession);
      setCurrentIndex(0);
      setAnswerDraft('');
      setNotice(aiConfigured ? t.aiError : t.localFallbackNotice);
    } finally {
      setLoading(false);
    }
  };

  const goToQuestion = (index: number) => {
    if (!session) return;
    const clamped = Math.min(Math.max(index, 0), session.questions.length - 1);
    if (clamped === currentIndex) return;
    stopListening();
    setCurrentIndex(clamped);
    const nextQuestion = session.questions[clamped];
    setAnswerDraft(nextQuestion ? session.answers[nextQuestion.id] || '' : '');
    setValidationError(null);
    setOralError(false);
  };

  const handleEvaluate = () => {
    if (!session) return;
    const question = session.questions[currentIndex];
    const trimmedAnswer = answerDraft.trim();
    if (!trimmedAnswer) {
      setValidationError(t.needAnswer);
      return;
    }
    if (!question) return;

    setValidationError(null);
    const feedback = evaluateStarAnswer(trimmedAnswer, language);
    const nextSession: SimulatorSession = {
      ...session,
      answers: {
        ...session.answers,
        [question.id]: trimmedAnswer,
      },
      feedbacks: {
        ...session.feedbacks,
        [question.id]: feedback,
      },
      updatedAt: new Date().toISOString(),
    };
    saveSimulatorSession(sessionKey, nextSession);
    pushInterviewSimulatorToCloud(readLocalSimulatorSessions());
    setSession(nextSession);
    if (pushToast) {
      pushToast({ message: t.sessionSaved, variant: 'success' });
    }
  };

  const handleRestart = () => {
    if (!session) return;
    stopListening();
    const nextSession: SimulatorSession = {
      ...session,
      answers: {},
      feedbacks: {},
      updatedAt: new Date().toISOString(),
    };
    saveSimulatorSession(sessionKey, nextSession);
    pushInterviewSimulatorToCloud(readLocalSimulatorSessions());
    setSession(nextSession);
    setCurrentIndex(0);
    setAnswerDraft('');
    setValidationError(null);
    setOralError(false);
  };

  const handleClearSession = () => {
    stopListening();
    clearSimulatorSession(sessionKey);
    pushInterviewSimulatorToCloud(readLocalSimulatorSessions());
    setSession(null);
    setCurrentIndex(0);
    setAnswerDraft('');
    setNotice(null);
    setValidationError(null);
    setOralError(false);
  };

  const handleToggleDictation = () => {
    if (listening) {
      stopListening();
      return;
    }
    if (!speechCtor) {
      setOralError(true);
      return;
    }

    try {
      const recognition = new speechCtor();
      recognition.lang = language === 'fr' ? 'fr-FR' : 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: SpeechResultEventLike) => {
        const results = event?.results;
        if (!results) return;
        const start = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
        let transcript = '';
        for (let i = start; i < results.length; i += 1) {
          const alternative = results[i]?.[0];
          if (alternative?.transcript) {
            transcript += `${transcript ? ' ' : ''}${alternative.transcript}`;
          }
        }
        const spoken = transcript.trim();
        if (!spoken) return;
        setAnswerDraft((previous) => {
          const base = previous.trimEnd();
          return base ? `${base} ${spoken}` : spoken;
        });
      };
      recognition.onerror = () => {
        setListening(false);
        setOralError(true);
        recognitionRef.current = null;
      };
      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setOralError(false);
      setListening(true);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setOralError(true);
    }
  };

  const totalQuestions = session?.questions.length ?? 0;
  const currentQuestion = session?.questions[currentIndex];
  const currentFeedback = currentQuestion ? session?.feedbacks[currentQuestion.id] : undefined;
  const answeredCount = session
    ? session.questions.filter((question) => (session.answers[question.id] || '').trim().length > 0)
        .length
    : 0;
  const progressPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const dimensionLabel = (key: StarDimensionKey): string => {
    switch (key) {
      case 'situation':
        return t.starSituation;
      case 'task':
        return t.starTask;
      case 'action':
        return t.starAction;
      case 'result':
        return t.starResult;
    }
  };

  const secondaryButtonClass =
    'inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer hover:bg-surface-subtle dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';
  const primaryButtonClass =
    'inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors cursor-pointer hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';

  const noticeBanner = notice ? (
    <div
      role="status"
      className="flex items-start gap-2 rounded-[var(--radius-control)] border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200"
    >
      <AppIcon icon={Sparkles} size={13} className="mt-0.5 shrink-0" />
      <span>{notice}</span>
    </div>
  ) : null;

  return (
    <section className={`${CARD_CLASS} p-4 sm:p-5 text-xs space-y-4`}>
      <div className="flex flex-wrap justify-between items-start gap-2.5 border-b border-border-subtle dark:border-gray-800 pb-3">
        <div className="space-y-1">
          <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
            <AppIcon icon={MessageSquare} size={15} className="text-accent" />
            <span>{t.title}</span>
          </h3>
          <p className="text-[11px] text-ink-secondary dark:text-gray-300 max-w-2xl leading-relaxed">
            {t.subtitle}
          </p>
        </div>

        {session && session.questions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                session.source === 'ai'
                  ? 'bg-accent-subtle dark:bg-indigo-950/60 text-accent dark:text-indigo-300 border-accent-border dark:border-indigo-800/80'
                  : 'bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-300 border-border-subtle dark:border-gray-700'
              }`}
            >
              <AppIcon icon={session.source === 'ai' ? Sparkles : MessageSquare} size={11} />
              <span>{session.source === 'ai' ? t.aiQuestionsBadge : t.localQuestionsBadge}</span>
            </span>
            <button type="button" onClick={handleRestart} className={secondaryButtonClass}>
              <AppIcon icon={RotateCcw} size={12} />
              <span>{t.restart}</span>
            </button>
            <button type="button" onClick={handleClearSession} className={secondaryButtonClass}>
              <AppIcon icon={Trash2} size={12} />
              <span>{t.clearSession}</span>
            </button>
          </div>
        )}
      </div>

      {noticeBanner}

      {!session || session.questions.length === 0 ? (
        <EmptyState
          compact
          icon={MessageSquare}
          lang={language}
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={{
            label: loading ? t.generating : t.generateQuestions,
            icon: loading ? Loader2 : Sparkles,
            onClick: () => {
              void handleGenerate();
            },
          }}
        />
      ) : (
        <div className="space-y-4">
          {/* Progress */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] text-ink-secondary dark:text-gray-300">
              <span className="font-medium">
                {t.progressLabel
                  .replace('{answered}', String(answeredCount))
                  .replace('{total}', String(totalQuestions))}
              </span>
              <span className="font-semibold text-ink-primary dark:text-gray-100">
                {t.questionCounter
                  .replace('{current}', String(currentIndex + 1))
                  .replace('{total}', String(totalQuestions))}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={totalQuestions}
              aria-valuenow={answeredCount}
              aria-label={t.progressLabel
                .replace('{answered}', String(answeredCount))
                .replace('{total}', String(totalQuestions))}
              className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle dark:bg-gray-800"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Current question */}
          {currentQuestion && (
            <div className={`${SUB_PANEL_CLASS} p-3.5 space-y-2`}>
              <div className="flex items-start gap-2">
                <span
                  className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white dark:bg-gray-950 border border-border-subtle dark:border-gray-800 ${CATEGORY_ICON_TINT[currentQuestion.category] || 'text-accent'}`}
                >
                  <AppIcon icon={MessageSquare} size={11} />
                </span>
                <p className="font-semibold text-sm leading-snug text-ink-primary dark:text-gray-100">
                  {currentQuestion.question}
                </p>
              </div>
              {currentQuestion.hint && (
                <p className="pl-7 text-[11px] leading-relaxed text-ink-muted dark:text-gray-400">
                  {currentQuestion.hint}
                </p>
              )}
            </div>
          )}

          {/* Answer zone + dictation */}
          <div className="space-y-2">
            <label htmlFor="interview-simulator-answer" className="sr-only">
              {t.answerPlaceholder}
            </label>
            <textarea
              id="interview-simulator-answer"
              value={answerDraft}
              onChange={(event) => {
                setAnswerDraft(event.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={t.answerPlaceholder}
              rows={5}
              className="w-full min-h-28 resize-y rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-white dark:bg-gray-950 p-3 text-xs leading-relaxed text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleDictation}
                disabled={!speechSupported}
                title={!speechSupported ? t.oralUnsupported : undefined}
                className={secondaryButtonClass}
              >
                <AppIcon icon={listening ? Square : Mic} size={12} />
                <span>{listening ? t.oralStop : t.oralStart}</span>
              </button>
              {listening && (
                <span role="status" className="text-[11px] font-medium text-accent">
                  {t.oralListening}
                </span>
              )}
              <button type="button" onClick={handleEvaluate} className={primaryButtonClass}>
                <AppIcon icon={Send} size={12} />
                <span>{t.submitAnswer}</span>
              </button>
            </div>

            {!speechSupported && (
              <p className="text-[11px] text-ink-muted dark:text-gray-400">{t.oralUnsupported}</p>
            )}
            {oralError && (
              <p role="alert" className="text-[11px] text-amber-700 dark:text-amber-300">
                {t.oralError}
              </p>
            )}
            {validationError && (
              <p role="alert" className="text-[11px] text-amber-700 dark:text-amber-300">
                {validationError}
              </p>
            )}
          </div>

          {/* STAR feedback */}
          {currentFeedback ? (
            <div className={`${SUB_PANEL_CLASS} p-3.5 space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-1.5">
                  <AppIcon icon={Sparkles} size={13} className="text-accent" />
                  <span>{t.feedbackTitle}</span>
                </h4>
                <span className="inline-flex items-center rounded-full border border-accent-border dark:border-indigo-800/80 bg-accent-subtle dark:bg-indigo-950/60 px-2 py-0.5 text-[11px] font-semibold text-accent dark:text-indigo-300">
                  {t.scoreLabel.replace('{score}', String(currentFeedback.score))}
                </span>
              </div>

              <ul className="grid gap-2 sm:grid-cols-2">
                {currentFeedback.dimensions.map((dimension) => (
                  <li
                    key={dimension.key}
                    className="flex items-start gap-2 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-950 p-2.5"
                  >
                    <AppIcon
                      icon={dimension.satisfied ? CheckCircle2 : Circle}
                      size={14}
                      className={`mt-0.5 shrink-0 ${
                        dimension.satisfied
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-ink-muted dark:text-gray-500'
                      }`}
                    />
                    <div className="space-y-0.5">
                      <p className="font-semibold text-ink-primary dark:text-gray-100">
                        {dimensionLabel(dimension.key)}
                      </p>
                      <p className="text-[11px] leading-relaxed text-ink-secondary dark:text-gray-300">
                        {dimension.feedback}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              {currentFeedback.strengths.length > 0 && (
                <div className="space-y-1">
                  <p className="font-semibold text-ink-primary dark:text-gray-100">{t.strengths}</p>
                  <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-ink-secondary dark:text-gray-300">
                    {currentFeedback.strengths.map((strength, index) => (
                      <li key={`strength-${index}`}>{strength}</li>
                    ))}
                  </ul>
                </div>
              )}

              {currentFeedback.suggestions.length > 0 && (
                <div className="space-y-1">
                  <p className="font-semibold text-ink-primary dark:text-gray-100">
                    {t.suggestions}
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-ink-secondary dark:text-gray-300">
                    {currentFeedback.suggestions.map((suggestion, index) => (
                      <li key={`suggestion-${index}`}>{suggestion}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className={`${SUB_PANEL_CLASS} px-3.5 py-3 text-[11px] text-ink-muted dark:text-gray-400`}>
              {t.emptyAnswer}
            </div>
          )}

          {/* Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle dark:border-gray-800 pt-3">
            <button
              type="button"
              onClick={() => goToQuestion(currentIndex - 1)}
              disabled={currentIndex <= 0}
              className={secondaryButtonClass}
            >
              <AppIcon icon={ChevronLeft} size={13} />
              <span>{t.previousQuestion}</span>
            </button>
            <button
              type="button"
              onClick={() => goToQuestion(currentIndex + 1)}
              disabled={currentIndex >= totalQuestions - 1}
              className={primaryButtonClass}
            >
              <span>{t.nextQuestion}</span>
              <AppIcon icon={ChevronRight} size={13} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
