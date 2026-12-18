import type { AdminPracticeTest, AdminPracticeTestQuestion } from '../types/medpilot';
import { calculatePracticeTestCreditCost } from './testPricing.ts';

export const ADVANCED_MASTERY_TEST_ID = 'advanced-clinical-calc-act857-mastery';
export const ADVANCED_MASTERY_SOURCE_FILE = 'advanced-clinical-calc-act857-mastery.md';

type ExamDomain =
  | 'infectious'
  | 'cardio'
  | 'endocrine'
  | 'resp_gi'
  | 'renal'
  | 'cns_msk'
  | 'otc_derm'
  | 'calc'
  | 'pk_tdm'
  | 'tox_ddi'
  | 'pharmaceutics'
  | 'law_ethics';

interface RawAuthorQuestion {
  d: ExamDomain;
  q: string;
  o: [string, string, string, string];
  a: 0 | 1 | 2 | 3;
  e: string;
}

const RAW_QUESTIONS: ReadonlyArray<RawAuthorQuestion> = [
  // Complex Infectious Diseases & Critical Sepsis (6)
  {
    d: 'infectious',
    q: 'A 58-year-old ICU patient with urosepsis grows Extended-Spectrum Beta-Lactamase (ESBL)-producing Escherichia coli in blood cultures, sensitive to meropenem and amikacin, resistant to ceftriaxone and piperacillin-tazobactam in clinical trial outcomes (MERINO trial). Which definitive parenteral therapy provides superior 30-day survival?',
    o: [
      'IV meropenem 1 g every 8 hours',
      'IV piperacillin-tazobactam 4.5 g every 6 hours',
      'IV ceftriaxone 2 g once daily',
      'Oral cefuroxime 500 mg twice daily',
    ],
    a: 0,
    e: 'Carbapenems (meropenem or imipenem) remain the definitive drug of choice for invasive ESBL-producing Enterobacterales bacteremia; piperacillin-tazobactam demonstrated higher mortality in the MERINO trial.',
  },
  {
    d: 'infectious',
    q: 'A patient with multidrug-resistant pulmonary tuberculosis (MDR-TB) initiated on bedaquiline, pretomanid, linezolid, and moxifloxacin (BPaLM) undergoes baseline and monthly ECGs. Which serious additive cardiac hazard mandates serum potassium/magnesium correction and strict QTc monitoring (<500 ms)?',
    o: [
      'Synergistic QTc prolongation and Torsades de Pointes risk driven concurrently by bedaquiline and moxifloxacin (or clofazimine)',
      'PR shortening and Wolff-Parkinson-White syndrome from linezolid',
      'Complete sinus arrest caused directly by pretomanid',
      'Severe hyperkalemic sine-wave QRS widening from pyrazinamide',
    ],
    a: 0,
    e: 'Both bedaquiline and moxifloxacin (as well as clofazimine/delamanid) prolong ventricular repolarization (QTc); baseline and serial ECGs plus electrolyte normalization prevent fatal Torsades de Pointes.',
  },
  {
    d: 'infectious',
    q: 'Two weeks after full recovery from severe Plasmodium falciparum cerebral malaria treated with IV artesunate (baseline parasitemia 12%), a child returns pale with hemoglobin falling from 10.4 to 6.1 g/dL, elevated LDH, undetectable haptoglobin, and negative repeat malaria smear. What syndrome explains this presentation?',
    o: [
      'Post-artesunate delayed hemolysis (PADH) from splenic clearance of "pitted" previously infected erythrocytes 1–3 weeks post-treatment',
      'Acute artemisinin bone marrow aplasia requiring immediate filgrastim',
      'Recrudescent blackwater fever from quinine',
      'Dihydroartemisinin-induced immune thrombocytopenia alone',
    ],
    a: 0,
    e: 'PADH occurs 7–21 days after IV artesunate in hyperparasitemic patients as erythrocytes cleared of dead parasites by splenic pitting undergo premature lysis; manage supportively (transfusion if needed) and monitor weekly Hb for 4 weeks.',
  },
  {
    d: 'infectious',
    q: 'A patient living with advanced HIV (CD4 18 cells/mm³) completes 2 weeks of induction amphotericin B + flucytosine for cryptococcal meningitis and clears CSF cultures. If ART (TDF/3TC/DTG) is initiated on day 3 of antifungal therapy instead of deferring 4–6 weeks, what excess risk occurs?',
    o: [
      'Significantly higher mortality from devastating intracranial Cryptococcal Immune Reconstitution Inflammatory Syndrome (C-IRIS)',
      'Immediate development of dolutegravir resistance',
      'Acute fluconazole hepatic necrosis',
      'Spontaneous bacterial meningitis co-infection',
    ],
    a: 0,
    e: 'The COAT trial established that deferring ART initiation until 4–6 weeks after starting antifungal induction in cryptococcal meningitis significantly improves survival by reducing fatal CNS IRIS.',
  },
  {
    d: 'infectious',
    q: 'A hospitalized patient with cirrhosis and septic shock (unknown source, prior ESBL colonization) receives empirical IV meropenem 1 g q8h over 3-hour extended infusion rather than 30-minute bolus. What pharmacodynamic principle does extended beta-lactam infusion optimize?',
    o: [
      'Maximizing the fraction of the dosing interval during which free drug concentration remains above the pathogen MIC (%fT > MIC)',
      'Elevating Peak/MIC ratio for concentration-dependent intracellular penetration',
      'Eliminating renal tubular elimination of meropenem',
      'Converting meropenem into a prolonged post-antibiotic effect drug',
    ],
    a: 0,
    e: 'Beta-lactams exhibit time-dependent killing (%fT > MIC); prolonged 3–4 hour infusions sustain unbound concentrations above elevated MICs in critically ill septic patients with augmented clearance or resistant organisms.',
  },
  {
    d: 'infectious',
    q: 'A patient with severe systemic MRSA endocarditis has persistent bacteremia despite vancomycin troughs of 18 mg/L (vancomycin MIC 2 mg/L) and develops nephrotoxicity. When switching to high-dose IV daptomycin (8–10 mg/kg/day), which laboratory enzyme and concomitant medication class require weekly monitoring/temporary holding?',
    o: [
      'Monitor serum creatine kinase (CK) weekly and temporarily hold statins (HMG-CoA reductase inhibitors) to reduce additive skeletal myopathy/rhabdomyolysis risk',
      'Monitor serum amylase and hold proton pump inhibitors',
      'Check serum TSH weekly and stop metformin',
      'Check INR daily and stop aspirin',
    ],
    a: 0,
    e: 'High-dose daptomycin causes reversible skeletal muscle toxicity/rhabdomyolysis; monitor baseline/weekly CK (and muscle symptoms) and consider pausing statins during therapy.',
  },

  // Critical Cardiology, ACS & Vascular Emergencies (6)
  {
    d: 'cardio',
    q: 'A 61-year-old man presents with acute anterior ST-elevation myocardial infarction (STEMI) at a hospital without PCI capability (nearest cath lab >3 hours away) and receives IV tenecteplase fibrinolysis alongside aspirin + clopidogrel. Why is prasugrel (or ticagrelor loading) contraindicated concurrently at the time of fibrinolytic administration?',
    o: [
      'Potent P2Y12 inhibitors carry unacceptable intracranial and major hemorrhage risk when paired acutely with systemic fibrinolytics; clopidogrel is standard with thrombolysis',
      'Prasugrel chemically inactivates tenecteplase in plasma',
      'Ticagrelor causes immediate coronary stent thrombosis before PCI',
      'Fibrinolytics require warfarin loading rather than antiplatelets',
    ],
    a: 0,
    e: 'Patients undergoing fibrinolysis for STEMI receive aspirin plus clopidogrel (loading 300 mg if <=75 yrs; 75 mg if >75 yrs) + anticoagulation; prasugrel/ticagrelor lack safety data with acute thrombolytics due to ICH risk.',
  },
  {
    d: 'cardio',
    q: 'A 54-year-old man with chronic poorly controlled hypertension arrives with sudden tearing interscapular chest pain, asymmetric arm BPs (210/122 right, 165/98 left), and CT-confirmed acute Type A aortic dissection. What strict hemodynamic sequence governs initial IV antihypertensive therapy?',
    o: [
      'Administer an ultra-short-acting IV beta-blocker (esmolol or labetalol) FIRST to reduce HR <60 bpm and dP/dt shear stress before adding IV nicardipine or nitroprusside if SBP remains >100–120 mmHg',
      'Start IV hydralazine or sodium nitroprusside monotherapy immediately before checking heart rate',
      'Lower blood pressure gradually over 48 hours using oral amlodipine',
      'Administer IV alteplase immediately for presumed myocardial infarction',
    ],
    a: 0,
    e: 'In aortic dissection, giving a vasodilator first triggers reflex sympathetic tachycardia that increases aortic wall shear stress (dP/dt) and propagates dissection; beta-blockade must precede vasodilation.',
  },
  {
    d: 'cardio',
    q: 'Seven days after starting prophylactic subcutaneous unfractionated heparin post-hip arthroplasty, a patient’s platelet count drops from 240,000 to 82,000/mm³ (>50% drop) and a new popliteal DVT develops (4Ts score 7 — high probability of Heparin-Induced Thrombocytopenia, HIT). What is the immediate management?',
    o: [
      'Stop ALL heparin/LMWH products immediately (including line flushes) and initiate a non-heparin anticoagulant (e.g., IV argatroban, bivalirudin, or fondaparinux); avoid warfarin until platelets recover >=150,000/mm³',
      'Switch from unfractionated heparin to therapeutic enoxaparin immediately',
      'Transfuse 2 units of platelets and start high-dose warfarin monotherapy today',
      'Stop anticoagulation completely without replacement therapy',
    ],
    a: 0,
    e: 'HIT antibodies cross-react with LMWH and cause a highly prothrombotic state; halt all heparin, avoid premature warfarin (risks venous limb gangrene via Protein C depletion) and platelet transfusions, and bridge with a direct thrombin inhibitor or fondaparinux.',
  },
  {
    d: 'cardio',
    q: 'A 69-year-old man stabilized on amiodarone 200 mg daily for recurrent ventricular tachycardia develops progressive dry cough, exertional dyspnea, bilateral interstitial infiltrates on chest X-ray, and elevated TSH (18 mIU/L). Which multi-organ amiodarone toxicities must be recognized?',
    o: [
      'Amiodarone-induced pulmonary fibrosis/pneumonitis (most lethal complication requiring prompt discontinuation and systemic steroids) AND amiodarone-induced hypothyroidism',
      'Reversible beta-blocker asthma and transient iodine allergy only',
      'Pulmonary embolism caused by amiodarone-vitamin K activation',
      'Dilated cardiomyopathy from cardiac sodium channel blockade',
    ],
    a: 0,
    e: 'Amiodarone contains ~37% iodine by weight and has a 40–60 day half-life; pulmonary toxicity (interstitial pneumonitis/fibrosis) is potentially fatal and requires drug cessation, while thyroid, hepatic, corneal, and blue-gray skin effects require periodic monitoring.',
  },
  {
    d: 'cardio',
    q: 'An 80-year-old woman presents with bidirectional ventricular tachycardia, serum K⁺ 6.3 mmol/L, and serum digoxin 4.8 ng/mL after accidentally doubling her digoxin tablets while dehydrated. Which intervention is definitive AND why should hyperkalemia NOT be treated with IV calcium if digoxin toxicity is suspected?',
    o: [
      'Administer digoxin immune Fab fragments promptly; avoid IV calcium due to historic concern of myocardial calcium overload ("stone heart") potentiating digoxin-induced arrhythmias',
      'Give immediate IV calcium chloride 2 g followed by oral cholestyramine alone',
      'Perform urgent hemodialysis because digoxin has a tiny Vd (<5 L)',
      'Administer IV verapamil to slow ventricular rate',
    ],
    a: 0,
    e: 'Digoxin immune Fab is lifesaving in life-threatening digoxin toxicity/hyperkalemia >5.0–5.5 mmol/L (dialysis is ineffective due to huge tissue Vd ~7 L/kg), and insulin/dextrose treats K⁺ while avoiding calcium.',
  },
  {
    d: 'cardio',
    q: 'A patient with acute decompensated HFrEF (cold and wet: BP 84/56 mmHg, lactate 4.1 mmol/L, pulmonary edema) has been on chronic carvedilol 25 mg BID and now needs inotropic support. Why might dobutamine prove partially blunted compared with milrinone?',
    o: [
      'Dobutamine relies on beta-1 adrenergic receptor stimulation blocked by chronic carvedilol, whereas milrinone inhibits PDE-3 intracellularly downstream of beta-receptors (raising cAMP independently)',
      'Dobutamine strictly causes severe peripheral vasoconstriction at low doses',
      'Carvedilol accelerates hepatic clearance of dobutamine by 10-fold',
      'Milrinone works exclusively by activating vascular alpha-1 receptors',
    ],
    a: 0,
    e: 'Milrinone (a phosphodiesterase-3 inhibitor) elevates myocardial cAMP and lowers pulmonary/systemic vascular resistance independently of beta-receptors, remaining effective in beta-blocked cardiogenic shock (watch for hypotension/renally cleared dose adjustment).',
  },

  // Endocrine & Obstetric Emergencies (5)
  {
    d: 'endocrine',
    q: 'A 34-year-old woman with untreated Graves disease develops thyroid storm (temp 40.5°C, HR 162 bpm, delirium, acute heart failure) after emergency appendectomy. When ordering propylthiouracil (PTU), Lugol iodine solution, propranolol, and IV hydrocortisone, why MUST Lugol iodine be delayed at least 1 hour AFTER the loading dose of PTU?',
    o: [
      'Giving iodine before blocking thyroid peroxidase with PTU fuels new thyroid hormone synthesis (Jod-Basedow effect), transiently worsening thyrotoxicosis',
      'Lugol iodine chemically precipitates PTU in the stomach',
      'PTU requires 1 hour to convert iodide into free iodine in plasma',
      'Iodine blocks beta-blocker absorption if given first',
    ],
    a: 0,
    e: 'Thionamide (PTU, which also blocks peripheral T4-to-T3 conversion) must inhibit organification first; 1 hour later, potassium iodide/Lugol solution blocks preformed thyroid hormone release (Wolff-Chaikoff effect).',
  },
  {
    d: 'endocrine',
    q: 'A 72-year-old man with type 2 diabetes presents obtunded with blood glucose 54 mmol/L (972 mg/dL), serum Na⁺ 132 mmol/L, effective serum osmolality 358 mOsm/kg, arterial pH 7.36, and trace urine ketones (Hyperosmolar Hyperglycemic State, HHS). What corrected serum sodium reflects his true hypernatremic dehydration (using Katz 1.6 mEq/L per 100 mg/dL glucose above 100)?',
    o: [
      '~146 mEq/L (confirming profound hypertonic free-water deficit requiring aggressive isotonic saline before low-dose insulin and hypotonic shift)',
      '118 mEq/L (severe dilutional hyponatremia requiring hypertonic 3% saline)',
      '132 mEq/L (normal hydration status)',
      '175 mEq/L',
    ],
    a: 0,
    e: 'Hyperglycemia shifts water osmotically out of cells, diluting measured Na⁺ by ~1.6 mEq/L (up to 2.4 at >400 mg/dL) per 100 mg/dL glucose excess: 132 + 1.6 × 8.72 ≈ 146 mEq/L, masking severe hyperosmolar water loss.',
  },
  {
    d: 'endocrine',
    q: 'A 40-year-old patient with a newly discovered adrenal pheochromocytoma is scheduled for laparoscopic adrenalectomy. Which preoperative medication sequence is MANDATORY over 10–14 days prior to surgery to prevent lethal intraoperative hypertensive crisis?',
    o: [
      'Initiate alpha-adrenergic blockade (phenoxybenzamine or doxazosin) PLUS volume/salt expansion FIRST, and add a beta-blocker (e.g., propranolol) ONLY AFTER adequate alpha-blockade is established',
      'Start propranolol 40 mg TID alone for 2 weeks before adding an alpha-blocker',
      'Administer IV atropine on the morning of surgery without antihypertensives',
      'Treat exclusively with IV hydralazine monotherapy',
    ],
    a: 0,
    e: 'Unopposed beta-blockade in pheochromocytoma blocks beta-2-mediated skeletal muscle vasodilation while leaving alpha-1 vasoconstriction intact, precipitating catastrophic hypertensive crisis and pulmonary edema.',
  },
  {
    d: 'endocrine',
    q: 'A pregnant woman at 30 weeks gestation presents in preterm labor (cervical dilation 3 cm, intact membranes) and receives IM betamethasone (for fetal lung maturity) alongside short-term nifedipine tocolysis. Why must combining nifedipine with IV magnesium sulfate (if later indicated for neuroprotection) be monitored extremely cautiously?',
    o: [
      'Concurrent calcium channel blockade and magnesium sulfate can cause synergistic severe maternal hypotension and potentiate neuromuscular blockade',
      'Nifedipine permanently blocks fetal surfactant production by betamethasone',
      'Magnesium sulfate converts nifedipine into an oxytocic uterine stimulant',
      'The combination precipitates fatal maternal hypercalcemia',
    ],
    a: 0,
    e: 'Both magnesium sulfate and dihydropyridine CCBs impair smooth-muscle calcium entry; co-administration increases risk of profound hypotension and neuromuscular weakness requiring close BP and reflex checks.',
  },
  {
    d: 'endocrine',
    q: 'A patient with primary adrenal insufficiency (Addison disease) on hydrocortisone 20 mg/day + fludrocortisone 0.1 mg/day presents to emergency triage with gastroenteritis, vomiting, BP 74/46 mmHg, Na⁺ 124 mmol/L, K⁺ 6.1 mmol/L, and glucose 2.5 mmol/L. Beyond 0.9% saline + dextrose resuscitation, what immediate corticosteroid intervention is lifesaving?',
    o: [
      'Immediate IV hydrocortisone 100 mg bolus followed by 200 mg/24 hours (continuous infusion or 50 mg IV every 6 hours) without waiting for ACTH stimulation results',
      'Double oral fludrocortisone 0.2 mg without parenteral steroids',
      'Give oral dexamethasone 0.5 mg once daily only after stool cultures return',
      'Administer IV furosemide 80 mg to lower potassium before fluids',
    ],
    a: 0,
    e: 'Acute adrenal crisis requires immediate empirical high-dose IV hydrocortisone (which supplies both glucocorticoid and mineralocorticoid activity at stress doses) alongside rapid 0.9% NaCl and dextrose repletion.',
  },

  // Severe Respiratory, GI & Hepatic Failure (5)
  {
    d: 'resp_gi',
    q: 'A 19-year-old asthmatic in status asthmaticus deteriorates despite continuous nebulized salbutamol/ipratropium and IV hydrocortisone 200 mg, developing a "silent chest" and rising PaCO2. Which single intravenous adjunct provides smooth-muscle bronchodilation in life-threatening refractory acute asthma?',
    o: [
      'IV magnesium sulfate 2 g infused over 20 minutes',
      'IV propranolol 5 mg push',
      'Oral montelukast 10 mg',
      'IV morphine 10 mg bolus',
    ],
    a: 0,
    e: 'Single-dose IV magnesium sulfate (1.2–2 g over 20 min) inhibits calcium-mediated bronchial smooth-muscle contraction and reduces hospital intubation/admission in severe refractory asthma; sedatives/opioids/beta-blockers are fatal.',
  },
  {
    d: 'resp_gi',
    q: 'Before initiating anti-TNF-alpha biologic therapy (infliximab or adalimumab) for steroid-refractory Crohn disease in a Ghana tertiary clinic, which infectious screenings are mandatory to prevent disseminated reactivation?',
    o: [
      'Screen for BOTH latent/active Tuberculosis (history, chest radiograph, IGRA/TST) AND Hepatitis B (HBsAg, anti-HBc, anti-HBs)',
      'Check anti-HAV IgG and stool ova/cysts alone',
      'Screen solely for Helicobacter pylori urea breath test',
      'No screening is necessary if baseline CBC is normal',
    ],
    a: 0,
    e: 'TNF-alpha maintains granuloma integrity and viral containment; anti-TNF biologics carry black-box risks of miliary TB reactivation and fulminant hepatitis B flare unless screened and treated/prophylaxed beforehand.',
  },
  {
    d: 'resp_gi',
    q: 'A cirrhotic patient presents with massive hematemesis from ruptured esophageal varices. Alongside urgent resuscitation, endoscopic band ligation, and IV octreotide infusion (to lower splanchnic portal pressure), why is short-course IV ceftriaxone 1 g/day started concurrently even without fever?',
    o: [
      'Prophylactic antibiotics in acute cirrhotic variceal bleeding significantly lower bacterial infections (spontaneous bacterial peritonitis), rebleeding, and short-term mortality',
      'Ceftriaxone directly vasoconstricts esophageal varices',
      'Ceftriaxone reverses warfarin anticoagulation within 10 minutes',
      'Octreotide causes acute Gram-negative bacteremia in all patients',
    ],
    a: 0,
    e: 'Prophylactic IV ceftriaxone (typically 5–7 days) during acute GI variceal hemorrhage reduces gut-translocated sepsis, SBP, early rebleeding, and mortality in cirrhosis.',
  },
  {
    d: 'resp_gi',
    q: 'A patient with COPD (FEV1 42% predicted, mMRC dyspnea 3, 2 moderate exacerbations in the past year) remains breathless on tiotropium + olodaterol (LAMA/LABA). Under current GOLD guidelines, which blood biomarker best predicts meaningful exacerbation reduction from stepping up to triple therapy (ICS/LAMA/LABA)?',
    o: [
      'Blood eosinophil count >=300 cells/µL (or >=100 cells/µL with >=2 moderate/1 severe exacerbation)',
      'Serum C-reactive protein <1 mg/L',
      'Blood neutrophil count >12,000/mm³',
      'Serum IgG4 deficiency',
    ],
    a: 0,
    e: 'Elevated peripheral blood eosinophils (>=300 cells/µL, or >=100 with recurrent exacerbations) strongly correlate with steroid-responsive airway inflammation in COPD, balancing pneumonia risk from inhaled steroids.',
  },
  {
    d: 'resp_gi',
    q: 'A patient with acute severe ulcerative colitis (10 bloody stools/day, fever, CRP 95 mg/L) fails to respond after 3 days of IV hydrocortisone and undergoes rescue therapy with cyclosporine or infliximab. Which routine inpatient VTE prophylaxis is strictly required during severe IBD flares despite rectal bleeding?',
    o: [
      'Pharmacologic VTE prophylaxis (e.g., prophylactic LMWH/enoxaparin or UFH) unless life-threatening hemodynamic hemorrhage is active, because active IBD carries a 2–3-fold thromboembolism risk',
      'Strict avoidance of all heparin forever and routine high-dose tranexamic acid',
      'Daily oral aspirin 300 mg instead of LMWH',
      'Empirical IV vitamin K 10 mg daily',
    ],
    a: 0,
    e: 'Acute hospitalized IBD flares markedly increase deep vein thrombosis and pulmonary embolism risk; guideline consensus mandates prophylactic LMWH unless active massive hemorrhage contraindicates it.',
  },

  // Renal, Hepatic Clearance & Pediatrics/Neonatology (5)
  {
    d: 'renal',
    q: 'An ICU patient receiving empirical IV vancomycin plus piperacillin-tazobactam for hospital-acquired pneumonia shows rising serum creatinine over 72 hours. If Pseudomonas coverage remains necessary alongside MRSA therapy, which beta-lactam switch eliminates the well-documented synergistic nephrotoxicity associated with vancomycin + piperacillin-tazobactam?',
    o: [
      'Switch piperacillin-tazobactam to cefepime (or meropenem) while maintaining vancomycin AUC monitoring',
      'Add IV gentamicin 5 mg/kg daily to piperacillin-tazobactam',
      'Double the vancomycin dose and shorten interval to q6h',
      'Replace vancomycin with polymyxin B',
    ],
    a: 0,
    e: 'Observational and RCT evidence links vancomycin + piperacillin-tazobactam with markedly higher acute kidney injury incidence compared with vancomycin + cefepime or meropenem.',
  },
  {
    d: 'renal',
    q: 'A patient with end-stage renal disease receiving intermittent hemodialysis every Monday/Wednesday/Friday at 08:00 AM is prescribed IV cefazolin 2 g for MSSA bacteremia. Why is post-dialysis dosing (administered right after each dialysis session finishes) strategically used for highly dialyzable hydrophilic antibiotics?',
    o: [
      'Low molecular weight, small Vd, and low protein binding cause hemodialysis to clear the drug rapidly, so pre-dialysis doses would leave subtherapeutic levels until the next schedule',
      'Hemodialysis membranes concentrate cefazolin inside the vascular compartment',
      'Pre-dialysis cefazolin clogs dialyzer hollow fibers',
      'Post-dialysis administration converts cefazolin into hepatic elimination',
    ],
    a: 0,
    e: 'Dialyzable drugs (aminoglycosides, beta-lactams like cefazolin/ampicillin, levetiracetam, gabapentin) are removed during dialysis sessions and should be scheduled immediately AFTER dialysis on dialysis days.',
  },
  {
    d: 'renal',
    q: 'A 7-day-old jaundiced neonate (total bilirubin 210 µmol/L) with suspected late-onset neonatal sepsis needs broad-spectrum coverage including Listeria monocytogenes and Gram-negative bacilli. Why is ampicillin + gentamicin (or ampicillin + cefotaxime) chosen instead of ampicillin + ceftriaxone?',
    o: [
      'Ceftriaxone has high albumin binding that displaces unconjugated bilirubin (risking bilirubin encephalopathy / kernicterus) and forms fatal insoluble calcium-ceftriaxone precipitates in neonatal lungs/kidneys',
      'Ceftriaxone fails to cover E. coli in neonates',
      'Cefotaxime has a 72-hour half-life permitting weekly dosing',
      'Ampicillin + ceftriaxone antagonizes cell-wall PBP binding',
    ],
    a: 0,
    e: 'Ceftriaxone is contraindicated in hyperbilirubinemic neonates and in neonates <=28 days requiring (or expected to require) calcium-containing IV infusions; cefotaxime or gentamicin avoids these lethal complications.',
  },
  {
    d: 'renal',
    q: 'A 3-year-old boy (15 kg) arrives convulsing for 7 minutes in status epilepticus without IV access yet. What first-line emergency benzodiazepine route/dose and subsequent second-line antiepileptic loading agent apply if seizures persist after two benzodiazepine doses?',
    o: [
      'Buccal/intranasal midazolam (0.2–0.5 mg/kg) or rectal diazepam (0.5 mg/kg) / IM midazolam immediately, escalating to IV levetiracetam (40–60 mg/kg) or phenobarbital/fosphenytoin once access is secured',
      'Oral carbamazepine crushed via NG tube as sole rescue',
      'Wait 30 minutes before giving any benzodiazepine',
      'IV haloperidol 5 mg slow push',
    ],
    a: 0,
    e: 'When IV access is absent in pediatric status epilepticus, non-IV benzodiazepines (IM/buccal/intranasal midazolam or rectal diazepam) terminate early seizures rapidly, followed by IV levetiracetam, fosphenytoin, or phenobarbital.',
  },
  {
    d: 'renal',
    q: 'A patient with decompensated cirrhosis develops Type 1 Hepatorenal Syndrome (HRS-AKI: doubling SCr >2.5 mg/dL despite diuretic cessation and albumin volume challenge). Which vasoactive combination reverses splanchnic vasodilation to restore renal perfusion?',
    o: [
      'IV terlipressin (or norepinephrine in ICU) PLUS IV human albumin',
      'High-dose IV furosemide + mannitol',
      'Oral ibuprofen + spironolactone',
      'IV dopamine 2 mcg/kg/min monotherapy',
    ],
    a: 0,
    e: 'Terlipressin (splanchnic vasoconstrictor) combined with IV albumin restores effective arterial blood volume and renal perfusion in HRS-AKI; monitor closely for ischemic and respiratory overload adverse effects.',
  },

  // Oncology, Immunology & Complex Neurology (5)
  {
    d: 'cns_msk',
    q: 'A 48-year-old woman receiving R-CHOP chemotherapy for diffuse large B-cell lymphoma presents 9 days post-cycle with temp 38.6°C, BP 102/64 mmHg, and absolute neutrophil count (ANC) 180 cells/mm³ (febrile neutropenia). What empirical antimicrobial action is required within 1 hour of presentation?',
    o: [
      'Immediate IV antipseudomonal beta-lactam monotherapy (cefepime, piperacillin-tazobactam, or meropenem) after blood cultures, adding vancomycin only for specific indications (catheter infection, MRSA, hemodynamic instability)',
      'Wait 48 hours for blood culture results before starting oral amoxicillin',
      'Start oral ciprofloxacin + fluconazole and send the patient home without clinical risk scoring',
      'Administer filgrastim alone without antibiotics',
    ],
    a: 0,
    e: 'High-risk febrile neutropenia is a medical emergency requiring immediate empirical IV antipseudomonal beta-lactam therapy within 60 minutes; vancomycin is reserved for targeted indications rather than routine addition.',
  },
  {
    d: 'cns_msk',
    q: 'A patient with osteosarcoma receives high-dose IV methotrexate (12 g/m²) over 4 hours. Beyond aggressive pre/post IV hydration and urine alkalinization (target urine pH >=7.0 with sodium bicarbonate), what essential rescue agent must begin 24 hours post-infusion until methotrexate levels fall <0.05–0.1 µmol/L?',
    o: [
      'Leucovorin (folinic acid) rescue—AND strictly avoid co-administering PPIs, NSAIDs, or sulfamethoxazole/trimethoprim that delay methotrexate renal clearance',
      'High-dose oral folic acid 1 mg daily alone',
      'IV sodium thiosulfate',
      'Prophylactic oral allopurinol',
    ],
    a: 0,
    e: 'Urine alkalinization prevents intratubular methotrexate precipitation, leucovorin bypasses DHFR blockade selectively in normal cells, and avoiding PPIs/NSAIDs/co-trimoxazole prevents fatal delayed elimination.',
  },
  {
    d: 'cns_msk',
    q: 'A patient receiving high-emetogenic cisplatin chemotherapy (75 mg/m²) develops acute and delayed chemotherapy-induced nausea and vomiting (CINV). Which standard four-drug prophylactic regimen covers all three major emetic pathways (NK1, 5-HT3, and dopamine/glucocorticoid)?',
    o: [
      'An NK1 receptor antagonist (aprepitant/fosaprepitant) + 5-HT3 antagonist (ondansetron/palonosetron) + dexamethasone + olanzapine',
      'Metoclopramide 10 mg orally PRN alone',
      'Oral dimenhydrinate + ranitidine',
      'Naloxone + loperamide',
    ],
    a: 0,
    e: 'Modern oncology guidelines recommend quadruple antiemetic prophylaxis (NK1 antagonist + 5-HT3 antagonist + dexamethasone + olanzapine) before cisplatin/AC regimens to prevent both acute (0–24 h) and delayed (24–120 h) CINV.',
  },
  {
    d: 'cns_msk',
    q: 'A 35-year-old woman with ocular-generalized myasthenia gravis (on pyridostigmine + prednisolone) develops community-acquired pneumonia. Which commonly prescribed antibiotics must be AVOIDED because they impair neuromuscular junction acetylcholine transmission and can precipitate myasthenic respiratory crisis?',
    o: [
      'Aminoglycosides (gentamicin/amikacin), fluoroquinolones (ciprofloxacin/levofloxacin), macrolides (telithromycin/azithromycin caution), and polymyxins',
      'Amoxicillin and cephalexin',
      'Cefuroxime and ceftriaxone',
      'Oral metronidazole monotherapy',
    ],
    a: 0,
    e: 'Aminoglycosides, fluoroquinolones, and magnesium sulfate block presynaptic Ca²⁺ entry or postsynaptic nAChR sensitivity, risking acute diaphragmatic paralysis in myasthenia gravis; beta-lactams like ceftriaxone/amoxicillin are generally safer.',
  },
  {
    d: 'cns_msk',
    q: 'A patient with myasthenia gravis presents with worsening bulbar weakness, diplopia, and respiratory distress after increasing pyridostigmine. How can an acute edrophonium or clinical differentiation distinguish a myasthenic crisis (under-treated disease) from a cholinergic crisis (excess pyridostigmine)?',
    o: [
      'Cholinergic crisis shows prominent SLUDGE muscarinic toxicity (salivation, lacrimation, diarrhea, miosis, fasciculations, bradycardia) and worsens with cholinesterase inhibitor, requiring atropine and temporary pyridostigmine hold',
      'Cholinergic crisis causes severe dry mouth, mydriasis, and constipation exclusively',
      'Both crises are treated by tripling IV neostigmine immediately',
      'Myasthenic crisis never causes respiratory failure',
    ],
    a: 0,
    e: 'First secure airway/ventilation; marked muscarinic excess (miosis, bronchorrhea, sweating, bradycardia) points to cholinergic excess from over-medication rather than under-treated myasthenic crisis.',
  },

  // OTC Red-Flag Triage & Complex Differential Diagnosis (4)
  {
    d: 'otc_derm',
    q: 'Eighteen days after starting carbamazepine, a patient walks into a community pharmacy asking for an OTC antihistamine for a painful, dusky erythematous rash accompanied by fever (38.9°C), sore burning eyes, and painful blistering mouth ulcers. What emergency triage action is critical?',
    o: [
      'Suspect early Stevens-Johnson syndrome / Toxic Epidermal Necrolysis (SJS/TEN): advise immediate emergency hospital referral and urgent physician review to stop carbamazepine—never reassure with OTC antihistamines',
      'Reassure the patient it is mild measles and dispense cetirizine + ibuprofen',
      'Apply topical betamethasone cream to the oral blisters',
      'Switch carbamazepine to lamotrigine 100 mg immediately without medical evaluation',
    ],
    a: 0,
    e: 'Fever, mucosal erosions (oral, ocular, genital), skin tenderness, and Nikolsky-positive dusky lesions within 1–8 weeks of high-risk drugs (carbamazepine, phenytoin, lamotrigine, allopurinol, sulfa) signal life-threatening SJS/TEN requiring immediate emergency admission.',
  },
  {
    d: 'otc_derm',
    q: 'A 66-year-old hyperopic woman asks for OTC painkillers after developing severe sudden unilateral right eye pain, headache, nausea/vomiting, colored halos around streetlamps, and a mid-dilated fixed pupil with cloudy cornea after taking an OTC cold remedy containing chlorpheniramine + phenylephrine. What emergency diagnosis fits?',
    o: [
      'Acute angle-closure glaucoma precipitated by mydriatic sympathomimetic/anticholinergic cold medicines—refer to emergency ophthalmology immediately to save vision',
      'Routine seasonal allergic conjunctivitis—dispense sodium cromoglycate drops',
      'Tension headache—advise doubling the decongestant dose',
      'Dry eye syndrome—recommend artificial tears and bedtime sleeping mask',
    ],
    a: 0,
    e: 'Anticholinergics (first-gen antihistamines) and alpha-agonists (phenylephrine/pseudoephedrine) dilate the pupil and trigger iris-trabecular blockade in narrow angles; urgent IOP lowering prevents permanent optic nerve blindness.',
  },
  {
    d: 'otc_derm',
    q: 'A 50-year-old man asks for strong ibuprofen for low back pain that began after lifting boxes yesterday, and casually mentions new bilateral sciatica, numbness in his groin/perineum ("saddle anesthesia"), and difficulty urinating since this morning. Which differential red flag mandates emergency surgical referral?',
    o: [
      'Cauda equina syndrome—refer immediately to an emergency department/neurosurgery for urgent MRI and decompression within hours',
      'Benign lumbar muscle sprain—dispense diclofenac 75 mg BID + methocarbamol',
      'Early gout of the lumbar spine—start allopurinol 100 mg',
      'Mechanical facet arthropathy—advise bed rest for 7 days',
    ],
    a: 0,
    e: 'Saddle anesthesia, urinary retention or overflow incontinence, bowel dysfunction, and progressive bilateral leg weakness are classic cauda equina red flags requiring emergent decompression.',
  },
  {
    d: 'otc_derm',
    q: 'A patient with poorly controlled diabetes presents to a pharmacy with a small red area on the calf following a minor scratch 12 hours ago, now exhibiting excruciating pain far out of proportion to skin appearance, tense woody swelling, fever, and rapid progression. What must the pharmacist recognize?',
    o: [
      'Suspected necrotizing fasciitis—refer immediately to emergency surgical care for urgent debridement and broad-spectrum IV antibiotics (plus clindamycin antitoxin coverage)',
      'Uncomplicated mild insect bite—dispense hydrocortisone 1% + calamine lotion',
      'Superficial tinea corporis—dispense terbinafine cream',
      'Benign varicose vein—recommend compression stockings only',
    ],
    a: 0,
    e: 'Severe pain disproportionate to superficial skin findings, systemic toxicity, bullae, or crepitus indicate necrotizing soft-tissue infection; immediate emergency surgical referral is lifesaving.',
  },

  // Multi-Step Pharmaceutical & Compounding Calculations (8)
  {
    d: 'calc',
    q: 'A hospital pharmacist must prepare 600 mL of 12% w/v dextrose solution by mixing 50% w/v dextrose stock injection with 5% w/v dextrose infusion fluid. How many milliliters of 50% dextrose are required?',
    o: [
      '84.4 mL',
      '93.3 mL',
      '120.0 mL',
      '150.0 mL',
    ],
    a: 1,
    e: 'By alligation alternate: parts of 50% = |12 − 5| = 7; parts of 5% = |50 − 12| = 38. Total parts = 45. Volume of 50% dextrose = (7 / 45) × 600 mL = 93.33 mL (and 506.67 mL of 5% dextrose).',
  },
  {
    d: 'calc',
    q: 'What weight of sodium chloride is needed to render 100 mL of a 1.5% w/v pilocarpine hydrochloride ophthalmic solution isotonic, given that pilocarpine HCl has a sodium chloride equivalent (E-value) of 0.24?',
    o: [
      '0.36 g',
      '0.54 g',
      '0.72 g',
      '0.90 g',
    ],
    a: 1,
    e: 'Isotonic NaCl equivalent for 100 mL = 0.90 g. Pilocarpine amount = 1.5 g, contributing 1.5 × 0.24 = 0.36 g NaCl equivalent. Remaining NaCl required = 0.90 − 0.36 = 0.54 g.',
  },
  {
    d: 'calc',
    q: 'How many milliequivalents (mEq) of potassium are delivered by adding 15 mL of a 15% w/v potassium chloride (KCl, MW = 74.5 g/mol, valence = 1) ampoule to an IV bag?',
    o: [
      '15.1 mEq',
      '20.1 mEq',
      '30.2 mEq',
      '40.2 mEq',
    ],
    a: 2,
    e: 'Mass of KCl = 15 mL × (15 g / 100 mL) = 2.25 g = 2,250 mg. mEq = (2,250 mg × 1) / 74.5 = 30.20 mEq (approx. 2 mEq/mL for 15% KCl).',
  },
  {
    d: 'calc',
    q: 'A pediatrician orders IV amikacin 15 mg/kg/day divided every 12 hours for a child weighing 24 kg. The pharmacy supplies amikacin 250 mg/mL vials. What volume should be drawn up for each 12-hourly dose?',
    o: [
      '0.36 mL',
      '0.72 mL',
      '1.44 mL',
      '1.80 mL',
    ],
    a: 1,
    e: 'Total daily dose = 15 mg/kg × 24 kg = 360 mg/day. Each 12-hourly dose = 360 / 2 = 180 mg. Volume = 180 mg ÷ 250 mg/mL = 0.72 mL.',
  },
  {
    d: 'calc',
    q: 'An adult (height 180 cm, weight 80 kg) is prescribed a chemotherapeutic drug dosed at 75 mg/m² IV. Using the Mosteller BSA formula √[(height cm × weight kg) / 3600], calculate the required dose.',
    o: [
      '125 mg',
      '150 mg',
      '180 mg',
      '225 mg',
    ],
    a: 1,
    e: 'BSA = √[(180 × 80) / 3600] = √[14400 / 3600] = √4 = 2.00 m². Required dose = 75 mg/m² × 2.00 m² = 150 mg.',
  },
  {
    d: 'calc',
    q: 'A prescriber orders dopamine IV infusion at 6 mcg/kg/min for a 70 kg patient with septic shock. The standard ICU bag contains 400 mg dopamine in 250 mL of 5% dextrose. What infusion pump rate (mL/h) delivers this dose?',
    o: [
      '10.5 mL/h',
      '15.8 mL/h',
      '21.0 mL/h',
      '31.5 mL/h',
    ],
    a: 1,
    e: 'Dose/min = 6 × 70 = 420 mcg/min = 25,200 mcg/h = 25.2 mg/h. Bag concentration = 400 mg / 250 mL = 1.6 mg/mL. Pump rate = 25.2 / 1.6 = 15.75 ≈ 15.8 mL/h.',
  },
  {
    d: 'calc',
    q: 'A weak acidic drug with pKa = 4.5 is present in gastric fluid buffered to pH 2.5. Using the Henderson-Hasselbalch relationship [pH − pKa = log([A⁻]/[HA])], approximately what percentage of drug exists in the unionized (membrane-permeable) [HA] form?',
    o: [
      '1%',
      '50%',
      '91%',
      '99%',
    ],
    a: 3,
    e: 'pH − pKa = 2.5 − 4.5 = −2.0, so [A⁻]/[HA] = 10⁻² = 0.01 (1 part ionized to 100 parts unionized). Fraction unionized = 100 / 101 ≈ 99%.',
  },
  {
    d: 'calc',
    q: 'A lyophilized vial containing 1 g of ceftazidime powder has a powder displacement volume of 0.6 mL. If a pharmacist adds 9.4 mL of sterile water for injection, what is the resulting drug concentration?',
    o: [
      '94 mg/mL',
      '100 mg/mL',
      '106.4 mg/mL',
      '125 mg/mL',
    ],
    a: 1,
    e: 'Final solution volume = diluent added (9.4 mL) + powder displacement (0.6 mL) = 10.0 mL. Concentration = 1,000 mg / 10.0 mL = 100 mg/mL.',
  },

  // Advanced Clinical Pharmacokinetics & TDM (7)
  {
    d: 'pk_tdm',
    q: 'A 72-year-old female inpatient (height 158 cm, actual weight 84 kg, serum creatinine 1.9 mg/dL) requires IV gentamicin. Using Devine ideal body weight (IBW) and adjusted body weight (ABW = IBW + 0.4 × [W_actual − IBW]), what dosing weight should be entered into the Cockcroft-Gault equation for aminoglycoside clearance?',
    o: [
      '50.5 kg (IBW)',
      '63.9 kg (adjusted body weight)',
      '84.0 kg (actual body weight)',
      '71.2 kg (lean body mass)',
    ],
    a: 1,
    e: 'Devine IBW for a 158 cm (62.2 in) female is 45.5 + 2.3 × (2.2) = 50.56 kg. Because actual weight (84 kg) exceeds 125–130% of IBW, ABW = 50.56 + 0.4 × (84 − 50.56) ≈ 63.9 kg is used.',
  },
  {
    d: 'pk_tdm',
    q: 'A patient with MRSA bacteremia (height 175 cm, weight 75 kg) has a vancomycin volume of distribution (Vd) of 0.7 L/kg and elimination rate constant k = 0.085 h⁻¹. What loading dose achieves an approximate initial plasma concentration of 25 mg/L?',
    o: [
      '750 mg IV',
      '1,000 mg IV',
      '1,312.5 mg (rounded to 1,250–1,500 mg IV)',
      '2,250 mg IV',
    ],
    a: 2,
    e: 'Vd = 0.7 L/kg × 75 kg = 52.5 L. Loading Dose = Target C × Vd = 25 mg/L × 52.5 L = 1,312.5 mg (practically rounded to 1,250 mg or 1,500 mg IV).',
  },
  {
    d: 'pk_tdm',
    q: 'An epileptic patient with hypoalbuminemia (serum albumin 2.2 g/dL) and normal renal function (CrCl 90 mL/min) has a measured total serum phenytoin level of 9.5 mg/L while experiencing nystagmus and ataxia. Using the Winter-Tozer equation [C_corr = C_measured / (0.2 × Albumin + 0.1)], what is the corrected total phenytoin equivalent?',
    o: [
      '10.8 mg/L (subtherapeutic)',
      '17.6 mg/L (upper therapeutic / borderline toxic)',
      '25.4 mg/L (markedly toxic)',
      '6.3 mg/L (subtherapeutic)',
    ],
    a: 1,
    e: 'Winter-Tozer denominator = (0.2 × 2.2) + 0.1 = 0.54. Corrected total phenytoin = 9.5 / 0.54 ≈ 17.6 mg/L, explaining why free phenytoin is elevated despite a deceptively "low-normal" total concentration.',
  },
  {
    d: 'pk_tdm',
    q: 'Why does a modest daily dose increase of oral phenytoin from 300 mg to 400 mg frequently double steady-state plasma levels and precipitate cerebellar toxicity?',
    o: [
      'Phenytoin exhibits saturable Michaelis-Menten (zero-order) hepatic metabolism near therapeutic concentrations',
      'Phenytoin induces its own renal tubular reabsorption at doses above 300 mg',
      'Oral bioavailability jumps from 40% to 98% at 400 mg',
      'Phenytoin irreversibly inhibits CYP2C9 when plasma levels exceed 10 mg/L',
    ],
    a: 0,
    e: 'At typical therapeutic plasma levels, CYP2C9/2C19 enzymes mediating phenytoin hydroxylation approach saturation (Km ≈ 4–6 mg/L), shifting kinetics toward capacity-limited zero-order elimination.',
  },
  {
    d: 'pk_tdm',
    q: 'Three weeks after initiating carbamazepine 200 mg twice daily for trigeminal neuralgia, a patient experiences breakthrough lancinating pain despite strict adherence and unchanged comedications. What pharmacokinetic mechanism explains this decline in plasma concentration?',
    o: [
      'CYP3A4 autoinduction accelerating carbamazepine own hepatic clearance over 2–4 weeks',
      'Progressive saturation of P-glycoprotein intestinal absorption',
      'Upregulation of renal glomerular filtration by carbamazepine epoxide',
      'Reversible binding to dietary calcium in the duodenum',
    ],
    a: 0,
    e: 'Carbamazepine potently induces CYP3A4 and epoxide hydrolase, increasing its own intrinsic clearance (half-life shortens from ~35 hours initially to ~12–17 hours over 3–4 weeks).',
  },
  {
    d: 'pk_tdm',
    q: 'A 59-year-old man with atrial fibrillation on apixaban 5 mg twice daily develops severe sepsis and acute kidney injury (weight 56 kg, age 81 years, serum creatinine rises to 2.1 mg/dL). Under apixaban ABC dosing criteria (age >=80, weight <=60 kg, SCr >=1.5 mg/dL), what maintenance regimen applies once stabilized?',
    o: [
      'Continue 5 mg twice daily since only one criterion is met',
      'Reduce to 2.5 mg twice daily because at least 2 of the 3 dose-reduction criteria are met',
      'Switch to 10 mg once daily',
      'Give 2.5 mg every 48 hours',
    ],
    a: 1,
    e: 'All 3 apixaban reduction criteria are met here (Age 81 >= 80, Weight 56 <= 60 kg, SCr 2.1 >= 1.5 mg/dL), and meeting >=2 criteria mandates reducing apixaban from 5 mg BID to 2.5 mg BID.',
  },
  {
    d: 'pk_tdm',
    q: 'Why does extended-interval (once-daily, high-dose 5–7 mg/kg) IV gentamicin reduce nephrotoxicity compared with divided 8-hour dosing while preserving Gram-negative bactericidal killing?',
    o: [
      'Aminoglycosides show concentration-dependent killing (high Peak/MIC) plus a prolonged post-antibiotic effect, and once-daily troughs allow saturable renal cortical tubular uptake to recover',
      'High single doses bypass glomerular filtration entirely and exit via bile',
      'Once-daily dosing eliminates ototoxicity completely',
      'Gentamicin converts from bacteriostatic to bactericidal only at trough >4 mg/L',
    ],
    a: 0,
    e: 'High peak/MIC optimizes concentration-dependent killing and post-antibiotic effect, while extended drug-free trough intervals limit saturable megalin-mediated accumulation in proximal renal tubular cells.',
  },

  // Toxicology, Critical Care & High-Risk DDIs (7)
  {
    d: 'tox_ddi',
    q: 'A 21-year-old woman presents 6 hours after an intentional ingestion of 24 g of paracetamol (acetaminophen); her 6-hour serum paracetamol concentration lies well above the Rumack-Matthew treatment line. What mechanism underlies N-acetylcysteine (NAC) rescue?',
    o: [
      'NAC replenishes hepatic glutathione stores and supplies sulfhydryl groups to detoxify NAPQI before centrilobular hepatocellular necrosis occurs',
      'NAC directly chelates paracetamol tablets in the gastric lumen',
      'NAC inhibits renal tubular excretion of glucuronide conjugates',
      'NAC converts NAPQI back into unchanged paracetamol',
    ],
    a: 0,
    e: 'Paracetamol overdose saturates glucuronidation/sulfation, shunting excess drug through CYP2E1 to toxic NAPQI. NAC acts as a cysteine precursor to restore hepatic glutathione and neutralize NAPQI.',
  },
  {
    d: 'tox_ddi',
    q: 'A cocoa farmer arrives unconscious with pinpoint pupils (miosis), bronchorrhea, profuse diaphoresis, bradycardia (HR 42 bpm), and muscle fasciculations after spraying organophosphate insecticide. After decontamination, which dual-antidote pairing addresses BOTH muscarinic lung secretions and nicotinic neuromuscular paralysis?',
    o: [
      'IV atropine (titrated aggressively until pulmonary secretions dry) PLUS IV pralidoxime (2-PAM) early to regenerate acetylcholinesterase before "aging"',
      'IV naloxone plus oral activated charcoal alone',
      'IV physostigmine plus neostigmine',
      'IV flumazenil plus magnesium sulfate',
    ],
    a: 0,
    e: 'Atropine blocks excess acetylcholine at muscarinic receptors (reversing lethal bronchorrhea and bronchospasm), while pralidoxime cleaves the organophosphate-enzyme bond to reverse nicotinic paralysis before irreversible aging.',
  },
  {
    d: 'tox_ddi',
    q: 'Two patients present with hyperthermia (40.2°C), tachycardia, and altered mental status. Patient X started fluoxetine + tramadol 24 hours ago and shows hyperreflexia and inducible ankle clonus; Patient Y started haloperidol 5 days ago and exhibits "lead-pipe" generalized rigidity and CK 28,000 U/L. How do these diagnoses and targeted treatments differ?',
    o: [
      'Patient X has serotonin syndrome (treat with supportive cooling, benzodiazepines, +/- cyproheptadine); Patient Y has neuroleptic malignant syndrome (stop antipsychotic, treat with bromocriptine/dantrolene)',
      'Patient X has NMS (treat with haloperidol); Patient Y has anticholinergic crisis (treat with atropine)',
      'Both require immediate dantrolene + physostigmine',
      'Patient X has malignant hyperthermia; Patient Y has serotonin syndrome',
    ],
    a: 0,
    e: 'Rapid onset, hyperreflexia, and clonus pinpoint serotonin syndrome (benzodiazepines + 5-HT2A antagonist cyproheptadine); subacute onset with "lead-pipe" rigidity, hyporeflexia, and marked rhabdomyolysis distinguishes NMS.',
  },
  {
    d: 'tox_ddi',
    q: 'A 68-year-old man taking warfarin (INR 8.2) suffers a sudden intracranial hemorrhage with acute neurological decline. What immediate reversal combination achieves the fastest normalization of coagulation factors?',
    o: [
      '4-factor Prothrombin Complex Concentrate (4F-PCC) IV PLUS Vitamin K1 10 mg slow IV infusion',
      'Oral Vitamin K1 2.5 mg alone',
      'IV protamine sulfate 50 mg',
      'Subcutaneous enoxaparin bridging',
    ],
    a: 0,
    e: '4F-PCC immediately supplies Factors II, VII, IX, and X within minutes (faster and lower volume than FFP), while IV Vitamin K1 10 mg restores endogenous hepatic carboxylation over 6–24 hours to prevent rebound.',
  },
  {
    d: 'tox_ddi',
    q: 'A patient with acute kidney injury has serum potassium 7.1 mmol/L and peaked T waves with widened QRS complexes on ECG. Which agent is administered FIRST within 1–3 minutes—not to lower serum K⁺, but to stabilize myocardial cell membrane excitability?',
    o: [
      'IV calcium gluconate 10% (10 mL over 2–5 minutes)',
      'Oral sodium polystyrene sulfonate (Kayexalate)',
      'IV regular insulin 10 units + 50% dextrose',
      'Nebulized salbutamol 10 mg',
    ],
    a: 0,
    e: 'IV calcium gluconate immediately antagonizes potassium-induced cardiac membrane depolarization within minutes; insulin/dextrose and salbutamol follow to shift K⁺ intracellularly.',
  },
  {
    d: 'tox_ddi',
    q: 'A patient with high-grade Burkitt lymphoma about to undergo induction chemotherapy develops acute tumor lysis syndrome with hyperuricemia (uric acid 13.5 mg/dL). Before administering IV rasburicase (recombinant urate oxidase), which genetic enzyme deficiency must be excluded to prevent catastrophic hemolysis and methemoglobinemia?',
    o: [
      'G6PD deficiency (rasburicase generates hydrogen peroxide while oxidizing uric acid to allantoin)',
      'TPMT deficiency',
      'Pseudocholinesterase deficiency',
      'HLA-B*1502 allele',
    ],
    a: 0,
    e: 'Rasburicase converts uric acid into soluble allantoin while producing H2O2; in G6PD-deficient patients lacking NADPH protective capacity, H2O2 triggers severe oxidative hemolysis and methemoglobinemia.',
  },
  {
    d: 'tox_ddi',
    q: 'A patient brought in after an amitriptyline (tricyclic antidepressant) overdose has altered mental status, dilated pupils, dry flushed skin, and a QRS duration of 136 milliseconds on ECG. What targeted intervention reverses TCA-induced sodium channel cardiotoxicity?',
    o: [
      'IV sodium bicarbonate (1–2 mEq/kg bolus) targeting serum pH 7.45–7.55 to narrow the QRS complex and reduce arrhythmia risk',
      'IV flumazenil 0.2 mg bolus',
      'IV amiodarone loading infusion',
      'IV procainamide 15 mg/kg',
    ],
    a: 0,
    e: 'Alkalinization and extracellular sodium loading via IV sodium bicarbonate overcome TCA fast sodium channel blockade in His-Purkinje tissue and increase TCA protein binding; Class IA/IC/III antiarrhythmics worsen conduction delay.',
  },

  // Sterile Compounding, Pharmaceutics & Stability (5)
  {
    d: 'pharmaceutics',
    q: 'In an inpatient pharmacy preparing sterile Total Parenteral Nutrition (TPN) admixtures, why must intravenous lipid emulsion never be filtered through a 0.22-micron sterilizing inline filter, whereas aqueous 2-in-1 TPN uses a 0.22-micron filter?',
    o: [
      'Lipid droplets (~0.4–1.0 micron) clog or crack through a 0.22-micron membrane, so 3-in-1 lipid-containing admixtures require a 1.2-micron filter to trap precipitates/Candida without breaking the emulsion',
      '0.22-micron filters dissolve triglycerides into free fatty acids',
      'Fat emulsions do not ever precipitate calcium phosphate',
      '2-in-1 dextrose-amino acid bags contain intact red blood cells',
    ],
    a: 0,
    e: 'A 0.22-micron filter removes bacteria and particulate precipitates in non-lipid aqueous solutions, whereas lipid globules require a 1.2-micron filter (which traps large coalesced fat droplets, fungi, and crystals safely).',
  },
  {
    d: 'pharmaceutics',
    q: 'During sterile admixture compounding inside a horizontal laminar airflow workbench (LAFW), how should the operator position hands, vials, and needles relative to the HEPA-filtered airflow?',
    o: [
      'Work at least 15 cm (6 inches) inside the hood with an unobstructed "first air" path between the HEPA filter and critical injection ports/needles, avoiding blocking airflow upstream of sterile sites',
      'Place tall stock bottles directly behind open vials to shield them from HEPA wind',
      'Work at the very front edge (outer 2 cm) of the hood for easy reach',
      'Turn off the LAFW blower during aseptic syringe draws to reduce turbulence',
    ],
    a: 0,
    e: 'Aseptic compounding maintains uninterrupted "first air" from the rear HEPA filter directly onto critical sites (vial stoppers, needle hubs, syringe tips) well inside the hood.',
  },
  {
    d: 'pharmaceutics',
    q: 'During routine cold-chain audit at an immunization clinic, Vaccine Vial Monitors (VVMs) on a tray of oral polio vaccine (OPV) show the inner square has turned the SAME color as—or darker than—the outer reference circle (VVM Stage 3 / Stage 4), even though the printed expiry date is 8 months ahead. What must the pharmacist do?',
    o: [
      'Quarantine and discard those vials immediately because cumulative heat exposure has degraded potency beyond the discard point regardless of expiry date',
      'Freeze the vials at −20°C overnight to reset the VVM indicator back to white',
      'Administer double doses to compensate for heat exposure',
      'Use the vials only for booster immunizations rather than primary doses',
    ],
    a: 0,
    e: 'A VVM measures cumulative thermal damage irreversibly. Once the inner square matches (Stage 3) or exceeds (Stage 4) the outer circle color, the vaccine has reached or passed the discard point and must NEVER be used.',
  },
  {
    d: 'pharmaceutics',
    q: 'Which common EPI vaccine is most susceptible to irreversible potency loss from accidental FREEZING (<0°C) rather than brief warmth, requiring strict avoidance of direct ice-pack contact and "shake testing" if freezing is suspected?',
    o: [
      'Adsorbed Diphtheria-Tetanus-Pertussis / Pentavalent (DTP-HepB-Hib) and Hepatitis B / PCV / TT aluminum-adjuvanted vaccines',
      'Lyophilized BCG vaccine prior to reconstitution',
      'Oral Polio Vaccine (OPV)',
      'Oral Rotavirus lyophilized powder',
    ],
    a: 0,
    e: 'Aluminum-adjuvanted vaccines (Pentavalent, TT/Td, HepB, PCV, HPV) suffer irreversible adjuvant aggregation upon freezing, leading to loss of immunogenicity and sterile abscesses.',
  },
  {
    d: 'pharmaceutics',
    q: 'In stability testing of an extemporaneous pediatric captopril oral suspension, why does drug degradation accelerate markedly when pharmacists compound with tap water instead of purified buffer with antioxidant, and why do suspensions often follow apparent zero-order decay kinetics?',
    o: [
      'Trace dissolved oxygen/metal ions catalyze thiol disulfide oxidation, and suspended undissolved drug replenishes the saturated dissolved reservoir—producing a constant zero-order degradation rate until solid dissolves completely',
      'Captopril becomes insoluble when pH drops below 7.0',
      'Zero-order kinetics means degradation rate doubles every time solid precipitates',
      'Tap water chelates captopril irreversibly into an inactive ester',
    ],
    a: 0,
    e: 'In suspensions, as dissolved drug degrades, suspended particles dissolve to maintain constant saturation concentration C_s, yielding apparent zero-order kinetics (Rate = k0 = k1 × C_s), while antioxidants/chelation slow oxidative loss.',
  },

  // Ghana Pharmacy Law (Act 857, Act 851) & Regulatory Ethics (5)
  {
    d: 'law_ethics',
    q: 'Under Part IV of Ghana’s Health Professions Regulatory Bodies Act, 2013 (Act 857), which body holds statutory authority to register pharmacists, license pharmacy premises, regulate Over-The-Counter Medicine Sellers (OTCMS), and enforce professional discipline?',
    o: [
      'The Pharmacy Council',
      'The Food and Drugs Authority (FDA)',
      'The Pharmaceutical Society of Ghana (PSGH) Disciplinary Guild',
      'The Ministry of Trade and Industry',
    ],
    a: 0,
    e: 'Act 857 Part IV establishes the Pharmacy Council to regulate pharmacy practitioners, premises registration/licensing, pharmaceutical care standards, and OTCMS operations; the FDA regulates product safety/registration under Act 851.',
  },
  {
    d: 'law_ethics',
    q: 'A wholesale pharmaceutical distributor asks a newly registered superintendent pharmacist to lend his registration certificate for licensing a second retail pharmacy 120 km away where he will never be physically present. Under Act 857 ethical and premises rules, what applies?',
    o: [
      'It is unlawful and professional misconduct; a superintendent pharmacist must exercise direct, continuous personal supervision and cannot fraudulently front multiple full-time retail premises simultaneously',
      'It is permissible if the pharmacist visits the second branch once every 6 months',
      'It is legal provided an OTCMS attendant manages controlled drugs daily',
      'It requires only municipal assembly tax clearance without Pharmacy Council notice',
    ],
    a: 0,
    e: 'Act 857 requires licensed retail pharmacies to operate under the active professional supervision of a registered superintendent pharmacist; certificate renting ("fronting") constitutes a serious statutory and ethical offense.',
  },
  {
    d: 'law_ethics',
    q: 'A community pharmacist discovers that a batch of ceftriaxone vials supplied by an unfamiliar wholesaler has blurred batch typography, broken tamper seals, and fails to dissolve clearly upon reconstitution. What is the legally and ethically mandatory action?',
    o: [
      'Quarantine all remaining stock immediately, refrain from dispensing or returning silently for resale, and report the suspected substandard/falsified medicine promptly to the Ghana FDA (MedSafety/PV system)',
      'Use the vials at half price for cash-paying outpatients',
      'Quietly discard them into municipal household trash without documentation',
      'Filter the cloudy solution through cotton wool before IV administration',
    ],
    a: 0,
    e: 'Suspected counterfeit or substandard products must be immediately segregated/quarantined, prevented from reaching patients, documented with batch/supplier records, and reported to the FDA for market recall and investigation.',
  },
  {
    d: 'law_ethics',
    q: 'In Ghana’s Controlled Drugs Register (Dangerous Drugs / Narcotics book), when must receipts and supplies of Schedule/Class A narcotics such as parenteral pethidine or morphine be recorded, and how should errors in the bound register be corrected?',
    o: [
      'Record entries chronologically on the day of transaction (or within 24 hours) in ink; NEVER use correction fluid or tear pages—cross through once, initial/date, and annotate in the margin',
      'Update totals once quarterly using pencil so figures can be erased cleanly',
      'Use white correction fluid whenever an arithmetic balance disagrees',
      'Record only incoming purchases and omit ward issues under 5 ampoules',
    ],
    a: 0,
    e: 'Dangerous Drugs Registers are legal audit documents requiring prompt ink entries, zero obliterated text or removed pages, and signed/dated marginal corrections so running stock balances reconcile identically.',
  },
  {
    d: 'law_ethics',
    q: 'A pharmacist identifies a serious prescribing error on an outpatient prescription: methotrexate 2.5 mg tablets prescribed "Take 4 tablets ONCE DAILY for rheumatoid arthritis" instead of ONCE WEEKLY. The prescribing clinic does not answer the first phone call at 17:15 PM. What is the safest professional action?',
    o: [
      'Withhold dispensing the hazardous daily regimen, clearly communicate the safety hold to the patient, document the intervention, and escalate urgently to reach the prescriber or on-call physician before dispensing',
      'Dispense as written because pharmacists cannot question licensed physicians',
      'Change the label unilaterally to once weekly without documenting or contacting any clinician',
      'Supply half the quantity to reduce risk',
    ],
    a: 0,
    e: 'Never dispense an obviously dangerous regimen ("Daily" vs "Weekly" methotrexate is a fatal error); pharmacists exercise an independent duty of care to withhold harmful prescriptions until clarified with the prescriber.',
  },
];

