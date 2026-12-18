import type { AdminPracticeTest, AdminPracticeTestQuestion } from '../types/medpilot';
import { parsePracticeTestMarkdown } from './practiceTestParser.ts';
import { calculatePracticeTestCreditCost } from './testPricing.ts';

export const FAIRFIELD_TEST_ID = 'fairfield-college-mock-paper-6';
export const FAIRFIELD_TEST_SOURCE_FILE = 'fairfield-college-mock-paper-6-pharmacy-practice_5c57633e.md';

export const A6_TEST_ID = 'a6-pharmacy-practice-mock-questions';
export const A6_TEST_SOURCE_FILE = 'a6-pharmacy-practice-mock-questions_4b3f2f14.md';

const FAIRFIELD_EXPLANATIONS_BY_NUM: Record<number, string> = {
  1: '25% off GHC 800.00 reduces the price by GHC 200.00, giving GHC 600.00.',
  2: '250 mg divided by 50 mg/mL = 5 mL (1 teaspoonful) per dose three times daily for 7 days.',
  3: 'Loading stat dose of 1 g = 4 capsules (4 × 250 mg). Maintenance 500 mg TID × 14 days = 2 × 3 × 14 = 84 capsules. Total = 88 capsules.',
  4: 'Dextromethorphan is a centrally acting antitussive indicated for non-productive (dry) cough.',
  5: 'Drugs ending in "-pril" (captopril, ramipril, lisinopril) are ACE inhibitors.',
  7: 'Elixirs are sweetened hydroalcoholic solutions and contain ethanol, so they are unsuitable when avoiding alcohol.',
  9: 'gtt = drops, OU = both eyes (oculus uterque), BID = twice daily.',
  10: '30 kg × 5 mg/kg/day = 150 mg total daily dose.',
  11: 'GHC 122.00 ÷ 100 tablets = GHC 1.22 per tablet.',
  12: '15 mL equals one standard tablespoonful; PO = orally, Q4H = every 4 hours, PRN = when needed.',
  14: '1 tablespoonful = 15 mL, so 120 mL ÷ 15 mL = 8 tablespoonfuls.',
  15: 'The Food and Drugs Authority (FDA) registers and regulates medicines in Ghana under Act 851.',
  18: 'Wholesale per pack = GHC 120 ÷ 10 = GHC 12.00. Adding 40% markup (GHC 4.80) = GHC 16.80 per pack.',
  21: 'AD (auris dextra) means right ear; AS = left ear; AU = both ears.',
  24: '30 mL ÷ 5 mL per teaspoonful = 6 teaspoonfuls.',
  25: '1 tablet × 3 times/day × 10 days = 30 tablets.',
  28: 'PC (post cibum) means after meals; AC means before meals.',
  30: 'Markup = (10 − 8) / 8 × 100% = 2 / 8 × 100% = 25%.',
  35: 'Wholesale for 3 tablets = 3 × 15.70 = GHC 47.10. With 35% markup (× 1.35) = GHC 63.585 + GHC 5.66 fee = GHC 69.25.',
  36: 'gtt = drops, OD = right eye (oculus dexter), QID = four times daily.',
  37: 'Total mg = (40×2) + (30×3) + (20×4) + (10×5) = 80 + 90 + 80 + 50 = 300 mg. Using 10 mg tablets = 30 tablets.',
  38: '60 kg × 2 mg/kg = 120 mg per dose × 3 doses/day = 360 mg/day.',
  40: 'Standard pharmaceutical cold-chain refrigeration keeps medicines between 2°C and 8°C (including 1.5°C–3.3°C).',
  41: '2 tablets × 3 times/day × 28 days = 168 tablets.',
  42: '5 g (5,000 mg) per 1,000 mL = 5 mg/mL; in 750 mL = 750 × 5 = 3,750 mg.',
  44: 'Sublingual nitroglycerin avoids first-pass metabolism for rapid relief of acute angina.',
  45: '1:100 means 1 part solute per 100 parts solution (1%), which is more concentrated than 1:250, 1:500, or 1:1000.',
  46: 'Clopidogrel is an antiplatelet P2Y12 inhibitor, not a lipid-lowering drug.',
  47: '30 mg per dose ÷ 10 mg/tablet = 3 tablets per dose.',
  48: 'Cyanocobalamin is Vitamin B12 (B1 is thiamine, B6 is pyridoxine).',
};

