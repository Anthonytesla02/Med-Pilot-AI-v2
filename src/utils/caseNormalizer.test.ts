import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatClinicalValue,
  getBlindCaseCardMeta,
  getBlindCaseDetailMeta,
  isCaseSolved,
  normalizeClinicalCaseGrading,
  normalizeClinicalCaseRecord,
  normalizeClinicalList,
} from './caseNormalizer.ts';

test('formatClinicalValue safely stringifies nested objects and arrays', () => {
  assert.equal(
    formatClinicalValue({ age: '32 years', sex: 'Female', weight: '60 kg' }),
    'Age: 32 years · Sex: Female · Weight: 60 kg',
  );
  assert.equal(formatClinicalValue(['Fever', 'Headache']), 'Fever · Headache');
  assert.equal(formatClinicalValue(null), '');
});

test('normalizeClinicalList handles objects, arrays of objects, and stringified JSON', () => {
  assert.deepEqual(normalizeClinicalList({ bp: '120/80 mmHg', temp: '38.7°C' }), [
    'Bp: 120/80 mmHg',
    'Temp: 38.7°C',
  ]);
  assert.deepEqual(
    normalizeClinicalList([{ label: 'Hb', value: '9.2', unit: 'g/dL' }]),
    ['Hb: 9.2 g/dL'],
  );
  assert.deepEqual(normalizeClinicalList('["Chills","Rigors"]'), ['Chills', 'Rigors']);
});

test('normalizeClinicalCaseRecord safely unwraps malformed or nested case payloads without throwing', () => {
  const normalized = normalizeClinicalCaseRecord({
    id: 'case-123',
    difficulty: 'medium',
    topic: 'Malaria',
    title: 'Febrile Adult in Kumasi',
    case_json: JSON.stringify({
      patient: { age: 29, gender: 'Male' },
      presenting_complaint: 'High fever for 3 days',
      vital_signs: { temperature: '39.1 C', pulse: '104 bpm' },
      examination_findings: [{ system: 'Abdomen', finding: 'Mild splenomegaly' }],
      task: 'Provide diagnosis and Ghana STG management.',
    }),
  });

  assert.equal(normalized.id, 'case-123');
  assert.equal(normalized.case.patient, 'Age: 29 · Gender: Male');
  assert.equal(normalized.case.presentingComplaint, 'High fever for 3 days');
  assert.deepEqual(normalized.case.vitalSigns, ['Temperature: 39.1 C', 'Pulse: 104 bpm']);
  assert.deepEqual(normalized.case.examinationFindings, ['Abdomen: Mild splenomegaly']);
  assert.equal(normalized.case.task, 'Provide diagnosis and Ghana STG management.');
});

test('normalizeClinicalCaseRecord provides empty defaults when case sub-object is absent', () => {
  const normalized = normalizeClinicalCaseRecord({
    id: 'case-empty',
    title: 'Summary Only Case',
  });

  assert.equal(normalized.title, 'Summary Only Case');
  assert.equal(normalized.case.patient, '');
  assert.deepEqual(normalized.case.vitalSigns, []);
  assert.deepEqual(normalized.case.symptoms, []);
});

test('normalizeClinicalCaseGrading normalizes snake_case and missing arrays safely', () => {
  const grading = normalizeClinicalCaseGrading({
    score: 85,
    diagnosis_correct: true,
    expected_diagnosis: { primary: 'Uncomplicated Malaria' },
    expected_treatment: 'Artemether-Lumefantrine 80/480 mg\nMonitor temperature',
    correct_points: null,
  });

  assert.equal(grading.score, 85);
  assert.equal(grading.diagnosisCorrect, true);
  assert.equal(grading.diagnosisScore, 85);
  assert.equal(grading.treatmentScore, 85);
  assert.ok(grading.diagnosisFeedback && /Uncomplicated Malaria/i.test(grading.diagnosisFeedback));
  assert.equal(grading.expectedDiagnosis, 'Primary: Uncomplicated Malaria');
  assert.deepEqual(grading.expectedTreatment, [
    'Artemether-Lumefantrine 80/480 mg',
    'Monitor temperature',
  ]);
  assert.deepEqual(grading.correctPoints, []);
  assert.deepEqual(grading.missingPoints, []);

  const wrongDiagDerived = normalizeClinicalCaseGrading({
    score: 30,
    diagnosisCorrect: false,
    expectedDiagnosis: 'Acute Bacterial Sialadenitis',
    missingPoints: ['Essential non-drug sialogogues and gland massage'],
    studentDiagnosis: 'Tonsillitis and pharyngitis',
    studentTreatment: 'Amoxicillin-clavulanate 625mg 12 hourly',
  });
  assert.equal(wrongDiagDerived.diagnosisScore, 0);
  assert.equal(wrongDiagDerived.treatmentScore, 55);
  assert.equal(wrongDiagDerived.studentDiagnosis, 'Tonsillitis and pharyngitis');
  assert.ok(wrongDiagDerived.treatmentFeedback && /sialogogues/i.test(wrongDiagDerived.treatmentFeedback));
});