const DOMAIN_ORDER: ExamDomain[] = [
  'infectious',
  'cardio',
  'endocrine',
  'resp_gi',
  'renal',
  'cns_msk',
  'otc_derm',
  'calc',
  'pk_tdm',
  'tox_ddi',
  'pharmaceutics',
  'law_ethics',
];

function interleaveByDomain(items: ReadonlyArray<RawAuthorQuestion>): RawAuthorQuestion[] {
  const buckets = new Map<ExamDomain, RawAuthorQuestion[]>();
  for (const d of DOMAIN_ORDER) {
    buckets.set(d, []);
  }
  for (const item of items) {
    buckets.get(item.d)!.push(item);
  }

  const interleaved: RawAuthorQuestion[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const d of DOMAIN_ORDER) {
      const next = buckets.get(d)?.shift();
      if (next) {
        interleaved.push(next);
        added = true;
      }
    }
  }
  return interleaved;
}

function rotateOptionsDeterministically(
  options: [string, string, string, string],
  correctIndex: 0 | 1 | 2 | 3,
  questionIndex: number,
): { options: string[]; correctIndex: number } {
  const shift = (questionIndex * 3 + 1) % 4;
  const rotated = options.map((_, idx) => options[(idx - shift + 4) % 4]);
  const newCorrect = (correctIndex + shift) % 4;
  return { options: rotated, correctIndex: newCorrect };
}

