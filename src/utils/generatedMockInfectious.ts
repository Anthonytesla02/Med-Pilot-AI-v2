import type { AdminPracticeTest, AdminPracticeTestQuestion } from '../types/medpilot';
import { calculatePracticeTestCreditCost } from './testPricing.ts';

export const INFECTIOUS_MOCK_TEST_ID = 'stg-infectious-antimicrobial-mock';
export const INFECTIOUS_MOCK_SOURCE_FILE = 'stg-infectious-antimicrobial-mock.md';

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
  // Infectious Diseases & STG (6)
  {
    d: 'infectious',
    q: 'A 26-year-old woman at 9 weeks gestation presents with fever, chills, and microscopy-confirmed uncomplicated Plasmodium falciparum parasitemia. Under the Ghana STG, which oral antimalarial regimen is preferred in the first trimester?',
    o: [
      'Oral quinine plus clindamycin for 7 days (or artemether-lumefantrine if quinine is unavailable)',
      'Single-dose sulfadoxine-pyrimethamine',
      'Doxycycline 100 mg twice daily for 7 days',
      'Primaquine 30 mg daily for 14 days',
    ],
    a: 0,
    e: 'Ghana STG recommends oral quinine (with clindamycin when available) in first-trimester uncomplicated malaria; artemether-lumefantrine is an acceptable alternative where quinine is unavailable or poorly tolerated, while doxycycline and primaquine are contraindicated.',
  },
  {
    d: 'infectious',
    q: 'A 4-year-old boy weighing 16 kg is diagnosed with severe cerebral malaria (unrousable coma, blood glucose 2.1 mmol/L). What is the recommended initial parenteral antimalarial loading dose and route?',
    o: [
      'IV artesunate 3.0 mg/kg at 0, 12, and 24 hours (for children <20 kg)',
      'IV artesunate 1.2 mg/kg once daily',
      'Oral artemether-lumefantrine crushed via nasogastric tube only',
      'IV chloroquine 10 mg base/kg over 8 hours',
    ],
    a: 0,
    e: 'Updated Ghana STG and WHO guidelines specify IV/IM artesunate 3.0 mg/kg per dose at 0, 12, and 24 hours for children weighing under 20 kg (2.4 mg/kg for >=20 kg), alongside urgent dextrose correction for hypoglycemia.',
  },
  {
    d: 'infectious',
    q: 'A 38-year-old newly diagnosed HIV-positive man with pulmonary tuberculosis is initiated on standard RIPE therapy (rifampicin, isoniazid, pyrazinamide, ethambutol) plus TDF/3TC/DTG. How must dolutegravir (DTG) be adjusted during rifampicin co-therapy?',
    o: [
      'Increase dolutegravir from 50 mg once daily to 50 mg twice daily',
      'Halve dolutegravir to 25 mg once daily',
      'Switch tenofovir to zidovudine immediately',
      'Stop dolutegravir and maintain dual NRTI therapy alone',
    ],
    a: 0,
    e: 'Rifampicin potently induces UGT1A1 and CYP3A4, lowering dolutegravir exposure; Ghana HIV/TB guidelines require doubling dolutegravir to 50 mg twice daily until 2 weeks after rifampicin completion.',
  },
  {
    d: 'infectious',
    q: 'A 22-year-old male presents with purulent urethral discharge and dysuria 4 days after unprotected intercourse. Under Ghana STG syndromic management of urethral discharge, which dual regimen covers both Neisseria gonorrhoeae and Chlamydia trachomatis?',
    o: [
      'Cefixime 400 mg (or IM ceftriaxone 250–500 mg) single dose plus doxycycline 100 mg twice daily for 7 days (or azithromycin 1 g stat)',
      'Oral ciprofloxacin 500 mg single dose alone',
      'Metronidazole 2 g single dose plus fluconazole 150 mg',
      'Benzathine penicillin 2.4 MU IM single dose alone',
    ],
    a: 0,
    e: 'Due to high fluoroquinolone resistance in N. gonorrhoeae, Ghana STG pairs an extended-spectrum cephalosporin (ceftriaxone/cefixime) with doxycycline or azithromycin for empirical chlamydial co-coverage, plus partner notification.',
  },
  {
    d: 'infectious',
    q: 'A hospitalized patient develops profuse watery diarrhea 6 days after a 10-day course of clindamycin; stool toxin assay is positive for Clostridioides difficile. Which oral regimen is first-line?',
    o: [
      'Oral vancomycin 125 mg four times daily for 10 days (or fidaxomicin; oral metronidazole only if first-line unavailable in mild cases)',
      'Loperamide 4 mg stat then 2 mg after each loose stool alone',
      'IV vancomycin 1 g every 12 hours',
      'Oral ciprofloxacin 500 mg twice daily',
    ],
    a: 0,
    e: 'Oral vancomycin (or fidaxomicin) achieves high intraluminal colonic concentrations and superior cure rates over metronidazole; antimotility agents like loperamide alone risk toxic megacolon.',
  },
  {
    d: 'infectious',
    q: 'A 29-year-old nurse receives a needlestick injury from a patient with known HIV (viral load 45,000 copies/mL). Within what maximum window should HIV Post-Exposure Prophylaxis (PEP) ideally be initiated, and for how long is it taken?',
    o: [
      'As soon as possible, ideally within 2 hours and no later than 72 hours post-exposure, continued daily for 28 days',
      'Within 7 days post-exposure, continued for 14 days',
      'Within 14 days after baseline ELISA confirms seroconversion',
      'Single loading dose at 24 hours only',
    ],
    a: 0,
    e: 'HIV PEP (standard 3-drug regimen such as TDF/3TC + DTG) must be initiated urgently—ideally within hours and strictly within 72 hours—for a full 28-day course.',
  },

  // Cardiology & Anticoagulation (5)
  {
    d: 'cardio',
    q: 'A 54-year-old Ghanaian man without diabetes or chronic kidney disease has newly confirmed Stage 1 hypertension (average BP 152/94 mmHg). Under Ghana STG and African hypertension practice guidelines, which monotherapy or initial drug classes provide superior blood pressure lowering in patients of African ancestry?',
    o: [
      'A dihydropyridine calcium channel blocker (e.g., amlodipine) or a thiazide/thiazide-like diuretic (e.g., bendroflumethiazide/hydrochlorothiazide)',
      'Non-selective beta-blocker monotherapy (propranolol)',
      'Central alpha-agonist monotherapy (clonidine)',
      'Loop diuretic monotherapy (furosemide)',
    ],
    a: 0,
    e: 'Calcium channel blockers and thiazide-like/thiazide diuretics produce more consistent BP reduction and stroke protection as initial monotherapy in low-renin hypertension common in Black African populations.',
  },
  {
    d: 'cardio',
    q: 'Three weeks after starting lisinopril 10 mg daily, a patient reports an irritating, non-productive dry cough that disrupts sleep. What is the most appropriate pharmacotherapeutic substitution?',
    o: [
      'Switch lisinopril to an angiotensin II receptor blocker (ARB) such as losartan or valsartan',
      'Add dextromethorphan syrup nightly and maintain lisinopril',
      'Switch to ramipril 5 mg daily',
      'Substitute hydralazine without checking blood pressure',
    ],
    a: 0,
    e: 'ACE inhibitors block bradykinin degradation, causing a dry cough in up to 10–20% of patients; switching to an ARB avoids bradykinin accumulation while preserving RAAS blockade.',
  },
  {
    d: 'cardio',
    q: 'A 63-year-old man with heart failure with reduced ejection fraction (HFrEF, LVEF 30%) is taking lisinopril 20 mg daily and furosemide 40 mg daily. His HR is 82 bpm and he is euvolemic. Which beta-blockers have proven mortality benefit in chronic HFrEF?',
    o: [
      'Carvedilol, bisoprolol, or metoprolol succinate (sustained release)',
      'Atenolol or propranolol',
      'Labetalol or sotalol',
      'Esmolol oral solution',
    ],
    a: 0,
    e: 'Only carvedilol, bisoprolol, and extended-release metoprolol succinate (plus nebivolol in older trials) are guideline-proven to reduce mortality and hospitalization in HFrEF.',
  },
  {
    d: 'cardio',
    q: 'A 58-year-old man with chronic stable angina develops recurrent headache when taking isosorbide dinitrate 20 mg three times daily (08:00, 13:00, 18:00), and asks why his evening dose is not at 22:00. Why is an asymmetric dosing schedule with a 10–14 hour nitrate-free interval used?',
    o: [
      'To prevent nitrate tolerance by allowing vascular sulfhydryl groups and cGMP responsiveness to regenerate overnight',
      'To prevent fatal hyperkalemia during sleep',
      'Because nitrates are degraded by gastric acid after 20:00',
      'To minimize drug interactions with morning aspirin',
    ],
    a: 0,
    e: 'Continuous 24-hour nitrate exposure rapidly induces pharmacodynamic tolerance; scheduling a daily 10–14 hour nitrate-free period preserves anti-anginal efficacy.',
  },
  {
    d: 'cardio',
    q: 'A 46-year-old man with newly diagnosed venous thromboembolism (DVT) begins warfarin alongside therapeutic enoxaparin bridging. Why must enoxaparin overlap with warfarin for at least 5 days and until INR is >=2.0 for two consecutive days?',
    o: [
      'Warfarin initially depletes natural anticoagulant Proteins C and S faster than prothrombin (Factor II), causing a transient early hypercoagulable state',
      'Enoxaparin prevents warfarin intestinal malabsorption',
      'Warfarin takes 14 days to enter hepatocytes',
      'Enoxaparin directly activates Vitamin K epoxide reductase',
    ],
    a: 0,
    e: 'Protein C has a short half-life (~6–8 h) compared with Factor II (~60–72 h), creating a transient prothrombotic window during initial warfarin dosing that requires heparin/LMWH overlap.',
  },

  // Endocrinology & Obstetric/Maternal Care (5)
  {
    d: 'endocrine',
    q: 'At what estimated glomerular filtration rate (eGFR) threshold is metformin strictly contraindicated due to risk of metformin-associated lactic acidosis (MALA)?',
    o: [
      'eGFR <30 mL/min/1.73 m2 (do not initiate at 30–44 and reduce/reassess dose cautiously in that range)',
      'eGFR <90 mL/min/1.73 m2',
      'eGFR >120 mL/min/1.73 m2',
      'Metformin requires no renal adjustment at any eGFR',
    ],
    a: 0,
    e: 'Metformin is eliminated unchanged by the kidneys; it is contraindicated when eGFR falls below 30 mL/min/1.73 m2 and requires caution/dose limitation when eGFR is 30–44.',
  },
  {
    d: 'endocrine',
    q: 'A 60-year-old patient with type 2 diabetes, established atherosclerotic coronary artery disease, and HFrEF (LVEF 35%) has an HbA1c of 7.9% on metformin alone. Adding which oral antihyperglycemic agent provides proven cardiovascular mortality and heart failure hospitalization reduction independent of HbA1c lowering?',
    o: [
      'An SGLT2 inhibitor (e.g., empagliflozin or dapagliflozin)',
      'Pioglitazone',
      'Glimepiride',
      'Acarbose',
    ],
    a: 0,
    e: 'SGLT2 inhibitors reduce heart failure hospitalizations, CV death, and CKD progression; conversely, thiazolidinediones like pioglitazone cause fluid retention and are contraindicated in NYHA Class III–IV heart failure.',
  },
  {
    d: 'endocrine',
    q: 'Which basal insulin analog has a flat, peakless ~24-hour profile and must NEVER be mixed in the same syringe with regular or rapid-acting insulin because doing so alters its acidic pH-dependent precipitation kinetics?',
    o: [
      'Insulin glargine (Lantus)',
      'NPH (isophane) insulin',
      'Regular human insulin',
      'Biphasic 70/30 insulin',
    ],
    a: 0,
    e: 'Insulin glargine is formulated at acidic pH 4.0 and micro-precipitates in neutral subcutaneous tissue; mixing it in a syringe with neutral insulins disrupts its prolonged release profile.',
  },
  {
    d: 'endocrine',
    q: 'A 36-year-old woman with hypothyroidism is prescribed levothyroxine 75 mcg once daily, along with calcium carbonate and ferrous sulfate for prenatal anemia. What timing instruction ensures consistent levothyroxine absorption?',
    o: [
      'Take levothyroxine on an empty stomach with water 30–60 minutes before breakfast, and separate from iron or calcium supplements by at least 4 hours',
      'Take levothyroxine together with prenatal iron after breakfast',
      'Take levothyroxine only at noon with milk',
      'Double the levothyroxine dose on days iron is taken',
    ],
    a: 0,
    e: 'Food, coffee, soy, iron, calcium, and PPIs bind or alter gastric pH to reduce levothyroxine absorption; consistent fasting administration spaced >=4 hours from minerals keeps TSH stable.',
  },
  {
    d: 'endocrine',
    q: 'A 31-year-old woman at 26 weeks gestation develops gestational hypertension (BP 154/98 mmHg) without proteinuria. Which oral antihypertensives are safe and preferred during pregnancy?',
    o: [
      'Methyldopa, labetalol, or extended-release nifedipine',
      'Lisinopril or losartan',
      'Spironolactone plus hydrochlorothiazide',
      'Aliskiren',
    ],
    a: 0,
    e: 'Methyldopa, labetalol, and modified-release nifedipine are established pregnancy-safe antihypertensives; ACE inhibitors, ARBs, and direct renin inhibitors are teratogenic.',
  },

  // Respiratory & GI (5)
  {
    d: 'resp_gi',
    q: 'A 24-year-old woman with persistent asthma uses salbutamol (albuterol) inhaler 4–5 times weekly and wakes up twice weekly wheezing. Under updated GINA and modern asthma management principles, why is regular SABA-only treatment discouraged?',
    o: [
      'SABA-only therapy relieves bronchoconstriction temporarily without treating underlying airway inflammation, increasing severe exacerbation risk; adding an inhaled corticosteroid (ICS) is essential',
      'Salbutamol causes irreversible pulmonary fibrosis after 30 days',
      'SABA inhalers block mast cell stabilization completely',
      'Oral prednisolone daily is safer than inhaled corticosteroids',
    ],
    a: 0,
    e: 'Asthma is driven by chronic eosinophilic airway inflammation; ICS-containing controller or ICS-formoterol anti-inflammatory reliever therapy dramatically cuts severe exacerbations and asthma mortality.',
  },
  {
    d: 'resp_gi',
    q: 'How does inhalation technique fundamentally differ between a pressurized Metered-Dose Inhaler (pMDI) and a Dry Powder Inhaler (DPI) like a Turbuhaler or Diskus?',
    o: [
      'A pMDI requires slow, deep inhalation synchronized with actuation (or via spacer), whereas a DPI requires a quick, forceful, deep breath to de-aggregate and aerosolize the powder',
      'A pMDI requires forceful rapid suction while a DPI must be shaken for 30 seconds and inhaled slowly',
      'Both devices require attaching a valved holding spacer',
      'DPIs propel medication using HFA propellant gas',
    ],
    a: 0,
    e: 'pMDIs rely on pressurized propellant and slow steady inspiration (ideally with a spacer), while breath-actuated DPIs depend on rapid inspiratory flow generated by the patient.',
  },
  {
    d: 'resp_gi',
    q: 'A 65-year-old smoker with COPD (FEV1 48% predicted, frequent exacerbations) is prescribed tiotropium (LAMA) plus formoterol (LABA). Why must patients be cautioned never to swallow tiotropium HandiHaler capsules?',
    o: [
      'Capsules are designed solely for dry-powder inhalation puncture; swallowing provides poor oral absorption and no bronchodilation',
      'Swallowing tiotropium causes acute corrosive esophagitis',
      'Tiotropium capsules explode at gastric pH',
      'Swallowing converts tiotropium into atropine toxicity',
    ],
    a: 0,
    e: 'Quaternary ammonium LAMAs like tiotropium have minimal oral absorption and must be punctured and inhaled via their dry-powder device rather than swallowed.',
  },
  {
    d: 'resp_gi',
    q: 'A 41-year-old man with duodenal ulcer confirmed positive for Helicobacter pylori (no penicillin allergy) lives in an area with >15% clarithromycin resistance. Which first-line eradication regimen avoids clarithromycin resistance failure?',
    o: [
      'Bismuth quadruple therapy (PPI + bismuth subcitrate/subsalicylate + metronidazole + tetracycline for 10–14 days) or non-bismuth concomitant therapy',
      'PPI monotherapy for 8 weeks',
      'Amoxicillin plus omeprazole dual therapy for 5 days',
      'Ranitidine plus sucralfate for 14 days',
    ],
    a: 0,
    e: 'Where clarithromycin resistance exceeds 15%, guidelines favor 14-day bismuth quadruple therapy (or concomitant quadruple therapy) over standard clarithromycin triple therapy.',
  },
  {
    d: 'resp_gi',
    q: 'A patient with chronic hepatitis B co-infection (HBsAg-positive) is switched from TDF/3TC/DTG to a tenofovir-sparing ART regimen without checking hepatitis B serology. What serious complication can occur?',
    o: [
      'Severe acute-on-chronic hepatic flare of hepatitis B upon withdrawing both tenofovir and lamivudine',
      'Rapid clearance of hepatitis C RNA',
      'Immediate onset of Wilson disease',
      'Complete immunity against hepatitis A',
    ],
    a: 0,
    e: 'Tenofovir (TDF/TAF) and lamivudine/emtricitabine suppress HBV replication; abrupt withdrawal without another anti-HBV agent can trigger severe hepatitis B rebound flares.',
  },

  // Renal & Urology (4)
  {
    d: 'renal',
    q: 'A 50-year-old woman with chronic kidney disease stage 4 (eGFR 22 mL/min) has refractory fluid overload and pulmonary congestion despite hydrochlorothiazide 50 mg daily. Why is switching to a loop diuretic like furosemide or bumetanide necessary?',
    o: [
      'Most thiazide diuretics lose natriuretic efficacy when eGFR falls below ~30 mL/min, whereas loop diuretics remain effective even in advanced CKD (often requiring higher doses)',
      'Hydrochlorothiazide causes severe sodium retention in CKD',
      'Furosemide regenerates glomerular filtration barrier',
      'Loop diuretics act solely on collecting duct aquaporins',
    ],
    a: 0,
    e: 'Thiazides require adequate filtered load to reach the distal convoluted tubule and have limited fractional Na+ excretion; high-ceiling loop diuretics retain diuretic efficacy down to very low eGFR.',
  },
  {
    d: 'renal',
    q: 'Why is nitrofurantoin inappropriate for treating acute uncomplicated pyelonephritis in an adult woman presenting with flank pain and fever of 39.2°C?',
    o: [
      'It achieves therapeutic concentrations in bladder urine only, not in renal parenchyma or bloodstream',
      'It is inactivated by renal tubular secretion',
      'It lacks activity against Escherichia coli',
      'It causes immediate crystalline nephropathy at normal urine pH',
    ],
    a: 0,
    e: 'Nitrofurantoin concentrates solely in lower urinary tract urine and fails to achieve bactericidal levels in renal tissue or serum, making it strictly for lower UTI/cystitis.',
  },
  {
    d: 'renal',
    q: 'A 74-year-old man with benign prostatic hyperplasia (BPH) and orthostatic dizziness starts tamsulosin 0.4 mg daily. If he later schedules cataract surgery, what intraoperative syndrome must his ophthalmologist know about?',
    o: [
      'Intraoperative Floppy Iris Syndrome (IFIS) linked to alpha-1A adrenergic antagonism',
      'Acute angle-closure glaucoma reversal',
      'Retinal artery thrombosis',
      'Corneal calcific band keratopathy',
    ],
    a: 0,
    e: 'Selective alpha-1A blockers (especially tamsulosin) cause loss of iris dilator tone (IFIS) during cataract surgery even months after discontinuation, requiring surgeon pre-notification.',
  },
  {
    d: 'renal',
    q: 'A 58-year-old inpatient with CKD stage 4 (eGFR 24 mL/min) develops acute hyperphosphatemia (serum phosphate 2.3 mmol/L). When counseling on calcium acetate phosphate-binder tablets, when MUST each dose be taken?',
    o: [
      'Immediately with or right before every meal and snack so calcium binds dietary phosphate in the GI tract',
      'At bedtime on an empty stomach 4 hours after dinner',
      'First thing in the morning before drinking water',
      'Once weekly regardless of food intake',
    ],
    a: 0,
    e: 'Phosphate binders (calcium acetate, sevelamer, lanthanum) must mix with food in the gut lumen during meals to chelate ingested phosphate before absorption.',
  },

  // CNS, Psychiatry, Pain & Rheumatology/Sickle Cell (5)
  {
    d: 'cns_msk',
    q: 'A 23-year-old woman with juvenile myoclonic epilepsy and bipolar disorder plans to become pregnant next year. Her neurologist reviews sodium valproate 1000 mg/day. What strong safety rule governs valproate use in individuals of childbearing potential?',
    o: [
      'Avoid sodium valproate whenever possible due to ~10% major congenital malformation risk (neural tube defects) and up to 30–40% neurodevelopmental delay; transition safely to lamotrigine or levetiracetam with high-dose folic acid',
      'Double the valproate dose during the first trimester',
      'Substitute phenytoin as an equally teratogen-free alternative',
      'Stop all antiseizure medications abruptly upon positive pregnancy test',
    ],
    a: 0,
    e: 'Valproate carries the highest teratogenic and neurodevelopmental risk among antiseizure medicines; safer alternatives (lamotrigine, levetiracetam) and preconception folic acid 4–5 mg/day are strongly preferred.',
  },
  {
    d: 'cns_msk',
    q: 'A patient with gout presents with an intensely painful, swollen, erythematous first metatarsophalangeal joint (acute gout flare). Which medication should NOT be started or rapidly escalated during the acute flare unless already chronically established?',
    o: [
      'Allopurinol (urate-lowering therapy); rapid shifts in serum uric acid can prolong or worsen the acute attack—treat inflammation first with NSAID, colchicine, or prednisolone',
      'Oral prednisolone',
      'Naproxen',
      'Low-dose colchicine within 24 hours of onset',
    ],
    a: 0,
    e: 'Acute gout flares are treated with anti-inflammatories (NSAIDs, low-dose colchicine, or systemic/intra-articular steroids); starting allopurinol mid-flare mobilizes urate crystals and prolongs pain.',
  },
  {
    d: 'cns_msk',
    q: 'A 17-year-old girl with sickle cell disease (HbSS) experiences 4 painful vaso-occlusive crises requiring hospitalization over the past year. Which disease-modifying oral therapy increases fetal hemoglobin (HbF) and reduces crisis frequency and acute chest syndrome?',
    o: [
      'Hydroxyurea (hydroxycarbamide), titrated with regular CBC monitoring',
      'Chronic daily oral iron sulfate',
      'High-dose vitamin K1',
      'Aspirin 300 mg four times daily',
    ],
    a: 0,
    e: 'Hydroxyurea induces HbF production, reduces sickling and hemolysis, and lowers vaso-occlusive crises, acute chest syndrome, and transfusion requirements while monitoring neutrophils/platelets.',
  },
  {
    d: 'cns_msk',
    q: 'A 70-year-old man with Parkinson disease on carbidopa-levodopa 25/100 mg TID experiences severe nausea and is mistakenly prescribed metoclopramide 10 mg TID by an outpatient clinic. Why is metoclopramide contraindicated in Parkinson disease?',
    o: [
      'Metoclopramide crosses the blood-brain barrier and blocks central D2 dopamine receptors, acutely worsening parkinsonian rigidity and bradykinesia',
      'Metoclopramide rapidly degrades levodopa in the bloodstream',
      'Metoclopramide induces severe serotonin deficiency',
      'Metoclopramide causes permanent tardive elevation of dopamine',
    ],
    a: 0,
    e: 'Central dopamine antagonists (metoclopramide, haloperidol, prochlorperazine) counteract levodopa and exacerbate parkinsonism; peripheral domperidone (with QTc caution) or ondansetron is preferred.',
  },
  {
    d: 'cns_msk',
    q: 'A 32-year-old woman with moderate major depressive disorder starting sertraline 50 mg daily asks when she will feel full antidepressant benefit. What realistic timeline should the pharmacist set?',
    o: [
      'Initial sleep/energy improvements may appear in 1–2 weeks, but full mood response typically takes 4–6 (up to 8) weeks; avoid abrupt stopping due to discontinuation symptoms',
      'Full remission occurs within 48 hours if taken with dinner',
      'Take sertraline only on anxious days ("as needed")',
      'Stop sertraline after 14 days as soon as mood lifts slightly',
    ],
    a: 0,
    e: 'SSRIs require 4–6 weeks for full therapeutic antidepressant effect, must be taken daily (not PRN), and require gradual tapering after >=6–12 months of stability to prevent discontinuation syndrome.',
  },

  // OTC Triage, Ophthalmology, ENT & Dermatology (5)
  {
    d: 'otc_derm',
    q: 'A 45-year-old man with open-angle glaucoma is prescribed latanoprost 0.005% ophthalmic drops one drop in each eye at bedtime. Which characteristic cosmetic side effects should be disclosed before starting therapy?',
    o: [
      'Gradual darkening of iris pigmentation (especially mixed-color irides), periocular skin darkening, and lengthening/thickening of eyelashes',
      'Immediate pupil constriction to pinpoint size lasting 24 hours',
      'Permanent yellow corneal staining',
      'Severe systemic bradycardia and bronchospasm in all patients',
    ],
    a: 0,
    e: 'Prostaglandin F2-alpha analogs (latanoprost, bimatoprost, travoprost) increase uveoscleral outflow effectively once nightly but commonly cause eyelash growth and irreversible iris darkening; systemic beta-blocker risks apply to timolol.',
  },
  {
    d: 'otc_derm',
    q: 'A 34-year-old patient asks for xylometazoline 0.1% nasal spray for severe perennial allergic rhinitis and reports using a bottle nonstop for 3 weeks, with worsening nasal blockage whenever the spray wears off. What condition has developed?',
    o: [
      'Rhinitis medicamentosa (rebound nasal congestion from prolonged topical alpha-agonist use beyond 5–7 days); switch to saline spray and an intranasal corticosteroid',
      'Bacterial rhinosinusitis requiring oral vancomycin',
      'Nasal septal carcinoma',
      'Systemic cholinergic hypersensitivity',
    ],
    a: 0,
    e: 'Topical decongestants (oxymetazoline, xylometazoline) trigger tachyphylaxis and rebound mucosal vasodilation if used longer than 5–7 consecutive days; discontinue gradually/switch to intranasal steroids and saline.',
  },
  {
    d: 'otc_derm',
    q: 'A mother brings her 5-year-old daughter with discrete honey-colored crusted sores around the nostrils and mouth that spread locally over 3 days (localized non-bullous impetigo). Which topical antibacterial is first-line?',
    o: [
      'Topical mupirocin 2% ointment (or fusidic acid cream) applied 3 times daily for 5–7 days after gentle crust removal',
      'Hydrocortisone 1% cream monotherapy',
      'Topical clotrimazole 1% cream',
      'Oral ciprofloxacin suspension',
    ],
    a: 0,
    e: 'Localized mild impetigo (S. aureus / S. pyogenes) responds best to topical mupirocin or fusidic acid; topical corticosteroids worsen infection, and widespread/bullous lesions warrant oral flucloxacillin or cephalexin.',
  },
  {
    d: 'otc_derm',
    q: 'A young adult presents to a community pharmacy requesting OTC eye drops for a painfully red, photophobic left eye with blurred vision and a history of sleeping in soft contact lenses. What is the pharmacist’s ONLY safe action?',
    o: [
      'Refer urgently to an ophthalmologist/hospital same-day for suspected infectious keratitis (potentially Pseudomonas) and advise removing contact lenses immediately without dispensing steroid drops',
      'Dispense dexamethasone-chloramphenicol eye drops for 7 days',
      'Recommend warm tea bag compresses and artificial tears for 1 week',
      'Supply oral ketoconazole tablets',
    ],
    a: 0,
    e: 'Red eye with pain, photophobia, visual blurring, or contact lens wear are ocular red flags; topical steroids can accelerate corneal perforation in keratitis/herpes simplex.',
  },
  {
    d: 'otc_derm',
    q: 'An 18-year-old woman with moderate inflammatory acne vulgaris is initiated on topical benzoyl peroxide 5% gel plus adapalene 0.1% gel. What practical counseling prevents irritation and bleaching mishaps?',
    o: [
      'Apply a thin pea-sized layer at night starting every other night, expect 6–8 weeks for visible clearance, use daily sunscreen, and note benzoyl peroxide bleaches hair and colored fabrics',
      'Scrub vigorously with alcohol wipes before layering thick gel every 4 hours',
      'Stop immediately if mild dryness appears on day 3',
      'Apply adapalene directly inside the lower eyelids',
    ],
    a: 0,
    e: 'Gradual retinoid/BPO titration minimizes retinoid dermatitis, daily non-comedogenic moisturizer + SPF protects sensitized skin, and patients must know BPO permanently bleaches towels/pillowcases.',
  },

  // Pharmaceutical Calculations (5)
  {
    d: 'calc',
    q: 'A prescriber orders amoxicillin oral suspension 45 mg/kg/day divided every 12 hours for a child weighing 20 kg. The dispensary stocks amoxicillin 250 mg/5 mL suspension. How many milliliters should the parent give per dose?',
    o: [
      '4.5 mL every 12 hours',
      '9.0 mL every 12 hours',
      '18.0 mL every 12 hours',
      '6.0 mL every 12 hours',
    ],
    a: 1,
    e: 'Total daily dose = 45 mg/kg × 20 kg = 900 mg/day. Each 12-hourly dose = 900 / 2 = 450 mg. At 50 mg/mL (250 mg/5 mL), volume per dose = 450 ÷ 50 = 9.0 mL.',
  },
  {
    d: 'calc',
    q: 'A hospital ward needs 400 mL of 10% w/v salicylic acid lotion prepared by mixing 25% w/v stock lotion and 5% w/v base lotion. How many milliliters of the 25% stock are required?',
    o: [
      '100 mL',
      '150 mL',
      '200 mL',
      '80 mL',
    ],
    a: 0,
    e: 'Using alligation alternate: parts of 25% = |10 − 5| = 5; parts of 5% = |25 − 10| = 15 (total 20 parts). Volume of 25% stock = (5 / 20) × 400 mL = 100 mL (plus 300 mL of 5% lotion).',
  },
  {
    d: 'calc',
    q: 'An IV infusion of 500 mL normal saline is ordered to run over 4 hours using a standard adult macrodrip set rated at 20 drops/mL. What drop rate (drops/minute) should the nurse set?',
    o: [
      '21 drops/min',
      '42 drops/min',
      '63 drops/min',
      '84 drops/min',
    ],
    a: 1,
    e: 'Time = 4 × 60 = 240 min. Drop rate = (500 mL × 20 drops/mL) / 240 min = 10,000 / 240 = 41.67 ≈ 42 drops/min.',
  },
  {
    d: 'calc',
    q: 'How many grams of potassium permanganate crystals are required to prepare 2.5 liters of a 1:5,000 w/v antiseptic soak solution?',
    o: [
      '0.25 g',
      '0.50 g',
      '1.25 g',
      '5.00 g',
    ],
    a: 1,
    e: '1:5,000 w/v means 1 g in 5,000 mL (5 L). For 2,500 mL (2.5 L), required mass = 2,500 / 5,000 = 0.50 g.',
  },
  {
    d: 'calc',
    q: 'A patient takes oral prednisolone on a tapering schedule: 30 mg daily for 4 days, then 20 mg daily for 4 days, then 10 mg daily for 4 days, then 5 mg daily for 4 days. Using 5 mg scored tablets, how many tablets must be dispensed for the entire 16-day taper?',
    o: [
      '46 tablets',
      '52 tablets',
      '60 tablets',
      '65 tablets',
    ],
    a: 1,
    e: 'Total mg = (30×4) + (20×4) + (10×4) + (5×4) = 120 + 80 + 40 + 20 = 260 mg. At 5 mg/tablet, 260 ÷ 5 = 52 tablets.',
  },

  // Clinical Pharmacokinetics & TDM Basics (4)
  {
    d: 'pk_tdm',
    q: 'When collecting a blood sample to check a steady-state vancomycin trough concentration in an adult receiving IV vancomycin 1 g every 12 hours (normal renal function), when should the trough level be drawn?',
    o: [
      'Within 30 minutes immediately BEFORE the 4th dose (after 3 doses have been administered)',
      '30 minutes after the very first dose ends',
      'Exactly 2 hours after the 2nd dose',
      'At any random time during the first infusion',
    ],
    a: 0,
    e: 'Steady state is typically reached after 4–5 half-lives (~30–36 hours in normal renal function); drawing the trough immediately (<30 min) prior to the 4th scheduled dose accurately reflects steady-state trough exposure.',
  },
  {
    d: 'pk_tdm',
    q: 'An oral drug has an oral bioavailability (F) of 50% (0.50) primarily due to extensive hepatic first-pass metabolism. If the intravenous maintenance dose is 100 mg every 8 hours, what oral dose achieves equivalent systemic AUC?',
    o: [
      '50 mg orally every 8 hours',
      '100 mg orally every 8 hours',
      '200 mg orally every 8 hours',
      '400 mg orally every 8 hours',
    ],
    a: 2,
    e: 'Oral Dose = IV Dose / F = 100 mg / 0.50 = 200 mg orally every 8 hours to match systemic drug exposure.',
  },
  {
    d: 'pk_tdm',
    q: 'Why does sublingual glyceryl trinitrate (nitroglycerin) relieve acute angina within 2–3 minutes whereas swallowed nitroglycerin tablets have almost negligible acute anti-anginal effect?',
    o: [
      'Sublingual venous drainage enters the superior vena cava directly, bypassing nearly complete hepatic first-pass metabolism in the portal circulation',
      'Salivary amylase activates nitroglycerin only under the tongue',
      'Gastric hydrochloric acid oxidizes nitroglycerin into nitric oxide gas',
      'Swallowed nitroglycerin binds irreversibly to bile salts',
    ],
    a: 0,
    e: 'Oral nitroglycerin undergoes >90% hepatic first-pass denitration; sublingual absorption bypasses portal hepatic extraction directly into systemic circulation.',
  },
  {
    d: 'pk_tdm',
    q: 'A drug follows first-order elimination with a plasma half-life of 8 hours. After a single IV bolus gives a peak plasma concentration of 40 mg/L, what concentration remains 24 hours later?',
    o: [
      '20 mg/L',
      '10 mg/L',
      '5 mg/L',
      '2.5 mg/L',
    ],
    a: 2,
    e: '24 hours / 8 hours = 3 half-lives. Concentration halves 3 times: 40 -> 20 -> 10 -> 5 mg/L.',
  },

  // Toxicology, ADRs & Drug Interactions (4)
  {
    d: 'tox_ddi',
    q: 'A patient on linezolid 600 mg twice daily for MRSA osteomyelitis asks about starting sertraline for depression. What potentially life-threatening interaction must the pharmacist warn against?',
    o: [
      'Serotonin syndrome due to linezolid reversible monoamine oxidase (MAO) inhibition',
      'QTc shortening and ventricular fibrillation',
      'Acute hyperkalemia via aldosterone blockade',
      'Severe hypoglycemia from CYP2C9 induction',
    ],
    a: 0,
    e: 'Linezolid is a weak, reversible non-selective MAO inhibitor; combining it with SSRIs, SNRIs, or TCAs can precipitate serotonin syndrome (clonus, hyperreflexia, agitation, hyperthermia).',
  },
  {
    d: 'tox_ddi',
    q: 'A 44-year-old woman on fluconazole 200 mg daily for esophageal candidiasis takes simvastatin 40 mg nightly and develops diffuse myalgia and dark tea-colored urine. What mechanism explains this reaction?',
    o: [
      'Fluconazole inhibits CYP3A4 (and CYP2C9), raising simvastatin systemic levels and triggering rhabdomyolysis',
      'Simvastatin chelates fluconazole in the bile duct',
      'Fluconazole induces UDP-glucuronosyltransferase',
      'Simvastatin converts fluconazole into amphotericin',
    ],
    a: 0,
    e: 'Azole antifungals inhibit CYP3A4 metabolism of simvastatin and atorvastatin, markedly elevating plasma statin concentrations and risk of myopathy/rhabdomyolysis.',
  },
  {
    d: 'tox_ddi',
    q: 'A patient treated in the emergency room for accidental opioid overdose receives IV naloxone 0.4 mg and rapidly regains consciousness and normal breathing. Why must the patient remain under close observation for several hours afterward, especially after methadone or extended-release opioids?',
    o: [
      'Naloxone has a shorter elimination half-life (~30–90 minutes) than most opioids, so recurrent respiratory depression ("renarcotization") can occur when naloxone wears off',
      'Naloxone converts morphine into heroin metabolites after 2 hours',
      'Naloxone permanently blocks liver enzymes for 48 hours',
      'Delayed naloxone-induced anaphylaxis occurs routinely at hour 4',
    ],
    a: 0,
    e: 'Because naloxone duration of action is much shorter than long-acting opioids, patients require continuous respiratory monitoring and repeat boluses or continuous naloxone infusion if sedation recurs.',
  },
  {
    d: 'tox_ddi',
    q: 'Which antimicrobial combination is contraindicated in a newborn diagnosed with glucose-6-phosphate dehydrogenase (G6PD) deficiency due to acute hemolytic anemia risk?',
    o: [
      'Co-trimoxazole (sulfamethoxazole-trimethoprim)',
      'Amoxicillin-clavulanate',
      'Cefuroxime',
      'Azithromycin',
    ],
    a: 0,
    e: 'Sulfonamides such as sulfamethoxazole trigger oxidative hemolysis and kernicterus risk in G6PD-deficient neonates and should be avoided.',
  },

  // Pharmaceutics, Dosage Forms & Cold Chain (4)
  {
    d: 'pharmaceutics',
    q: 'Why must enteric-coated omeprazole capsules or mesalazine delayed-release tablets NOT be crushed or chewed prior to swallowing (unless specified as sprinkle pellets mixed into applesauce without chewing)?',
    o: [
      'Crushing destroys the acid-resistant polymer coating, exposing acid-labile drug (e.g., omeprazole) to gastric acid degradation or releasing colonic drugs prematurely in the stomach',
      'Crushing converts omeprazole into an irreversible H2-blocker',
      'Enteric polymers become explosive in saliva',
      'Chewing slows absorption solely by increasing salivary pH to 12',
    ],
    a: 0,
    e: 'Enteric coatings protect acid-unstable active ingredients (PPIs) from gastric destruction or target distal ileum/colon release (mesalazine, sulfasalazine); crushing destroys targeted delivery.',
  },
  {
    d: 'pharmaceutics',
    q: 'How should parenteral artesunate powder (60 mg vial) be reconstituted and diluted prior to slow intravenous bolus administration in a district hospital?',
    o: [
      'Reconstitute with 1 mL of 5% sodium bicarbonate, then dilute with 5 mL of 0.9% sodium chloride or 5% dextrose',
      'Reconstitute directly with 10 mL of sterile water for injection only',
      'Dilute directly in 500 mL of Ringer lactate without bicarbonate',
      'Mix with 5% sodium bicarbonate and administer undiluted via rapid push',
    ],
    a: 0,
    e: 'Artesunate powder is poorly water-soluble and must first be dissolved in the supplied 1 mL 5% sodium bicarbonate ampoule, shaken until clear, and then diluted with 5 mL normal saline or 5% dextrose for slow IV injection.',
  },
  {
    d: 'pharmaceutics',
    q: 'A patient using an unopened box of insulin pens asks how to store spare pens versus the pen currently in use. What is the correct pharmacist instruction?',
    o: [
      'Refrigerate unopened pens at 2°C–8°C (never freeze); keep the pen in use at room temperature (<25–30°C) away from direct heat/sunlight for up to 28 days (product-specific)',
      'Store all insulin pens in the freezer compartment until needed',
      'Refrigerate the active pen immediately after every single injection and discard unused pens after 7 days',
      'Leave spare pens on a sunny windowsill to prevent crystallization',
    ],
    a: 0,
    e: 'Unopened insulin stays refrigerated (2°C–8°C) until expiry; freezing destroys protein structure, whereas in-use pens are kept at cool room temperature (usually ~28 days) to minimize injection sting.',
  },
  {
    d: 'pharmaceutics',
    q: 'After reconstituting an oral amoxicillin-clavulanate dry powder suspension with purified water at a community pharmacy in Accra, what storage and beyond-use counseling must be given?',
    o: [
      'Shake well before each measured dose, store refrigerated (2°C–8°C) in tightly closed bottle, and discard any unused portion after 7 days (or product-labeled 7–10 days) because clavulanate hydrolyzes rapidly',
      'Keep in the car glovebox for up to 6 months',
      'Freeze the bottle overnight between doses',
      'Use until the printed dry-powder expiry date 2 years later',
    ],
    a: 0,
    e: 'Beta-lactamase inhibitor clavulanate is highly moisture- and heat-labile once reconstituted; refrigeration and a strict 7-day discard window preserve antibacterial potency.',
  },

  // Ghana Pharmacy Law (Act 857/851), Ethics & Inventory (4)
  {
    d: 'law_ethics',
    q: 'In a hospital pharmacy store following First-Expired, First-Out (FEFO) inventory control, two cartons of ceftriaxone 1 g vials sit on the shelf: Carton A arrived last week and expires in 4 months; Carton B arrived 6 months ago and expires in 14 months. Which carton should be issued to the wards first?',
    o: [
      'Carton A (4-month expiry) must be issued first under FEFO to prevent drug expiry waste on the shelf',
      'Carton B (14-month expiry) strictly under FIFO regardless of expiry',
      'Hold both cartons until both expire simultaneously',
      'Split doses randomly between both cartons without recording batch numbers',
    ],
    a: 0,
    e: 'Pharmaceutical inventory prioritizes FEFO (First-Expired, First-Out) over simple FIFO so short-dated batches are used safely before expiration.',
  },
  {
    d: 'law_ethics',
    q: 'Under Ghana’s Health Professions Regulatory Bodies Act, 2013 (Act 857), what distinguishes the legal scope of a licensed retail Pharmacy from an Over-The-Counter Medicine Seller (OTCMS)?',
    o: [
      'A retail Pharmacy operates under a registered pharmacist and may dispense Class A/B/C medicines, whereas an OTCMS is restricted to approved Class C (non-prescription) medicines and specific public health items',
      'Both pharmacies and OTCMS shops may dispense Class B oral fluoroquinolones without restriction',
      'An OTCMS may dispense narcotic analgesics if located more than 10 km from a hospital',
      'Only the Food and Drugs Authority licenses individual pharmacy technicians and OTCMS premises',
    ],
    a: 0,
    e: 'Act 857 Part IV vests pharmacy and OTCMS licensing in the Pharmacy Council and confines OTCMS facilities strictly to Class C over-the-counter medicines rather than Class B POMs or Class A narcotics.',
  },
  {
    d: 'law_ethics',
    q: 'A patient notices skin flushing and severe bronchospasm 20 minutes after taking a newly marketed oral antibiotic dispensed from your pharmacy. Which national reporting pathway should the pharmacist submit an Individual Case Safety Report (ADR report) to?',
    o: [
      'The Ghana Food and Drugs Authority (FDA) National Pharmacovigilance Centre (e.g., via the FDA ADR / Blue Form or MedSafety app)',
      'Only the local municipal assembly sanitation office',
      'The Pharmacy Council premises renewal portal without notifying the FDA',
      'Private social media patient forums exclusively',
    ],
    a: 0,
    e: 'Under the Public Health Act, 2012 (Act 851 Part VII), suspected adverse drug reactions and product quality defects are reported promptly to the Ghana FDA Pharmacovigilance system.',
  },
  {
    d: 'law_ethics',
    q: 'A community pharmacist receives a valid prescription for 30 tablets of diazepam 5 mg (Class A / controlled psychotropic), but only 15 tablets are currently in stock. What is the legally and ethically sound dispensing action if the patient agrees to an "owing" balance?',
    o: [
      'Dispense 15 tablets with an accurate partial-fill label, record the exact partial issue in the controlled register and on the prescription, issue a clear owing note, and supply the remaining 15 within validity without exceeding 30 total',
      'Give 15 tablets of diazepam plus 15 tablets of alprazolam automatically as a substitute',
      'Enter all 30 tablets as dispensed in the register today and hand over the remaining 15 informally later',
      'Keep the prescription without giving any receipt or documentation',
    ],
    a: 0,
    e: 'Controlled drug registers must reflect exact physical stock movements on the day supplied; partial supplies require exact register entries, clear patient owing documentation, and strict compliance with prescription validity limits.',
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

export function createGeneratedInfectiousMockTest(): AdminPracticeTest {
  const mixed = interleaveByDomain(RAW_QUESTIONS);
  const questions: AdminPracticeTestQuestion[] = mixed.map((item, idx) => {
    const { options, correctIndex } = rotateOptionsDeterministically(item.o, item.a, idx);
    return {
      id: `comp-exam1-q-${idx + 1}`,
      questionNumber: idx + 1,
      question: item.q,
      options,
      correctIndex,
      explanation: item.e,
    };
  });

  return {
    id: INFECTIOUS_MOCK_TEST_ID,
    title: 'Comprehensive Pharmacy Licensure Mock Exam I — Clinical, Dispensing & STG',
    description:
      '56-question multi-topic medium licensure exam spanning Ghana STG infectious & chronic care, calculations, OTC triage, pharmaceutics, pharmacokinetics, toxicology, and Act 857 pharmacy law.',
    sourceFileName: INFECTIOUS_MOCK_SOURCE_FILE,
    difficulty: 'medium',
    isPaid: true,
    creditCost: calculatePracticeTestCreditCost(questions.length, 'medium'),
    isTimed: true,
    timeLimitMinutes: 60,
    isPublished: true,
    questionCount: questions.length,
    createdAt: '2026-11-27T11:20:00Z',
    questions,
  };
}
