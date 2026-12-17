import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { formatClinicalValue } from '../utils/caseNormalizer';
import type { ClinicalCaseGrading, ClinicalCaseRecord } from '../types/medpilot';
import { DuolingoAnalyticsBanner } from './DuolingoAnalyticsBanner';

interface CaseGradingResultViewProps {
  caseRecord: ClinicalCaseRecord;
  grading: ClinicalCaseGrading;
  submittedDiagnosis?: string;
  submittedTreatment?: string;
  gradingsRemaining?: number;
  loadingNextCase?: boolean;
  isAdmin?: boolean;
  onTryAnotherCase: () => void;
  onReviewCaseNotes: () => void;
  onBackToAllCases: () => void;
}

function getScoreTheme(score: number) {
  if (score >= 70) {
    return {
      textClass: 'text-emerald-600 dark:text-emerald-400',
      barClass: 'bg-emerald-600 dark:bg-emerald-400',
      label: 'Strong Performance',
      Icon: CheckCircle2,
    };
  }
  if (score >= 45) {
    return {
      textClass: 'text-amber-600 dark:text-amber-400',
      barClass: 'bg-teal-600 dark:bg-teal-400',
      label: 'Partial Credit',
      Icon: AlertCircle,
    };
  }
  return {
    textClass: 'text-rose-600 dark:text-rose-400',
    barClass: 'bg-teal-600 dark:bg-teal-400',
    label: 'Needs Review',
    Icon: XCircle,
  };
}

function stripLeadingListMarker(text: string): string {
  return text.replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, '').trim();
}

