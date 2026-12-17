import type {
  CaseDifficulty,
  ChatSourceCitation,
  ClinicalCaseAttempt,
  ClinicalCaseContent,
  ClinicalCaseGrading,
  ClinicalCaseRecord,
} from '../types/medpilot';

function parseIfJsonString(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return value;
    }
  }
  return value;
}

function formatKeyLabel(key: string): string {
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

/**
 * Safely converts any backend value (string, number, boolean, array, or plain object)
 * into a human-readable string so React never receives a raw object child.
 */
export function formatClinicalValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);

  if (Array.isArray(value)) {
    return value
      .map((item) => formatClinicalValue(item))
      .filter(Boolean)
      .join(' · ');
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    // Handle common { label/name/key, value, unit } structures
    const labelCandidate = obj.label ?? obj.name ?? obj.key ?? obj.parameter ?? obj.system;
    const valueCandidate = obj.value ?? obj.finding ?? obj.result ?? obj.description ?? obj.text;
    if (labelCandidate !== undefined && valueCandidate !== undefined) {
      const unit = obj.unit ? ` ${String(obj.unit).trim()}` : '';
      return `${formatClinicalValue(labelCandidate)}: ${formatClinicalValue(valueCandidate)}${unit}`;
    }

    return Object.entries(obj)
      .map(([k, v]) => {
        const formatted = formatClinicalValue(v);
        return formatted ? `${formatKeyLabel(k)}: ${formatted}` : '';
      })
      .filter(Boolean)
      .join(' · ');
  }

  return '';
}

/**
 * Normalizes array-like clinical sections (symptoms, vitalSigns, examinationFindings, investigations, etc.)
 * whether the backend returns string[], object key-value maps, array of objects, or a single string.
 */
export function normalizeClinicalList(raw: unknown): string[] {
  const parsed = parseIfJsonString(raw);
  if (parsed === null || parsed === undefined) return [];

  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    if (!trimmed) return [];
    if (trimmed.includes('\n')) {
      return trimmed
        .split('\n')
        .map((line) => line.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean);
    }
    return [trimmed];
  }

  if (Array.isArray(parsed)) {
    return parsed.map((item) => formatClinicalValue(item)).filter(Boolean);
  }

  if (typeof parsed === 'object') {
    return Object.entries(parsed as Record<string, unknown>)
      .map(([key, val]) => {
        const formatted = formatClinicalValue(val);
        return formatted ? `${formatKeyLabel(key)}: ${formatted}` : '';
      })
      .filter(Boolean);
  }

  return [];
}

function normalizeCitations(raw: unknown): ChatSourceCitation[] {
  const parsed = parseIfJsonString(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item): item is ChatSourceCitation => Boolean(item && typeof item === 'object'));
}

function normalizeAttempts(raw: unknown): ClinicalCaseAttempt[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id ?? `attempt-${idx}`),
      diagnosis:
        item.diagnosis !== undefined ? formatClinicalValue(item.diagnosis) : undefined,
      treatment:
        item.treatment !== undefined ? formatClinicalValue(item.treatment) : undefined,
      score: typeof item.score === 'number' ? item.score : undefined,
      diagnosis_correct:
        typeof item.diagnosis_correct === 'boolean'
          ? item.diagnosis_correct
          : typeof item.diagnosisCorrect === 'boolean'
          ? item.diagnosisCorrect
          : undefined,
      diagnosis_score:
        typeof item.diagnosis_score === 'number'
          ? item.diagnosis_score
          : typeof item.diagnosisScore === 'number'
          ? item.diagnosisScore
          : undefined,
      treatment_score:
        typeof item.treatment_score === 'number'
          ? item.treatment_score
          : typeof item.treatmentScore === 'number'
          ? item.treatmentScore
          : undefined,
      grading:
        item.grading && typeof item.grading === 'object'
          ? normalizeClinicalCaseGrading(item.grading)
          : undefined,
      created_at:
        typeof item.created_at === 'string'
          ? item.created_at
          : typeof item.createdAt === 'string'
          ? item.createdAt
          : undefined,
    }));
}