test('blind case display hides diagnostic headline, topic, and citations until graded', () => {
  const generatedCase = normalizeClinicalCaseRecord({
    id: 'case-malaria-1',
    difficulty: 'hard',
    topic: 'Severe Falciparum Malaria',
    title: 'Severe Plasmodium falciparum Malaria with Hypoglycemia',
    case: {
      patient: 'Age: 6 years · Weight: 18 kg',
      presentingComplaint: 'High fever, repeated vomiting, and lethargy for 2 days',
      task: 'Determine the diagnosis and outline emergency Ghana STG treatment.',
    },
    citations: [{ documentTitle: 'Ghana STG 7th Ed', chapter: 'Infectious Diseases', section: 'Malaria' }],
    attempts: [],
  });

  assert.equal(isCaseSolved(generatedCase), false);

  const blindDetail = getBlindCaseDetailMeta(generatedCase, null);
  assert.equal(blindDetail.isSolved, false);
  assert.equal(blindDetail.headline, 'Patient Consultation & STG Assessment');
  assert.equal(blindDetail.metaLabel, 'Blind Clinical Case · hard');
  assert.equal(blindDetail.showCitations, false);
  assert.equal(blindDetail.headline.toLowerCase().includes('malaria'), false);
  assert.equal(blindDetail.metaLabel.toLowerCase().includes('malaria'), false);

  const blindCard = getBlindCaseCardMeta(generatedCase);
  assert.equal(blindCard.isSolved, false);
  assert.equal(blindCard.headline, 'High fever, repeated vomiting, and lethargy for 2 days');
  assert.equal(blindCard.metaLabel, 'Blind Case · hard');
  assert.equal(blindCard.headline.toLowerCase().includes('malaria'), false);

  // Summary-only unattempted card without presentingComplaint still never leaks title
  const summaryOnlyBlind = normalizeClinicalCaseRecord({
    id: 'case-summary-only',
    difficulty: 'medium',
    topic: 'Diabetic Ketoacidosis',
    title: 'Diabetic Ketoacidosis (DKA)',
    attempts: [],
  });
  assert.equal(getBlindCaseCardMeta(summaryOnlyBlind).headline, 'Blind Clinical Case Vignette');

  // Once active grading is present OR attempts exist, full case title/topic/citations unlock
  const activeGrading = normalizeClinicalCaseGrading({
    score: 90,
    diagnosisCorrect: true,
    expectedDiagnosis: 'Severe Malaria',
    expectedTreatment: ['IV Artesunate 2.4 mg/kg'],
  });
  const revealedAfterSubmit = getBlindCaseDetailMeta(generatedCase, activeGrading);
  assert.equal(revealedAfterSubmit.isSolved, true);
  assert.equal(
    revealedAfterSubmit.headline,
    'Severe Plasmodium falciparum Malaria with Hypoglycemia',
  );
  assert.equal(revealedAfterSubmit.metaLabel, 'Severe Falciparum Malaria · hard');
  assert.equal(revealedAfterSubmit.showCitations, true);

  const attemptedCase = {
    ...generatedCase,
    attempts: [{ id: 'att-1', diagnosis: 'Severe malaria', score: 90 }],
  };
  assert.equal(getBlindCaseCardMeta(attemptedCase).isSolved, true);
  assert.equal(
    getBlindCaseCardMeta(attemptedCase).headline,
    'Severe Plasmodium falciparum Malaria with Hypoglycemia',
  );
});