export function CaseGradingResultView({
  caseRecord,
  grading,
  submittedDiagnosis,
  submittedTreatment,
  gradingsRemaining,
  loadingNextCase = false,
  isAdmin = false,
  onTryAnotherCase,
  onReviewCaseNotes,
  onBackToAllCases,
}: CaseGradingResultViewProps) {
  const overallScore = Math.max(0, Math.min(100, Math.round(grading.score)));
  const overallTheme = getScoreTheme(overallScore);

  const diagnosisScore =
    typeof grading.diagnosisScore === 'number'
      ? Math.max(0, Math.min(100, Math.round(grading.diagnosisScore)))
      : grading.diagnosisCorrect
      ? 100
      : 0;
  const treatmentScore =
    typeof grading.treatmentScore === 'number'
      ? Math.max(0, Math.min(100, Math.round(grading.treatmentScore)))
      : Math.max(0, Math.min(100, Math.round((overallScore - 0.45 * diagnosisScore) / 0.55)));

  const diagCorrect = grading.diagnosisCorrect || diagnosisScore >= 60;
  const treatTheme = getScoreTheme(treatmentScore);

  const studentDiagnosisText =
    grading.studentDiagnosis?.trim() || submittedDiagnosis?.trim() || 'Not provided';
  const studentTreatmentText =
    grading.studentTreatment?.trim() || submittedTreatment?.trim() || 'Not provided';

  const diagnosisSummary =
    grading.diagnosisFeedback?.trim() ||
    (diagCorrect
      ? `Your answer matches ${grading.expectedDiagnosis || 'the expected condition'}.`
      : `Your diagnosis does not fit these symptoms. The clues point to ${grading.expectedDiagnosis || 'another condition'}.`);

  const treatmentSummary =
    grading.treatmentFeedback?.trim() ||
    grading.explanation?.trim() ||
    'Compare your management steps with the recommended plan above.';

  const heroSummary =
    grading.explanation?.trim() ||
    (diagCorrect && treatmentScore >= 60
      ? 'You spotted the right condition and included key treatment steps.'
      : !diagCorrect && treatmentScore >= 50
      ? "While your diagnosis wasn't right, you still chose helpful treatment steps for the actual condition."
      : 'Review the correct diagnosis and treatment steps below before moving to the next case.');

  const stgRef = grading.stgReferences?.[0];
  const stgRefSummary = stgRef
    ? [
        formatClinicalValue(stgRef.documentTitle) || 'Ghana Standard Treatment Guidelines',
        stgRef.chapter ? formatClinicalValue(stgRef.chapter) : '',
        stgRef.section ? formatClinicalValue(stgRef.section) : '',
        stgRef.pageStart ? `p. ${stgRef.pageStart}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  return (
    <div
      data-testid="case-grading-result-view"
      className="max-w-4xl mx-auto space-y-5 min-w-0 animate-app-enter"
    >
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToAllCases}
          className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          All Pharmacy Cases
        </button>

        <button
          type="button"
          onClick={onReviewCaseNotes}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-600 dark:hover:border-teal-500 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
        >
          <FileText className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          Review Case Notes
        </button>
      </div>

      {/* Celebratory Duolingo-Style Cohort Comparison */}
      <DuolingoAnalyticsBanner
        activityType="case"
        score={overallScore}
        itemId={caseRecord.id}
      />

      {/* Hero Overall Score Card */}
      <section
        aria-labelledby="case-result-overall-heading"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-5"
      >
        <div className="space-y-2">
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${overallTheme.textClass}`}
          >
            <overallTheme.Icon className="w-4 h-4" aria-hidden="true" />
            <span>{overallTheme.label}</span>
          </div>

          <p
            id="case-result-overall-heading"
            data-testid="case-result-overall-score"
            className={`font-display font-extrabold text-5xl sm:text-6xl leading-none tracking-tight tabular-nums ${overallTheme.textClass}`}
          >
            {overallScore}%
          </p>

          {(caseRecord.title || grading.expectedDiagnosis) && (
            <h2 className="pt-1 font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-white">
              {grading.expectedDiagnosis || caseRecord.title}
            </h2>
          )}
        </div>

        <p className="max-w-xl mx-auto text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {heroSummary}
        </p>

        <div
          role="progressbar"
          aria-valuenow={overallScore}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Overall case score ${overallScore}%`}
          className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${overallTheme.barClass}`}
            style={{ width: `${overallScore}%` }}
          />
        </div>
      </section>

      {/* Section Cards: Diagnosis & Treatment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Diagnosis Section */}
        <section
          aria-labelledby="case-result-diagnosis-heading"
          data-testid="case-result-diagnosis-section"
          className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {diagCorrect ? (
                <CheckCircle2
                  className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <XCircle
                  className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0"
                  aria-hidden="true"
                />
              )}
              <h3
                id="case-result-diagnosis-heading"
                className="font-display font-bold text-lg text-slate-900 dark:text-white"
              >
                Diagnosis
              </h3>
            </div>

            <span
              data-testid="case-result-diagnosis-score"
              className={`font-mono font-bold text-base sm:text-lg tabular-nums shrink-0 ${
                diagCorrect
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {diagnosisScore}%
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Your answer:
              </p>
              <p className="text-[15px] font-medium text-slate-900 dark:text-white leading-relaxed break-words">
                {studentDiagnosisText}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/90">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Correct answer:
              </p>
              <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-relaxed break-words">
                {grading.expectedDiagnosis || caseRecord.title}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950/75 px-4 py-3.5 flex items-start gap-2.5">
            {diagCorrect ? (
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {diagnosisSummary}
            </p>
          </div>
        </section>

        {/* Treatment Section */}
        <section
          aria-labelledby="case-result-treatment-heading"
          data-testid="case-result-treatment-section"
          className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <treatTheme.Icon
                className={`w-5 h-5 shrink-0 ${treatTheme.textClass}`}
                aria-hidden="true"
              />
              <h3
                id="case-result-treatment-heading"
                className="font-display font-bold text-lg text-slate-900 dark:text-white"
              >
                Treatment
              </h3>
            </div>

            <span
              data-testid="case-result-treatment-score"
              className={`font-mono font-bold text-base sm:text-lg tabular-nums shrink-0 ${treatTheme.textClass}`}
            >
              {treatmentScore}%
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Your answer:
              </p>
              <p className="text-[15px] text-slate-900 dark:text-white leading-relaxed whitespace-pre-line break-words">
                {studentTreatmentText}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/90">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Correct answer:
              </p>
              {grading.expectedTreatment.length > 0 ? (
                <ol className="space-y-2 list-decimal list-outside pl-5 text-[15px] text-slate-900 dark:text-white leading-relaxed">
                  {grading.expectedTreatment.map((step, idx) => (
                    <li key={idx} className="pl-1">
                      {stripLeadingListMarker(step)}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Follow standard Ghana STG treatment and referral steps for this condition.
                </p>
              )}
            </div>
          </div>

          {grading.corrections.length > 0 && (
            <div
              role="note"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/35 px-4 py-3.5 flex items-start gap-2.5"
            >
              <AlertTriangle
                className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 text-sm text-rose-900 dark:text-rose-200 leading-relaxed">
                {grading.corrections.map((item, idx) => (
                  <p key={idx}>{item}</p>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950/75 px-4 py-3.5 flex items-start gap-2.5">
            {treatmentScore >= 70 ? (
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {treatmentSummary}
            </p>
          </div>
        </section>
      </div>

      {/* Quiet Source & Remaining Counter Line */}
      {(stgRefSummary || gradingsRemaining !== undefined) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
          {stgRefSummary && <span>Source: {stgRefSummary}</span>}
          {gradingsRemaining !== undefined && (
            <span className="font-mono tabular-nums">
              Gradings remaining on this case: {gradingsRemaining}
            </span>
          )}
        </div>
      )}

      {/* Primary Action Bar */}
      <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pb-4">
        <button
          type="button"
          data-testid="try-another-case-button"
          disabled={loadingNextCase}
          onClick={onTryAnotherCase}
          className="app-press min-h-[50px] flex-1 px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          {loadingNextCase ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{isAdmin ? 'Back to Case Pool' : 'Try Another Case'}</span>
        </button>
      </div>
    </div>
  );
}
