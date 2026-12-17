import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPharmacyCaseGenerationPrompt,
  buildPharmacyCaseGradingPrompt,
  buildRemotePharmacyTopicDirective,
  isLocalPharmacyCaseId,
  mergeCaseRecords,
  PHARMACY_SCENARIO_DOMAINS,
} from './pharmacyCasePrompt';
import type { ClinicalCaseRecord } from '../types/medpilot';

test('buildPharmacyCaseGenerationPrompt enforces community pharmacy counter setting and forbids hospital diagnostics', () => {
  const prompt = buildPharmacyCaseGenerationPrompt({
    difficulty: 'medium',
    variationSeed: 'seed-1',
    recentSummaries: ['Tinea Corporis — Itchy circular rash'],
  });

  assert.match(prompt, /retail\/community pharmacy counter/i);
  assert.match(prompt, /NEVER a hospital ward, ICU/i);
  assert.match(prompt, /NO arterial blood gases, CT\/MRI scans/i);
  assert.match(prompt, /Ghana Standard Treatment Guidelines/i);
  assert.match(prompt, /Act 857/i);
  assert.match(prompt, /Tinea Corporis/);
});

test('buildRemotePharmacyTopicDirective injects pharmacy framing within 200 char limit', () => {
  for (let i = 0; i < PHARMACY_SCENARIO_DOMAINS.length; i += 1) {
    const generated = buildRemotePharmacyTopicDirective('', i);
    assert.ok(
      generated.length > 20 && generated.length <= 200,
      `Scenario ${i} exceeded 200 chars (${generated.length})`,
    );
    assert.match(generated, /Pharmacy counter \(not hospital\):/i);
  }

  const withTopic = buildRemotePharmacyTopicDirective('Red Eye');
  assert.match(withTopic, /Community pharmacy counter case on Red Eye/i);
  assert.ok(withTopic.length <= 200);

  const oversizedTopic = buildRemotePharmacyTopicDirective('X'.repeat(250));
  assert.ok(oversizedTopic.length <= 200);
});

test('buildPharmacyCaseGradingPrompt evaluates pharmacy scope, Act 857, and referral urgency', () => {
  const caseRecord: ClinicalCaseRecord = {
    id: 'rx-case-123',
    difficulty: 'hard',
    topic: 'Eye Triage',
    title: 'Acute Angle-Closure Glaucoma Presenting for OTC Eye Drops',
    case: {
      patient: '64-year-old woman at pharmacy counter',
      presentingComplaint: 'Asking for antibiotic eye drops for severe unilateral red eye and blurred vision',
      history: 'Started an OTC cold medicine with chlorpheniramine yesterday',
      symptoms: ['Severe right eye pain', 'Colored halos around lights', 'Nausea'],
      task: 'Determine working impression and pharmacy referral plan.',
    },
  };

  const prompt = buildPharmacyCaseGradingPrompt({
    caseRecord,
    answerKey: {
      expectedDiagnosis: 'Suspected acute angle-closure glaucoma / red-flag eye emergency',
      expectedDisposition: 'Immediate Emergency Referral',
      expectedTreatment: ['Do NOT sell antibiotic or steroid eye drops', 'Refer urgently to eye emergency'],
      keyReasoningPoints: ['Anticholinergic cold medicine precipitated pupillary block'],
    },
    studentDiagnosis: 'Acute angle-closure glaucoma',
    studentTreatment: 'Refuse OTC eye drops and refer immediately to emergency ophthalmology.',
  });

  assert.match(prompt, /PHARMACY CASE VIGNETTE/);
  assert.match(prompt, /REFERENCE PHARMACY ANSWER KEY/);
  assert.match(prompt, /Act 857 scope/);
  assert.match(prompt, /Acute angle-closure glaucoma/);
  assert.match(prompt, /Diagnosis Fairness Rule/i);
});

test('isLocalPharmacyCaseId and mergeCaseRecords deduplicate and order newest first', () => {
  assert.equal(isLocalPharmacyCaseId('rx-case-abc123'), true);
  assert.equal(isLocalPharmacyCaseId('uuid-remote-1'), false);

  const older: ClinicalCaseRecord = {
    id: 'rx-case-1',
    difficulty: 'easy',
    topic: 'OTC',
    title: 'Old Case',
    case: {},
    created_at: '2026-11-20T10:00:00.000Z',
  };
  const newer: ClinicalCaseRecord = {
    id: 'rx-case-2',
    difficulty: 'medium',
    topic: 'Malaria',
    title: 'New Case',
    case: {},
    created_at: '2026-11-27T12:00:00.000Z',
  };
  const merged = mergeCaseRecords([older, newer], [older]);
  assert.deepEqual(
    merged.map((c) => c.id),
    ['rx-case-2', 'rx-case-1'],
  );
});
