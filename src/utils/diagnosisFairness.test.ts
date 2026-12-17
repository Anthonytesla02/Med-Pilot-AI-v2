import assert from 'node:assert/strict';
import test from 'node:test';
import {
  areDiagnosesClinicallyEquivalent,
  gradePharmacyCaseAgainstAnswerKey,
  reconcileGenerousCaseGrading,
} from './diagnosisFairness';
import type { ClinicalCaseGrading } from '../types/medpilot';

test('areDiagnosesClinicallyEquivalent accepts concise, common, and abbreviated illness names', () => {
  assert.equal(
    areDiagnosesClinicallyEquivalent('malaria', 'Uncomplicated Plasmodium falciparum malaria').matched,
    true,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent('UTI', 'Acute uncomplicated urinary tract infection (cystitis)')
      .matched,
    true,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent('ringworm', 'Tinea corporis masked by topical steroid').matched,
    true,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent(
      'stomach ulcer',
      'NSAID-induced peptic ulcer disease with suspected upper GI bleed',
    ).matched,
    true,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent('TB', 'Suspected pulmonary tuberculosis').matched,
    true,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent('glaucoma', 'Acute angle-closure glaucoma').matched,
    true,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent('diarrhea', 'Acute watery diarrhoea with dehydration').matched,
    true,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent('pnuemonia', 'Community-acquired pneumonia').matched,
    true,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent(
      'warfarin interaction',
      'Severe warfarin drug-interaction hazard (NSAID GI bleeding + metronidazole CYP2C9 inhibition) in dental pain',
    ).matched,
    true,
  );
});

test('areDiagnosesClinicallyEquivalent rejects unrelated or negated diagnoses', () => {
  assert.equal(
    areDiagnosesClinicallyEquivalent('migraine', 'Acute angle-closure glaucoma').matched,
    false,
  );
  assert.equal(
    areDiagnosesClinicallyEquivalent('not malaria', 'Uncomplicated malaria').matched,
    false,
  );
});

test('reconcileGenerousCaseGrading lifts strict failing diagnosis scores generously without forcing 100%', () => {
  const strictGrading: ClinicalCaseGrading = {
    score: 48,
    diagnosisCorrect: false,
    expectedDiagnosis: 'Uncomplicated Plasmodium falciparum malaria',
    expectedTreatment: ['Confirm with Malaria RDT', 'Dispense AL per Ghana STG'],
    correctPoints: ['Recommended Malaria RDT before antimalarials'],
    missingPoints: ['Incorrect diagnosis: did not specify Uncomplicated Plasmodium falciparum malaria'],
    corrections: [],
    explanation: 'Management steps were solid.',
    stgReferences: [],
  };

  const reconciled = reconcileGenerousCaseGrading(strictGrading, 'malaria');
  assert.equal(reconciled.diagnosisCorrect, true);
  assert.ok(reconciled.score >= 62 && reconciled.score <= 82, `Unexpected score ${reconciled.score}`);
  assert.equal(reconciled.diagnosisScore, 85);
  assert.equal(reconciled.studentDiagnosis, 'malaria');
  assert.ok(reconciled.diagnosisFeedback && /malaria/i.test(reconciled.diagnosisFeedback));
  assert.ok(
    reconciled.correctPoints.some((pt) => /malaria/i.test(pt) && /equivalent/i.test(pt)),
  );
  assert.ok(!reconciled.missingPoints.some((pt) => /Incorrect diagnosis/i.test(pt)));
});

test('reconcileGenerousCaseGrading leaves genuinely wrong diagnoses marked incorrect', () => {
  const wrongGrading: ClinicalCaseGrading = {
    score: 25,
    diagnosisCorrect: false,
    expectedDiagnosis: 'Acute angle-closure glaucoma',
    expectedTreatment: ['Immediate ophthalmology referral'],
    correctPoints: [],
    missingPoints: ['Missed red-flag eye emergency'],
    corrections: ['Do not sell steroid eye drops'],
    explanation: 'Incorrect impression.',
    stgReferences: [],
  };

  const reconciled = reconcileGenerousCaseGrading(wrongGrading, 'tension headache');
  assert.equal(reconciled.diagnosisCorrect, false);
  assert.equal(reconciled.score, 25);
  assert.equal(reconciled.diagnosisScore, 0);
});

