import type { AdminPracticeTest } from '../types/medpilot';
import {
  buildMediumUntimedPracticeTest,
  type MediumTestQuestionSpec,
} from './generatedMediumTestsHelpers.ts';

export const MEDIUM_TEST_1_ID = 'med-medium-untimed-cardiorenal';
export const MEDIUM_TEST_1_SOURCE = 'med-medium-untimed-cardiorenal.md';

export const MEDIUM_TEST_2_ID = 'med-medium-untimed-infectious';
export const MEDIUM_TEST_2_SOURCE = 'med-medium-untimed-infectious.md';

const CARDIORENAL_SPECS: ReadonlyArray<MediumTestQuestionSpec> = [
  {
    q: 'A 59-year-old woman with stage 2 hypertension and albuminuric diabetic kidney disease (eGFR 52 mL/min/1.73m2) presents for antihypertensive initiation. Which drug class should be prioritized first to reduce intraglomerular pressure and proteinuria?',
    o: [
      'An ACE inhibitor (or ARB if ACE-inhibitor cough occurs)',
      'A short-acting dihydropyridine calcium channel blocker alone',
      'Furosemide monotherapy taken at bedtime',
      'Clonidine central alpha-2 agonist monotherapy',
    ],
    e: 'ACE inhibitors and ARBs dilate the efferent glomerular arteriole, decreasing intraglomerular hypertension and albuminuria while slowing diabetic nephropathy progression.',
  },
  {
    q: 'A 63-year-old man on chronic enalapril 20 mg daily and spironolactone 25 mg daily for heart failure presents with muscle weakness and peaked T waves on ECG, with serum potassium 6.3 mmol/L. Which immediate medication stabilizes the cardiac membrane?',
    o: [
      'Intravenous calcium gluconate 10%',
      'Oral sodium polystyrene sulfonate alone',
      'Subcutaneous low-molecular-weight heparin',
      'Intravenous magnesium sulphate 1 g over 1 hour',
    ],
    e: 'IV calcium gluconate rapidly antagonizes hyperkalemia-induced myocardial membrane excitability without lowering serum potassium itself, buying time for potassium-shifting therapies.',
  },
  {
    q: 'A 51-year-old patient starting lisinopril 10 mg daily reports acute swelling of his lower lip and hoarseness after his fourth dose. What is the mandatory pharmacy action?',
    o: [
      'Advise stopping lisinopril immediately and refer urgently for emergency airway assessment, avoiding any other ACE inhibitor',
      'Switch directly to enalapril 5 mg the next morning and add cetirizine',
      'Lower lisinopril to 5 mg daily for two weeks until tolerance develops',
      'Dispense an OTC hydrocortisone cream and reassure the patient',
    ],
    e: 'Bradykinin-mediated angioedema from an ACE inhibitor can progress to fatal airway obstruction; the drug must be discontinued permanently and emergency care sought immediately.',
  },
  {
    q: 'A 67-year-old woman with HFrEF (LVEF 30%) is clinically euvolemic on furosemide 40 mg daily and ramipril 5 mg twice daily. Which beta-blocker is evidence-based for mortality reduction in chronic HFrEF?',
    o: [
      'Carvedilol titrated slowly from 3.125 mg twice daily as tolerated',
      'Atenolol 100 mg once daily started immediately at target dose',
      'Propranolol 40 mg three times daily for rapid heart rate suppression',
      'Sotalol 80 mg twice daily for routine HFrEF remodeling',
    ],
    e: 'Only carvedilol, metoprolol succinate, bisoprolol, and nebivolol have proven mortality benefit in HFrEF and must be started low and titrated slowly while stable.',
  },
  {
    q: 'A 55-year-old man with hypertension and gout develops recurrent painful swelling of the right first metatarsophalangeal joint after starting bendroflumethiazide 5 mg daily. Which pharmacologic change best addresses both conditions?',
    o: [
      'Discuss replacing the thiazide diuretic with losartan, which lowers uric acid slightly while controlling blood pressure',
      'Double bendroflumethiazide to flush out uric acid crystals faster',
      'Replace bendroflumethiazide with furosemide 80 mg daily',
      'Add aspirin 300 mg four times daily alongside the thiazide',
    ],
    e: 'Thiazide and loop diuretics reduce renal urate excretion and precipitate gout; losartan uniquely promotes uricosuria alongside antihypertensive efficacy.',
  },
  {
    q: 'A 44-year-old pregnant woman at 26 weeks gestation develops gestational hypertension (BP 154/98 mmHg) without proteinuria. Which oral antihypertensive is safe and recommended in pregnancy under Ghana STG?',
    o: [
      'Methyldopa or extended-release nifedipine (or labetalol)',
      'Lisinopril 10 mg once daily',
      'Losartan 50 mg once daily',
      'Spironolactone 50 mg once daily',
    ],
    e: 'Methyldopa, nifedipine, and labetalol are standard first-line oral antihypertensives in pregnancy, whereas ACE inhibitors and ARBs are teratogenic and contraindicated.',
  },
  {
    q: 'A 60-year-old patient with chronic atrial fibrillation starts amiodarone while maintained on warfarin 5 mg daily. How should the pharmacist anticipate warfarin dosing and monitoring?',
    o: [
      'Reduce the warfarin dose by about 25–50% and monitor INR closely because amiodarone inhibits warfarin metabolism',
      'Double the warfarin dose because amiodarone induces CYP2C9 clearance',
      'Discontinue warfarin immediately without bridging',
      'Expect no INR change because amiodarone only acts on cardiac potassium channels',
    ],
    e: 'Amiodarone potently inhibits CYP2C9 and CYP3A4, substantially raising S-warfarin concentrations and INR over weeks, requiring proactive dose reduction and close INR checks.',
  },
  {
    q: 'A 71-year-old man taking digoxin 250 mcg daily for atrial fibrillation starts clarithromycin for community-acquired pneumonia and later presents with nausea, yellow-green visual halos, and bradycardia. What caused his toxicity?',
    o: [
      'Clarithromycin inhibited P-glycoprotein efflux and gut flora inactivation, raising serum digoxin concentration',
      'Clarithromycin stimulated hepatic digoxin glucuronidation',
      'Digoxin chelated clarithromycin in the stomach causing hypercalcemia',
      'Clarithromycin caused osmotic diuresis and hyperkalemia',
    ],
    e: 'Macrolides inhibit intestinal P-glycoprotein and suppress gut Eubacterium lentum bacteria that metabolize digoxin, markedly increasing serum digoxin levels.',
  },
  {
    q: 'Which serum electrolyte disturbance directly increases myocardial sensitivity to digoxin toxicity even when serum digoxin levels remain within the upper reference range?',
    o: [
      'Hypokalemia (often secondary to loop or thiazide diuretic therapy)',
      'Mild hypernatremia',
      'Isolated hyperphosphatemia',
      'Elevated serum bicarbonate alone',
    ],
    e: 'Potassium competes with digoxin for binding on the Na+/K+-ATPase pump; hypokalemia enhances digoxin binding and precipitates arrhythmias.',
  },
  {
    q: 'A 58-year-old man with stable exertional angina receives sublingual glyceryl trinitrate (GTN) 0.5 mg tablets. What storage and dosing advice prevents therapeutic failure?',
    o: [
      'Keep tablets tightly sealed in the original amber glass bottle away from heat and discard 8 weeks after opening',
      'Transfer tablets into a clear weekly plastic pill organizer in his shirt pocket',
      'Swallow the tablet whole with a full glass of cold water for sustained relief',
      'Take one tablet every hour continuously until chest pain subsides',
    ],
    e: 'GTN is volatile and light/moisture sensitive, so it must stay in its original amber bottle; if pain persists after 3 sublingual doses spaced 5 minutes apart, urgent emergency care is needed.',
  },
  {
    q: 'A patient using isosorbide mononitrate twice daily at 8:00 AM and 8:00 PM reports loss of antianginal effect in the afternoon. How should the schedule be adjusted?',
    o: [
      'Administer asymmetrical doses (e.g., 8:00 AM and 2:00 PM) to ensure a daily nitrate-free interval of 8–12 hours',
      'Switch to continuous 24-hour transdermal patches applied back-to-back',
      'Increase each dose threefold at 8:00 AM and 8:00 PM',
      'Co-administer sildenafil at noon to sustain vasodilation',
    ],
    e: 'A daily nitrate-free interval prevents sulfhydryl depletion and nitrate tolerance; asymmetrical daytime dosing restores antianginal responsiveness.',
  },
  {
    q: 'A 66-year-old man taking isosorbide dinitrate 20 mg twice daily requests sildenafil 50 mg at the pharmacy counter for erectile dysfunction. Why must sildenafil be refused?',
    o: [
      'Concurrent nitrates and PDE-5 inhibitors cause synergistic cGMP accumulation and life-threatening hypotension',
      'Isosorbide dinitrate precipitates sildenafil crystallization in renal tubules',
      'The combination induces acute hypertensive crisis via alpha-1 stimulation',
      'Sildenafil blocks nitrate absorption in the duodenum',
    ],
    e: 'Both organic nitrates (raise NO) and PDE-5 inhibitors (block cGMP breakdown) cause additive systemic vasodilation leading to profound circulatory collapse.',
  },
  {
    q: 'A 62-year-old man starting atorvastatin 40 mg daily after non-ST-elevation myocardial infarction asks when to report muscle symptoms. Which counseling point is accurate?',
    o: [
      'Report unexplained diffuse muscle pain, tenderness, or dark tea-colored urine promptly to evaluate for myopathy or rhabdomyolysis',
      'Routine creatine kinase measurement is required weekly for all asymptomatic users',
      'Stop atorvastatin immediately after 12 weeks once LDL reaches target',
      'Take atorvastatin exclusively with grapefruit juice to improve bioavailability',
    ],
    e: 'Patients on high-intensity statin therapy should report unexplained myalgia, weakness, or dark urine promptly; asymptomatic routine CK checks are unnecessary, and grapefruit raises exposure.',
  },
  {
    q: 'A 48-year-old patient with CKD stage 4 (eGFR 22 mL/min/1.73m2) has generalized pitting edema and BP 150/92 mmHg. Why is furosemide preferred over hydrochlorothiazide for diuresis?',
    o: [
      'Thiazide diuretics lose natriuretic efficacy when eGFR falls below 30 mL/min/1.73m2, whereas loop diuretics remain effective',
      'Furosemide is completely potassium-sparing in advanced renal impairment',
      'Hydrochlorothiazide causes severe metabolic acidosis in CKD',
      'Loop diuretics require zero tubular secretion to reach the loop of Henle',
    ],
    e: 'Most thiazides have diminished diuretic response at eGFR <30 mL/min/1.73m2, whereas loop diuretics retain diuretic efficacy in advanced CKD (often requiring higher doses).',
  },
  {
    q: 'A 53-year-old man taking amlodipine 10 mg daily for 3 months complains of bilateral ankle swelling despite good blood pressure control (126/78 mmHg) and normal cardiac exam. What is the mechanism?',
    o: [
      'Preferential arteriolar vasodilation increases precapillary hydrostatic pressure and fluid extravasation',
      'Systemic venous thrombosis obstructing femoral return',
      'Amlodipine-induced nephrotic syndrome causing hypoalbuminemia',
      'Excessive aldosterone release causing generalized sodium overload',
    ],
    e: 'Dihydropyridine calcium channel blockers dilate precapillary arterioles more than postcapillary venules, producing peripheral edema that responds better to ACE-inhibitor addition than loop diuretics.',
  },
  {
    q: 'A patient receives intravenous unfractionated heparin (UFH) infusion for acute pulmonary embolism. Which laboratory parameter guides dose titration, and which antidote reverses major bleeding?',
    o: [
      'Monitor activated partial thromboplastin time (aPTT) and reverse with intravenous protamine sulphate',
      'Monitor INR and reverse with intramuscular vitamin K alone',
      'Monitor anti-Factor Xa trough monthly and reverse with idarucizumab',
      'Monitor platelet count only and reverse with fresh frozen plasma alone',
    ],
    e: 'UFH therapy is titrated using aPTT (target typically 1.5–2.5x control) and rapidly neutralized on a milligram-per-unit basis by protamine sulphate.',
  },
  {
    q: 'A 49-year-old hospitalized woman on day 6 of prophylactic subcutaneous heparin develops a 55% drop in platelet count from baseline and new calf DVT. Which diagnosis and immediate action apply?',
    o: [
      'Suspect heparin-induced thrombocytopenia (HIT); stop all heparin immediately (including flushes) and switch to a non-heparin anticoagulant',
      'Increase heparin infusion rate to overcome suspected clot extension',
      'Switch from unfractionated heparin to enoxaparin immediately',
      'Initiate high-dose warfarin monotherapy today without parenteral coverage',
    ],
    e: 'HIT is a prothrombotic immune reaction requiring immediate cessation of all heparins/LMWH and initiation of a non-heparin anticoagulant (e.g., fondaparinux or argatroban).',
  },
  {
    q: 'A 74-year-old woman with non-valvular atrial fibrillation and Cockcroft-Gault CrCl of 24 mL/min needs anticoagulation. Why is dabigatran 150 mg twice daily inappropriate here?',
    o: [
      'Dabigatran is ~80% renally excreted and carries high accumulation and bleeding risk at CrCl <30 mL/min',
      'Dabigatran depends strictly on vitamin K epoxide reductase in the liver',
      'Dabigatran cannot be absorbed when gastric pH is acidic',
      'Dabigatran stimulates factor VII synthesis in severe renal impairment',
    ],
    e: 'Among DOACs, dabigatran has the highest renal elimination (~80%), so standard 150 mg BID dosing accumulates dangerously when CrCl falls below 30 mL/min.',
  },
  {
    q: 'A 56-year-old patient with acute decompensated heart failure is discharged on furosemide 40 mg twice daily. Which non-drug daily monitoring habit best detects early fluid re-accumulation at home?',
    o: [
      'Weighing every morning after voiding and before breakfast, reporting sudden gains (e.g., >=1.5–2 kg over 2–3 days)',
      'Checking resting pulse once every two weeks',
      'Drinking at least 4 liters of fluid daily to prevent diuretic dehydration',
      'Measuring serum creatinine at home with a fingerstick meter',
    ],
    e: 'Consistent daily morning weights provide the earliest objective signal of fluid retention before overt dyspnea or peripheral edema worsens.',
  },
  {
    q: 'A 39-year-old woman with primary hyperthyroidism and persistent sinus tachycardia (118 bpm) receives propranolol 40 mg three times daily before thyroid surgery. Beyond beta-blockade, what extra benefit does propranolol provide?',
    o: [
      'Inhibits peripheral conversion of T4 to active T3 at higher doses',
      'Directly blocks thyroid peroxidase iodination of thyroglobulin',
      'Destroys hyperfunctioning thyroid follicles via beta-2 agonism',
      'Chelates circulating free thyroxine in plasma',
    ],
    e: 'Propranolol controls adrenergic symptoms (tremor, tachycardia, palpitations) rapidly and partially inhibits peripheral 5\'-deiodinase conversion of T4 to T3.',
  },
  {
    q: 'A patient taking clonidine 0.2 mg twice daily abruptly runs out of tablets for 48 hours and presents with headache, agitation, and BP 214/126 mmHg. What phenomenon explains this emergency?',
    o: [
      'Rebound sympathetic catecholamine surge following abrupt central alpha-2 agonist withdrawal',
      'Delayed bradykinin-induced vasoconstriction',
      'Acute aldosterone excess from adrenal adenoma rupture',
      'Sudden loss of direct beta-1 antagonism in the sinoatrial node',
    ],
    e: 'Abrupt cessation of short-acting clonidine removes central presynaptic alpha-2 inhibition, triggering severe rebound tachycardia and hypertensive crisis; clonidine must always be tapered.',
  },
  {
    q: 'A 65-year-old man with benign prostatic hyperplasia and hypertension is prescribed prazosin 1 mg. Which counseling instruction prevents first-dose syncope?',
    o: [
      'Take the very first dose at bedtime while lying down because marked orthostatic hypotension can occur within hours',
      'Take the first dose with strong black coffee before climbing stairs',
      'Take double the dose on day 1 to saturate alpha-1 receptors quickly',
      'Combine with a full glass of potassium chloride elixir',
    ],
    e: 'Alpha-1 adrenergic blockers like prazosin cause pronounced first-dose venous pooling and orthostatic hypotension, so starting at the lowest dose at bedtime minimizes falls.',
  },
  {
    q: 'A 50-year-old woman with stage 3b CKD (eGFR 36 mL/min/1.73m2) and iron-deficiency anemia is started on ferrous sulphate 200 mg three times daily. What counseling maximizes absorption and adherence?',
    o: [
      'Expect dark/black stools, avoid taking with tea, milk, or calcium/antacids, and consider once-daily or alternate-day dosing if GI upset limits adherence',
      'Take tablets strictly with a glass of milk to enhance mucosal ferrous transport',
      'Chew the tablets thoroughly with black tea after each meal',
      'Stop immediately if stools turn dark because that always signifies melena',
    ],
    e: 'Iron causes harmless dark green-black stools and binds dairy/tannins/polyvalent cations; alternate-day or single morning dosing with vitamin C improves fractional absorption and GI tolerability.',
  },
  {
    q: 'A 68-year-old hemodialysis patient with CKD mineral bone disorder has serum phosphate 2.2 mmol/L and is prescribed calcium carbonate 500 mg three times daily. When must he take it?',
    o: [
      'With or immediately before meals so calcium binds dietary phosphate inside the gut lumen',
      'On an empty stomach at midnight to maximize systemic calcium absorption',
      'Only on dialysis days before leaving the unit',
      'Dissolved together with oral ciprofloxacin every morning',
    ],
    e: 'When used as a phosphate binder, calcium carbonate must be taken with meals to precipitate dietary phosphate in the GI tract rather than on an empty stomach.',
  },
  {
    q: 'A 64-year-old man with ischemic stroke 10 days ago is taking clopidogrel 75 mg daily for secondary prevention and develops dyspepsia. Which PPI is safest alongside clopidogrel?',
    o: [
      'Pantoprazole (or famotidine H2RA), avoiding omeprazole/esomeprazole which inhibit CYP2C19 activation',
      'Omeprazole 40 mg twice daily because it accelerates clopidogrel prodrug conversion',
      'Esomeprazole 40 mg daily because it protects CYP2C19 activity',
      'High-dose magnesium trisilicate at noon while stopping clopidogrel',
    ],
    e: 'Clopidogrel is a prodrug activated by CYP2C19; omeprazole and esomeprazole inhibit CYP2C19, whereas pantoprazole has minimal interaction.',
  },
  {
    q: 'A 46-year-old man with newly diagnosed hypertension has BP 152/96 mmHg confirmed on two separate clinic visits and no compelling comorbidities. Under Ghana STG, what is a standard initial oral regimen for an adult of African ancestry?',
    o: [
      'A dihydropyridine calcium channel blocker (e.g., amlodipine) or thiazide-like/thiazide diuretic (or combination CCB + ARB/ACEi)',
      'Propranolol monotherapy titrated to 160 mg daily',
      'Furosemide 40 mg monotherapy',
      'Hydralazine 25 mg daily monotherapy',
    ],
    e: 'In adults of African descent without compelling heart failure/CKD indications, CCBs and thiazide diuretics show superior BP-lowering efficacy initially, often combined with a RAS blocker.',
  },
  {
    q: 'Which adverse electrolyte combination is most classically produced by prolonged furosemide 80 mg daily therapy?',
    o: [
      'Hypokalemia, hyponatremia, hypomagnesemia, and contraction metabolic alkalosis',
      'Hyperkalemia, hyperchloremic metabolic acidosis, and hypercalcemia',
      'Hypermagnesemia and hyperuricemia without potassium change',
      'Severe hyperkalemia with hypouricemia',
    ],
    e: 'Loop diuretics inhibit the NKCC2 cotransporter in the thick ascending limb, increasing renal excretion of Na+, K+, Mg2+, and Ca2+ and generating hypokalemic metabolic alkalosis.',
  },
  {
    q: 'A 72-year-old man with CKD stage 4 receives IV gentamicin for severe pyelonephritis. Which monitoring strategy prevents irreversible ototoxicity and nephrotoxicity?',
    o: [
      'Adjust dose/interval for renal function and monitor trough concentrations plus daily serum creatinine',
      'Give full daily doses regardless of creatinine and check only liver transaminases',
      'Monitor only peak levels while ignoring trough accumulation',
      'Co-administer routine furosemide infusions to enhance gentamicin clearance',
    ],
    e: 'Aminoglycoside nephrotoxicity and ototoxicity correlate with elevated trough levels and impaired renal clearance; renal adjustment and trough TDM are essential.',
  },
  {
    q: 'A 58-year-old woman taking simvastatin 40 mg nightly presents with a new prescription for amlodipine 10 mg daily. What regulatory/safety dose cap applies to simvastatin with amlodipine?',
    o: [
      'Limit simvastatin to a maximum of 20 mg daily (or switch to atorvastatin/rosuvastatin) to avoid myopathy risk',
      'Increase simvastatin to 80 mg daily to overcome CYP3A4 competition',
      'Hold amlodipine on weekends so simvastatin clears safely',
      'No adjustment is needed because simvastatin is eliminated unchanged in urine',
    ],
    e: 'Amlodipine increases simvastatin acid exposure via CYP3A4 inhibition, so simvastatin must not exceed 20 mg daily alongside amlodipine (or switch to a non-interacting statin).',
  },
  {
    q: 'A 61-year-old man on chronic spironolactone 50 mg daily for ascites complains of tender bilateral breast enlargement after 4 months. Which aldosterone antagonist avoids anti-androgenic gynecomastia?',
    o: [
      'Eplerenone (selective mineralocorticoid receptor antagonist with minimal androgen/progesterone binding)',
      'Fludrocortisone',
      'Triamterene combined with spironolactone',
      'Hydrochlorothiazide 50 mg daily',
    ],
    e: 'Spironolactone binds non-selectively to androgen and progesterone receptors causing gynecomastia; eplerenone is selective for mineralocorticoid receptors.',
  },
  {
    q: 'A 36-year-old man presents with uncomplicated hypertensive urgency (BP 194/116 mmHg) without chest pain, papilledema, neurologic deficits, or AKI. How should BP be reduced?',
    o: [
      'Gradually over 24–48 hours using oral antihypertensives rather than sublingual nifedipine',
      'Drop BP immediately to 110/70 mmHg within 15 minutes using sublingual nifedipine capsules',
      'Withhold all oral antihypertensives for 1 week',
      'Administer IV sodium nitroprusside bolus without ICU monitoring',
    ],
    e: 'Rapid precipitous BP drops (especially via bitten sublingual nifedipine) risk cerebral, coronary, and renal ischemia; hypertensive urgency requires gradual oral reduction over 24–48 hours.',
  },
  {
    q: 'Which laboratory finding confirms prerenal azotemia rather than intrinsic acute tubular necrosis in a dehydrated patient?',
    o: [
      'Elevated BUN:creatinine ratio (>20:1), fractional excretion of sodium (FENa) <1%, and high urine osmolality',
      'FENa >3% with muddy brown granular casts and low urine osmolality',
      'Fixed urine specific gravity of 1.010 with eosinophiluria',
      'Markedly elevated serum CK with pigment casts only',
    ],
    e: 'Intact tubular reabsorption in prerenal hypoperfusion preserves concentrated urine, avid sodium retention (FENa <1%), and disproportionate urea reabsorption (BUN:Cr >20:1).',
  },
  {
    q: 'A 69-year-old woman with stage 4 CKD (eGFR 20 mL/min/1.73m2) presents with uncomplicated cystitis symptoms. Why is nitrofurantoin contraindicated?',
    o: [
      'Inadequate urinary drug concentration occurs at low GFR alongside increased risk of peripheral neuropathy and pulmonary toxicity',
      'Nitrofurantoin causes immediate hyperkalemic cardiac arrest in CKD',
      'Nitrofurantoin binds erythropoietin receptors and causes sudden hemolysis in all CKD patients',
      'Nitrofurantoin converts rapidly to formaldehyde only when eGFR <30 mL/min',
    ],
    e: 'Nitrofurantoin requires adequate glomerular filtration to concentrate in urine and fails therapeutically while accumulating systemically when eGFR falls below 30 mL/min/1.73m2.',
  },
  {
    q: 'A 52-year-old patient on long-term warfarin consumes a large daily amount of moringa/spinach smoothies only on weekends while eating none midweek. How does this affect INR control?',
    o: [
      'Erratic vitamin K intake fluctuates INR unpredictably; counsel consistent daily dietary vitamin K rather than complete avoidance',
      'Spinach permanently destroys warfarin molecules in the liver',
      'Vitamin K directly inhibits factor Xa within 10 minutes',
      'Only citrus fruits interact with warfarin; leafy greens have zero effect',
    ],
    e: 'Patients taking warfarin should maintain a consistent steady daily intake of vitamin K-rich greens so warfarin dosage can be stabilized without wide INR swings.',
  },
  {
    q: 'A patient with acute pericarditis is managed with ibuprofen 600 mg three times daily. Which agent is typically added for 3 months to halve pericarditis recurrence rates?',
    o: [
      'Low-dose weight-adjusted colchicine (0.5 mg once or twice daily, reduced in renal impairment)',
      'Routine oral prednisolone 60 mg daily as first-line monotherapy',
      'Warfarin 5 mg daily for 6 months',
      'Digoxin 250 mcg daily',
    ],
    e: 'Adding colchicine to NSAID therapy significantly reduces persistent symptoms and recurrent pericarditis, whereas early corticosteroids increase relapse rates.',
  },
  {
    q: 'A 57-year-old man with atrial fibrillation and moderate mitral stenosis requires lifelong stroke prevention. Which anticoagulant is strictly indicated?',
    o: [
      'Warfarin (a vitamin K antagonist) rather than a DOAC',
      'Rivaroxaban 20 mg daily',
      'Apixaban 5 mg twice daily',
      'Aspirin 75 mg daily alone',
    ],
    e: 'Direct oral anticoagulants are contraindicated in mechanical heart valves and moderate-to-severe rheumatic mitral stenosis; warfarin remains mandatory.',
  },
  {
    q: 'A patient on chronic furosemide and ramipril develops gastroenteritis with persistent vomiting and diarrhoea. What sick-day medication counseling protects kidney function?',
    o: [
      'Temporarily pause nephrotoxic/volume-depleting drugs (NSAIDs, diuretics, ACE inhibitors/ARBs, metformin) until hydrated and eating normally, following clinician advice',
      'Double the ramipril and furosemide doses while dehydrated to keep blood flow steady',
      'Take ibuprofen 800 mg every 6 hours for body aches',
      'Continue high-dose metformin even if unable to keep fluids down',
    ],
    e: 'During acute volume depletion, holding SADMANS drugs (Sulfonylureas, ACEi, Diuretics, Metformin, ARBs, NSAIDs, SGLT2i) prevents acute kidney injury and lactic acidosis.',
  },
  {
    q: 'A 60-year-old man starting hydralazine plus isosorbide dinitrate for HFrEF asks why both drugs are paired. What is the hemodynamic rationale?',
    o: [
      'Hydralazine reduces afterload via arteriolar dilation while isosorbide dinitrate reduces preload via venodilation and attenuates nitrate tolerance',
      'Hydralazine induces hepatic clearance of isosorbide dinitrate to prevent hypotension',
      'Both drugs act solely by blocking renal renin secretion',
      'Isosorbide dinitrate blocks hydralazine-induced lupus antibodies',
    ],
    e: 'Balanced preload (nitrate) and afterload (hydralazine) reduction improves cardiac output and survival, especially in African-ancestry HFrEF patients or those intolerant of RAS inhibitors.',
  },
  {
    q: 'Which antihypertensive drug is notorious for causing reflex tachycardia, ankle edema, and gingival hyperplasia with prolonged therapy?',
    o: [
      'Nifedipine (or other dihydropyridine calcium channel blockers)',
      'Lisinopril',
      'Hydrochlorothiazide',
      'Bisoprolol',
    ],
    e: 'Dihydropyridine CCBs such as nifedipine and amlodipine can cause flushing, ankle edema, reflex tachycardia (short-acting), and drug-induced gingival overgrowth.',
  },
  {
    q: 'A 45-year-old woman with nephrotic syndrome (serum albumin 19 g/L) has severe refractory peripheral edema poorly responsive to oral furosemide 40 mg. Why is oral bumetanide or higher-dose IV loop therapy sometimes more predictable?',
    o: [
      'Gut wall edema impairs oral furosemide bioavailability (~50% and erratic), whereas bumetanide (~80%+) or IV loop diuretics bypass variable absorption',
      'Bumetanide does not require albumin binding in plasma or renal tubular secretion',
      'Furosemide acts only in the distal convoluted tubule when albumin is low',
      'Bumetanide blocks ADH receptors directly in the collecting duct',
    ],
    e: 'Intestinal mucosal edema slows and limits oral furosemide absorption; bumetanide or torsemide has more reliable oral bioavailability, and IV dosing ensures delivery.',
  },
  {
    q: 'A patient taking verapamil 240 mg SR daily for hypertension receives a new prescription for atenolol 50 mg daily from another clinic. What major cardiovascular risk arises?',
    o: [
      'Additive negative chronotropic, dromotropic, and inotropic depression causing severe bradycardia, AV block, or heart failure decompensation',
      'Acute hypertensive crisis from dual beta-receptor upregulation',
      'Massive diuresis causing hypokalemic alkalosis',
      'Rapid renal clearance of both drugs leading to treatment failure',
    ],
    e: 'Combining non-dihydropyridine CCBs (verapamil/diltiazem) with beta-blockers markedly depresses SA/AV nodal conduction and contractility.',
  },
  {
    q: 'A 50-year-old woman with stage 2 hypertension on amlodipine 10 mg daily and valsartan 160 mg daily still has clinic BP 148/92 mmHg with good adherence. What is the logical third-line step?',
    o: [
      'Add a thiazide or thiazide-like diuretic (e.g., indapamide or hydrochlorothiazide/chlorthalidone)',
      'Add lisinopril 10 mg daily on top of valsartan',
      'Replace valsartan with irbesartan at equivalent dose',
      'Start daily aspirin 325 mg as an antihypertensive',
    ],
    e: 'Standard stepped hypertension care combines A/ARB + CCB + thiazide-like diuretic; dual RAS blockade (ACEi + ARB) is contraindicated due to hyperkalemia and AKI.',
  },
  {
    q: 'A 70-year-old man with persistent gout and CKD stage 3 (eGFR 42 mL/min/1.73m2) starts allopurinol. Why is initial dosing started low (50–100 mg daily) and titrated cautiously?',
    o: [
      'Renal impairment slows excretion of active oxypurinol, increasing risk of severe allopurinol hypersensitivity syndrome (DRESS/SJS) and initial gout flares',
      'Allopurinol undergoes rapid biliary clearance that damages the gallbladder at 100 mg',
      'High initial doses raise glomerular filtration rate too rapidly',
      'Low doses allow uric acid crystals to precipitate inside glomeruli safely',
    ],
    e: 'Oxypurinol accumulates in CKD; starting at <=100 mg daily (lower in advanced CKD) with gradual titration minimizes hypersensitivity reactions and mobilization flares.',
  },
  {
    q: 'A 63-year-old smoker with peripheral artery disease (intermittent claudication) asks which OTC decongestant syrup is safe for nasal congestion. Why should oral pseudoephedrine be avoided?',
    o: [
      'Oral alpha-adrenergic sympathomimetics induce systemic vasoconstriction, raising BP and worsening peripheral ischemia',
      'Pseudoephedrine inhibits platelet aggregation and causes GI bleeding',
      'Pseudoephedrine blocks statin absorption in the ileum',
      'Pseudoephedrine precipitates hyperkalemia within 2 hours',
    ],
    e: 'Systemic decongestants (pseudoephedrine, phenylephrine) constrict arterial beds and elevate blood pressure; saline nasal sprays or short-term topical nasal sprays are safer.',
  },
  {
    q: 'A 59-year-old woman taking rosuvastatin 20 mg daily for hyperlipidemia asks why she cannot take antacid suspension containing aluminium/magnesium hydroxide simultaneously. What occurs?',
    o: [
      'Aluminium/magnesium antacids significantly decrease rosuvastatin GI absorption if not separated by at least 2 hours',
      'Antacids induce CYP3A4 metabolism of rosuvastatin by 90%',
      'Rosuvastatin causes metabolic alkalosis when mixed with magnesium',
      'Magnesium transforms rosuvastatin into inactive lactone rings in plasma',
    ],
    e: 'Polyvalent cation antacids impair rosuvastatin absorption; separating administration by at least 2 hours preserves lipid-lowering efficacy.',
  },
  {
    q: 'A 41-year-old man develops acute contrast-associated nephropathy risk prior to coronary angiography (eGFR 38 mL/min/1.73m2). What is the single best preventive measure?',
    o: [
      'Pre- and post-procedure isotonic intravenous hydration (0.9% sodium chloride) and minimizing iodinated contrast volume',
      'Routine high-dose IV furosemide bolus immediately before contrast',
      'Prophylactic oral ibuprofen 600 mg 1 hour prior',
      'Restricting all oral and IV fluids for 12 hours before imaging',
    ],
    e: 'Adequate isotonic saline hydration and minimizing low/iso-osmolar contrast volume remain the cornerstone of preventing contrast-associated AKI.',
  },
  {
    q: 'Which cardiovascular medication class should NOT be stopped abruptly in a patient with stable ischemic heart disease because withdrawal can precipitate rebound angina or myocardial infarction?',
    o: [
      'Beta-blockers (e.g., bisoprolol, metoprolol, atenolol)',
      'Thiazide diuretics',
      'Statins (e.g., atorvastatin)',
      'Loop diuretics',
    ],
    e: 'Chronic beta-blockade upregulates beta-adrenergic receptors; sudden cessation exposes hypersensitive myocardium to catecholamine surges, risking severe angina or MI.',
  },
  {
    q: 'A 66-year-old woman taking warfarin (INR today 7.4, no active bleeding) asks what management is expected under standard anticoagulant reversal guidance. Which action fits?',
    o: [
      'Hold warfarin and administer a small oral dose of vitamin K1 (phytonadione 1–2.5 mg), rechecking INR within 24 hours',
      'Administer intravenous protamine sulphate 50 mg immediately',
      'Continue warfarin at half dose without vitamin K or INR recheck',
      'Give intramuscular high-dose vitamin K 20 mg plus warfarin tonight',
    ],
    e: 'For INR >5–10 without significant bleeding, holding warfarin and giving low-dose oral vitamin K (avoiding IM injections due to hematoma risk and avoiding excess doses that cause warfarin resistance) safely lowers INR.',
  },
  {
    q: 'A 54-year-old patient with resistant hypertension is started on spironolactone 25 mg daily as a fourth agent alongside amlodipine, valsartan, and indapamide. Which lab check is required within 1–4 weeks?',
    o: [
      'Serum potassium and serum creatinine / eGFR (especially with concurrent valsartan)',
      'Serum amylase and lipase',
      'Fasting lipid panel and thyroid-stimulating hormone',
      'Serum vitamin B12 and folate',
    ],
    e: 'Adding spironolactone onto an ARB/ACE inhibitor significantly increases hyperkalemia and renal function decline risk, making early potassium and creatinine checks mandatory.',
  },
  {
    q: 'A patient with acute pulmonary edema in the emergency unit receives IV furosemide 40 mg and IV morphine/nitrates. How do intravenous nitrates rapidly improve dyspnea?',
    o: [
      'Rapid venodilation decreases venous return (preload) and pulmonary capillary wedge pressure within minutes',
      'Nitrates increase aldosterone secretion to stabilize blood pressure',
      'Nitrates act primarily as positive inotropes on ventricular muscle',
      'Nitrates irreversibly block beta-1 receptors in pulmonary arterioles',
    ],
    e: 'Intravenous nitroglycerin/isosorbide dinitrate produces rapid preload (and higher-dose afterload) reduction, relieving pulmonary venous congestion promptly.',
  },
];