export function normalizeClinicalCaseRecord(rawInput: unknown): ClinicalCaseRecord {
  const root =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const candidateCaseRaw = parseIfJsonString(
    root.case ?? root.case_json ?? root.case_data ?? root.caseJson ?? root.scenario ?? root.content ?? root,
  );
  const caseObj =
    candidateCaseRaw && typeof candidateCaseRaw === 'object' && !Array.isArray(candidateCaseRaw)
      ? (candidateCaseRaw as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const normalizedContent: ClinicalCaseContent = {
    patient: formatClinicalValue(
      caseObj.patient ?? caseObj.patientProfile ?? caseObj.patient_profile ?? caseObj.demographics,
    ),
    presentingComplaint: formatClinicalValue(
      caseObj.presentingComplaint ??
        caseObj.presenting_complaint ??
        caseObj.chiefComplaint ??
        caseObj.chief_complaint ??
        caseObj.summary,
    ),
    history: formatClinicalValue(
      caseObj.history ?? caseObj.clinicalHistory ?? caseObj.clinical_history,
    ),
    symptoms: normalizeClinicalList(caseObj.symptoms),
    vitalSigns: normalizeClinicalList(caseObj.vitalSigns ?? caseObj.vital_signs ?? caseObj.vitals),
    examinationFindings: normalizeClinicalList(
      caseObj.examinationFindings ??
        caseObj.examination_findings ??
        caseObj.physicalExamination ??
        caseObj.examination,
    ),
    investigations: normalizeClinicalList(
      caseObj.investigations ?? caseObj.labResults ?? caseObj.labs,
    ),
    task: formatClinicalValue(caseObj.task ?? caseObj.question ?? caseObj.prompt),
  };

  return {
    id: String(root.id ?? `case-${Date.now()}`),
    difficulty: (formatClinicalValue(root.difficulty) || 'medium') as CaseDifficulty | string,
    topic: formatClinicalValue(root.topic ?? root.category) || 'General',
    title: formatClinicalValue(root.title ?? caseObj.title) || 'Clinical Case Study',
    case: normalizedContent,
    citations: normalizeCitations(root.citations ?? caseObj.citations),
    attempts: normalizeAttempts(root.attempts),
    created_at:
      typeof root.created_at === 'string'
        ? root.created_at
        : typeof root.createdAt === 'string'
        ? root.createdAt
        : undefined,
    ...(typeof root.isUnlocked === 'boolean' ? { isUnlocked: root.isUnlocked } : {}),
    ...(typeof root.isSolved === 'boolean' ? { isSolved: root.isSolved } : {}),
    ...(typeof root.unlockCost === 'number' ? { unlockCost: root.unlockCost } : {}),
    ...(root.visibleUntil !== undefined
      ? { visibleUntil: root.visibleUntil ? String(root.visibleUntil) : null }
      : {}),
    ...(root.solvedAt !== undefined
      ? { solvedAt: root.solvedAt ? String(root.solvedAt) : null }
      : {}),
    ...(typeof root.teaser === 'string' ? { teaser: root.teaser } : {}),
  };
}

function clampPercentage(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(100, Math.round(value)));
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const num = Number(value);
    if (Number.isFinite(num)) {
      return Math.max(0, Math.min(100, Math.round(num)));
    }
  }
  return undefined;
}

export function normalizeClinicalCaseGrading(rawInput: unknown): ClinicalCaseGrading {
  const g =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const score = clampPercentage(g.score) ?? 0;
  const diagnosisCorrect = Boolean(g.diagnosisCorrect ?? g.diagnosis_correct);
  const expectedDiagnosis = formatClinicalValue(g.expectedDiagnosis ?? g.expected_diagnosis);
  const expectedTreatment = normalizeClinicalList(g.expectedTreatment ?? g.expected_treatment);
  const correctPoints = normalizeClinicalList(g.correctPoints ?? g.correct_points);
  const missingPoints = normalizeClinicalList(g.missingPoints ?? g.missing_points);
  const corrections = normalizeClinicalList(g.corrections);
  const explanation = formatClinicalValue(g.explanation ?? g.summary);
  const studentDiagnosis = formatClinicalValue(g.studentDiagnosis ?? g.student_diagnosis) || undefined;
  const studentTreatment = formatClinicalValue(g.studentTreatment ?? g.student_treatment) || undefined;

  const rawDiagnosisScore = clampPercentage(g.diagnosisScore ?? g.diagnosis_score);
  const diagnosisScore =
    rawDiagnosisScore !== undefined
      ? rawDiagnosisScore
      : diagnosisCorrect
      ? score >= 90
        ? 100
        : score >= 75
        ? 85
        : 80
      : 0;

  const rawTreatmentScore = clampPercentage(g.treatmentScore ?? g.treatment_score);
  const treatmentScore =
    rawTreatmentScore !== undefined
      ? rawTreatmentScore
      : Math.max(0, Math.min(100, Math.round((score - 0.45 * diagnosisScore) / 0.55)));

  const rawDiagnosisFeedback = formatClinicalValue(
    g.diagnosisFeedback ?? g.diagnosis_feedback,
  );
  const diagnosisFeedback =
    rawDiagnosisFeedback ||
    (diagnosisCorrect
      ? expectedDiagnosis
        ? `Your diagnosis matches ${expectedDiagnosis}.`
        : 'Your diagnosis is on target.'
      : expectedDiagnosis
      ? `Your answer doesn't match this case. The findings point to ${expectedDiagnosis}.`
      : 'Your diagnosis did not match the patient presentation.');

  const rawTreatmentFeedback = formatClinicalValue(
    g.treatmentFeedback ?? g.treatment_feedback,
  );
  let treatmentFeedback = rawTreatmentFeedback;
  if (!treatmentFeedback) {
    const parts: string[] = [];
    if (corrections.length > 0) {
      parts.push(corrections[0]);
    }
    if (treatmentScore >= 80 && missingPoints.length === 0) {
      parts.push('Your plan covers the key medicines, dosing, and patient advice needed.');
    } else if (missingPoints.length > 0) {
      const relevantMissed = missingPoints
        .filter((pt) => !/^(expected diagnosis|full stg)/i.test(pt))
        .slice(0, 2);
      if (relevantMissed.length > 0) {
        parts.push(`Key points to add: ${relevantMissed.join('; ')}.`);
      } else if (explanation) {
        parts.push(explanation);
      }
    } else if (explanation) {
      parts.push(explanation);
    }
    treatmentFeedback = parts.join(' ').trim();
  }

  return {
    score,
    diagnosisCorrect,
    diagnosisScore,
    treatmentScore,
    diagnosisFeedback,
    treatmentFeedback,
    ...(studentDiagnosis ? { studentDiagnosis } : {}),
    ...(studentTreatment ? { studentTreatment } : {}),
    expectedDiagnosis,
    expectedTreatment,
    correctPoints,
    missingPoints,
    corrections,
    explanation,
    stgReferences: normalizeCitations(g.stgReferences ?? g.stg_references),
  };
}