const FAIRFIELD_RAW_SEED_MARKDOWN = `# Fairfield College, Nkawkaw
## Mock Paper 6 – Pharmacy Practice and Calculations

**Time allowed:** 1 hour
**Number of questions:** 50
**Format:** Multiple choice

> Practice assessment covering retail & clinical pharmacy calculations, prescription Latin abbreviations, dosage forms, and Ghana regulatory foundations.

---

## Questions

### 1. Discount calculation
At your retail store, a customer is purchasing a new blood pressure monitor. The regular price is GHC 800.00, but it is on sale for 25% off. What is the final price?

A. GHC 500.00
B. GHC 600.00
C. GHC 700.00
D. GHC 800.00

**Answer: B. GHC 600.00**

### 2. Cefaclor suspension and label directions
Cefaclor is available as a 50 mg/mL oral suspension. The prescription is 250 mg orally three times daily for 7 days. What instruction should appear on the label?

A. Give one teaspoonful three times daily until finished.
B. Give one tablespoonful three times daily until finished.
C. Give two teaspoonfuls three times daily until finished.
D. Give one-half teaspoonful three times daily until finished.

**Answer: A. Give one teaspoonful three times daily until finished.**

### 3. Calculating quantity to dispense
You receive a prescription for amoxicillin 1 g stat, followed by 500 mg three times daily for 14 days. How many 250 mg capsules should be dispensed in total?

A. 30 capsules
B. 28 capsules
C. 32 capsules
D. 88 capsules

**Answer: D. 88 capsules**

### 4. Dextromethorphan
Dextromethorphan (DM) is indicated for the treatment of:

A. Nasal congestion
B. Runny nose
C. Productive cough
D. Dry cough

**Answer: D. Dry cough**

### 5. ACE inhibitors
Captopril, ramipril and lisinopril are examples of which drug class?

A. Angiotensin II receptor blockers (ARBs)
B. Beta blockers
C. Angiotensin-converting enzyme (ACE) inhibitors
D. Alpha blockers

**Answer: C. ACE inhibitors**

### 6. Interpreting prescription directions
You receive the following prescription: Losec 20 mg tablets, take one tablet twice daily for 2 days. Which label instruction and quantity are appropriate?

A. Take one tablet twice daily for 2 days (4 tablets).
B. Take two tablets twice daily (56 tablets).
C. Take one tablet twice daily (28 tablets).
D. Take one tablet twice daily (14 tablets).

**Answer shown in source: A.**
**Correction:** The original option says “twice weekly” but lists 4 tablets. The prescription supports “twice daily for 2 days,” which is the corrected wording above.

### 7. Alcohol-containing dosage forms
Which dosage form would generally be unsuitable for a patient who must avoid alcohol?

A. Buccal preparation
B. Suspension
C. Elixir
D. Syrup

**Answer: C. Elixir**

### 8. Antibiotics
Which drug class is used to inhibit or kill bacterial microorganisms in the body?

A. Beta blockers
B. Antibiotics
C. Antifungals
D. Antiemetics

**Answer: B. Antibiotics**

### 9. Prescription abbreviations: OU
A prescription reads **2 gtt OU BID**. What should the label say?

A. Instil two drops in both ears twice daily.
B. Instil two drops in both eyes twice daily.
C. Instil two drops in the right ear three times daily.
D. Instil two drops in the left eye twice daily.

**Answer: B. Instil two drops in both eyes twice daily.**

### 10. Weight-based dose calculation
A 14-year-old boy weighs 30 kg. He is prescribed a medicine at 5 mg/kg daily. What is his total daily dose?

A. 120 mg
B. 150 mg
C. 180 mg
D. 250 mg

**Answer: B. 150 mg**

### 11. Cost per tablet
A customer is purchasing 100 tablets of a medicine costing GHC 122.00. How much does each tablet cost?

A. GHC 0.12
B. GHC 1.22
C. GHC 12.20
D. GHC 0.012

**Answer: B. GHC 1.22**

### 12. Translating PRN directions
A cough syrup prescription reads **15 mL PO Q4H PRN**. Which instruction is clearest for the patient?

A. Take a spoonful orally every 4 hours when needed.
B. Take one teaspoonful orally every 4 hours when needed.
C. Take one tablespoonful orally every 4 hours when needed.
D. Take 15 mL orally every 4 hours when needed.

**Answer: C. Take one tablespoonful orally every 4 hours when needed.**

### 13. Amlodipine
What is the primary use of amlodipine?

A. Prevention of seizures
B. Treatment of hypertension
C. Treatment of diabetes
D. Treatment of acid reflux

**Answer: B. Treatment of hypertension**

### 14. Volume conversion
How many tablespoons are equivalent to 120 mL?

A. 6
B. 7
C. 8
D. 9

**Answer: C. 8**

### 15. Medicine registration in Ghana
Which regulatory agency is responsible for registering new medicines in Ghana?

A. Pharmacy Council
B. Ghana Standards Authority
C. Food and Drugs Authority
D. Ministry of Health

**Answer: C. Food and Drugs Authority**

### 16. Diazepam classification
Diazepam is classified as a:

A. Beta blocker
B. ACE inhibitor
C. Anxiolytic
D. Diuretic

**Answer: C. Anxiolytic**

### 17. Interpreting PRN HS
A prescription reads **Restoril 15 mg PRN HS, quantity 30**. Which instruction is most appropriate?

A. Take one tablespoonful at bedtime when needed.
B. Take one capsule at bedtime when needed.
C. Take 30 minutes before bedtime with food.
D. Take one capsule as directed with food.

**Answer: B. Take one capsule at bedtime when needed.**

### 18. Markup calculation
A pharmacy applies a 40% markup on cost. The wholesale price for 10 packs of sildenafil is GHC 120.00. What is the retail price per pack?

A. GHC 16.00
B. GHC 16.50
C. GHC 16.80
D. GHC 17.00

**Answer: C. GHC 16.80**

### 19. Beta blockers
Which of the following medicines is a beta blocker?

A. Lisinopril
B. Amlodipine
C. Valsartan
D. Metoprolol

**Answer: D. Metoprolol**

### 20. Suspensions
A pharmaceutical preparation consisting of solid particles dispersed throughout a liquid is called a:

A. Syrup
B. Emulsion
C. Suspension
D. Elixir

**Answer: C. Suspension**

### 21. Prescription abbreviation: right ear
Which prescription abbreviation means “right ear”?

A. AD
B. AU
C. AR
D. AS

**Answer: A. AD**

### 22. Compounding
The process of preparing a medicine by combining or mixing ingredients to meet an individual patient's needs is called:

A. Amalgamation
B. Concocting
C. Compounding
D. Mixology

**Answer: C. Compounding**

### 23. Severe diarrhoea in children
What is the most common cause of death in children with severe diarrhoea?

A. Loss of appetite
B. Vomiting
C. Fever
D. Dehydration

**Answer: D. Dehydration**

### 24. Teaspoon-to-millilitre conversion
How many 5 mL teaspoonfuls are equivalent to 30 mL?

A. 2
B. 3
C. 6
D. 8

**Answer: C. 6**

### 25. Calculating antibiotic quantity
A prescription reads **Amoxil 500 mg, take 1 tablet orally three times daily for 10 days**. How many tablets are required?

A. 10
B. 20
C. 30
D. 40

**Answer: C. 30**

### 26. Possible indication of amoxicillin
A prescription is written for amoxicillin 500 mg, one tablet orally three times daily for 10 days. Which condition was identified as the likely indication in the source paper?

A. Urinary tract infection
B. Hypertension
C. Staphylococcal infection
D. Acid reflux

**Answer: C. Staphylococcal infection**

### 27. Buccal dosage forms
A dosage form designed to dissolve between the cheek and gum is called:

A. Sublingual
B. Buccal
C. Enteric-coated
D. Pouch

**Answer: B. Buccal**

### 28. Prescription abbreviation: PC
What does the prescription abbreviation **PC** mean?

A. Before meals
B. After meals
C. Parenteral calculation
D. Potassium chloride

**Answer: B. After meals**

### 29. Generic substitution
According to the source paper, under what circumstance may a generic medicine be substituted for a brand-name medicine?

A. Only if the prescription is for a prescription-only medicine.
B. Whenever the patient or customer requests it.
C. If the pharmacy is running low on the brand-name medicine.
D. Only if the prescriber permits it.

**Answer: D. Only if the prescriber permits it.**

### 30. Markup percentage
A pharmacy sells a 100 mL bottle of ibuprofen for GHC 10.00. The wholesale cost is GHC 8.00. What is the markup percentage based on cost?

A. 15%
B. 20%
C. 25%
D. 30%

**Answer: C. 25%**

### 31. Protecting a brand name
Which of the following protects a drug's brand name from unauthorized use?

A. Trademark
B. Patent
C. Copyright
D. Generic name

**Answer shown in source: B. Patent**
**Review note:** A trademark ordinarily protects a brand name. The source's highlighted answer appears questionable and has been retained here for traceability.

### 32. Syrups
Which pharmaceutical preparation is a sweetened aqueous solution designed to make administration more palatable?

A. Elixir
B. Syrup
C. Suspension
D. Tincture

**Answer: B. Syrup**

### 33. Brand names
The name OxyContin is an example of a:

A. Chemical name
B. Brand name
C. Generic name
D. Street name

**Answer: B. Brand name**

### 34. Blood pressure
Which blood pressure reading was marked as the answer in the original paper for an adult in their thirties?

A. 120/70 mmHg
B. 70/40 mmHg
C. 140/90 mmHg
D. 150/80 mmHg

**Answer shown in source: C. 140/90 mmHg**
**Clinical review note:** This is inconsistent with the question's wording. A reading of 140/90 mmHg is generally above the normal adult range; 120/70 mmHg is generally within the normal range.

### 35. Retail price calculation
A patient presents a prescription for three 150 mg ibandronate tablets. The wholesale price is GHC 15.70 per tablet. The pharmacy applies a 35% markup and adds a dispensing fee of GHC 5.66. What is the total retail price?

A. GHC 63.59
B. GHC 47.10
C. GHC 52.76
D. GHC 69.25

**Answer: D. GHC 69.25**

### 36. Prescription abbreviation: OD
A prescription for antibacterial eye drops reads **2–3 gtt OD QID**. What instruction should appear on the label?

A. Instil 2–3 drops in the right eye four times daily.
B. Instil 2–3 drops in the right ear four times daily.
C. Instil 2–3 drops in the left eye four times daily.
D. Instil 2–3 drops in the left ear four times daily.

**Answer: A. Instil 2–3 drops in the right eye four times daily.**

### 37. Steroid taper calculation
A patient is prescribed methylprednisolone 10 mg tablets according to this schedule:

- 40 mg once daily for 2 days
- 30 mg once daily for 3 days
- 20 mg once daily for 4 days
- 10 mg once daily for 5 days

How many tablets should be dispensed?

A. 120
B. 100
C. 75
D. 30

**Answer: D. 30 tablets**

### 38. Weight-based daily dose
A patient weighing 60 kg is prescribed Drug Xt at **2 mg/kg three times daily**. How many milligrams will the patient receive per day?

A. 120 mg
B. 240 mg
C. 360 mg
D. 480 mg

**Answer: C. 360 mg**

### 39. Alcohol-containing dosage forms
Which dosage form may contain alcohol and would generally be unsuitable for a patient who must avoid alcohol?

A. Suspension
B. Elixir
C. Syrup
D. Emulsion

**Answer: B. Elixir**

### 40. Medicine storage
A medicine label specifies storage at 1.5°C–3.3°C. Where should the medicine be stored?

A. At room temperature
B. In a refrigerator
C. In a freezer
D. In an incubator

**Answer: B. In a refrigerator**

### 41. Calculating quantity to dispense
A prescription reads **2 tablets three times daily for 28 days**. How many tablets should be dispensed?

A. 56
B. 112
C. 168
D. 140

**Answer: C. 168 tablets**

### 42. Concentration calculation
One litre of a solution contains 5 g of a drug. How much drug is present in 750 mL of the solution?

A. 3750 mg
B. 1500 mg
C. 2750 mg
D. 4000 mg

**Answer: A. 3750 mg**

### 43. Expiry dates
A medicine bottle has an expiry date of **08/21**. According to the convention used in the source paper, what is the last day of the stated expiry month?

A. 31 July 2021
B. 1 August 2021
C. 31 August 2021
D. 1 September 2021

**Answer: C. 31 August 2021**

### 44. Nitroglycerin administration
Which route of administration is commonly used for nitroglycerin to relieve a sudden episode of angina?

A. Rectal suppository
B. Intravenous
C. Sublingual
D. Transdermal patch

**Answer: C. Sublingual**

### 45. Comparing concentrations
Which of the following concentrations is the most concentrated?

A. 1:100
B. 1:250
C. 1:500
D. 1:1000

**Answer: A. 1:100**

### 46. Lipid-lowering medicines
Which of the following medicines is NOT used to lower lipid levels?

A. Clopidogrel
B. Ezetimibe
C. Fenofibrate
D. Atorvastatin

**Answer: A. Clopidogrel**

### 47. Tablet dose calculation
A patient is prescribed propranolol 30 mg three times daily. The pharmacy stocks 10 mg tablets. How many tablets are required for each dose?

A. 9 tablets
B. 3 tablets
C. 6 tablets
D. 12 tablets

**Answer: B. 3 tablets**

### 48. Cyanocobalamin
Cyanocobalamin is also known as:

A. Vitamin B1
B. Vitamin B6
C. Vitamin B12
D. Vitamin B

**Answer: C. Vitamin B12**

### 49. Prescription abbreviation: HS PRN
The prescription abbreviation **1 tab HS PRN** means:

A. Take one tablet after a meal.
B. Take only one capsule.
C. Take one tablet at bedtime when needed.
D. Take one tablet before a meal.

**Answer: C. Take one tablet at bedtime when needed.**

### 50. Bone density
Which disease is characterized by loss of bone density?

A. Narcolepsy
B. Progeria
C. Osteoporosis
D. Osteoarthritis

**Answer: C. Osteoporosis**`;