const INFECTIOUS_SPECS: ReadonlyArray<MediumTestQuestionSpec> = [
  {
    q: 'A 31-year-old man returns from a rural farm with fever, headache, and a POSITIVE malaria RDT, weight 68 kg, able to tolerate oral fluids and no danger signs. Under Ghana STG, what is the first-line oral regimen?',
    o: [
      'Artemether-lumefantrine 20/120 mg (4 tablets twice daily at 0, 8, 24, 36, 48, and 60 hours) with fatty food/milk',
      'Single-dose oral sulfadoxine-pyrimethamine 1500/75 mg alone',
      'Oral chloroquine phosphate 600 mg base day 1 followed by 300 mg day 2–3',
      'Intramuscular quinine monotherapy for 10 days',
    ],
    e: 'Ghana STG recommends artemisinin-based combination therapy (artemether-lumefantrine or artesunate-amodiaquine) for confirmed uncomplicated P. falciparum malaria; lumefantrine absorption improves markedly with dietary fat.',
  },
  {
    q: 'A mother brings her 5-year-old child (18 kg) with uncomplicated malaria who vomited his artemether-lumefantrine dose 15 minutes after swallowing it. What counseling should the pharmacist give?',
    o: [
      'Repeat the full dose promptly since vomiting occurred within 30 minutes of administration (and seek clinic care if vomiting persists)',
      'Skip this dose and wait until the next scheduled 12-hour dose',
      'Give half a tablet dissolved in cold carbonated drink tomorrow',
      'Switch directly to oral doxycycline syrup',
    ],
    e: 'If an ACT dose is vomited within 30 minutes of ingestion, a full replacement dose should be given; repeated vomiting may signal progression to severe malaria requiring parenteral artesunate.',
  },
  {
    q: 'A 28-year-old man with smear-positive pulmonary tuberculosis (Category 1) begins 2RHZE/4RH under Ghana NTP/STG guidelines. Which counseling alerts him to a benign vs serious adverse effect?',
    o: [
      'Expect harmless reddish-orange urine/tears from rifampicin, but report jaundice, persistent vomiting, or blurred/reduced color vision immediately',
      'Stop all four drugs immediately if urine turns orange-red',
      'Expect permanent blue discoloration of fingernails from ethambutol',
      'Avoid all dietary protein during pyrazinamide therapy',
    ],
    e: 'Rifampicin harmlessly stains body fluids orange-red (important for soft contact lenses), whereas hepatotoxicity (RHZ) and optic neuritis (ethambutol) require urgent evaluation.',
  },
  {
    q: 'Which vitamin supplement is routinely co-prescribed alongside isoniazid in malnourished, pregnant, diabetic, alcoholic, or HIV-positive TB patients to prevent peripheral neuropathy?',
    o: [
      'Pyridoxine (vitamin B6) 10–25 mg (or 50 mg) daily',
      'Ascorbic acid (vitamin C) 1000 mg daily',
      'Cholecalciferol (vitamin D3) 50,000 IU daily',
      'Cyanocobalamin (vitamin B12) 5000 mcg IM weekly',
    ],
    e: 'Isoniazid accelerates renal excretion and functional depletion of pyridoxal phosphate (vitamin B6); prophylactic pyridoxine prevents sensory peripheral neuropathy.',
  },
  {
    q: 'A 34-year-old woman living with HIV on TDF/3TC/DTG develops a urinary tract infection and asks why she should not swallow her dolutegravir tablet at the exact same moment as her magnesium/aluminium antacid or iron tablet. What occurs?',
    o: [
      'Polyvalent cations (Mg2+, Al3+, Fe2+, Ca2+) chelate dolutegravir in the gut and drastically reduce its oral absorption',
      'Dolutegravir oxidizes ferrous sulphate into toxic ferric chloride',
      'Magnesium induces hepatic UGT1A1 clearance of dolutegravir within 30 minutes',
      'Iron blocks renal tubular secretion of tenofovir causing Fanconi syndrome',
    ],
    e: 'Integrase strand transfer inhibitors (dolutegravir, raltegravir) bind divalent/trivalent cations in the GI tract; separate magnesium/aluminium antacids by 2 hours before or 6 hours after DTG.',
  },
  {
    q: 'A 42-year-old man with chronic hepatitis B and HIV co-infection needs an antiretroviral regimen change. Why must tenofovir disoproxil fumarate (TDF) or TAF + lamivudine/emtricitabine NOT be abruptly stopped without hepatitis B coverage?',
    o: [
      'Withdrawal of dually active HBV agents (TDF/3TC) risks severe acute-on-chronic hepatitis B hepatic flare',
      'Stopping TDF instantly cures hepatitis B surface antigenemia',
      'Lamivudine triggers acute autoimmune cholangitis within 24 hours of cessation',
      'Dolutegravir directly replicates hepatitis B DNA in hepatocytes',
    ],
    e: 'TDF and 3TC/FTC suppress hepatitis B replication; stopping them without maintaining anti-HBV therapy can precipitate severe hepatitic flares and liver failure.',
  },
  {
    q: 'A 25-year-old woman is prescribed oral metronidazole 400 mg three times daily for 7 days for bacterial vaginosis / trichomoniasis. Which essential counseling point protects her during and immediately after therapy?',
    o: [
      'Avoid all alcohol during treatment and for at least 48 hours after finishing because of a disulfiram-like reaction',
      'Drink a glass of red wine nightly to aid anaerobic penetration',
      'Take every dose strictly 2 hours after calcium supplements only',
      'Expect permanent green tooth staining',
    ],
    e: 'Metronidazole can provoke severe nausea, flushing, vomiting, and tachycardia when combined with ethanol, alongside causing a transient metallic taste and harmless dark urine.',
  },
  {
    q: 'A 7-year-old child presents with sore throat, fever 38.7°C, tonsillar exudates, tender anterior cervical lymph nodes, and NO cough. Under Ghana STG, what is the preferred oral antibiotic to prevent rheumatic fever?',
    o: [
      'Oral phenoxymethylpenicillin (penicillin V) or amoxicillin for 10 days (or IM benzathine penicillin G single dose)',
      'Oral ciprofloxacin for 3 days',
      'Oral metronidazole for 5 days',
      'Topical nystatin oral suspension',
    ],
    e: 'Group A beta-hemolytic streptococcal pharyngitis requires a full 10-day course of penicillin V or amoxicillin (or single-dose benzathine penicillin G) to eradicate carriage and prevent acute rheumatic fever.',
  },
  {
    q: 'A 30-year-old pregnant woman at 22 weeks gestation has microscopy-confirmed asymptomatic bacteriuria. Which antibiotic class is safest first-line, and which must be avoided near term?',
    o: [
      'Cephalexin or amoxicillin-clavulanate/nitrofurantoin (second trimester) is preferred; avoid fluoroquinolones and avoid sulfonamides/trimethoprim near term',
      'Ciprofloxacin 500 mg twice daily for 7 days is preferred',
      'Doxycycline 100 mg twice daily for 10 days is preferred',
      'No antibiotic is ever needed for asymptomatic bacteriuria in pregnancy',
    ],
    e: 'Asymptomatic bacteriuria in pregnancy progresses to pyelonephritis if untreated; beta-lactams like cephalexin/amoxicillin are safe, whereas fluoroquinolones and tetracyclines are avoided and sulfonamides risk neonatal kernicterus near term.',
  },
  {
    q: 'A 63-year-old man hospitalized for severe cellulitis receives intravenous vancomycin. During rapid infusion over 20 minutes, his face, neck, and upper torso turn bright red and intensely pruritic. What happened and what should be done?',
    o: [
      'Infusion-related histamine release ("vancomycin flushing syndrome"); pause infusion, give an antihistamine if needed, and restart at a slower rate (over >=60–90 minutes)',
      'IgE-mediated anaphylactic shock requiring permanent lifelong ban of all glycopeptides and emergency tracheostomy without slowing infusion',
      'Acute hemolytic reaction caused by vancomycin diluting in 5% dextrose',
      'Endotoxin Jarisch-Herxheimer reaction from streptococcal lysis',
    ],
    e: 'Rapid vancomycin infusion directly triggers non-IgE mast-cell histamine release; slowing the infusion rate over 1–2 hours (with pre-infusion antihistamine if needed) usually prevents recurrence.',
  },
  {
    q: 'A 29-year-old man presents with a painless indurated genital ulcer (chancre) and non-tender inguinal lymphadenopathy. Under Ghana STG, what is the drug of choice for primary syphilis?',
    o: [
      'Intramuscular benzathine benzylpenicillin 2.4 million IU as a single dose (divided across two sites)',
      'Oral azithromycin 500 mg daily for 3 days as first-line universal regimen',
      'Oral fluconazole 150 mg single dose',
      'Oral metronidazole 400 mg three times daily for 7 days',
    ],
    e: 'Treponema pallidum remains exquisitely sensitive to parenteral benzathine penicillin G 2.4 MU IM single dose for primary/secondary/early latent syphilis.',
  },
  {
    q: 'A 40-year-old patient with severe community-acquired pneumonia develops profuse watery diarrhoea, abdominal cramping, and leukocytosis 10 days after finishing clindamycin. Which pathogen and oral therapy are indicated?',
    o: [
      'Clostridioides difficile infection; stop offending clindamycin if possible and treat with oral vancomycin (or fidaxomicin)',
      'Giardia lamblia; treat with oral albendazole 400 mg single dose',
      'Salmonella Typhi; restart clindamycin at double dose',
      'Rotavirus; dispense loperamide 4 mg stat as definitive therapy',
    ],
    e: 'Clindamycin strongly predisposes to C. difficile colitis; oral vancomycin (not IV vancomycin, which fails to reach therapeutic colonic levels) is standard first-line treatment.',
  },
  {
    q: 'A 50-year-old immunocompromised man with cryptococcal meningitis is started on conventional amphotericin B deoxycholate plus flucytosine. Which pre-hydration and electrolyte checks reduce amphotericin B toxicity?',
    o: [
      'Pre-infusion 0.9% normal saline loading plus close monitoring of serum potassium, magnesium, and renal function',
      'Restrict sodium and give potassium-wasting loop diuretics before each dose',
      'Mix amphotericin B directly into 0.9% saline instead of 5% dextrose',
      'Administer amphotericin B by rapid 5-minute IV push',
    ],
    e: 'Amphotericin B deoxycholate causes distal renal tubular dysfunction with severe hypokalemia, hypomagnesemia, and azotemia; saline loading mitigates nephrotoxicity, and infusion solution must be dextrose 5% (incompatible with saline).',
  },
  {
    q: 'A 19-year-old university student with acne vulgaris has been prescribed oral doxycycline 100 mg once daily. Which two practical counseling points prevent esophageal ulceration and skin burns?',
    o: [
      'Swallow with plenty of water while sitting or standing upright >=30 minutes before lying down, and use sunscreen/sun protection against photosensitivity',
      'Take at bedtime immediately before lying flat with minimal sips of milk',
      'Break open the capsule and sprinkle directly onto a high-calcium yogurt dessert',
      'Expose the face to midday sunlight daily to activate doxycycline in sebum',
    ],
    e: 'Doxycycline is strongly acidic/caustic to esophageal mucosa if lodged when supine and causes phototoxicity; staying upright >=30 minutes with full water and protecting skin from UV prevents both ADRs.',
  },
  {
    q: 'A 36-year-old woman with vaginal itching and thick white curd-like discharge (vulvovaginal candidiasis) requests oral fluconazole 150 mg single dose. Which drug interaction check is vital before dispensing?',
    o: [
      'Screen for QT-prolonging drugs, warfarin, sulfonylureas, and pregnancy (high-dose/repeated fluconazole is avoided in pregnancy; topical clotrimazole pessaries are preferred)',
      'Fluconazole has zero hepatic CYP interactions',
      'Fluconazole safely substitutes for progesterone in early pregnancy',
      'Fluconazole must always be taken with 400 mg ibuprofen for absorption',
    ],
    e: 'Even short azole exposure warrants pregnancy screening (topical imidazoles like clotrimazole are safest in pregnancy) and interaction review (CYP2C9/3A4 and QTc).',
  },
  {
    q: 'A 24-year-old man from a rural fishing community near the Volta lake presents with painless terminal hematuria. Microscopy confirms Schistosoma haematobium eggs. What is the single-dose oral treatment of choice?',
    o: [
      'Praziquantel 40 mg/kg orally (taken with food)',
      'Albendazole 400 mg single dose',
      'Ivermectin 200 mcg/kg single dose',
      'Metronidazole 2 g single dose',
    ],
    e: 'Praziquantel 40 mg/kg is the Ghana STG drug of choice for urinary and intestinal schistosomiasis, whereas albendazole treats soil-transmitted helminths and ivermectin treats onchocerciasis/strongyloidiasis.',
  },
  {
    q: 'A patient prescribed oral ciprofloxacin 500 mg twice daily for acute bacterial prostatitis also takes daily calcium carbonate and ferrous fumarate supplements. How must doses be timed?',
    o: [
      'Take ciprofloxacin at least 2 hours before or 4–6 hours after iron, calcium, magnesium, zinc, or sucralfate',
      'Take all tablets together after breakfast for enhanced gut solubility',
      'Double the ciprofloxacin dose while keeping supplements together',
      'Switch iron to milk intake immediately before ciprofloxacin',
    ],
    e: 'Fluoroquinolones form insoluble chelate complexes with polyvalent metal cations (Ca2+, Fe2+, Mg2+, Al3+, Zn2+), slashing antibiotic bioavailability and causing clinical failure.',
  },
  {
    q: 'Which beta-lactam antibiotic combination provides reliable anti-pseudomonal coverage for hospital-acquired pneumonia or febrile neutropenia?',
    o: [
      'Piperacillin-tazobactam or ceftazidime (or cefepime/meropenem)',
      'Amoxicillin-clavulanate 625 mg PO',
      'Cefuroxime axetil 500 mg PO',
      'Benzathine benzylpenicillin IM',
    ],
    e: 'Pseudomonas aeruginosa is intrinsically resistant to standard aminopenicillins and first/second-generation cephalosporins; antipseudomonal penicillins (piperacillin-tazobactam), ceftazidime, cefepime, and meropenem are active.',
  },
  {
    q: 'A 45-year-old man taking oral voriconazole for invasive aspergillosis reports transient bright flashes, altered color perception, and blurred vision 30 minutes after dosing. What is the clinical guidance?',
    o: [
      'Reassure him that reversible visual disturbances (photopsia) occur commonly early in voriconazole therapy and typically resolve without stopping treatment, while avoiding night driving if affected',
      'Stop voriconazole permanently today and treat with nystatin tablets',
      'Diagnose immediate retinal detachment from vitamin A overdose',
      'Administer atropine eye drops before each dose',
    ],
    e: 'Voriconazole frequently causes transient reversible visual changes (photopsia/color alteration) within 30 minutes of dosing that diminish over weeks; unlike ethambutol optic neuritis, these are usually benign.',
  },
  {
    q: 'A 22-year-old woman with acne receives oral isotretinoin from a dermatologist. What mandatory pregnancy prevention counseling applies under pharmacy dispensing standards?',
    o: [
      'Isotretinoin is a severe human teratogen; require negative pregnancy testing, strict effective contraception before, during, and >=1 month after stopping, and prohibit blood donation',
      'Wait only 48 hours after finishing isotretinoin before trying to conceive',
      'Contraception is only needed during the first 2 weeks of treatment',
      'Topical folic acid cream cancels all teratogenic risk of isotretinoin',
    ],
    e: 'Systemic retinoids carry extreme teratogenic risk; reliable contraception must span pre-therapy, full treatment, and at least 1 month post-cessation (longer for acitretin).',
  },
  {
    q: 'A 33-year-old patient with newly diagnosed typhoid fever (confirmed Salmonella Typhi susceptible to azithromycin and ceftriaxone, nalidixic-acid resistant) needs outpatient oral therapy under Ghana STG principles. Which option is most reliable?',
    o: [
      'Oral azithromycin (or IV/IM ceftriaxone if severe/unable to tolerate oral), avoiding empiric ciprofloxacin where fluoroquinolone resistance is suspected',
      'Oral vancomycin 125 mg four times daily for 7 days',
      'Oral gentamicin tablets',
      'Oral fluconazole 200 mg daily for 10 days',
    ],
    e: 'Nalidixic-acid resistance predicts reduced fluoroquinolone efficacy in Salmonella Typhi; azithromycin (oral) or ceftriaxone (parenteral) is preferred depending on severity.',
  },
  {
    q: 'A patient with an immediate IgE-mediated anaphylactic allergy to amoxicillin (hives, bronchospasm) requires surgical prophylaxis. Which antibiotic must STILL be avoided due to shared side-chain/beta-lactam cross-reactivity precautions unless cleared, and which non-beta-lactam alternative is safe?',
    o: [
      'Avoid penicillins (piperacillin-tazobactam, ampicillin); clindamycin or vancomycin is a safe non-beta-lactam option for Gram-positive coverage',
      'Give ampicillin-sulbactam because sulbactam neutralizes penicillin IgE',
      'Give phenoxymethylpenicillin orally instead of IV',
      'Give amoxicillin-clavulanate slowly over 2 hours',
    ],
    e: 'Severe type I penicillin anaphylaxis strictly contraindicates other penicillins; non-beta-lactam alternatives (vancomycin, clindamycin, or aztreonam for Gram-negatives) eliminate beta-lactam anaphylaxis risk.',
  },
  {
    q: 'Why is trimethoprim-sulfamethoxazole (co-trimoxazole) double-strength tablet prescribed prophylactically to HIV-positive adults with CD4 count <=350 cells/mm3 (or WHO stage 3/4) in Ghana?',
    o: [
      'Prevents Pneumocystis jirovecii pneumonia (PCP), toxoplasmosis, bacterial infections, and malaria morbidity',
      'Acts as a third antiretroviral integrase inhibitor to suppress HIV RNA',
      'Replaces the need for isoniazid in active pulmonary TB',
      'Stimulates bone marrow red cell production directly',
    ],
    e: 'Co-trimoxazole prophylaxis significantly reduces opportunistic infections (PCP, Toxoplasma, malaria, bacterial sepsis) and mortality in immunocompromised HIV patients.',
  },
  {
    q: 'A 60-year-old man on chronic warfarin therapy develops a mild skin abrasion infected with S. aureus and is prescribed oral flucloxacillin vs erythromycin. Why does erythromycin raise bleeding risk far more sharply?',
    o: [
      'Erythromycin inhibits CYP3A4 (and impairs vitamin K-producing gut flora), raising warfarin anticoagulation and INR markedly',
      'Flucloxacillin displaces 100% of warfarin within 15 minutes',
      'Erythromycin acts directly as a factor IIa antagonist',
      'Flucloxacillin stops gastric absorption of dietary vitamin K immediately',
    ],
    e: 'Erythromycin and clarithromycin inhibit CYP3A4 metabolism of R-warfarin and raise INR substantially (while penicillins can occasionally shift INR modestly or even reduce it via CYP induction with dicloxacillin/flucloxacillin).',
  },
  {
    q: 'A patient diagnosed with latent tuberculosis infection is offered rifapentine + isoniazid or daily isoniazid monotherapy. Why must ACTIVE TB disease be ruled out (symptom screen + chest imaging/sputum) first?',
    o: [
      'Single- or dual-drug latent TB regimens given to someone with active TB rapidly select multidrug-resistant Mycobacterium tuberculosis',
      'Active TB patients always suffer anaphylaxis to isoniazid',
      'Latent TB therapy works faster when active cavities are present',
      'Isoniazid accelerates mycobacterial growth if fever is present',
    ],
    e: 'Treating unrecognized active TB (high bacillary burden) with monotherapy or inadequate regimens selects resistant mutants and compromises future cure.',
  },
  {
    q: 'A 48-year-old patient taking ritonavir-boosted lopinavir/ritonavir for second-line HIV therapy needs a statin for dyslipidemia. Which statin is CONTRAINDICATED due to massive CYP3A4 inhibition?',
    o: [
      'Simvastatin (and lovastatin) — markedly increases rhabdomyolysis risk; use low-dose rosuvastatin or pravastatin instead',
      'Pravastatin 20 mg daily',
      'Rosuvastatin 5–10 mg daily (carefully started low)',
      'Ezetimibe monotherapy',
    ],
    e: 'Ritonavir is a potent irreversible CYP3A4 inhibitor that elevates simvastatin/lovastatin plasma levels dramatically; low-dose pitavastatin, pravastatin, or cautious rosuvastatin is preferred.',
  },
  {
    q: 'A 27-year-old pregnant woman at 16 weeks gestation tests positive for HIV for the first time at the antenatal clinic. What is the standard public-health recommendation for antiretroviral therapy?',
    o: [
      'Initiate lifelong maternal triple-drug ART (e.g., TDF/3TC/DTG) immediately regardless of CD4 count to protect maternal health and prevent mother-to-child transmission',
      'Delay all antiretrovirals until the third trimester (week 32)',
      'Give single-dose nevirapine during labor only and stop postpartum',
      'Use zidovudine monotherapy until breastfeeding ends',
    ],
    e: 'Option B+ / Treat All mandates immediate lifelong combination ART for every pregnant and breastfeeding woman living with HIV to achieve viral suppression and eliminate vertical transmission.',
  },
  {
    q: 'A child weighing 20 kg is diagnosed with acute otitis media and prescribed high-dose amoxicillin 90 mg/kg/day divided in two doses. How many milligrams should the child receive per dose?',
    o: [
      '900 mg per dose (twice daily)',
      '450 mg per dose (twice daily)',
      '1800 mg per dose (twice daily)',
      '300 mg per dose (twice daily)',
    ],
    e: 'Total daily dose = 90 mg/kg/day × 20 kg = 1800 mg/day; divided into two equal doses gives 900 mg every 12 hours.',
  },
  {
    q: 'A patient asks why topical chloramphenicol eye drops should not be shared among family members when treating bacterial conjunctivitis. Besides cross-contamination, what practical shelf-life rule applies?',
    o: [
      'Discard multi-dose ophthalmic bottles 28 days (4 weeks) after first opening and never touch the dropper tip to the eye or share between patients',
      'Multi-dose antibiotic eye drops remain sterile for 2 years once opened if refrigerated',
      'Boil the plastic dropper bottle between family members',
      'Instill 5 drops per eye every hour to prevent resistance',
    ],
    e: 'Opened ophthalmic multi-dose containers lose preservative assurance against Pseudomonas and bacterial contamination after 28 days and must be patient-specific.',
  },
  {
    q: 'A 39-year-old man receives oral acyclovir 800 mg five times daily for herpes zoster (shingles). When must antiviral therapy start for optimal reduction of pain and viral shedding, and what hydration advice applies?',
    o: [
      'Start within 72 hours of rash onset and maintain ample oral hydration to prevent acyclovir crystal nephropathy',
      'Wait 10 days until all blisters crust before starting acyclovir',
      'Restrict fluid intake to concentrate acyclovir in skin vesicles',
      'Apply acyclovir cream only once per week',
    ],
    e: 'Oral antivirals for shingles provide maximal benefit within 72 hours of rash onset; high-dose acyclovir requires good hydration to prevent intratubular precipitation.',
  },
  {
    q: 'A 54-year-old farmer steps on a rusty nail, sustaining a deep contaminated puncture wound. He has had only one childhood tetanus shot 40 years ago. What does tetanus prophylaxis require?',
    o: [
      'Administer BOTH tetanus toxoid-containing vaccine (Td/Tdap) AND tetanus immune globulin (TIG) at separate anatomical sites alongside wound debridement',
      'Give oral amoxicillin alone with no immunization',
      'Give tetanus toxoid booster alone without TIG',
      'Observe the wound for 14 days before giving tetanus immune globulin',
    ],
    e: 'For a dirty/tetanus-prone wound in a patient with <3 prior tetanus toxoid doses or unknown history, both active immunization (vaccine) and passive immediate neutralization (TIG) are indicated.',
  },
  {
    q: 'Which antibiotic class carries a specific warning for Achilles tendinitis/tendon rupture (especially in adults >60 years, CKD, or concurrent corticosteroid users) and QT prolongation?',
    o: [
      'Fluoroquinolones (e.g., ciprofloxacin, levofloxacin, moxifloxacin)',
      'First-generation cephalosporins (e.g., cephalexin)',
      'Glycopeptides (e.g., vancomycin)',
      'Polymyxins (e.g., polymyxin B)',
    ],
    e: 'Fluoroquinolones carry boxed/regulatory warnings for tendinopathy/rupture, peripheral neuropathy, CNS effects, and QTc prolongation.',
  },
  {
    q: 'A patient with intestinal amoebiasis (Entamoeba histolytica dysentery) completes metronidazole 800 mg three times daily for 7 days. Why is a luminal amoebicide (e.g., diloxanide furoate or paromomycin) given afterward?',
    o: [
      'Metronidazole clears invasive trophozoites in tissues/gut wall well but poorly eradicates intraluminal cysts, risking relapse and transmission',
      'Metronidazole promotes cyst formation in the gallbladder',
      'Paromomycin reverses metronidazole-induced neutropenia',
      'Diloxanide converts Entamoeba cysts into benign probiotics',
    ],
    e: 'Metronidazole is an effective tissue amoebicide; following it with a luminal agent eradicates persistent colonic cysts.',
  },
  {
    q: 'Which beta-lactam/beta-lactamase inhibitor antibiotic provides reliable activity against Bacteroides fragilis and beta-lactamase-producing Staphylococcus aureus for diabetic foot or bite wounds?',
    o: [
      'Amoxicillin-clavulanic acid (co-amoxiclav)',
      'Phenoxymethylpenicillin (penicillin V)',
      'Cephalexin monotherapy',
      'Aztreonam monotherapy',
    ],
    e: 'Clavulanic acid inhibits staphylococcal and anaerobic (Bacteroides) beta-lactamases, expanding amoxicillin activity to polymicrobial bite, aspiration, and diabetic soft-tissue infections.',
  },
  {
    q: 'A nurse prepares intravenous ceftriaxone 1 g for a term neonate with hyperbilirubinemia receiving intravenous calcium gluconate. Why is this combination hazardous in neonates?',
    o: [
      'Ceftriaxone precipitates with calcium in neonatal lungs/kidneys (fatal ceftriaxone-calcium precipitates) AND displaces bilirubin from albumin raising kernicterus risk',
      'Calcium completely hydrolyzes the cephalosporin ring within 30 seconds in urine',
      'Ceftriaxone causes severe neonatal hypokalemia only',
      'Ceftriaxone turns neonatal blood permanently hyperosmolar',
    ],
    e: 'Ceftriaxone is contraindicated in hyperbilirubinemic neonates and must never be co-administered within 48 hours of calcium-containing IV infusions in neonates due to fatal calcium-ceftriaxone precipitation.',
  },
  {
    q: 'A 35-year-old man on artemether-lumefantrine asks if he should buy herbal bitters containing grapefruit/St. John\'s wort to "clean his liver" during treatment. What should the pharmacist advise?',
    o: [
      'Avoid herbal co-medications (especially St. John\'s wort, a potent CYP3A4 inducer that clears artemether and lumefantrine rapidly and causes malaria treatment failure)',
      'St. John\'s wort doubles malaria cure rates without any interaction',
      'Herbal extracts neutralize lumefantrine only if taken on day 4',
      'Grapefruit juice and St. John\'s wort have identical CYP enzyme effects',
    ],
    e: 'St. John\'s wort strongly induces CYP3A4 and P-gp, subtherapeutic levels of antimalarials and antiretrovirals can trigger treatment failure and resistance.',
  },
  {
    q: 'A patient with mild-to-moderate acute uncomplicated cystitis receives oral fosfomycin trometamol 3 g. What is its standard dosing schedule?',
    o: [
      'Single 3 g sachet dissolved in water once (preferably at bedtime after emptying bladder)',
      'Three grams three times daily for 14 days',
      'Three grams IV over 30 minutes twice daily',
      'Three grams dissolved in hot milk every 6 hours for 5 days',
    ],
    e: 'Fosfomycin achieves high prolonged urinary concentrations for >48 hours from a single 3 g oral dose mixed in water on an empty stomach.',
  },
  {
    q: 'A 67-year-old patient develops neutropenia and thrombocytopenia after 14 days of IV linezolid for MRSA bacteremia. Which additional interaction must pharmacists screen before dispensing linezolid?',
    o: [
      'Serotonergic drugs (SSRIs, SNRIs, tramadol, MAOIs) because linezolid is a reversible weak MAOI risking serotonin syndrome',
      'Beta-blockers because linezolid blocks cardiac beta-1 receptors',
      'Paracetamol because linezolid prevents glucuronidation',
      'Topical antifungals because linezolid chelates clotrimazole',
    ],
    e: 'Linezolid can cause myelosuppression (especially >14 days) and acts as a reversible monoamine oxidase inhibitor that precipitates serotonin toxicity with SSRIs/tramadol and tyramine pressor crises.',
  },
  {
    q: 'A 26-year-old woman taking oral rifampicin for tuberculosis uses combined oral contraceptive pills (ethinylestradiol + levonorgestrel) as her sole birth control. What must the pharmacist warn her about?',
    o: [
      'Rifampicin potently induces CYP3A4 and lowers contraceptive hormone levels causing breakthrough bleeding and unintended pregnancy; add barrier/alternate non-enzyme-affected contraception',
      'Rifampicin raises estrogen levels tenfold causing ovarian hyperstimulation',
      'Only topical condoms interact with rifampicin',
      'Wait just 12 hours after rifampicin to take the pill and efficacy is 100% restored',
    ],
    e: 'Rifampicin/rifabutin drastically reduces systemic levels of combined hormonal contraceptives; patients require reliable non-hormonal/copper IUD or depot medroxyprogesterone options per guideline.',
  },
  {
    q: 'Under WHO/Ghana antimicrobial stewardship ("AWaRe" framework), why are broad-spectrum carbapenems (meropenem) and colistin categorized into Reserve/Watch rather than routine community Access use?',
    o: [
      'To preserve last-resort efficacy against multidrug-resistant Gram-negative pathogens and limit collateral resistance selection',
      'Because Access antibiotics are more expensive than carbapenems',
      'Because meropenem has zero activity against Enterobacterales',
      'Because Reserve drugs can only be absorbed when given orally',
    ],
    e: 'WHO AWaRe restricts Watch and Reserve antibiotics to targeted severe/resistant infections to curb antimicrobial resistance while keeping Access agents first-line.',
  },
  {
    q: 'A 44-year-old woman taking ethambutol for Mycobacterium avium complex complains of difficulty reading small print and distinguishing red from green traffic lights. What is the mandatory action?',
    o: [
      'Refer urgently for ophthalmologic review and clinician cessation of ethambutol to prevent irreversible retrobulbar optic neuritis',
      'Dispense lubricating eye drops and recheck in 3 months',
      'Double pyridoxine dose to reverse color blindness while continuing ethambutol',
      'Reassure her this is harmless rifampicin orange staining',
    ],
    e: 'Dose-dependent retrobulbar optic neuritis from ethambutol presents early with reduced visual acuity and red-green dyschromatopsia; prompt drug cessation gives best chance of recovery.',
  },
  {
    q: 'Which parenteral antimalarial is preferred over IV quinine for severe malaria in both adults and children under Ghana STG and WHO guidelines?',
    o: [
      'Intravenous (or intramuscular) artesunate',
      'Intravenous chloroquine',
      'Intramuscular artemether-lumefantrine suspension',
      'Oral primaquine alone',
    ],
    e: 'Large randomized trials (AQUAMAT/SEAQUAMAT) proved IV artesunate reduces mortality significantly compared with IV quinine and avoids quinine-induced hypoglycemia and cinchonism.',
  },
  {
    q: 'A patient with severe cholera presents with profuse "rice-water" stools and severe dehydration. What is the single most life-saving initial intervention before or alongside antibiotic therapy?',
    o: [
      'Rapid intravenous rehydration with Ringer\'s lactate (and oral rehydration solution as tolerated), plus doxycycline/azithromycin to shorten shedding',
      'Oral loperamide 4 mg stat to halt watery stools immediately',
      'Delayed fluid replacement until stool culture returns in 72 hours',
      'IV ceftriaxone monotherapy without fluids',
    ],
    e: 'Cholera kills rapidly through hypovolemic shock; immediate aggressive fluid/electrolyte replacement (Ringer\'s lactate + ORS) is primary, with antibiotics shortening volume and duration.',
  },
  {
    q: 'A 30-year-old male starts pre-exposure prophylaxis (PrEP) with daily oral TDF/FTC (tenofovir DF + emtricitabine). Before dispensing, which screening tests are critical?',
    o: [
      'Confirmed HIV-negative status (to prevent drug resistance), renal function (serum creatinine/eGFR), and hepatitis B status',
      'Serum uric acid and fasting cholesterol only',
      'Sputum AFB smear and ECG only',
      'Liver biopsy before tablet 1',
    ],
    e: 'Starting 2-drug PrEP in an undiagnosed HIV-positive person rapidly induces M184V/K65R resistance, and TDF requires baseline/periodic renal and HBV evaluation.',
  },
  {
    q: 'A child diagnosed with bacterial meningitis due to Streptococcus pneumoniae receives intravenous dexamethasone just before or with the first dose of ceftriaxone. What is the clinical goal of dexamethasone?',
    o: [
      'Attenuate meningeal inflammation triggered by bacterial lysis and reduce severe neurological sequelae and hearing loss',
      'Increase ceftriaxone renal excretion to prevent crystal formation',
      'Replace the need for antibiotic therapy after 24 hours',
      'Neutralize beta-lactamases produced by pneumococci',
    ],
    e: 'Early adjunctive dexamethasone blunts CSF inflammatory cytokine surge from bacteriolysis, lowering mortality and sensorineural deafness risk in pneumococcal/Hib meningitis.',
  },
  {
    q: 'A 58-year-old man receiving IV gentamicin 5 mg/kg once daily (extended-interval dosing) asks why he gets one large dose every 24 hours instead of three small doses. What pharmacokinetic property supports this?',
    o: [
      'Concentration-dependent bactericidal killing and prolonged post-antibiotic effect, while allowing trough drug washout that reduces renal cortical accumulation',
      'Aminoglycosides have a 72-hour hepatic half-life',
      'Time above MIC (T>MIC) is the sole determinant of gentamicin efficacy',
      'Once-daily dosing eliminates the need for any renal monitoring',
    ],
    e: 'Aminoglycosides kill maximally at high peak/MIC ratios and continue suppressing growth post-clearance (PAE), while low troughs protect renal tubules and inner ear.',
  },
  {
    q: 'A pregnant woman at 32 weeks gestation develops acute pyelonephritis (high fever, flank pain, vomiting). Which antimicrobial route and regimen is appropriate under Ghana STG?',
    o: [
      'Hospital admission for intravenous ceftriaxone (or cefuroxime) plus IV hydration before stepping down to safe oral therapy once afebrile',
      'Outpatient ciprofloxacin 500 mg PO twice daily for 7 days',
      'Outpatient nitrofurantoin 100 mg PO for 3 days',
      'Oral trimethoprim monotherapy at home',
    ],
    e: 'Acute pyelonephritis in pregnancy carries high sepsis and preterm labor risk, requiring inpatient parenteral beta-lactam (e.g., ceftriaxone) therapy; nitrofurantoin fails to achieve renal parenchymal levels.',
  },
  {
    q: 'A patient prescribed oral doxycycline for chlamydial cervicitis asks whether alcohol or milk reduces its activity. Which statement reflects modern clinical pharmacy knowledge?',
    o: [
      'High-dose calcium/iron/antacids still impair tetracycline absorption and should be separated by >=2 hours (doxycycline tolerates light food better than tetracycline, though large dairy/iron supplements reduce uptake)',
      'Doxycycline requires calcium carbonate co-ingestion to dissolve properly',
      'Tetracyclines bind warfarin in plasma causing green sclerae',
      'Doxycycline works exclusively against viral pathogens',
    ],
    e: 'Divalent/trivalent cations chelate tetracyclines in the GI lumen; separating iron, calcium supplements, and antacids by 2–3 hours preserves optimal serum levels.',
  },
  {
    q: 'Which antifungal agent is preferred first-line for invasive Candida albicans fungemia in a hemodynamically unstable ICU patient before susceptibility testing returns?',
    o: [
      'An intravenous echinocandin (caspofungin, micafungin, or anidulafungin)',
      'Oral griseofulvin',
      'Topical nystatin suspension',
      'Oral terbinafine tablets',
    ],
    e: 'Echinocandins provide fungicidal broad Candida activity including fluconazole-resistant C. glabrata/C. krusei with favorable safety in critically ill patients.',
  },
  {
    q: 'A patient taking oral albendazole 400 mg twice daily for neurocysticercosis asks whether to take it fasting or with meals. Why is a fatty meal recommended for systemic tissue helminth infections?',
    o: [
      'Dietary fat increases systemic albendazole/albendazole sulphoxide absorption up to fivefold for tissue penetration (whereas fasting favors intraluminal gut pinworm/roundworm action)',
      'Fats completely destroy albendazole toxicity in the liver',
      'Albumin in milk binds scoleces directly in the ventricles',
      'Albendazole dissolves only in water and cannot cross lipid membranes',
    ],
    e: 'Oral albendazole has poor baseline absorption (~5%), which increases dramatically with a fatty meal when systemic tissue levels (e.g., hydatid disease, neurocysticercosis) are desired.',
  },
];

export function createGeneratedMediumTest1(): AdminPracticeTest {
  return buildMediumUntimedPracticeTest({
    id: MEDIUM_TEST_1_ID,
    sourceFileName: MEDIUM_TEST_1_SOURCE,
    title: 'Practice Mock A — Cardiovascular & Renal Pharmacotherapy (Medium)',
    description:
      '50-question medium-difficulty untimed exam covering Ghana STG cardiovascular, anticoagulation, hypertension, heart failure, diuretic, and renal dosing practice with instant answer explanations.',
    specs: CARDIORENAL_SPECS,
    rotationOffset: 1,
  });
}

export function createGeneratedMediumTest2(): AdminPracticeTest {
  return buildMediumUntimedPracticeTest({
    id: MEDIUM_TEST_2_ID,
    sourceFileName: MEDIUM_TEST_2_SOURCE,
    title: 'Practice Mock B — Infectious Diseases & Antimicrobial Stewardship (Medium)',
    description:
      '50-question medium-difficulty untimed exam covering malaria RDT/ACT policy, TB/HIV co-therapy, Ghana STG antimicrobial selection, drug interactions, and immunization with instant explanations.',
    specs: INFECTIOUS_SPECS,
    rotationOffset: 2,
  });
}
