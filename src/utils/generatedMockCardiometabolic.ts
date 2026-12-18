import type { AdminPracticeTest, AdminPracticeTestQuestion } from '../types/medpilot';
import { calculatePracticeTestCreditCost } from './testPricing.ts';

export const CARDIOMETABOLIC_MOCK_TEST_ID = 'cardiometabolic-endocrine-chronic-mock';
export const CARDIOMETABOLIC_MOCK_SOURCE_FILE = 'cardiometabolic-endocrine-chronic-mock.md';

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
  // Infectious Diseases & STG (7)
  {
    d: 'infectious',
    q: 'A 28-year-old pregnant woman at 22 weeks gestation attends an antenatal clinic in Tamale for Intermittent Preventive Treatment in pregnancy (IPTp). Which schedule aligns with Ghana STG?',
    o: [
      'Three tablets of sulfadoxine-pyrimethamine (500/25 mg) given at least 4 weeks apart starting from 16 weeks or quickening until delivery',
      'Weekly chloroquine 300 mg base throughout pregnancy',
      'Daily proguanil plus artesunate from week 8',
      'Single dose of sulfadoxine-pyrimethamine only at 36 weeks',
    ],
    a: 0,
    e: 'Ghana STG recommends directly observed IPTp-SP (3 tablets of 500 mg sulfadoxine / 25 mg pyrimethamine) starting at 16 weeks (or quickening) and repeated monthly (>=4 weeks apart) up to delivery.',
  },
  {
    d: 'infectious',
    q: 'A patient started on artemether-lumefantrine (80/480 mg) returns on day 2 complaining of persistent nausea. What counseling point significantly optimizes lumefantrine oral bioavailability?',
    o: [
      'Take each dose with fatty food or milk to enhance lipophilic absorption',
      'Take on an empty stomach 2 hours before meals',
      'Co-administer with aluminum hydroxide antacid',
      'Crush tablets into grapefruit juice before sleep',
    ],
    a: 0,
    e: 'Lumefantrine is highly lipophilic; taking artemether-lumefantrine with dietary fat or milk markedly increases absorption and prevents subtherapeutic recrudescence.',
  },
  {
    d: 'infectious',
    q: 'A patient on month 2 of anti-TB therapy reports blurred central vision and difficulty distinguishing red from green traffic lights. Which drug is most likely responsible and what is the immediate action?',
    o: [
      'Ethambutol; discontinue ethambutol immediately and arrange ophthalmologic review',
      'Pyrazinamide; add allopurinol and continue',
      'Rifampicin; reassure that red-orange discoloration of vision is harmless',
      'Isoniazid; double the dose of pyridoxine without stopping any drug',
    ],
    a: 0,
    e: 'Ethambutol causes dose-dependent retrobulbar optic neuritis manifesting as decreased visual acuity and red-green color blindness; it must be stopped promptly to prevent irreversible vision loss.',
  },
  {
    d: 'infectious',
    q: 'A pregnant woman at 18 weeks gestation is diagnosed with primary syphilis (painless indurated genital ulcer, positive RPR/TPHA) and reports a documented anaphylactic allergy to penicillin. What is the safest management strategy?',
    o: [
      'Penicillin desensitization followed by benzathine benzylpenicillin 2.4 MU IM',
      'Substitute oral doxycycline 100 mg twice daily for 14 days',
      'Use oral azithromycin 2 g single dose without desensitization',
      'Defer treatment until after delivery',
    ],
    a: 0,
    e: 'Penicillin is the only proven effective therapy to prevent congenital syphilis; doxycycline is contraindicated in pregnancy and macrolides fail to reliably cross the placenta, so penicillin desensitization is required.',
  },
  {
    d: 'infectious',
    q: 'A school-aged child from a Volta Lake riverside community presents with terminal hematuria after swimming. Microscopy confirms Schistosoma haematobium ova. What is the single-day oral treatment of choice?',
    o: [
      'Praziquantel 40 mg/kg orally (as a single dose or split into 2 doses 4–6 hours apart)',
      'Albendazole 400 mg single dose',
      'Ivermectin 200 mcg/kg single dose',
      'Metronidazole 400 mg TID for 5 days',
    ],
    a: 0,
    e: 'Praziquantel 40 mg/kg is the Ghana STG treatment of choice for urinary schistosomiasis (S. haematobium) and intestinal schistosomiasis (S. mansoni).',
  },
  {
    d: 'infectious',
    q: 'A patient living with HIV on zidovudine (AZT) + lamivudine + lopinavir/ritonavir presents with fatigue and hemoglobin of 6.8 g/dL (macrocytic anemia). Which antiretroviral is the primary culprit?',
    o: [
      'Zidovudine (AZT)',
      'Lamivudine (3TC)',
      'Ritonavir',
      'Dolutegravir',
    ],
    a: 0,
    e: 'Zidovudine causes dose- and duration-dependent bone marrow suppression manifesting as macrocytic anemia and neutropenia; switching to tenofovir (if renal function allows) or abacavir resolves it.',
  },
  {
    d: 'infectious',
    q: 'A patient bitten on the calf by a stray dog presents with bleeding transdermal bites (WHO Category III exposure). What is the immediate local and immunological management?',
    o: [
      'Wash vigorously with soap and running water for >=15 minutes, infiltrate Rabies Immunoglobulin (RIG) into/around the wound, and start post-exposure rabies vaccination',
      'Suture the wound tightly first, then start oral amoxicillin alone',
      'Apply gentian violet and observe the patient for 10 days before vaccinating',
      'Administer tetanus vaccine only',
    ],
    a: 0,
    e: 'Category III rabies exposures require immediate >=15-minute soap-and-water irrigation, avoidance of primary tight suturing where possible, wound infiltration with RIG, and the rabies vaccine series.',
  },

  // Cardiology, Hypertension, HF & Anticoagulation (6)
  {
    d: 'cardio',
    q: 'A 49-year-old man with hypertension and type 2 diabetes develops persistent urinary albumin-to-creatinine ratio (UACR) of 180 mg/g. Which antihypertensive class provides essential intraglomerular renoprotection regardless of baseline ancestry?',
    o: [
      'An ACE inhibitor (e.g., lisinopril) or ARB (e.g., losartan)',
      'Hydralazine',
      'Doxazosin',
      'Atenolol',
    ],
    a: 0,
    e: 'ACE inhibitors and ARBs dilate the efferent glomerular arteriole, lowering intraglomerular pressure, reducing albuminuria, and slowing diabetic nephropathy progression.',
  },
  {
    d: 'cardio',
    q: 'A patient taking enalapril presents to the emergency unit with acute tongue and lip swelling and stridor 2 hours after waking up. Beyond securing the airway and giving emergency therapy, what long-term prescribing rule applies?',
    o: [
      'Enalapril and all other ACE inhibitors are permanently contraindicated; avoid sacubitril-valsartan for at least 36 hours and document ACEi angioedema',
      'Switch immediately to captopril at half the dose',
      'Restart enalapril with daily cetirizine prophylaxis',
      'ACE inhibitor angioedema responds reliably to oral corticosteroids alone so the drug can stay',
    ],
    a: 0,
    e: 'Bradykinin-mediated ACEi angioedema is a class contraindication across all ACE inhibitors and requires a strict 36-hour washout before considering an ARNI (sacubitril-valsartan).',
  },
  {
    d: 'cardio',
    q: 'A 68-year-old woman with HFrEF (LVEF 28%, eGFR 52 mL/min, K+ 4.3 mmol/L) remains NYHA Class III despite optimized lisinopril and carvedilol. Adding spironolactone 25 mg daily provides survival benefit, but requires close monitoring for which electrolyte abnormality?',
    o: [
      'Hyperkalemia (and rising serum creatinine), plus gynecomastia risk',
      'Severe hypokalemia and metabolic alkalosis',
      'Hypernatremia and hypocalcemia',
      'Hypophosphatemia',
    ],
    a: 0,
    e: 'Mineralocorticoid receptor antagonists (spironolactone, eplerenone) reduce potassium excretion—especially when combined with ACEi/ARB—mandating baseline and early K+ and creatinine checks.',
  },
  {
    d: 'cardio',
    q: 'A 59-year-old man with non-ST-elevation myocardial infarction (NSTEMI) undergoes coronary stenting and is discharged on aspirin 75 mg + clopidogrel 75 mg + atorvastatin 80 mg. Why is omeprazole generally avoided in favor of pantoprazole when gastroprotection is needed with clopidogrel?',
    o: [
      'Omeprazole strongly inhibits CYP2C19, potentially reducing hepatic bioactivation of the prodrug clopidogrel into its active antiplatelet metabolite',
      'Omeprazole chemically degrades aspirin tablets in the stomach',
      'Pantoprazole doubles atorvastatin bioavailability',
      'Omeprazole causes irreversible thrombocytopenia',
    ],
    a: 0,
    e: 'Clopidogrel is a prodrug requiring CYP2C19 conversion; omeprazole and esomeprazole inhibit CYP2C19 more strongly than pantoprazole or rabeprazole.',
  },
  {
    d: 'cardio',
    q: 'A patient stabilized on warfarin (INR 2.4) starts eating large daily servings of steamed kontomire (cocoyam leaves) and cabbage without notifying the clinic. What INR trend is expected?',
    o: [
      'Decreased INR (subtherapeutic anticoagulation) due to increased dietary Vitamin K intake',
      'Elevated INR and spontaneous epistaxis',
      'No interaction because plant phylloquinone is not absorbed',
      'Immediate conversion of warfarin to heparin',
    ],
    a: 0,
    e: 'Dark leafy greens (kontomire, spinach, kale) are rich in Vitamin K1, which antagonizes warfarin; patients need consistent (not zero) intake rather than sudden wide fluctuations.',
  },
  {
    d: 'cardio',
    q: 'Which direct oral anticoagulant (DOAC) requires taking the 15 mg and 20 mg therapeutic tablets WITH food because systemic absorption drops by ~34% when taken fasting?',
    o: [
      'Rivaroxaban',
      'Apixaban',
      'Dabigatran',
      'Enoxaparin',
    ],
    a: 0,
    e: 'Higher strengths of rivaroxaban (15 mg and 20 mg) show dose-dependent reduced bioavailability in the fasted state and must be taken with meals.',
  },

  // Endocrinology & Obstetric Care (6)
  {
    d: 'endocrine',
    q: 'A patient on chronic metformin 2000 mg/day for 6 years develops paresthesia in the feet and mild macrocytic anemia despite normal renal function. Which micronutrient deficiency is associated with long-term metformin therapy?',
    o: [
      'Vitamin B12 (cobalamin) deficiency due to impaired calcium-dependent ileal absorption',
      'Vitamin D toxicity',
      'Thiamine hyperabsorption',
      'Iron overload',
    ],
    a: 0,
    e: 'Long-term metformin impairs intrinsic factor-B12 complex uptake in the terminal ileum; periodic B12 screening and supplementation are recommended in symptomatic or long-term users.',
  },
  {
    d: 'endocrine',
    q: 'A 71-year-old man with chronic kidney disease (eGFR 38 mL/min) takes glibenclamide (glyburide) 10 mg daily and presents with recurrent severe nocturnal hypoglycemia (BG 2.0 mmol/L). Why is glibenclamide especially hazardous in elderly/CKD patients compared with gliclazide or glipizide?',
    o: [
      'Glibenclamide has a long half-life and active renally cleared metabolites that accumulate in CKD, causing prolonged hypoglycemia',
      'Glibenclamide inhibits hepatic gluconeogenesis irreversibly',
      'Gliclazide is not a sulfonylurea',
      'Glibenclamide stimulates glucagon release selectively',
    ],
    a: 0,
    e: 'Glibenclamide produces active metabolites excreted via the kidney and binds tightly to beta-cell SUR1 receptors, leading to protracted hypoglycemia in older adults or renal impairment.',
  },
  {
    d: 'endocrine',
    q: 'A patient starting dapagliflozin 10 mg daily asks what adverse effects to watch for and how to prevent them. Which counseling is most accurate?',
    o: [
      'Maintain good genital hygiene and hydration to lower risk of genital mycotic infections and volume depletion, and pause during acute severe illness/surgery to avoid euglycemic DKA',
      'Expect severe weight gain of 5–8 kg within 2 months',
      'Avoid all dietary carbohydrates to prevent hyperkalemia',
      'Stop taking metformin immediately to prevent glucosuria',
    ],
    a: 0,
    e: 'SGLT2 inhibitors induce osmotic diuresis and glucosuria, predisposing to genital candidiasis, hypotension, and rare euglycemic DKA during acute fasting/illness ("sick-day" hold).',
  },
  {
    d: 'endocrine',
    q: 'A 28-year-old woman starting carbimazole 30 mg daily for Graves hyperthyroidism asks what urgent warning symptoms require stopping the tablet and obtaining an immediate complete blood count (CBC)?',
    o: [
      'Sore throat, mouth ulcers, unexplained fever, or malaise (signs of life-threatening agranulocytosis)',
      'Mild transient dry mouth',
      'Increased appetite and mild hair shedding',
      'Greenish urine discoloration',
    ],
    a: 0,
    e: 'Thionamides (carbimazole, methimazole, propylthiouracil) carry an idiosyncratic ~0.2–0.5% risk of agranulocytosis; patients must report fever, sore throat, or oral ulcers urgently for WBC check.',
  },
  {
    d: 'endocrine',
    q: 'Why is propylthiouracil (PTU) preferred over carbimazole specifically during the first trimester of pregnancy, while carbimazole/methimazole is often switched back in the second trimester?',
    o: [
      'Carbimazole/methimazole carries higher risk of first-trimester embryopathy (aplasia cutis, choanal/esophageal atresia), whereas PTU carries higher maternal hepatotoxicity risk over prolonged use',
      'PTU cannot cross the placenta at all',
      'Carbimazole causes fetal hyperthyroidism exclusively in weeks 1–12',
      'PTU is safer for the maternal liver across all trimesters',
    ],
    a: 0,
    e: 'PTU minimizes first-trimester organogenesis teratogenicity compared with methimazole/carbimazole, after which switching to methimazole/carbimazole reduces maternal fulminant hepatotoxicity risk.',
  },
  {
    d: 'endocrine',
    q: 'During IV magnesium sulfate infusion for severe pre-eclampsia, the nurse notes loss of deep tendon (patellar) reflexes, respiratory rate of 10 breaths/min, and urine output <25 mL/h. What is the immediate antidote and action?',
    o: [
      'Stop magnesium sulfate infusion immediately and administer IV calcium gluconate 10% (1 g / 10 mL slowly over 3–5 minutes)',
      'Increase the magnesium sulfate infusion rate and give furosemide',
      'Administer IV naloxone 0.4 mg',
      'Administer IV sodium bicarbonate 8.4%',
    ],
    a: 0,
    e: 'Loss of patellar reflexes heralds magnesium toxicity before respiratory depression/cardiac arrest; stop magnesium immediately and reverse neuromuscular blockade with IV calcium gluconate 10%.',
  },

  // Respiratory, GI & Hepatic (5)
  {
    d: 'resp_gi',
    q: 'A patient prescribed budesonide-formoterol dry powder inhaler (DPI) for persistent asthma develops white curd-like plaques on the tongue and palate. Which counseling prevents oral candidiasis and dysphonia?',
    o: [
      'Rinse the mouth thoroughly with water and spit out (or brush teeth) immediately after every inhaled corticosteroid dose',
      'Inhale the capsule slowly with lukewarm milk',
      'Switch to systemic oral dexamethasone tablets',
      'Hold breath for 60 seconds after exhaling into the mouthpiece',
    ],
    a: 0,
    e: 'Oropharyngeal deposition of inhaled corticosteroids suppresses local mucosal immunity, promoting Candida overgrowth; rinsing and spitting after each use prevents thrush.',
  },
  {
    d: 'resp_gi',
    q: 'A 21-year-old man presents to the emergency room with acute severe asthma exacerbation (SpO2 88%, unable to speak full sentences, PEF <50% predicted). Alongside oxygen and nebulized salbutamol + ipratropium, what systemic corticosteroid action is critical early?',
    o: [
      'Administer systemic corticosteroids early (e.g., oral prednisolone 40–50 mg or IV hydrocortisone 100–200 mg) because anti-inflammatory genomic effects take 4–6 hours to peak',
      'Wait 12 hours before starting steroids to test bronchodilator durability',
      'Give inhaled beclomethasone puffs only',
      'Administer IV propranolol to stabilize heart rate',
    ],
    a: 0,
    e: 'Early systemic corticosteroids reduce airway edema, restore beta-2 responsiveness, and cut relapse and hospitalization rates in acute severe asthma.',
  },
  {
    d: 'resp_gi',
    q: 'A 67-year-old man taking daily low-dose aspirin plus celecoxib for knee osteoarthritis requires high-dose omeprazole 40 mg daily long term for recurrent peptic ulcer bleeding prophylaxis. Which bone/electrolyte risks warrant periodic clinical reassessment with chronic PPI therapy?',
    o: [
      'Hypomagnesemia, vitamin B12 reduction, slightly increased fracture risk, and higher enteric infection (e.g., C. difficile) susceptibility',
      'Hypercalcemia and nephrogenic diabetes insipidus',
      'Severe hyperkalemia and gynecomastia',
      'Agranulocytosis and pulmonary fibrosis',
    ],
    a: 0,
    e: 'Long-term proton pump inhibitors are linked to hypomagnesemia, B12 malabsorption, enteric infections, and modest osteoporotic fracture risk—warranting lowest effective dose or deprescribing when no longer indicated.',
  },
  {
    d: 'resp_gi',
    q: 'A 52-year-old man with decompensated cirrhosis and recurrent hepatic encephalopathy (asterixis, confusion) is initiated on oral lactulose syrup 30 mL three times daily. What therapeutic target tells the nurse/pharmacist the lactulose dose is properly titrated?',
    o: [
      'Titrate to produce 2–3 soft bowel movements daily (colonic acidification traps NH3 as non-absorbable NH4⁺); avoid excessive watery diarrhea that precipitates dehydration and worsening encephalopathy',
      'Achieve zero bowel movements for 72 hours',
      'Target serum magnesium >3.0 mmol/L',
      'Produce 8–10 watery stools per day indefinitely',
    ],
    a: 0,
    e: 'Lactulose lowers colonic pH via bacterial fermentation, converting absorbable ammonia into ammonium ions excreted in stool; titrating to 2–3 soft stools/day clears ammonia safely without volume depletion.',
  },
  {
    d: 'resp_gi',
    q: 'A patient receiving IV ceftriaxone for spontaneous bacterial peritonitis and ascites asks why spironolactone and furosemide are commonly combined in a 100 mg : 40 mg ratio for cirrhotic ascites. What clinical advantage does that ratio provide?',
    o: [
      'It maintains normokalemia and synergistic natriuresis because hyperaldosteronism drives cirrhotic sodium retention and loop diuretic K+ wasting is balanced by spironolactone K+ sparing',
      'It raises portal venous pressure to accelerate hepatic regeneration',
      'It prevents all hepatic encephalopathy by chelating ammonia',
      'It converts ascites directly into pleural effusion',
    ],
    a: 0,
    e: 'Secondary hyperaldosteronism is central to cirrhotic fluid retention; pairing 100 mg spironolactone with 40 mg furosemide maximizes diuresis while minimizing hypokalemia or hyperkalemia.',
  },

  // Renal, Urology & Fluid/Electrolytes (5)
  {
    d: 'renal',
    q: 'A 62-year-old man with knee osteoarthritis and stage 3b chronic kidney disease (eGFR 36 mL/min) requests an over-the-counter painkiller. Which recommendation minimizes acute-on-chronic renal injury and GI bleeding?',
    o: [
      'Oral paracetamol (within max 3–4 g/day) and/or topical NSAID gel (e.g., topical diclofenac) rather than chronic systemic oral NSAIDs',
      'Oral ibuprofen 800 mg three times daily',
      'IM diclofenac 75 mg daily for 14 days',
      'Oral indomethacin 50 mg three times daily',
    ],
    a: 0,
    e: 'Systemic NSAIDs inhibit renal prostaglandin-mediated afferent arteriolar vasodilation, risking acute kidney injury and hyperkalemia in CKD; paracetamol and topical NSAIDs have minimal systemic renal burden.',
  },
  {
    d: 'renal',
    q: 'A man with severe symptomatic BPH and an enlarged prostate (65 g) starts finasteride 5 mg daily alongside tamsulosin. What realistic timeline for finasteride symptom benefit and PSA interpretation must be explained?',
    o: [
      'Finasteride takes 3–6 months to shrink prostate volume for full symptom relief and reduces serum PSA levels by ~50% after 6 months of therapy',
      'Finasteride works within 24 hours and doubles serum PSA',
      'Finasteride prevents all prostate cancer without PSA changes',
      'Pregnant partners should handle crushed finasteride tablets to reduce dust',
    ],
    a: 0,
    e: '5-alpha-reductase inhibitors require up to 6 months for maximal prostate volume reduction, halve serum PSA (requiring doubling for screening interpretation), and must not be handled when crushed/broken by pregnant women.',
  },
  {
    d: 'renal',
    q: 'A 31-year-old healthy non-pregnant woman presents with dysuria, frequency, and suprapubic discomfort without fever or flank pain. Which empirical oral antibiotic course is appropriate for acute uncomplicated cystitis?',
    o: [
      'Nitrofurantoin 100 mg twice daily for 5 days',
      'IV meropenem 1 g every 8 hours for 7 days',
      'Oral amoxicillin-clavulanate plus gentamicin for 14 days',
      'Ciprofloxacin 500 mg twice daily for 21 days',
    ],
    a: 0,
    e: 'Nitrofurantoin for 5 days (or fosfomycin / pivmecillinam) is first-line for uncomplicated cystitis, sparing broad-spectrum fluoroquinolones and carbapenems.',
  },
  {
    d: 'renal',
    q: 'An adult inpatient with syndrome of inappropriate antidiuretic hormone secretion (SIADH) has chronic asymptomatic hyponatremia (serum Na+ 121 mmol/L). Why must serum sodium NOT be corrected faster than 8–10 mmol/L in the first 24 hours?',
    o: [
      'Overly rapid correction causes osmotic demyelination syndrome (central pontine myelinolysis) with irreversible neurological injury',
      'Fast correction induces immediate hyperkalemic cardiac arrest',
      'Sodium levels rebound to 105 mmol/L within 2 hours',
      'Rapid saline causes acute renal papillary necrosis',
    ],
    a: 0,
    e: 'Chronic brain adaptation to hyponatremia makes cerebral glia vulnerable to dehydration and myelinolysis when serum osmolality rises too quickly; limit correction to <=8 mmol/L/24 h.',
  },
  {
    d: 'renal',
    q: 'A patient with nephrolithiasis (recurrent uric acid kidney stones) is started on potassium citrate oral solution alongside high fluid intake. How does potassium citrate reduce stone recurrence?',
    o: [
      'Metabolism of citrate to bicarbonate alkalinizes urine (target pH ~6.5–7.0), increasing uric acid solubility and binding urinary calcium without sodium loading',
      'It acidifies urine to pH 4.5 to dissolve urate crystals',
      'It directly precipitates uric acid inside the renal pelvis',
      'It blocks glomerular filtration of purines completely',
    ],
    a: 0,
    e: 'Potassium citrate raises urine pH to keep uric acid ionized/soluble and complexes calcium to inhibit calcium oxalate crystallization.',
  },

  // CNS, Psychiatry, Pain & Rheumatology/Sickle Cell (6)
  {
    d: 'cns_msk',
    q: 'A patient starting lamotrigine for bipolar depression / focal epilepsy escalates the dose much faster than recommended (doubling weekly instead of slow 2-week titration alongside valproate). What dangerous adverse reaction is markedly heightened?',
    o: [
      'Stevens-Johnson syndrome / Toxic Epidermal Necrolysis (SJS/TEN); valproate inhibits lamotrigine glucuronidation so starting doses must be halved',
      'Acute interstitial nephritis',
      'Pulmonary hypertension',
      'Gingival hyperplasia',
    ],
    a: 0,
    e: 'Valproate doubles lamotrigine half-life via UGT1A4 inhibition; rapid titration without dose halving sharply increases severe cutaneous adverse reactions (SJS/TEN).',
  },
  {
    d: 'cns_msk',
    q: 'When initiating chronic allopurinol 100 mg daily after an acute gout flare resolves, which prophylaxis prevents recurrent flares during the first 3–6 months of urate-lowering titration?',
    o: [
      'Low-dose colchicine (0.5–0.6 mg once or twice daily) or a low-dose NSAID',
      'High-dose aspirin 900 mg QID',
      'Hydrochlorothiazide 25 mg daily',
      'Oral furosemide 40 mg daily',
    ],
    a: 0,
    e: 'Low-dose colchicine or NSAID prophylaxis during the first 3–6 months of allopurinol/febuxostat initiation prevents mobilization flares; note thiazides and loop diuretics elevate serum urate.',
  },
  {
    d: 'cns_msk',
    q: 'A patient with sickle cell vaso-occlusive bone pain crisis is admitted to the ward. Which opioid analgesic must be AVOIDED for repeated parenteral dosing due to accumulation of its neurotoxic metabolite normeperidine causing seizures?',
    o: [
      'Pethidine (meperidine)',
      'Morphine sulfate',
      'Oral paracetamol',
      'Oxycodone',
    ],
    a: 0,
    e: 'Pethidine (meperidine) has a short analgesic duration and its metabolite normeperidine accumulates with repeated doses (especially in renal impairment), provoking tremors, myoclonus, and seizures.',
  },
  {
    d: 'cns_msk',
    q: 'A patient with rheumatoid arthritis is prescribed oral methotrexate 15 mg once WEEKLY plus folic acid 5 mg. What catastrophic prescribing/dispensing safety error must every pharmacist actively prevent?',
    o: [
      'Mistakenly instructing or dispensing methotrexate as ONCE DAILY instead of ONCE WEEKLY, which leads to fatal myelosuppression and mucositis',
      'Taking folic acid on a different day from methotrexate',
      'Dispensing methotrexate in amber glass bottles',
      'Taking methotrexate with plain water',
    ],
    a: 0,
    e: 'Inadvertent daily dosing of low-dose non-oncology methotrexate causes severe pancytopenia, hepatotoxicity, and stomatitis; clear weekly-day labeling and folic acid supplementation (often on non-MTX days) are vital safety checks.',
  },
  {
    d: 'cns_msk',
    q: 'A 56-year-old woman with type 2 diabetes and painful diabetic peripheral neuropathy experiences poor sleep from burning foot pain. Which first-line neuropathic pain agents are preferred over opioids?',
    o: [
      'Duloxetine (SNRI), pregabalin, gabapentin, or low-dose amitriptyline (if no cardiac/anticholinergic contraindication)',
      'Oral tramadol + codeine sustained release first-line',
      'Oral ibuprofen 600 mg TID',
      'Paracetamol 1 g QID monotherapy',
    ],
    a: 0,
    e: 'SNRIs (duloxetine), gabapentinoids (pregabalin/gabapentin), and TCAs (amitriptyline/nortriptyline) are first-line for diabetic neuropathic pain; opioids and NSAIDs lack efficacy or carry high toxicity.',
  },
  {
    d: 'cns_msk',
    q: 'Why is carbidopa co-formulated with levodopa in Sinemet rather than administering levodopa alone?',
    o: [
      'Carbidopa inhibits peripheral aromatic L-amino acid decarboxylase (without crossing the BBB), increasing CNS levodopa delivery and cutting peripheral dopamine-mediated nausea and orthostasis',
      'Carbidopa crosses the blood-brain barrier to directly stimulate D2 receptors',
      'Carbidopa blocks hepatic CYP2D6 metabolism of levodopa',
      'Carbidopa acts as an anticholinergic to stop tremor',
    ],
    a: 0,
    e: 'Without peripheral decarboxylase inhibition, ~95% of oral levodopa converts to dopamine peripherally causing severe emesis and hypotension; carbidopa stays outside the CNS and triples brain bioavailability.',
  },

  // OTC Differential Diagnosis, Ophthalmology, ENT & Dermatology (5)
  {
    d: 'otc_derm',
    q: 'Which ophthalmic glaucoma drop is contraindicated in a patient with severe asthma or second-degree AV heart block because systemic nasolacrimal absorption can provoke bronchospasm and bradycardia?',
    o: [
      'Timolol maleate eye drops',
      'Latanoprost eye drops',
      'Dorzolamide eye drops',
      'Artificial tears (hypromellose)',
    ],
    a: 0,
    e: 'Ophthalmic timolol is a non-selective beta-blocker absorbed via the nasolacrimal mucosa into systemic circulation without hepatic first-pass clearance, risking severe bronchospasm and heart block.',
  },
  {
    d: 'otc_derm',
    q: 'A patient using two different eye drops (timolol and latanoprost) in the same eye asks how long to wait between instilling the two drops and how to reduce systemic absorption. What is the best technique?',
    o: [
      'Wait at least 5 minutes between different eye drops and apply gentle finger pressure (punctal occlusion) over the inner corner of the eye for 1–2 minutes after each drop',
      'Instill both drops within 5 seconds so they mix on the cornea',
      'Instill latanoprost first and immediately wash the eye with saline',
      'Apply ointment before aqueous drops',
    ],
    a: 0,
    e: 'Spacing drops by >=5 minutes prevents washout of the first drop, and nasolacrimal punctal occlusion maximizes ocular contact while cutting systemic side effects.',
  },
  {
    d: 'otc_derm',
    q: 'A 27-year-old man complains of intensely itchy erythematous papules and linear burrows in the finger webs, wrists, and waist that worsen severely at night; his roommate has similar itching. What OTC/pharmacy-level topical scabicide application counseling ensures cure?',
    o: [
      'Apply permethrin 5% cream (or benzyl benzoate per STG) from the neck down over all skin folds for 8–12 hours overnight, wash off, treat household/close contacts simultaneously, and launder bedding in hot water',
      'Apply cream strictly to visible burrows on the wrists for 30 minutes only',
      'Treat only the symptomatic person without notifying close contacts',
      'Use topical hydrocortisone 1% alone for 14 days',
    ],
    a: 0,
    e: 'Sarcoptes scabiei requires whole-body (neck-to-toes) application, repeating per product guidance (often day 7), simultaneous contact treatment, and environmental laundering; post-scabetic itch may persist 2–4 weeks.',
  },
  {
    d: 'otc_derm',
    q: 'A patient presents with painless acute bilateral watery eye discharge, itchy swollen eyelids, and clear mucoid tearing during harmattan dust season, without vision loss or photophobia. Which targeted OTC management matches allergic conjunctivitis?',
    o: [
      'Cold compresses, preservative-free artificial tears, and an ophthalmic antihistamine/mast-cell stabilizer drop (e.g., olopatadine or ketotifen)',
      'Topical gentamicin + betamethasone drops for 14 days',
      'Oral acyclovir 800 mg five times daily',
      'Pilocarpine 2% miotic drops',
    ],
    a: 0,
    e: 'Bilateral itching with watery discharge points to allergic conjunctivitis, managed safely with dual-action antihistamine/mast-cell stabilizer drops and lubricants rather than empirical steroid-antibiotic combinations.',
  },
  {
    d: 'otc_derm',
    q: 'A 6-year-old boy presents with patchy scalp scaling, broken hairs ("black dots"), and boggy tender kerion lesions (tinea capitis). Why are topical antifungals alone insufficient?',
    o: [
      'Topical creams do not penetrate deep hair follicles; systemic oral griseofulvin or terbinafine is required',
      'Scalp dermatophytes are intrinsically resistant to all azoles',
      'Kerion is purely bacterial and responds to mupirocin alone',
      'Oral nystatin liquid is required for scalp penetration',
    ],
    a: 0,
    e: 'Tinea capitis invades the hair shaft and follicle where topical agents cannot reach; systemic therapy (oral griseofulvin for 6–8 weeks or terbinafine, plus selenium sulfide/ketoconazole shampoo adjunct) is necessary.',
  },

  // Pharmaceutical Calculations (6)
  {
    d: 'calc',
    q: 'A pediatric clinic prescribes oral paracetamol 15 mg/kg per dose for an infant weighing 8 kg using a 120 mg/5 mL syrup. How many milliliters should be drawn into an oral syringe for each dose?',
    o: [
      '2.5 mL',
      '5.0 mL',
      '7.5 mL',
      '10.0 mL',
    ],
    a: 1,
    e: 'Dose = 15 mg/kg × 8 kg = 120 mg. Since syrup contains 120 mg per 5 mL, exact volume = 5.0 mL.',
  },
  {
    d: 'calc',
    q: 'How many milliliters of a 20% w/v lidocaine concentrate are required to prepare 250 mL of a 2% w/v topical anesthetic solution?',
    o: [
      '10 mL',
      '20 mL',
      '25 mL',
      '50 mL',
    ],
    a: 2,
    e: 'C1V1 = C2V2 -> (20%) × V1 = (2%) × 250 mL -> V1 = 500 / 20 = 25 mL.',
  },
  {
    d: 'calc',
    q: 'A prescription orders 120 g of hydrocortisone 0.5% w/w cream, but the pharmacy only stocks 2.5% w/w hydrocortisone cream and plain aqueous cream base (0%). How many grams of 2.5% hydrocortisone cream must be geometric-diluted with plain base?',
    o: [
      '12 g of 2.5% cream + 108 g base',
      '24 g of 2.5% cream + 96 g base',
      '30 g of 2.5% cream + 90 g base',
      '48 g of 2.5% cream + 72 g base',
    ],
    a: 1,
    e: 'Total active hydrocortisone needed = 120 g × 0.005 = 0.60 g. Amount of 2.5% cream = 0.60 / 0.025 = 24 g (plus 120 − 24 = 96 g aqueous cream base).',
  },
  {
    d: 'calc',
    q: 'A patient uses 2 puffs twice daily from a budesonide-formoterol metered-dose inhaler containing 120 metered actuations per canister. How many full days will one inhaler last?',
    o: [
      '15 days',
      '30 days',
      '45 days',
      '60 days',
    ],
    a: 1,
    e: 'Daily usage = 2 puffs × 2 times/day = 4 puffs/day. 120 actuations ÷ 4 puffs/day = 30 days.',
  },
  {
    d: 'calc',
    q: 'An IV bag of 1,000 mL 5% dextrose in water (D5W) contains how many grams of anhydrous dextrose and roughly how many kilocalories (given 3.4 kcal/g for hydrated/IV dextrose monohydrate or ~4 kcal/g)?',
    o: [
      '5 g dextrose (~17 kcal)',
      '50 g dextrose (~170 kcal)',
      '100 g dextrose (~340 kcal)',
      '500 g dextrose (~1,700 kcal)',
    ],
    a: 1,
    e: '5% w/v = 5 g/100 mL = 50 g per 1,000 mL. At 3.4 kcal/g (standard IV dextrose monohydrate caloric value), 50 × 3.4 = 170 kcal.',
  },
  {
    d: 'calc',
    q: 'A pharmacist dissolves 4.5 g of sodium chloride (MW = 58.5 g/mol) in enough water for injection to make 500 mL of normal saline (0.9% w/v). Approximately how many mEq of sodium (Na⁺) are in the entire 500 mL bottle?',
    o: [
      '38.5 mEq',
      '77 mEq',
      '154 mEq',
      '308 mEq',
    ],
    a: 1,
    e: '4.5 g = 4,500 mg NaCl. mEq Na⁺ = 4,500 mg / 58.5 = 76.9 ≈ 77 mEq in 500 mL (half of the 154 mEq present in 1 liter of 0.9% NaCl).',
  },

  // Clinical Pharmacokinetics & TDM Basics (4)
  {
    d: 'pk_tdm',
    q: 'Which drug-drug interaction causes serum digoxin concentrations to roughly double unless the digoxin dose is empirically reduced by 40–50% upon co-initiation?',
    o: [
      'Amiodarone (or verapamil / quinidine / clarithromycin via P-glycoprotein inhibition)',
      'Paracetamol',
      'Metformin',
      'Salbutamol inhaler',
    ],
    a: 0,
    e: 'Amiodarone and verapamil inhibit P-glycoprotein-mediated renal/biliary efflux of digoxin, substantially elevating plasma digoxin levels and toxicity risk.',
  },
  {
    d: 'pk_tdm',
    q: 'A patient with chronic kidney disease is switched from IV ampicillin-sulbactam to oral ciprofloxacin 500 mg twice daily and concurrently takes calcium carbonate and ferrous sulfate. What pharmacokinetic mechanism reduces ciprofloxacin exposure?',
    o: [
      'Polyvalent cations (Ca²⁺, Fe²⁺, Mg²⁺, Al³⁺) form insoluble intraluminal chelation complexes that sharply impair fluoroquinolone GI absorption',
      'Calcium stimulates renal tubular secretion of ciprofloxacin',
      'Iron induces hepatic CYP1A2 degradation of ciprofloxacin',
      'Calcium carbonate alkalinizes urine to trap ciprofloxacin',
    ],
    a: 0,
    e: 'Fluoroquinolones and tetracyclines chelate divalent/trivalent metal cations in the GI lumen; separate oral ciprofloxacin at least 2 hours before or 4–6 hours after minerals or antacids.',
  },
  {
    d: 'pk_tdm',
    q: 'A patient stabilized on oral phenytoin develops acute uremia and hypoalbuminemia; total phenytoin falls from 14 mg/L to 8 mg/L while the patient shows mild tremor. Why might unbound ("free") phenytoin remain unchanged or even elevated?',
    o: [
      'Phenytoin is ~90% albumin-bound; lower albumin and uremic displacement raise the unbound fraction (fu), increasing toxicity at lower total measured concentrations',
      'Hypoalbuminemia accelerates renal excretion of free phenytoin',
      'Uremia blocks phenytoin passage across the blood-brain barrier',
      'Low albumin doubles hepatic CYP2C9 capacity',
    ],
    a: 0,
    e: 'For highly protein-bound narrow-therapeutic-index drugs like phenytoin, total plasma concentration drops when albumin falls even though active unbound concentration stays therapeutic or toxic.',
  },
  {
    d: 'pk_tdm',
    q: 'An elderly patient has low muscle mass and serum creatinine of 0.8 mg/dL. Why does simply reading "normal serum creatinine = normal renal drug clearance" mislead clinicians dosing renally cleared drugs like dabigatran or gentamicin?',
    o: [
      'Sarcopenia and reduced creatinine generation in older adults mask markedly reduced GFR, making eGFR/Cockcroft-Gault estimation mandatory',
      'Elderly kidneys excrete creatinine solely by active secretion into sweat',
      'Muscle mass increases serum creatinine as GFR falls',
      'Renally cleared drugs convert to hepatically cleared drugs after age 65',
    ],
    a: 0,
    e: 'Serum creatinine reflects muscle breakdown as well as filtration; frail elderly patients with low muscle mass can have Stage 3–4 CKD despite a deceptively "normal" SCr.',
  },

  // Toxicology, ADRs & Drug Interactions (5)
  {
    d: 'tox_ddi',
    q: 'A patient receiving IV vancomycin 1 g every 12 hours develops intense flushing, pruritus, and erythematous rash over the neck and upper torso 15 minutes into the infusion. What is the correct clinical intervention?',
    o: [
      'Pause the infusion, administer an antihistamine, and resume at a slower rate (over >=90–120 minutes) because this is rate-related histamine release',
      'Permanently label the patient as having IgE-mediated anaphylaxis and switch to oral vancomycin',
      'Double the infusion rate to finish before mast cell degranulation peaks',
      'Administer IV protamine sulfate immediately',
    ],
    a: 0,
    e: 'Vancomycin infusion reaction ("red man syndrome") is a non-IgE mast-cell histamine release triggered by rapid infusion; slowing the infusion (>=1–2 hours) and giving an antihistamine resolves and prevents recurrence.',
  },
  {
    d: 'tox_ddi',
    q: 'Which erectile dysfunction medication combination with sublingual nitroglycerin can trigger refractory, life-threatening hypotension?',
    o: [
      'Phosphodiesterase-5 (PDE-5) inhibitors such as sildenafil or tadalafil',
      'Alpha-1 blockers taken 48 hours earlier',
      'Low-dose aspirin 75 mg',
      'Atorvastatin 20 mg',
    ],
    a: 0,
    e: 'Nitrates increase cGMP production while PDE-5 inhibitors block cGMP breakdown, resulting in synergistic vasodilation and profound circulatory collapse.',
  },
  {
    d: 'tox_ddi',
    q: 'A patient starting azathioprine for autoimmune hepatitis / inflammatory bowel disease develops severe pancytopenia within 3 weeks after also being started on allopurinol for hyperuricemia. What metabolic mechanism explains this severe toxicity?',
    o: [
      'Allopurinol inhibits xanthine oxidase, blocking inactivation of 6-mercaptopurine (azathioprine active metabolite) and causing profound marrow suppression',
      'Azathioprine converts allopurinol into cyclophosphamide',
      'Allopurinol blocks renal tubular secretion of azathioprine glucuronide',
      'Xanthine oxidase activates folic acid in bone marrow',
    ],
    a: 0,
    e: 'Azathioprine converts to 6-MP, which is cleared via xanthine oxidase and TPMT; co-administering xanthine oxidase inhibitors (allopurinol or febuxostat) sharply increases myelotoxicity unless azathioprine is reduced by 67–75% or avoided.',
  },
  {
    d: 'tox_ddi',
    q: 'A patient taking oral clarithromycin 500 mg twice daily for Helicobacter pylori eradication is stabilized on warfarin 5 mg daily (target INR 2.0–3.0). What INR change should the pharmacist anticipate?',
    o: [
      'Markedly elevated INR and bleeding risk due to CYP3A4/CYP2C9 inhibition and gut flora vitamin K reduction',
      'Subtherapeutic INR due to strong CYP2C9 induction',
      'No change because clarithromycin is renally cleared without hepatic interaction',
      'Immediate formation of insoluble warfarin-clarithromycin salts',
    ],
    a: 0,
    e: 'Clarithromycin inhibits CYP3A4 and alters intestinal vitamin K synthesis, substantially potentiating warfarin anticoagulation and necessitating close INR checks or azithromycin alternatives.',
  },
  {
    d: 'tox_ddi',
    q: 'A patient treated with oral doxycycline 100 mg twice daily for chlamydial infection calls complaining of retrosternal burning pain upon swallowing. Which counseling error most likely occurred?',
    o: [
      'Taking the capsule dry and lying down immediately, causing pill-induced esophagitis',
      'Taking doxycycline with water in the morning',
      'Eating citrus fruit 3 hours later',
      'Swallowing the tablet upright with a full glass of water',
    ],
    a: 0,
    e: 'Doxycycline and clindamycin are classic causes of pill esophagitis; patients must swallow them with plenty of water and remain upright for at least 30 minutes.',
  },

  // Pharmaceutics, Sterile Compounding & Cold Chain (4)
  {
    d: 'pharmaceutics',
    q: 'Why must dabigatran capsules NEVER be opened, crushed, or emptied into a pillbox outside their original moisture-barrier blister/bottle?',
    o: [
      'Breaking or opening capsules increases oral bioavailability by ~75% (risking severe hemorrhage), and pellets rapidly hydrolyze on moisture exposure',
      'Opened pellets stain oral mucosa permanently blue',
      'Dabigatran evaporates at room temperature',
      'Opening the capsule converts dabigatran into warfarin',
    ],
    a: 0,
    e: 'Opening dabigatran etexilate capsules destroys controlled pellet dispersion, causing a sharp spike in absorption and bleeding risk, while humidity degrades the active ester.',
  },
  {
    d: 'pharmaceutics',
    q: 'Why must intravenous amphotericin B deoxycholate be reconstituted and diluted strictly with 5% dextrose (D5W) rather than 0.9% sodium chloride?',
    o: [
      'Electrolytes in normal saline cause colloidal aggregation and visible precipitation of amphotericin B, losing potency and risking microemboli',
      'Dextrose neutralizes infusion rigors inside the vein',
      'Normal saline oxidizes amphotericin B into flucytosine',
      '5% dextrose eliminates all renal tubular toxicity',
    ],
    a: 0,
    e: 'Amphotericin B deoxycholate precipitates immediately in saline/electrolyte solutions; pre-hydrate with IV normal saline separately to protect kidneys, then infuse amphotericin B in D5W.',
  },
  {
    d: 'pharmaceutics',
    q: 'When compounding a topical oil-in-water (O/W) vanishing cream versus a water-in-oil (W/O) cold cream ointment, which emulsion property guides base selection for weeping acute eczema versus chronic dry fissured plaques?',
    o: [
      'O/W creams are water-washable, cooling, and suited for acute weeping/intertriginous lesions, whereas occlusive W/O ointments trap moisture better on thick dry scaly plaques',
      'W/O ointments wash off rapidly in plain cold water',
      'O/W creams contain 100% white soft paraffin with zero water',
      'Occlusive greasy ointments must always be applied over acute wet exudative blisters',
    ],
    a: 0,
    e: 'O/W emulsions allow evaporation and clean washability on moist/hairy skin, while occlusive W/O/hydrocarbon bases maximize hydration and penetration for lichenified dry lesions.',
  },
  {
    d: 'pharmaceutics',
    q: 'Why is a desiccant silica-gel sachet sealed inside bottles of effervescent or sublingual glyceryl trinitrate (GTN) tablets, and why must patients keep GTN in its original amber glass bottle with a foil-lined cap?',
    o: [
      'GTN is volatile and migrates rapidly into plastics/cotton wool while moisture accelerates hydrolysis; glass with an intact tight cap preserves sublingual potency',
      'Plastic bottles absorb oxygen that converts GTN into nitroprusside',
      'Cotton wool increases tablet dissolution speed dangerously',
      'Amber glass keeps tablets frozen at 0°C',
    ],
    a: 0,
    e: 'Nitroglycerin adsorbs onto plastic containers and cotton plugs and volatilizes easily; store in original tightly capped amber glass away from heat/moisture and replace typically every 8 weeks once opened (product-specific).',
  },

  // Ghana Law (Act 857/851), Ethics & Inventory (5)
  {
    d: 'law_ethics',
    q: 'Under Ghana’s Health Professions Regulatory Bodies Act, 2013 (Act 857), what authority determines whether an imported medicine product may be legally marketed and registered for safety, efficacy, and quality?',
    o: [
      'That power belongs to the Food and Drugs Authority (FDA) under the Public Health Act, 2012 (Act 851), whereas the Pharmacy Council regulates practitioners and premises under Act 857',
      'The Pharmacy Council alone conducts pre-market dossier bioequivalence approvals',
      'The Ghana Revenue Authority Customs Division issues clinical trial permits',
      'The National Health Insurance Authority licenses new chemical entities',
    ],
    a: 0,
    e: 'Act 857 governs Pharmacy Council regulation of pharmacy professionals and premises; Act 851 Part VII gives the Ghana FDA jurisdiction over product registration, clinical trials, and pharmacovigilance.',
  },
  {
    d: 'law_ethics',
    q: 'A patient brings an old prescription stamped "Dispensed" 10 months ago requesting a refill of amoxicillin-clavulanate 625 mg because she feels a sore throat starting again. How should the pharmacist respond?',
    o: [
      'Decline refilling an expired acute antibiotic prescription without current clinical assessment/valid prescription, assess red-flag symptoms, and offer safe symptomatic relief or medical referral',
      'Dispense a 14-day course immediately to build customer loyalty',
      'Dispense 3 tablets without a label as a trial',
      'Substitute ciprofloxacin 500 mg without prescriber contact',
    ],
    a: 0,
    e: 'Dispensing Class B prescription-only antibiotics without a valid current prescription violates Act 857 dispensing controls and drives antimicrobial resistance.',
  },
  {
    d: 'law_ethics',
    q: 'Under Good Pharmacy Practice (GPP) and cold-chain vaccine management, what does a daily min-max refrigerator thermometer log showing +1.5°C minimum and +9.5°C maximum over a 24-hour power outage indicate?',
    o: [
      'A cold-chain temperature excursion outside the required +2°C to +8°C range; quarantine affected stock ("DO NOT USE"), review stability/VVM status, and escalate before any administration',
      'Acceptable range as long as average temperature stayed near +5.5°C',
      'Normal defrost cycle that requires no documentation',
      'Safe to use all vaccines if bottles feel cool to touch',
    ],
    a: 0,
    e: 'Cold-chain monitoring relies on continuous +2°C to +8°C integrity; excursions below +2°C (freeze risk) or above +8°C require quarantining stock and seeking stability guidance before use.',
  },
  {
    d: 'law_ethics',
    q: 'A regular patient privately asks the pharmacist for emergency contraception (levonorgestrel 1.5 mg) while a neighbor stands within earshot at the counter. Which professional practice standard applies?',
    o: [
      'Invite the patient into a private counseling area to ensure confidentiality, screen time since intercourse (<72 h ideal, up to 120 h depending on regimen), and counsel respectfully without judgment',
      'Announce counseling points aloud across the counter so neighbors learn too',
      'Refuse supply until her spouse provides written consent',
      'Keep her ID card in an unencrypted public ledger',
    ],
    a: 0,
    e: 'Pharmacy Council ethical standards mandate privacy, non-judgmental reproductive health counseling, and protection of confidential patient health records.',
  },
  {
    d: 'law_ethics',
    q: 'When calculating hospital pharmacy reorder thresholds using ABC-VEN inventory analysis, which category receives the strictest zero-stockout monitoring and emergency buffer allocation?',
    o: [
      'Category AV / Vital-High-Value medicines (e.g., IV artesunate, adrenaline, insulin, oxytocin, life-saving antidotes) essential for immediate survival',
      'Category CN (Non-essential low-cost consumables)',
      'Cosmetic dermatology moisturizers only',
      'Expired quarantine returns',
    ],
    a: 0,
    e: 'VEN (Vital, Essential, Non-essential) combined with ABC expenditure analysis ensures lifesaving Vital medicines never run out of stock regardless of budget pressures.',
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
  const shift = (questionIndex * 3 + 2) % 4;
  const rotated = options.map((_, idx) => options[(idx - shift + 4) % 4]);
  const newCorrect = (correctIndex + shift) % 4;
  return { options: rotated, correctIndex: newCorrect };
}