export const A6_ANSWER_KEYS_BY_INDEX: ReadonlyArray<{ correctIndex: number; explanation: string }> = [
  { correctIndex: 2, explanation: 'Antipyretics act on the hypothalamic thermoregulatory set point to lower elevated body temperature without affecting normal body temperature.' },
  { correctIndex: 2, explanation: 'Strong opioid analgesics are reserved for severe acute or chronic pain (e.g., burns, cancer), not mild pain.' },
  { correctIndex: 2, explanation: 'In retail pharmacy practice, dry oral antibiotic powders for suspension are reconstituted using freshly boiled and cooled water.' },
  { correctIndex: 2, explanation: 'Sulphadoxine/Pyrimethamine (SP) is an antifolate combination used for IPTp, not an artemisinin-based combination therapy (ACT).' },
  { correctIndex: 2, explanation: 'Parenteral artesunate (IV or IM) is the first-line treatment of choice for severe/complicated malaria under Ghana STG.' },
  { correctIndex: 0, explanation: 'IPTp-SP is administered at scheduled ANC visits starting after quickening (second trimester), avoiding the first trimester.' },
  { correctIndex: 1, explanation: 'Statement is False: under Ghana STG, oral quinine is a key treatment option for uncomplicated malaria in the first trimester of pregnancy.' },
  { correctIndex: 2, explanation: 'Appropriate use of antimicrobials represents rational medicine use, whereas polypharmacy, inappropriate self-medication, and poor adherence are irrational use.' },
  { correctIndex: 2, explanation: 'Irrational drug use increases antimicrobial resistance rather than decreasing it.' },
  { correctIndex: 3, explanation: 'Both statements are false: paracetamol is not classified as a true NSAID and lacks clinically significant peripheral anti-inflammatory activity.' },
  { correctIndex: 2, explanation: 'Constipation is a universal and very common opioid adverse effect that typically does not develop tolerance and requires prophylactic laxatives.' },
  { correctIndex: 1, explanation: 'False: coconut water does not provide the balanced sodium-glucose osmolarity required to replace WHO/Ghana STG Oral Rehydration Salts.' },
  { correctIndex: 0, explanation: 'True: rotavirus and norovirus are leading viral causes of acute watery gastroenteritis/diarrhoea.' },
  { correctIndex: 2, explanation: 'Chloramphenicol should generally be avoided in pregnancy/late gestation due to risks of neonatal toxicity (grey baby syndrome).' },
  { correctIndex: 3, explanation: 'Promethazine is an H1 antihistamine/anti-emetic, whereas Durol, haemoglobin, and iron III polymaltose are haematinics.' },
  { correctIndex: 2, explanation: 'Metronidazole can precipitate an unpleasant disulfiram-like reaction when taken with alcohol.' },
  { correctIndex: 2, explanation: 'Dairy calcium binds ciprofloxacin in the gut, markedly reducing fluoroquinolone absorption.' },
  { correctIndex: 2, explanation: 'A customer is the direct recipient who purchases products or services in exchange for money.' },
  { correctIndex: 0, explanation: 'ACT stands for Artemisinin-based Combination Therapy.' },
  { correctIndex: 2, explanation: 'Ibuprofen 200 mg is classified as an over-the-counter (Class C) analgesic, whereas lisinopril, ceftriaxone, and glibenclamide are prescription-only.' },
  { correctIndex: 2, explanation: 'Apothecaries historically compounded and supplied remedies according to physicians’ written formulas.' },
  { correctIndex: 1, explanation: 'A self-limiting condition resolves spontaneously on its own without requiring specific drug therapy.' },
  { correctIndex: 3, explanation: 'Fever, loss of taste (ageusia), and loss of smell (anosmia) are characteristic COVID-19 symptoms; loss of hearing is not.' },
  { correctIndex: 2, explanation: 'Standard Ghana COVID-19 isolation protocols used a 14-day period during training guidelines.' },
  { correctIndex: 0, explanation: 'Dispensing, patient counselling, and manufacturing are core pharmacist responsibilities, unlike routine parenteral injection administration.' },
  { correctIndex: 1, explanation: 'Emulsions are biphasic liquid dosage forms consisting of immiscible liquids dispersed with an emulsifying agent.' },
  { correctIndex: 1, explanation: 'Chlorpheniramine is a first-generation antihistamine that crosses the blood-brain barrier and commonly causes drowsiness.' },
  { correctIndex: 2, explanation: 'In Ghana MCA training benchmarks, reconstituted oral antibiotic powders typically carry a 7-day stability guideline.' },
  { correctIndex: 0, explanation: 'Contraception specifically refers to intentional methods used to prevent fertilization or pregnancy.' },
  { correctIndex: 1, explanation: 'The Health Professions Regulatory Bodies Act, 2013 (Act 857) governs pharmacy practice and Council regulation in Ghana.' },
  { correctIndex: 0, explanation: 'Pharmacy regulation in Ghana sits under the Health Professions Regulatory Bodies Act, 2013 (Act 857).' },
  { correctIndex: 3, explanation: 'Act 857 requires the Pharmacy Council Chairperson to be a registered pharmacist of not less than 10 years standing.' },
  { correctIndex: 2, explanation: 'Under Act 857, Council Board members hold office for 3 years, with ex-officio statutory members (e.g., Registrar) serving by office.' },
  { correctIndex: 0, explanation: 'A retail pharmacy layout comprises the main shop/OTC counter, dispensary, and pharmacist office, whereas a reception desk belongs to clinics/hospitals.' },
  { correctIndex: 3, explanation: 'Severe hypovolaemic dehydration from fluid and electrolyte loss is the primary cause of mortality in untreated childhood diarrhoea.' },
  { correctIndex: 3, explanation: 'Asthma, diabetes, and hypertension are chronic non-communicable conditions; malaria is an acute parasitic infection.' },
  { correctIndex: 1, explanation: 'Class A medicines are Prescription-Only Medicines (POM) requiring a valid authorized prescription.' },
  { correctIndex: 2, explanation: 'Class B medicines are Pharmacy-Only medicines supplied under a pharmacist’s supervision.' },
  { correctIndex: 0, explanation: 'Class C medicines are Over-the-Counter (OTC / exempted) drugs approved for general retail and OTCMS sale.' },
  { correctIndex: 2, explanation: 'Malaria classically presents with fever, chills, headache, bitter taste in the mouth, and loss of appetite.' },
  { correctIndex: 0, explanation: 'Acute infectious diarrhoea with dehydration presents with watery stools, dry mouth, increased thirst, and tearless eyes.' },
  { correctIndex: 3, explanation: 'Diabetes mellitus presents with polyphagia, polydipsia, blurred vision, unexplained weight loss, and slow wound healing.' },
  { correctIndex: 1, explanation: 'Common cold presents with rhinorrhoea (runny nose), sore throat, mild fever, headache, and cough.' },
  { correctIndex: 4, explanation: 'Severe or poorly controlled hypertension can manifest with headaches, dizziness, palpitations, and easy fatiguability.' },
  { correctIndex: 5, explanation: 'Suppositories are solid rectal/vaginal dosage forms formulated in bases that melt at body temperature.' },
  { correctIndex: 4, explanation: 'Suspensions contain insoluble solid particles dispersed in a liquid and must be shaken well before use.' },
  { correctIndex: 0, explanation: 'An emulsion is a thermodynamically unstable two-phase system of two immiscible liquids stabilized by an emulsifier.' },
  { correctIndex: 3, explanation: 'Elixirs are clear, sweetened hydroalcoholic preparations containing ethanol as a co-solvent.' },
  { correctIndex: 2, explanation: 'Creams are semi-solid emulsions formulated for topical application to the skin.' },
  { correctIndex: 1, explanation: 'Ointments are greasy oleaginous preparations that create an occlusive protective barrier on the skin.' },
  { correctIndex: 3, explanation: 'Buccal tablets are placed in the pouch between the gum and inner cheek.' },
  { correctIndex: 1, explanation: 'Intravenous administration injects the drug directly into systemic venous circulation with 100% bioavailability.' },
  { correctIndex: 0, explanation: 'Sublingual tablets dissolve under the tongue for rapid absorption through sublingual mucosa.' },
  { correctIndex: 4, explanation: 'Intramuscular injections deliver medication deep into striated muscle tissue.' },
  { correctIndex: 2, explanation: 'Oral medicines are swallowed and pass through the gastrointestinal tract for absorption.' },
  { correctIndex: 2, explanation: 'Vitamin A (retinol) deficiency impairs rhodopsin regeneration and causes night blindness (nyctalopia).' },
  { correctIndex: 1, explanation: 'Iron deficiency reduces haemoglobin synthesis and causes microcytic anaemia.' },
  { correctIndex: 3, explanation: 'Vitamin C (ascorbic acid) deficiency impairs collagen synthesis, leading to scurvy.' },
  { correctIndex: 0, explanation: 'Vitamin D deficiency impairs calcium bone mineralization, causing rickets in children.' },
  { correctIndex: 3, explanation: 'Retinol is the primary active chemical form of Vitamin A.' },
  { correctIndex: 2, explanation: 'Calciferol (ergocalciferol D2 / cholecalciferol D3) is the chemical name for Vitamin D.' },
  { correctIndex: 1, explanation: 'Tocopherol is the chemical name for antioxidant fat-soluble Vitamin E.' },
  { correctIndex: 0, explanation: 'Phytonadione (phylloquinone) is the chemical name for Vitamin K1.' },
  { correctIndex: 2, explanation: 'Thiamine is the chemical name for Vitamin B1.' },
  { correctIndex: 1, explanation: 'Folic acid (folate) is Vitamin B9.' },
  { correctIndex: 0, explanation: 'Ascorbic acid is the chemical name for Vitamin C.' },
  { correctIndex: 3, explanation: 'Vulvovaginal candidiasis classically produces a thick, white, cottage-cheese-like discharge with intense pruritus.' },
  { correctIndex: 0, explanation: 'Trichomoniasis typically presents with a malodorous, greenish-yellow, frothy vaginal discharge.' },
  { correctIndex: 2, explanation: 'Bacterial vaginosis presents with a thin, grey-white discharge with a characteristic fishy amine odour.' },
  { correctIndex: 1, explanation: 'HIV/AIDS depletes CD4 T-lymphocytes and predisposes patients to opportunistic infections like tuberculosis.' },
  { correctIndex: 2, explanation: 'BMI ≥ 35.0 kg/m² corresponds to Class II / severe obesity in this training table.' },
  { correctIndex: 3, explanation: 'BMI 30.0–34.9 kg/m² is classified as obese.' },
  { correctIndex: 0, explanation: 'BMI 25.0–29.9 kg/m² is classified as overweight.' },
  { correctIndex: 1, explanation: 'BMI 18.5–24.9 kg/m² falls within the normal / ideal body weight range.' },
  { correctIndex: 2, explanation: 'Aluminium-containing antacids slow bowel motility and commonly cause constipation.' },
  { correctIndex: 0, explanation: 'Balanced sodium/aluminium and magnesium antacid combinations offset constipation and diarrhoea effects.' },
  { correctIndex: 1, explanation: 'Milk of magnesia (magnesium hydroxide) has osmotic laxative action and is contraindicated in diarrhoea.' },
  { correctIndex: 0, explanation: 'Amlodipine is a Prescription-Only antihypertensive classified under Class A in Ghana.' },
  { correctIndex: 2, explanation: 'Iron III polymaltose is an OTC nutritional supplement/haematinic classified under Class C.' },
  { correctIndex: 0, explanation: 'Metformin for diabetes management is a Class A (Prescription-Only) medicine.' },
  { correctIndex: 2, explanation: 'Acetylsalicylic acid (aspirin) is an over-the-counter Class C medicine.' },
  { correctIndex: 0, explanation: 'Cefixime is a third-generation cephalosporin antibiotic regulated as Class A (Prescription-Only).' },
  { correctIndex: 1, explanation: 'The standard maximum adult daily dose of diclofenac is 150 mg/day.' },
  { correctIndex: 2, explanation: 'The maximum recommended adult daily dose of acetaminophen (paracetamol) is 4,000 mg/day.' },
  { correctIndex: 0, explanation: 'The standard maximum adult daily dose of amlodipine is 10 mg/day.' },
  { correctIndex: 2, explanation: 'Metronidazole is used for infectious/amoebic or giardial diarrhoea.' },
  { correctIndex: 3, explanation: 'Loperamide is an antimotility agent used for acute non-infectious diarrhoea alongside ORS fluid replacement.' },
  { correctIndex: 0, explanation: 'ORS replenishes water, sodium, and potassium lost during acute diarrhoea.' },
  { correctIndex: 4, explanation: 'Diphenhydramine is a sedating H1 antagonist also possessing antiemetic/antivertigo activity.' },
  { correctIndex: 1, explanation: 'Oral zinc supplementation (10–20 mg/day) is specifically recommended alongside ORS for paediatric diarrhoea.' },
  { correctIndex: 3, explanation: 'Oral quinine is the drug of choice for uncomplicated malaria in the first trimester of pregnancy.' },
  { correctIndex: 0, explanation: 'Clindamycin is co-administered with oral quinine to improve cure rates in first-trimester pregnancy malaria.' },
  { correctIndex: 1, explanation: 'Dihydroartemisinin/piperaquine is an ACT used for uncomplicated Plasmodium falciparum malaria.' },
  { correctIndex: 2, explanation: 'Sulphadoxine/Pyrimethamine (SP) is the drug of choice for IPTp in pregnancy after the first trimester.' },
];