export function isCaseSolved(
  record: Pick<ClinicalCaseRecord, 'attempts' | 'isSolved'>,
  activeGrading?: ClinicalCaseGrading | null,
): boolean {
  return (
    Boolean(record.isSolved) ||
    Boolean(activeGrading) ||
    (Array.isArray(record.attempts) && record.attempts.length > 0)
  );
}

export function getBlindCaseDetailMeta(
  record: ClinicalCaseRecord,
  activeGrading?: ClinicalCaseGrading | null,
): {
  isSolved: boolean;
  metaLabel: string;
  headline: string;
  subtitle: string | null;
  showCitations: boolean;
} {
  const solved = isCaseSolved(record, activeGrading);
  const difficultyLabel = formatClinicalValue(record.difficulty) || 'medium';
  if (record.isUnlocked === false && !solved) {
    return {
      isSolved: false,
      metaLabel: `${formatClinicalValue(record.topic) || 'Community Pharmacy'} · ${difficultyLabel}`,
      headline: 'Locked Pharmacy Case Study',
      subtitle: `Unlock this case for ${record.unlockCost ?? 5} credits to read the patient presentation and submit for STG grading.`,
      showCitations: false,
    };
  }
  if (solved) {
    return {
      isSolved: true,
      metaLabel: `${formatClinicalValue(record.topic) || 'Clinical Case'} · ${difficultyLabel}`,
      headline: formatClinicalValue(record.title) || 'Clinical Case Study',
      subtitle: null,
      showCitations: true,
    };
  }
  return {
    isSolved: false,
    metaLabel: `Blind Clinical Case · ${difficultyLabel}`,
    headline: 'Patient Consultation & STG Assessment',
    subtitle: 'Diagnosis and STG source references stay hidden until you submit your plan for grading.',
    showCitations: false,
  };
}

export function getBlindCaseCardMeta(record: ClinicalCaseRecord): {
  isSolved: boolean;
  metaLabel: string;
  headline: string;
  preview: string;
} {
  const solved = isCaseSolved(record);
  const difficultyLabel = formatClinicalValue(record.difficulty) || 'medium';
  const complaint = formatClinicalValue(record.case?.presentingComplaint);
  const patient = formatClinicalValue(record.case?.patient);

  if (record.isUnlocked === false && !solved) {
    return {
      isSolved: false,
      metaLabel: `${formatClinicalValue(record.topic) || 'Community Pharmacy'} · ${difficultyLabel}`,
      headline: formatClinicalValue(record.title) || 'Locked Pharmacy Case Study',
      preview:
        formatClinicalValue(record.teaser) ||
        `Unlock for ${record.unlockCost ?? 5} credits to view patient presentation and submit STG grading.`,
    };
  }

  if (solved) {
    return {
      isSolved: true,
      metaLabel: `${formatClinicalValue(record.topic) || 'General'} · ${difficultyLabel}`,
      headline: formatClinicalValue(record.title) || 'Clinical Case Study',
      preview: complaint || patient || 'Clinical consultation case.',
    };
  }

  return {
    isSolved: false,
    metaLabel: `Blind Case · ${difficultyLabel}`,
    headline: complaint || 'Blind Clinical Case Vignette',
    preview: complaint
      ? patient || 'Open vignette to review clinical findings and submit your diagnosis.'
      : patient || 'Open vignette to view patient presentation and submit your diagnosis.',
  };
}
