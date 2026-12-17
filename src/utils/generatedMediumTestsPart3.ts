import type { AdminPracticeTest } from '../types/medpilot';
import {
  buildMediumUntimedPracticeTest,
  type MediumTestQuestionSpec,
} from './generatedMediumTestsHelpers.ts';

export const MEDIUM_TEST_5_ID = 'med-medium-untimed-calc-law';
export const MEDIUM_TEST_5_SOURCE = 'med-medium-untimed-calc-law.md';

const CALC_LAW_SPECS: ReadonlyArray<MediumTestQuestionSpec> = [
  {
    q: 'How many milligrams of potassium permanganate are required to prepare 500 mL of a 1:5,000 (w/v) dermatological soak solution?',
    o: ['100 mg', '500 mg', '50 mg', '1,000 mg'],
    e: '1:5,000 (w/v) equals 1 g in 5,000 mL. For 500 mL: (1 g / 5,000 mL) × 500 mL = 0.1 g = 100 mg.',
  },
  {
    q: 'A prescription requests 240 mL of a 1:800 (w/v) benzalkonium chloride solution. You have a 20% (w/v) stock concentrate. How many milliliters of the 20% concentrate are required?',
    o: ['1.5 mL', '3.0 mL', '15.0 mL', '0.3 mL'],
    e: '1:800 w/v = 0.125% w/v. Required solute = 240 mL / 800 = 0.3 g. Volume of 20% (0.2 g/mL) stock = 0.3 g / 0.2 g/mL = 1.5 mL.',
  },
  {
    q: 'Using alligation, in what parts should 25% (w/w) zinc oxide ointment and plain white soft paraffin (0%) be mixed to compound a 10% (w/w) zinc oxide ointment?',
    o: [
      '2 parts of 25% ointment to 3 parts of white soft paraffin (total 5 parts)',
      '3 parts of 25% ointment to 2 parts of white soft paraffin',
      '1 part of 25% ointment to 4 parts of white soft paraffin',
      '1 part of 25% ointment to 2 parts of white soft paraffin',
    ],
    e: 'Alligation alternate: 25% against target 10% gives 10 - 0 = 10 parts of 25%; 0% against target 10% gives 25 - 10 = 15 parts of 0%. Ratio 10:15 simplifies to 2:3.',
  },
  {
    q: 'If you need 150 g of the 10% (w/w) zinc oxide ointment compounded from 25% ointment (2 parts) and white soft paraffin (3 parts), how many grams of the 25% ointment are needed?',
    o: ['60 g', '90 g', '40 g', '75 g'],
    e: '25% ointment makes up 2/(2+3) = 2/5 of 150 g = 60 g (plus 90 g white soft paraffin).',
  },
  {
    q: 'A hospital pharmacy must compound 400 g of a 15% (w/w) cream by mixing a 30% (w/w) stock cream with a 5% (w/w) cream. How many grams of the 30% cream are needed?',
    o: ['160 g', '240 g', '200 g', '120 g'],
    e: 'By alligation: parts of 30% = 15 - 5 = 10; parts of 5% = 30 - 15 = 15. Total parts = 25 (ratio 2:3). Grams of 30% = (10/25) × 400 g = 160 g.',
  },
  {
    q: 'A pediatric ward orders an intravenous dopamine infusion at 5 mcg/kg/min for an infant weighing 8 kg. Using a concentration of 400 mg in 250 mL D5W (1,600 mcg/mL), what infusion pump rate (mL/hr) delivers this dose?',
    o: ['1.5 mL/hr', '3.0 mL/hr', '0.75 mL/hr', '6.0 mL/hr'],
    e: 'Dose/min = 5 mcg/kg/min × 8 kg = 40 mcg/min = 2,400 mcg/hr. Concentration = 400,000 mcg / 250 mL = 1,600 mcg/mL. Rate = 2,400 / 1,600 = 1.5 mL/hr.',
  },
  {
    q: 'An adult (weight 75 kg) receives 1 liter of 0.9% sodium chloride ordered over 8 hours via a macro-drip administration set calibrated at 20 drops/mL. What is the correct drip rate in drops/minute (rounded to nearest whole drop)?',
    o: ['42 drops/min', '21 drops/min', '63 drops/min', '31 drops/min'],
    e: 'Drip rate = (1,000 mL × 20 drops/mL) / (8 hr × 60 min/hr) = 20,000 / 480 = 41.67 ≈ 42 drops/min.',
  },
  {
    q: 'A patient requires 12 mg of IV dexamethasone every 8 hours using vials labeled 4 mg/mL (2 mL per vial). How many milliliters are drawn up per dose?',
    o: ['3 mL (using 1.5 vials / 2 vials stocked)', '1.5 mL', '6 mL', '2 mL'],
    e: 'Volume = Desired dose / Concentration = 12 mg / (4 mg/mL) = 3 mL per dose.',
  },
  {
    q: 'A prescription reads: "Erythromycin suspension 250 mg PO q6h x 7 days." The pharmacy stocks erythromycin 125 mg/5 mL in 100 mL bottles. How many 100 mL bottles must be dispensed to complete the full 7-day course?',
    o: [
      '3 bottles (280 mL total needed)',
      '2 bottles (200 mL total needed)',
      '1 bottle (100 mL total needed)',
      '4 bottles (400 mL total needed)',
    ],
    e: 'Daily dose = 4 × 250 mg = 1,000 mg/day = 40 mL/day. Over 7 days = 280 mL total -> dispense 3 × 100 mL bottles (300 mL) and instruct discarding any excess after completion.',
  },
  {
    q: 'How many millimoles (mmol) of sodium ions (Na+, MW = 23; NaCl MW = 58.5) are present in a single 500 mL infusion bag of 0.9% (w/v) sodium chloride?',
    o: ['77 mmol', '154 mmol', '38.5 mmol', '308 mmol'],
    e: '0.9% w/v NaCl in 500 mL = 4.5 g NaCl. Moles = 4.5 g / 58.5 g/mol = 0.0769 mol = 76.9 ≈ 77 mmol Na+ (154 mmol/L).',
  },
  {
    q: 'A compounding pharmacist needs to prepare 60 mL of an oral suspension containing 15 mg/mL using commercially available 50 mg tablets. How many 50 mg tablets are required?',
    o: ['18 tablets', '12 tablets', '20 tablets', '9 tablets'],
    e: 'Total drug needed = 60 mL × 15 mg/mL = 900 mg. Number of 50 mg tablets = 900 mg / 50 mg = 18 tablets.',
  },
  {
    q: 'If a parenteral nutrition bag contains 20 mEq of potassium chloride (MW KCl = 74.5) in 1,000 mL, how many milligrams of KCl are in the bag?',
    o: ['1,490 mg (1.49 g)', '745 mg', '2,980 mg', '149 mg'],
    e: 'KCl valence = 1, so 1 mEq = 1 mmol = 74.5 mg. 20 mEq × 74.5 mg/mEq = 1,490 mg.',
  },
  {
    q: 'An oncology dose of carboplatin is ordered at 120 mg/m2 for a patient whose height is 170 cm and weight is 68 kg. Using the Mosteller BSA formula [sqrt((height_cm × weight_kg) / 3600)], what is the approximate BSA and dose?',
    o: ['BSA ≈ 1.79 m2; dose ≈ 215 mg', 'BSA ≈ 1.40 m2; dose ≈ 168 mg', 'BSA ≈ 2.25 m2; dose ≈ 270 mg', 'BSA ≈ 1.15 m2; dose ≈ 138 mg'],
    e: 'BSA = sqrt((170 × 68) / 3600) = sqrt(11560 / 3600) = sqrt(3.211) ≈ 1.79 m2. Dose = 120 mg/m2 × 1.79 m2 ≈ 215 mg.',
  },
  {
    q: 'What is the Cockcroft-Gault estimated creatinine clearance (CrCl) for a 68-year-old FEMALE weighing 60 kg with serum creatinine 1.5 mg/dL (using 0.85 female factor)?',
    o: ['34 mL/min', '40 mL/min', '48 mL/min', '28 mL/min'],
    e: 'CrCl (male) = [(140 - 68) × 60] / (72 × 1.5) = (72 × 60) / 108 = 40 mL/min. Multiply by 0.85 for female = 34 mL/min.',
  },
  {
    q: 'A patient\'s serum creatinine is reported in SI units as 132.6 micromol/L. Using the standard conversion factor (1 mg/dL = 88.4 micromol/L), what is the value in mg/dL?',
    o: ['1.5 mg/dL', '1.0 mg/dL', '2.0 mg/dL', '0.75 mg/dL'],
    e: '132.6 micromol/L ÷ 88.4 = 1.5 mg/dL.',
  },
  {
    q: 'A sterile saline solution has a freezing-point depression matching 0.9% w/v NaCl (sodium chloride equivalent E for lidocaine HCl = 0.22). How much NaCl is needed to make 100 mL of 1% (w/v) lidocaine HCl solution isotonic?',
    o: ['0.68 g NaCl', '0.90 g NaCl', '0.22 g NaCl', '1.12 g NaCl'],
    e: '100 mL of 0.9% NaCl needs 0.90 g NaCl equivalent. 1 g lidocaine HCl contributes 1 g × 0.22 = 0.22 g NaCl eq. Remaining NaCl required = 0.90 - 0.22 = 0.68 g.',
  },
  {
    q: 'A drug follows first-order elimination with an elimination rate constant (k) of 0.1155 hr^-1. What is its elimination half-life (t1/2)?',
    o: ['6 hours', '3 hours', '12 hours', '8.7 hours'],
    e: 'For first-order kinetics, t1/2 = 0.693 / k = 0.693 / 0.1155 = 6.0 hours.',
  },
  {
    q: 'A patient receives an oral antibiotic with a half-life of 8 hours on a regular every-8-hour schedule without a loading dose. Approximately how many hours are required to reach >90–95% of steady-state plasma concentrations?',
    o: ['32–40 hours (4–5 half-lives)', '8 hours (1 half-life)', '16 hours (2 half-lives)', '80 hours (10 half-lives)'],
    e: 'Steady state depends solely on half-life: ~50% at 1 t1/2, ~75% at 2 t1/2, ~87.5% at 3 t1/2, ~94% at 4 t1/2, and ~97% at 5 t1/2 (4–5 × 8 h = 32–40 hours).',
  },
  {
    q: 'A weak acidic drug (pKa = 4.4) is in gastric juice at pH 2.4. Using the Henderson-Hasselbalch relationship, approximately what ratio of ionized to unionized drug exists, and which state dominates absorption?',
    o: [
      'Unionized:ionized ratio is 100:1 (log([A-]/[HA]) = 2.4 - 4.4 = -2 -> 1% ionized, 99% unionized), favoring passive lipophilic diffusion',
      'Ionized:unionized ratio is 100:1 (99% ionized)',
      'Exactly 50% ionized and 50% unionized',
      '1000:1 ionized completely blocking absorption',
    ],
    e: 'For weak acids, log([A-]/[HA]) = pH - pKa = -2.0, so [A-]/[HA] = 1/100; 99% remains unionized in acidic gastric fluid.',
  },
  {
    q: 'An IV drug has an apparent volume of distribution (Vd) of 40 L in a 70 kg adult and you desire an immediate target plasma concentration of 15 mg/L. What approximate IV loading dose is needed (S=1, F=1)?',
    o: ['600 mg', '267 mg', '400 mg', '1,200 mg'],
    e: 'Loading dose = Target Cp × Vd = 15 mg/L × 40 L = 600 mg.',
  },
  {
    q: 'How many milliliters of a 5% (w/v) povidone-iodine stock solution and water are needed to prepare 250 mL of a 0.5% (w/v) mouthwash dilution?',
    o: [
      '25 mL of 5% stock diluted up to 250 mL with purified water (add 225 mL water)',
      '50 mL of 5% stock diluted to 250 mL',
      '2.5 mL of 5% stock diluted to 250 mL',
      '125 mL of 5% stock diluted to 250 mL',
    ],
    e: 'C1V1 = C2V2 -> (5%)(V1) = (0.5%)(250 mL) -> V1 = 125 / 5 = 25 mL.',
  },
  {
    q: 'A syrup formula lists ethanol 96% v/v 50 mL in a final 1,000 mL bottle. What is the final percentage strength (% v/v) of ethanol in the preparation?',
    o: ['4.8% v/v', '5.0% v/v', '9.6% v/v', '0.48% v/v'],
    e: 'Pure ethanol volume = 50 mL × 0.96 = 48 mL. Percentage in 1,000 mL = (48 / 1,000) × 100 = 4.8% v/v.',
  },
  {
    q: 'Under Ghana Health Professions Regulatory Bodies Act, 2013 (Act 857), Part Four, which statutory body is responsible for registering pharmacists, licensing pharmacy premises, and regulating pharmacy technicians/assistants in Ghana?',
    o: [
      'The Pharmacy Council of Ghana',
      'The Food and Drugs Authority (FDA Ghana) alone',
      'The Medical and Dental Council',
      'The National Health Insurance Authority (NHIA)',
    ],
    e: 'Part Four of Act 857 establishes the Pharmacy Council to regulate pharmacy education, practitioner registration (pharmacists & support staff), and licensing of pharmacy premises and OTCMS.',
  },
  {
    q: 'Under the Public Health Act, 2012 (Act 851), Part Seven, which agency regulates the safety, quality, registration, clinical trials, and pharmacovigilance of medicines, vaccines, cosmetics, and medical devices in Ghana?',
    o: [
      'The Food and Drugs Authority (FDA Ghana)',
      'The Pharmacy Council alone',
      'The Environmental Protection Agency',
      'The Nurses and Midwifery Council',
    ],
    e: 'Act 851 Part 7 empowers the Food and Drugs Authority (FDA) for product registration, manufacturing GMP inspection, import/export control, advertising vetting, and post-market pharmacovigilance.',
  },
  {
    q: 'Under Ghana pharmacy practice law (Act 857 / Act 851 drug classification), which medicine class may legally be sold by an Over-The-Counter Medicine Seller (OTCMS / Class C licensed chemical seller)?',
    o: [
      'Approved Class C (OTC) list items such as simple analgesics, ORS, zinc, selected vitamins, and approved RDT-guided ACTs—NOT Class A narcotics or Class B Prescription-Only antibiotics/antihypertensives',
      'All Prescription-Only oral and injectable antibiotics without restriction',
      'Schedule controlled opioid injections (morphine, pethidine)',
      'Oral warfarin and insulin pens without a pharmacist',
    ],
    e: 'OTCMS premises are licensed strictly to supply Class C OTC medicines under Pharmacy Council conditions; POM antibiotics, chronic prescription cardiovascular/diabetes drugs, and controlled narcotics require a licensed pharmacist/pharmacy.',
  },
  {
    q: 'A patient walks into a community pharmacy requesting amoxicillin-clavulanate 625 mg tablets "just for a mild cold" without any prescription. Under Ghana Act 857 and antimicrobial stewardship standards, how must the pharmacist handle this?',
    o: [
      'Refuse non-prescription antibiotic sale (Prescription-Only / Class B medicine), explain that viral colds do not respond to antibiotics, assess symptoms for red flags, and recommend appropriate OTC symptomatic relief',
      'Dispense a 3-day partial strip of 6 tablets to save the customer money',
      'Sell azithromycin 500 mg instead because it only takes 3 days',
      'Dispense amoxicillin-clavulanate and write a fake clinic number in the register',
    ],
    e: 'Systemic antibiotics are Prescription-Only Medicines under Ghana law; dispensing them for viral colds violates legal classification and fuels antimicrobial resistance.',
  },
  {
    q: 'When dispensing a Class A Controlled / Narcotic Drug (e.g., oral morphine or pethidine) on a valid prescription in Ghana, what statutory record-keeping requirement applies?',
    o: [
      'Record full prescription details (date, patient name/address, prescriber details, quantity supplied, balance remaining, pharmacist signature) immediately in the bound Controlled/Dangerous Drugs Register and keep locked in a dedicated double-locked cabinet',
      'Toss the prescription after handing over the tablets and write only the total cash amount',
      'Store morphine tablets openly on the front OTC display shelf for fast pickup',
      'Keep records verbally for 30 days only',
    ],
    e: 'Controlled narcotics require secure storage (locked dangerous-drugs cupboard) and meticulous contemporaneous entry in the Dangerous Drugs Register with running stock reconciliation.',
  },
  {
    q: 'Which vaccine cold-chain storage temperature range is required for most routine non-frozen vaccines (pentavalent, hepatitis B, pneumococcal, tetanus) at pharmacy/clinic refrigerators, and what does Vaccine Vial Monitor (VVM) Stage 3 or 4 signify?',
    o: [
      'Maintain +2°C to +8°C continuously (never freeze adsorbed aluminum vaccines); VVM Stage 3 (square matches circle) or Stage 4 (square darker than circle) means cumulative heat exposure exceeded threshold — DO NOT USE and quarantine/discard',
      'Freeze all liquid vaccines at -20°C and use VVM Stage 4 first before expiration',
      'Keep vaccines at +15°C to +25°C on top of the refrigerator',
      'VVM changes indicate bacterial contamination inside glass ampoules regardless of temperature',
    ],
    e: 'Liquid aluminum-adjuvanted vaccines lose potency irreversibly if frozen ("shake test" detects freeze damage); VVM Stage 3/4 signals unacceptable cumulative heat damage requiring immediate quarantine/discard.',
  },
  {
    q: 'In pharmacy inventory management, a batch of ceftriaxone expiring in 4 months arrives after an existing batch expiring in 14 months. Which stock-rotation rule dictates placing the shorter-expiry batch in front?',
    o: [
      'FEFO — First Expired, First Out',
      'LIFO — Last In, First Out',
      'Random bin replenishment',
      'FIFO strictly by purchase invoice date even if newer stock expires sooner',
    ],
    e: 'FEFO (First Expired, First Out) prioritizes shortest-remaining shelf life regardless of delivery date, preventing expired stock waste and patient harm.',
  },
  {
    q: 'According to USP/BP compounding beyond-use date (BUD) defaults for non-sterile WATER-CONTAINING oral liquid formulations (e.g., extemporaneous propranolol suspension in syrup) without added preservative/stability data, what is the maximum assigned BUD?',
    o: [
      'Up to 14 days stored at controlled cold temperature (2–8°C)',
      '6 months at room temperature',
      '2 years regardless of container',
      '180 days in a warm sunny dispensary window',
    ],
    e: 'USP <795> defaults limit non-preserved aqueous oral preparations to 14 days refrigerated (2–8°C) unless validated stability and preservative testing supports longer dating.',
  },
  {
    q: 'While counseling a patient on an antihypertensive refill, a pharmacist accidentally discovers the patient was mistakenly handed glibenclamide 5 mg instead of glimepiride 2 mg at an outside shop yesterday and has already taken one dose. Which ethical and clinical duty comes first?',
    o: [
      'Assess the patient urgently for hypoglycemia (check blood glucose / red flags), ensure immediate safety & clinician review, transparently disclose/document the error, and submit a safety report without concealing harm',
      'Quietly swap the tablets in the bottle without telling the patient or prescriber',
      'Wait 2 weeks to see if symptoms fade',
      'Tell the patient glibenclamide and glimepiride are identical so no action is needed',
    ],
    e: 'Patient safety, transparent disclosure, timely clinical correction, and root-cause incident learning are foundational ethical obligations in pharmacy practice.',
  },
  {
    q: 'A 14-year-old boy requires an emergency repeat epinephrine auto-injector, and his parents ask a pharmacist how many capsules go in an extemporaneous preparation containing 250 mcg drug per capsule for 30 capsules. How many total MILLIGRAMS of active powder must be weighed accurately?',
    o: ['7.5 mg', '75 mg', '0.75 mg', '750 mg'],
    e: 'Total drug = 30 capsules × 250 mcg/capsule = 7,500 mcg = 7.5 mg (which is below standard Class A prescription balance minimum weighable quantity, requiring an aliquot dilution with lactose diluent!).',
  },
  {
    q: 'Regarding that 7.5 mg total active drug requirement above on a Class A torsion/analytical balance whose Sensitivity Requirement (SR) is 6 mg and maximum allowed weighing error is 5%, what is the Least Weighable Quantity (LWQ) and why is an aliquot method needed?',
    o: [
      'LWQ = (6 mg × 100) / 5 = 120 mg; since 7.5 mg is far below 120 mg, directly weighing 7.5 mg produces unacceptable error — an aliquot mixture with inert lactose diluent must be used',
      'LWQ = 30 mg; 7.5 mg can be weighed directly if fanned softly',
      'LWQ = 0.6 mg; direct weighing gives <1% error',
      'Aliquot method reduces accuracy when mixing two dry powders',
    ],
    e: 'LWQ = (SR × 100) / (% allowable error) = 600 / 5 = 120 mg. Any desired mass below LWQ requires weighing >=120 mg of drug, diluting geometrically with inert diluent, and weighing an aliquot >=120 mg.',
  },
  {
    q: 'A vial of benzylpenicillin (penicillin G potassium) contains 600 mg (1 MU) of dry powder with a displacement volume of 0.4 mL. If instructions state "Add 9.6 mL sterile water to yield 10 mL total," what is the resulting concentration?',
    o: ['60 mg/mL', '62.5 mg/mL', '100 mg/mL', '6 mg/mL'],
    e: 'Total final solution volume = 9.6 mL diluent + 0.4 mL powder displacement = 10.0 mL. Concentration = 600 mg / 10 mL = 60 mg/mL.',
  },
  {
    q: 'A compounded cream requires salicylic acid 6% w/w and coal tar solution 3% v/w in aqueous cream to make 200 g total. How many grams of salicylic acid powder and milliliters of coal tar solution are required?',
    o: [
      '12 g salicylic acid and 6 mL coal tar solution (with sufficient aqueous cream to 200 g)',
      '6 g salicylic acid and 3 mL coal tar solution',
      '24 g salicylic acid and 12 mL coal tar solution',
      '3 g salicylic acid and 6 mL coal tar solution',
    ],
    e: '6% w/w of 200 g = 12 g salicylic acid; 3% v/w of 200 g = 6 mL coal tar solution; base cream added to reach 200 g final mass.',
  },
  {
    q: 'When dispensing a liquid antibiotic bottle labeled "Amoxicillin 250 mg/5 mL — Reconstituted," why is the auxiliary label "Shake Well Before Every Dose" pharmaceutically critical?',
    o: [
      'Suspensions are thermodynamically unstable dispersions whose insoluble drug particles settle upon standing; failing to shake causes subpotent top doses and toxic overdoses near the bottom',
      'Shaking changes amoxicillin into an intravenous solution',
      'Shaking activates the beta-lactam ring thermally',
      'Suspensions separate permanently unless boiled daily',
    ],
    e: 'Uniform redispersion before each measurement ensures consistent dose uniformity throughout the bottle.',
  },
  {
    q: 'What auxiliary label and container standard apply specifically to compounded nitroglycerin or nifedipine light-sensitive preparations and oral pediatric liquids?',
    o: [
      'Dispense in light-resistant (amber) tight containers with "Protect from light/moisture" and child-resistant closures alongside "Keep out of reach of children"',
      'Dispense in clear open-top beakers',
      'Label "Refrigerate at -18°C"',
      'Dispense without batch number or beyond-use date',
    ],
    e: 'Good dispensing practice mandates light/moisture protection where needed, child-resistant closures where standard, exact strength, patient name, directions, quantity, and expiry/BUD.',
  },
  {
    q: 'A patient presents a suspicious forged prescription for pethidine 100 mg ampoules with altered handwriting on the quantity ("20" changed from "2") and an unreadable fake prescriber stamp. What is the pharmacist\'s proper legal duty?',
    o: [
      'Do NOT dispense the controlled drug; calmly verify directly with the named clinic/prescriber using an independent official telephone directory number and follow Pharmacy Council/police reporting procedures if forgery is confirmed',
      'Dispense 2 ampoules quietly to avoid confrontation',
      'Cross out 20, change it yourself to 10, and dispense',
      'Call the phone number written handwritten on the forged script without checking clinic credentials',
    ],
    e: 'Pharmacists are legally prohibited from knowingly supplying altered or forged controlled drug prescriptions and must verify authenticity independently rather than trusting unverified phone numbers printed on suspect scripts.',
  },
  {
    q: 'What does Ghana FDA pharmacovigilance reporting ("Blue Form" / Med Safety App ADR reporting) primarily accomplish when pharmacists report suspected adverse drug reactions?',
    o: [
      'Enables early post-marketing signal detection of rare ADRs, counterfeit/substandard batches, and population-specific safety hazards (especially for new drugs, vaccines, and pediatrics)',
      'Automatically suspends the reporting pharmacist\'s practicing license',
      'Replaces Phase 1–3 pre-approval animal toxicology studies',
      'Guarantees financial bonuses for every minor side effect submitted',
    ],
    e: 'Spontaneous ADR and quality-defect reporting by healthcare professionals and patients protects public safety by detecting rare events, batch failures, and drug interactions in real-world use.',
  },
  {
    q: 'A 10 kg toddler is prescribed gentamicin 7 mg/kg IV once daily. Gentamicin vials contain 80 mg/2 mL (40 mg/mL). What dose in milligrams and volume in milliliters should be drawn?',
    o: ['70 mg (1.75 mL)', '140 mg (3.5 mL)', '35 mg (0.88 mL)', '70 mg (3.5 mL)'],
    e: 'Dose = 7 mg/kg × 10 kg = 70 mg. Concentration = 80 mg / 2 mL = 40 mg/mL. Volume = 70 / 40 = 1.75 mL.',
  },
  {
    q: 'How many milliequivalents (mEq) of calcium (Ca2+, valence = 2, MW of anhydrous CaCl2 = 111; CaCl2·2H2O MW = 147) are provided by 1 g (1,000 mg) of calcium chloride dihydrate (CaCl2·2H2O)?',
    o: ['13.6 mEq', '6.8 mEq', '27.2 mEq', '20.0 mEq'],
    e: 'mmol = 1,000 mg / 147 mg/mmol = 6.80 mmol CaCl2·2H2O. Since Ca2+ has valence 2, mEq = 6.80 × 2 = 13.6 mEq.',
  },
  {
    q: 'A solution of 2% (w/v) boric acid has an osmotic concentration too high for direct ocular instillation unless diluted. How many milligrams of drug are in 15 mL of a 2% (w/v) eye wash?',
    o: ['300 mg', '30 mg', '3,000 mg', '150 mg'],
    e: '2% w/v = 2 g per 100 mL = 20 mg/mL. In 15 mL: 15 mL × 20 mg/mL = 300 mg.',
  },
  {
    q: 'A pharmacy receives 120 tablets of amlodipine 10 mg costing GHS 240.00 wholesale. Applying a standard 25% markup on cost (excluding VAT/dispensing fees), what is the total selling value of the 120 tablets and price per 30-tablet pack?',
    o: ['Total GHS 300.00; GHS 75.00 per 30-tablet pack', 'Total GHS 280.00; GHS 70.00 per pack', 'Total GHS 320.00; GHS 80.00 per pack', 'Total GHS 265.00; GHS 66.25 per pack'],
    e: '25% markup on GHS 240 = GHS 240 × 1.25 = GHS 300 total. With 4 packs of 30 tablets: 300 / 4 = GHS 75.00 per pack.',
  },
  {
    q: 'Under Ghana Health Service / Pharmacy Council professional ethics, may a pharmacist pay a secret financial kickback ("commission per script") to a local prescriber in exchange for routing all prescriptions exclusively to their pharmacy?',
    o: [
      'No — fee-splitting, secret kickbacks, and commercial inducements that compromise independent clinical judgment or patient choice violate professional pharmacy ethics and Act 857 standards',
      'Yes, provided the kickback stays under 15% of antibiotic sales',
      'Yes, if written on plain cash receipts outside tax books',
      'Yes, whenever the patient pays in cash instead of NHIS',
    ],
    e: 'Fee-splitting and prescriber kickbacks create conflict of interest, drive over-prescribing, and constitute unethical professional misconduct.',
  },
  {
    q: 'A prescription orders 0.5% w/w hydrocortisone cream 45 g, compounded using 2.5% w/w hydrocortisone cream and cetomacrogol cream base (0%). How many grams of the 2.5% cream and cream base are needed?',
    o: [
      '9 g of 2.5% hydrocortisone cream and 36 g of cetomacrogol base',
      '18 g of 2.5% hydrocortisone cream and 27 g of base',
      '4.5 g of 2.5% hydrocortisone cream and 40.5 g of base',
      '15 g of 2.5% hydrocortisone cream and 30 g of base',
    ],
    e: 'Total drug = 45 g × 0.005 = 0.225 g hydrocortisone. Grams of 2.5% cream = 0.225 / 0.025 = 9 g. Base = 45 - 9 = 36 g.',
  },
  {
    q: 'A physician writes "Amoxicillin 500 mg PO TID x 5/7" for a patient with normal renal function. How many 500 mg capsules should be dispensed, and what clear patient instruction must appear on the label?',
    o: [
      'Dispense 15 capsules; label "Take ONE capsule by mouth THREE times daily (every 8 hours) for 5 days — complete the entire course"',
      'Dispense 10 capsules; label "Take TWO capsules once daily when fever is present"',
      'Dispense 21 capsules; label "Take ONE capsule at bedtime until gone"',
      'Dispense 15 capsules; label "TID" without translating into plain language',
    ],
    e: 'TID = three times daily; 1 cap × 3/day × 5 days = 15 capsules. Labels must translate Latin abbreviations into plain patient-friendly dosing and emphasize completing the full antibiotic course.',
  },
  {
    q: 'An IV bag containing 1,000 mL of 5% dextrose in water (D5W) runs at 125 mL/hr starting at 08:00 AM. At what time will the infusion finish, and how many grams of dextrose does the patient receive?',
    o: [
      'Finishes at 16:00 (4:00 PM) after 8 hours; delivers 50 grams of dextrose',
      'Finishes at 14:00 (2:00 PM); delivers 25 grams of dextrose',
      'Finishes at 18:00 (6:00 PM); delivers 100 grams of dextrose',
      'Finishes at 12:00 PM; delivers 5 grams of dextrose',
    ],
    e: 'Duration = 1,000 mL / 125 mL/hr = 8 hours -> 08:00 + 8h = 16:00 (4:00 PM). 5% w/v dextrose = 5 g/100 mL -> 50 g in 1,000 mL.',
  },
  {
    q: 'A pharmacist needs to measure 12 mL of viscous glycerin. Which volumetric glassware selection minimizes residual transfer error and ensures greatest accuracy?',
    o: [
      'Choose a 20 mL or 25 mL graduated cylinder (calibrated >=20% capacity rule — avoid measuring 12 mL in a 100 mL cylinder) and allow viscous drain time or prepare by weight using specific gravity (1.25 g/mL -> 15 g)',
      'Measure 12 mL at the bottom of a 250 mL graduated cylinder',
      'Measure using a 500 mL Erlenmeyer flask markings',
      'Estimate "three teaspoons" using a kitchen spoon',
    ],
    e: 'Selecting the smallest graduate >= required volume (keeping >=20% of cylinder total capacity) cuts meniscus error, and weighing viscous liquids via specific gravity avoids cling loss.',
  },
  {
    q: 'If glycerin has a specific gravity of 1.25, what is the volume occupied by 75 g of glycerin?',
    o: ['60 mL', '93.75 mL', '75 mL', '50 mL'],
    e: 'Volume = Mass / Specific gravity = 75 g / 1.25 g/mL = 60 mL.',
  },
  {
    q: 'When performing Good Manufacturing / Good Pharmacy Practice double-checks on high-alert pediatric IV admixtures (e.g., concentrated potassium chloride, insulin, heparin, morphine), which error-reduction principle is standard globally?',
    o: [
      'Never store concentrated KCl ampoules loose in general ward stocks; require independent two-person calculation/measurement verification before administration and use smart pump/clear labeling',
      'Keep unlabelled KCl syringes inside patient bedside drawers for nurse convenience',
      'Bypass calculation checks during busy night shifts',
      'Dilute concentrated KCl by rapid IV push over 15 seconds',
    ],
    e: 'Concentrated electrolytes (KCl) are top high-alert never-event agents; restricting ward floor access, mandatory dilution, pump safety, and independent double-checks save lives.',
  },
];

export function createGeneratedMediumTest5(): AdminPracticeTest {
  return buildMediumUntimedPracticeTest({
    id: MEDIUM_TEST_5_ID,
    sourceFileName: MEDIUM_TEST_5_SOURCE,
    title: 'Practice Mock E — Pharmaceutical Calculations, Dispensing & Law (Medium)',
    description:
      '50-question medium-difficulty untimed exam covering dilutions, alligation, IV drip rates, CrCl/BSA, pharmacokinetics, compounding, Act 857, and Act 851 with instant rationales.',
    specs: CALC_LAW_SPECS,
    rotationOffset: 2,
  });
}