export function createGeneratedAdvancedMasteryMockTest(): AdminPracticeTest {
  const mixed = interleaveByDomain(RAW_QUESTIONS);
  const questions: AdminPracticeTestQuestion[] = mixed.map((item, idx) => {
    const { options, correctIndex } = rotateOptionsDeterministically(item.o, item.a, idx);
    return {
      id: `comp-exam3-q-${idx + 1}`,
      questionNumber: idx + 1,
      question: item.q,
      options,
      correctIndex,
      explanation: item.e,
    };
  });

  return {
    id: ADVANCED_MASTERY_TEST_ID,
    title: 'Comprehensive Pharmacy Licensure Mastery Exam III — Advanced Practice',
    description:
      '68-question hard integrated mastery exam covering complex clinical pharmacokinetics, multi-step calculations, critical care therapeutics, toxicology, sterile pharmaceutics, pediatrics/OB, and Ghana regulatory law.',
    sourceFileName: ADVANCED_MASTERY_SOURCE_FILE,
    difficulty: 'hard',
    isPaid: true,
    creditCost: calculatePracticeTestCreditCost(questions.length, 'hard'),
    isTimed: true,
    timeLimitMinutes: 80,
    isPublished: true,
    questionCount: questions.length,
    createdAt: '2026-11-27T11:22:00Z',
    questions,
  };
}