const A6_RAW_SEED_MARKDOWN = `# A6 – Pharmacy Practice Mock Questions

> Practice questions covering antipyretics, opioid analgesics, malaria & Ghana STG management, irrational drug use, regulatory law (Act 857), dosage forms, routes, vitamins, BMI, and antacids.

## Page 1

1………………alter body temperature when it is raised but have no effect when normal
a) Antibiotics
b) Analgesics
c) Antipyretics
d) Antiviral agents
2. Strong opioid analgesics also known as narcotic analgesics cause the following except
a) Addiction & Euphoria
b) Respiratory Depression
c) Relieve mild pain
d) Relieve severe acute and chronic pains of burns & cancer
3. ………………….is normally used for re-constitution of antibiotics and other medicines.
a) Tap water
b) Water for injection
c) Freshly boiled and cooled water
d) De-mineralised water
4. The following artemisinin-based combination therapy (ACTs) drugs are used in
uncomplicated malaria except:
a) Artesunate/ Amodiaquine
b) Artemether/ Lumefantrine
c) Sulphadoxine/ Pyrimethamine
d) Dihydroartemisinin/ Piperaquine
5. ……………….is a drug of choice for treating complicated malaria.
a) Proguanil
b) Sulphadoxine/ Pyrimethamine
c) Artesunate
d) Mefloquine
6. Intermittent Preventive Treatment in Pregnancy (IPTp) consists of giving a fixed-dose
combination medication, Sulphadoxine/ Pyrimethamine (SP) in treatment doses at predefined
intervals to pregnant women except during the first trimester.
a) True
b) False

---

## Page 2

7. The drug of choice for uncomplicated malaria for pregnant women in the first semester is not
Oral Quinine.
a) True
b) False
8. The following are common types of irrational drug use with the exception of:
a) Polypharmacy
b) Inappropriate self- medication
c) Appropriate use of anti-microbials
d) Failure to adhere to treatment
9. ……………………….is not a consequence of irrational drug use.
a) Ineffective treatment
b) Increased mortality and morbidity
c) Decreased antimicrobial resistance leading to more Expensive New Generation
Antimicrobial Treatment
d) Additional burden on household and government
10. Paracetamol is a non-steroidal inflammatory drug (NSAID) because paracetamol produces
analgesic, anti-inflammatory and anti-pyretic effects.
a) First statement true, Second statement true
b) First statement true, Second statement false
c) First statement false, Second statement true
d) First statement false, Second statement false
11. A very common side effect of morphine is
(a) Allergic response
(b) Blood dyscrasias
(c) Constipation
(d) Liver damage
(e) Visceral pain
12. Coconut water can be used as a replacement for Oral Rehydration Salt.
a. True
b. False
13. Norovirus and Rotavirus is implicated in diarrhoea.
a. True
b. False

---

## Page 3

14. The following can be taken during pregnancy except:
a) Folic acid
b) Multivitamin
c) Chloramphenicol
d) Vitamin-B complex
15. The following are haematinics except:
a) Durol
b) Haemoglobin
c) Iron III polymaltose
d) Promethazine
16. The warning label. “Avoid alcoholic drinks” must be used when dispensing
a) Methyldopa
b) Malafan
c) Metronidazole
d) Metakelfin
17. The warning label. “Avoid dairy products” must be used when dispensing
a) Aluminium hydroxide
b) Indomethacin
c) Ciprofloxacin
d) Paracetamol
18. A …………………….. is the recipient of services, product or an idea from a seller in
exchange for money.
a) Buyer
b) Client
c) Customer
d) Patient
19. The full-meaning of ACT is ……………………………
a) Artemisinin-based Combination Therapy
b) Artemether-based Combination Therapy
c) Artesunate-based Combination Therapy
d) Artemos-based Combination Therapy
20. The following are Prescription- Only Medicines except:
a) Lisinopril 10mg
b) Ceftriazone injection 1g
c) Ibuprofen 200mg

---

## Page 4

d) Glibenclamide 5mg
21. ……………………. were individuals that prepared drugs for patients based on formulas
written by doctors.
a) Apostles
b) Empirical healers
c) Apothecaries
d) Apothecary
22. A disease being self-limiting means
a) It resolves with medication
b) It resolves without medication
c) It resolves after three (3) days
d) None of the above
23. The following are symptoms of COVID-19 except:
a) Fever
b) Loss of taste
c) Loss of smell
d) Loss of hearing
24. How long does a COVID-19 patient stay in isolation?
a) 10 days
b) 7 days
c) 14 days
d) 21 days
25. The following are roles of the pharmacist except:
a) Administering injections to patients
b) Dispensing
c) Counselling of patients
d) Manufacturing of medicines
26. What dosage form is an emulsion?
a) Cream
b) Liquid
c) Suspension
d) Syrup

---

## Page 5

27. What is a common side effect of Chlorpheniramine?
a) Neuropathic pain
b) Drowsiness
c) Liver failure
d) Diarrhoea
28. What is the shelf life of reconstituted azithromycin?
a) 14 days
b) 21 days
c) 7 days
d) 3 days
29. The control of fertility to prevent pregnancy is termed as:
a) Contraception
b) Family planning
c) Implanting
d) None of the above
30. The Law that governs the practice of pharmacy in Ghana is Act
a) 875
b) 857
c) 858
d) 885
31. The laws of pharmacy are under………………………………..
a) Health Professionals Regulatory Bodies Act
b) Health Professionals Regulations Bodies Act
c) Health Professions Regulatory Bodies Act
d) Health Professions Regulations Bodies Act
32. Which of the following is true about the Chairperson of the board of Pharmacy Council?
a) Shall be a pharmacist of less than 10 years
b) Shall be a pharmacist of 10 years standing
c) Shall be a registered pharmacist
d) Shall be a registered pharmacist of not less than 10 years standing

---

## Page 6

33. Which of the following is true about members of the board of Council?
I. All members shall hold office for 3 years
II. All members shall hold office for 3 years except the Chairperson
III. All members shall hold office for 4 years except ex-officio members.
IV. All members shall hold office for 3 years except ex-officio members.
a) I only
b) III only
c) IV only
d) I only
34. The following are found in the retail pharmacy except:
a) Reception
b) Office
c) Dispensary
d) Main shop
35. The most common cause of death in children with severe unmanaged diarrhoea is
a) Loss of appetite
b) Vomiting
c) Fever
d) Dehydration
36. The following are chronic diseases except:
a) Asthma
b) Diabetes
c) Hypertension
d) Malaria
Match the following with their classes
37. Class A a. Over-the-counter drugs
38. Class B b. Prescription-only drugs
39. Class C c. Pharmacy-only drugs

---

## Page 7

Match the following diseases with their characteristic signs/symptoms
Disease Signs/Symptoms
40. Malaria a. Fever, dry mouth, increased thirst, tearless eyes, watery stool
41. Diarrhoea b. Fever, sore throat, headache, runny nose, cough
42. Diabetes c. Fever, chills, headache, bitterness in the mouth, appetite loss
43. Common cold d. Increased hunger, unexplained weight loss, blurred vision
increased thirst, slow healing of wounds
44. Hypertension e. Headaches, palpitations, dizziness, easy fatiguability
Match the following diseases with the statements that best suits them
Dosage form Characteristics
Suppository a. Two-phase system made up of two immiscible liquids
Suspension b. It has an occlusive effect
Emulsion c. Are emulsions that are applied topically
Elixir d. Contains alcohol
Cream e. Two-phase system shaken well before use
Ointment f. Melts at body temperature to release active ingredient
Routes of administration
Buccal a. Drug placed under the tongue
Intravenous b. Drug goes directly into the bloodstream
Sublingual c. Drug passes through the G.I. tract
Intramuscular d. Drug placed between the gum, and cheek
Oral e. Drug administered via the muscle
Vitamins and minerals Deficiency
Vitamin A a. Rickets
Iron b. Anaemia
Vitamin C c. Night blindness
Vitamin D d. Scurvy

---

## Page 8

Fat Soluble vitamins Chemical name
Vitamin A a. Phytonadione
Vitamin D b. Tocopherol
Vitamin E c. Calciferol
Vitamin K d. Retinol
Water Soluble Vitamins Chemical name
Vitamin B a. Ascorbic acid
1
Vitamin B b.Folic acid
9
Vitamin C c, Thiamine
Sexually Transmitted Diseases Symptoms
Candidiasis a. Green or yellow, smelly, babbly or frothy discharge
associated with itching
Trichomoniasis b. Often predisposes a person to opportunistic infections
such as Tuberculosis (TB)
Bacterial vaginosis c. Grey or white, fishy smelling discharge, especially
after sexual intercourse
HIV/AIDS d. White, lumpy or thick discharge associated with itching
Obesity
Body mass Index Classification
≥ 35.0 kg/m2 a. Overweight
30.0- 34.9 kg/m2 b. Ideal weight
25.0- 29.9 kg/m2 c. Severely obese
18.5- 24.9 kg/m2 d. Obese

---

## Page 9

Antacids
Drug Contraindication
Aluminium hydroxide a. Not contraindicated in diarrhoea or constipation
Na+ and Mg2+ antacid combination b. Contraindicated in diarrhoea
Milk of magnesia c. Constipation is a side effect
Medication Class of medicine
Amlodipine a. Class A
Iron III Polymaltose b. Class B
Metformin c. Class C
Acetylsalicylic acid
Cefixime
Medicine Maximum Daily Dose
Diclofenac a. 10mg
Acetaminophen b. 150 mg
Amlodipine c. 4,000 mg

---

## Page 10

Choose the letter in the list of the heading which provides the most appropriate answer to the
question. Each latter may be used once, more than once or not at all.
Anti-diarrhoeal/anti-emetic drugs
a) Oral rehydration Salt (ORS)
b) Zinc
c) Metronidazole
d) Loperamide
e) Diphenhydramine
Used to treat diarrhoea with infection.
 Used to treat diarrhoea without infection and used together with a fluid used to replace
the water lost
 Replaces lost water and electrolytes such as sodium (Na+) and potassium (K+) ions.
 An anti-emetic that is used to control vomiting.
 A supplement used for diarrhoea and used in children only.
Anti-malarial drugs
a) Clindamycin
b) Dihydroartemesinin/ Piperaquine
c) Sulphadoxine/ Pyrimethamine (SP)
d) Quinine
 Drug of choice for uncomplicated malaria in the first trimester of pregnancy
 It is administered together quinine
 Used in uncomplicated malaria
 Drug of choice for Intermittent Preventive Treatment in Pregnancy (IPTp)

---`;

