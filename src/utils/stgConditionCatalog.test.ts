import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STG_ILLNESS_CATALOG,
  isDuplicatePoolCase,
  pickWeightedStgTopicsForTest,
  pickWeightedUnusedStgCondition,
} from './stgConditionCatalog.ts';

test('STG catalog includes all 101 illnesses including unstarred rare items', () => {
  assert.equal(STG_ILLNESS_CATALOG.length, 101);
  const unstarred = STG_ILLNESS_CATALOG.filter((c) => c.stars === 0);
  const fiveStar = STG_ILLNESS_CATALOG.filter((c) => c.stars === 5);

  assert.ok(unstarred.length > 50, 'rare unstarred conditions must remain included');
  assert.equal(fiveStar.length, 2); // Common cold, Headache
  assert.ok(unstarred.every((c) => c.weight > 0), 'every unstarred condition has positive weight');
  assert.ok(
    fiveStar[0].weight > unstarred[0].weight,
    '5-star frequent pharmacy conditions carry higher weight than rare ones',
  );

  // Spot check uncommon conditions are explicitly present
  const keys = new Set(STG_ILLNESS_CATALOG.map((c) => c.name));
  assert.ok(keys.has('Buruli ulcer'));
  assert.ok(keys.has('Mycoplasma genitalum'));
  assert.ok(keys.has('Acute Bacterial Sialoadenitis'));
  assert.ok(keys.has('Acute Allergic Reaction'));
});

test('pickWeightedUnusedStgCondition never repeats until every illness has been covered once', () => {
  const simulatedPool: Array<{ id: string; topic: string; title: string; conditionKey: string }> = [];
  const pickedKeys = new Set<string>();

  for (let i = 0; i < STG_ILLNESS_CATALOG.length; i += 1) {
    const pick = pickWeightedUnusedStgCondition(simulatedPool);
    assert.equal(
      pickedKeys.has(pick.condition.key),
      false,
      `Condition "${pick.condition.name}" repeated prematurely on draw ${i + 1}`,
    );
    assert.equal(pick.cycleNumber, 1);
    pickedKeys.add(pick.condition.key);
    simulatedPool.push({
      id: `sim-${i}`,
      topic: pick.condition.name,
      title: `Walk-in ${pick.condition.name}`,
      conditionKey: pick.condition.key,
    });
  }

  assert.equal(pickedKeys.size, STG_ILLNESS_CATALOG.length);

  // Draw after completing cycle 1 enters cycle 2 cleanly
  const cycleTwoPick = pickWeightedUnusedStgCondition(simulatedPool);
  assert.equal(cycleTwoPick.cycleNumber, 2);
});

test('weighted draws favor higher-star illnesses over unstarred illnesses', () => {
  let starredPicks = 0;
  let unstarredPicks = 0;
  const draws = 600;
  for (let i = 0; i < draws; i += 1) {
    const pick = pickWeightedUnusedStgCondition([]);
    if (pick.condition.stars > 0) {
      starredPicks += 1;
    } else {
      unstarredPicks += 1;
    }
  }

  // Only 32 conditions have stars out of 101, yet their higher weights (~79% of total weight)
  // mean starred picks significantly outnumber rare unstarred picks while both still appear.
  assert.ok(starredPicks > unstarredPicks, `Expected starred (${starredPicks}) > unstarred (${unstarredPicks})`);
  assert.ok(unstarredPicks > 15, `Expected rare unstarred conditions to still appear (${unstarredPicks})`);
});

test('pickWeightedStgTopicsForTest avoids already covered tests and picks distinct topics', () => {
  const existingTests = [
    { title: 'Malaria and Typhoid Fever Pharmacy Mock', description: 'Focus on Uncomplicated Malaria' },
    { title: 'Common Cold & Headache Triage Exam', description: 'OTC management of Common cold and Headache' },
  ];
  const picked = pickWeightedStgTopicsForTest(existingTests, 5);
  assert.equal(picked.length, 5);
  const pickedNames = new Set(picked.map((p) => p.name));
  assert.equal(pickedNames.size, 5);
  assert.equal(pickedNames.has('Malaria'), false);
  assert.equal(pickedNames.has('Common cold'), false);
  assert.equal(pickedNames.has('Headache'), false);
});

test('isDuplicatePoolCase blocks identical or paraphrased vignettes', () => {
  const existing = [
    {
      title: 'Walk-in Epigastric Burning While Taking Diclofenac',
      conditionKey: 'peptic-ulcer-disease',
      case: {
        patient: '38-year-old carpenter',
        presentingComplaint: 'Asking for strong antacids for burning stomach pain and dark stools after diclofenac use.',
        history: '',
        symptoms: [],
        vitalSigns: [],
        examinationFindings: [],
        investigations: [],
        task: '',
      },
      answerKey: {
        expectedDiagnosis: 'Peptic Ulcer Disease with NSAID GI bleeding',
        expectedDisposition: '',
        expectedTreatment: [],
        keyReasoningPoints: [],
      },
    },
  ];

  assert.equal(
    isDuplicatePoolCase(
      {
        title: 'Walk-in Epigastric Burning While Taking Diclofenac',
        conditionKey: 'peptic-ulcer-disease',
        presentingComplaint: 'Something different',
        expectedDiagnosis: 'Peptic Ulcer Disease',
      },
      existing,
    ),
    true,
  );

  assert.equal(
    isDuplicatePoolCase(
      {
        title: 'NSAID-Associated Burning Stomach Pain Request',
        conditionKey: 'peptic-ulcer-disease',
        presentingComplaint: 'Asking for strong antacids for burning stomach pain and dark stools after diclofenac use.',
        expectedDiagnosis: 'Peptic Ulcer Disease',
      },
      existing,
    ),
    true,
  );

  assert.equal(
    isDuplicatePoolCase(
      {
        title: 'Childhood Aqueous Rhinorrhoea and Sneezing Consultation',
        conditionKey: 'common-cold',
        presentingComplaint: 'Mother asking for cough syrup for a 6-year-old with 2 days of runny nose and mild sneezing.',
        expectedDiagnosis: 'Common cold',
      },
      existing,
    ),
    false,
  );
});