test('gradePharmacyCaseAgainstAnswerKey scores warfarin interaction case accurately without Gemini', () => {
  const grading = gradePharmacyCaseAgainstAnswerKey({
    caseRecord: {
      title: 'Warfarin + OTC Ibuprofen / Metronidazole Bleeding Risk',
      topic: 'High-Alert Drug-Drug Interactions',
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed) & Act 857',
          chapter: 'Cardiovascular / Oral Conditions',
          section: 'Oral Anticoagulant Drug Interactions',
        },
      ],
    },
    answerKey: {
      expectedDiagnosis:
        'Severe warfarin drug-interaction hazard (NSAID GI bleeding + metronidazole CYP2C9 inhibition) in dental pain',
      expectedDisposition:
        'Refuse OTC ibuprofen and unprescribed metronidazole; recommend paracetamol short-term + urgent dentist & anticoagulation clinic coordination.',
      expectedTreatment: [
        'Refuse ibuprofen/NSAIDs: additive antiplatelet effect + gastric mucosal injury severely increases life-threatening hemorrhage on warfarin.',
        'Do NOT sell metronidazole OTC (Prescription-Only Medicine under Ghana Act 857 AND potent CYP2C9 inhibitor that spikes INR/warfarin toxicity).',
        'Recommend paracetamol 500 mg–1 g every 6–8 hours (max 4 g/day, shortest duration) as safer temporary analgesia.',
        'Refer promptly to dentist and prescribing doctor for early INR monitoring.',
      ],
      keyReasoningPoints: [
        'Both NSAIDs and metronidazole carry dangerous bleeding risks with warfarin.',
      ],
    },
    studentDiagnosis: 'warfarin drug interaction bleeding risk',
    studentTreatment:
      'Refuse ibuprofen and do not sell metronidazole OTC under Act 857. Recommend paracetamol 1g every 6-8 hours short term and refer to the dentist and doctor for INR check.',
  });

  assert.equal(grading.diagnosisCorrect, true);
  assert.ok(grading.score >= 70, `Expected strong passing score, got ${grading.score}`);
  assert.ok(typeof grading.diagnosisScore === 'number' && grading.diagnosisScore >= 80);
  assert.ok(typeof grading.treatmentScore === 'number' && grading.treatmentScore >= 60);
  assert.equal(grading.studentDiagnosis, 'warfarin drug interaction bleeding risk');
  assert.ok(grading.diagnosisFeedback && !/\bthe user\b/i.test(grading.diagnosisFeedback));
  assert.ok(grading.treatmentFeedback && !/\bthe user\b/i.test(grading.treatmentFeedback));
  assert.equal(grading.corrections.length, 0);
  assert.equal(grading.stgReferences?.length, 1);
});

test('gradePharmacyCaseAgainstAnswerKey flags unsafe contraindicated suggestions and returns low section grades', () => {
  const grading = gradePharmacyCaseAgainstAnswerKey({
    caseRecord: {
      title: 'Warfarin + OTC Ibuprofen / Metronidazole Bleeding Risk',
      topic: 'High-Alert Drug-Drug Interactions',
    },
    answerKey: {
      expectedDiagnosis:
        'Severe warfarin drug-interaction hazard (NSAID GI bleeding + metronidazole CYP2C9 inhibition)',
      expectedDisposition: 'Refuse OTC ibuprofen and unprescribed metronidazole.',
      expectedTreatment: [
        'Refuse ibuprofen/NSAIDs due to bleeding risk.',
        'Do NOT sell metronidazole OTC.',
        'Recommend paracetamol instead.',
      ],
      keyReasoningPoints: ['Avoid NSAIDs and metronidazole with warfarin.'],
    },
    studentDiagnosis: 'toothache',
    studentTreatment: 'Give ibuprofen 400mg and metronidazole 400mg for 5 days.',
  });

  assert.equal(grading.diagnosisCorrect, false);
  assert.ok(grading.score < 40, `Expected low unsafe score, got ${grading.score}`);
  assert.equal(grading.diagnosisScore, 0);
  assert.ok(typeof grading.treatmentScore === 'number' && grading.treatmentScore < 40);
  assert.ok(grading.treatmentFeedback && /avoid/i.test(grading.treatmentFeedback));
  assert.ok(
    grading.corrections.some((c) => /ibuprofen/i.test(c)) &&
      grading.corrections.some((c) => /metronidazole/i.test(c)),
    `Expected safety corrections for ibuprofen and metronidazole, got ${JSON.stringify(grading.corrections)}`,
  );
});