export function createSeededFairfieldPracticeTest(): AdminPracticeTest {
  const parsed = parsePracticeTestMarkdown(FAIRFIELD_RAW_SEED_MARKDOWN, {
    fileName: FAIRFIELD_TEST_SOURCE_FILE,
  });

  const enriched: AdminPracticeTestQuestion[] = parsed.questions.map((q) => {
    const baseExplanation =
      q.explanation ||
      (q.questionNumber ? FAIRFIELD_EXPLANATIONS_BY_NUM[q.questionNumber] : undefined);
    return {
      ...q,
      ...(baseExplanation ? { explanation: baseExplanation } : {}),
    };
  });

  const nowIso = '2026-11-23T00:00:00.000Z';
  const difficulty = 'medium' as const;
  const isPaid = true;

  return {
    id: FAIRFIELD_TEST_ID,
    title: 'Fairfield College Mock Paper 6 – Pharmacy Practice & Calculations',
    description:
      'Timed 60-minute paid mock exam covering pharmaceutical calculations, prescription directions, dosage forms, Ghana FDA regulation, and clinical scenarios (50 MCQs).',
    sourceFileName: FAIRFIELD_TEST_SOURCE_FILE,
    difficulty,
    isPaid,
    creditCost: calculatePracticeTestCreditCost(enriched.length, difficulty),
    isTimed: true,
    timeLimitMinutes: 60,
    isPublished: true,
    questionCount: enriched.length,
    createdAt: nowIso,
    updatedAt: nowIso,
    isSeeded: true,
    questions: enriched,
  };
}