export function createGeneratedCardiometabolicMockTest(): AdminPracticeTest {
  const mixed = interleaveByDomain(RAW_QUESTIONS);
  const questions: AdminPracticeTestQuestion[] = mixed.map((item, idx) => {
    const { options, correctIndex } = rotateOptionsDeterministically(item.o, item.a, idx);
    return {
      id: `comp-exam2-q-${idx + 1}`,
      questionNumber: idx + 1,
      question: item.q,
      options,
      correctIndex,
      explanation: item.e,
    };
  });

  return {
    id: CARDIOMETABOLIC_MOCK_TEST_ID,
    title: 'Comprehensive Pharmacy Licensure Mock Exam II — Therapeutics, Law & Care',
    description:
      '64-question mixed-domain medium licensure exam integrating pharmacotherapy, pharmaceutical calculations, sterile & cold-chain practice, pharmacokinetics, OTC differential diagnosis, and Act 851/857 ethics.',
    sourceFileName: CARDIOMETABOLIC_MOCK_SOURCE_FILE,
    difficulty: 'medium',
    isPaid: true,
    creditCost: calculatePracticeTestCreditCost(questions.length, 'medium'),
    isTimed: true,
    timeLimitMinutes: 70,
    isPublished: true,
    questionCount: questions.length,
    createdAt: '2026-11-27T11:21:00Z',
    questions,
  };
}