export function applyA6AnswerKeysAndRationales(
  questions: AdminPracticeTestQuestion[],
): AdminPracticeTestQuestion[] {
  return questions.map((q, idx) => {
    const key = A6_ANSWER_KEYS_BY_INDEX[idx];
    if (!key) return q;
    const validIndex =
      key.correctIndex >= 0 && key.correctIndex < q.options.length
        ? key.correctIndex
        : q.correctIndex;
    return {
      ...q,
      correctIndex: q.correctIndex !== null ? q.correctIndex : validIndex,
      explanation: q.explanation || key.explanation,
    };
  });
}

export function createSeededA6PracticeTest(): AdminPracticeTest {
  const parsed = parsePracticeTestMarkdown(A6_RAW_SEED_MARKDOWN, {
    fileName: A6_TEST_SOURCE_FILE,
  });
  const enriched = applyA6AnswerKeysAndRationales(parsed.questions);
  const nowIso = '2026-11-23T00:05:00.000Z';

  return {
    id: A6_TEST_ID,
    title: 'A6: Pharmacy Practice Mock Questions',
    description:
      'Comprehensive 94-question pharmacy practice mock covering malaria (Ghana STG), diarrhoea, irrational drug use, Act 857, dosage forms, routes, vitamins, BMI, and matching sets.',
    sourceFileName: A6_TEST_SOURCE_FILE,
    difficulty: 'medium',
    isPaid: false,
    creditCost: 0,
    isTimed: false,
    timeLimitMinutes: null,
    isPublished: true,
    questionCount: enriched.length,
    createdAt: nowIso,
    updatedAt: nowIso,
    isSeeded: true,
    questions: enriched,
  };
}
