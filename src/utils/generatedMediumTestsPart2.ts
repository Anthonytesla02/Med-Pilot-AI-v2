import type { AdminPracticeTest } from '../types/medpilot';
import {
  buildMediumUntimedPracticeTest,
  type MediumTestQuestionSpec,
} from './generatedMediumTestsHelpers.ts';

export const MEDIUM_TEST_3_ID = 'med-medium-untimed-endo-resp-gi';
export const MEDIUM_TEST_3_SOURCE = 'med-medium-untimed-endo-resp-gi.md';

export const MEDIUM_TEST_4_ID = 'med-medium-untimed-paed-cns-otc';
export const MEDIUM_TEST_4_SOURCE = 'med-medium-untimed-paed-cns-otc.md';

const ENDO_RESP_GI_SPECS: ReadonlyArray<MediumTestQuestionSpec> = [
  {
    q: 'A 49-year-old woman newly diagnosed with type 2 diabetes mellitus (HbA1c 8.4%, eGFR 74 mL/min/1.73m2) starts immediate-release metformin 500 mg twice daily and experiences bloating and loose stools on day 4. What practical pharmacy intervention preserves adherence?',
    o: [
      'Take metformin with or immediately after meals, temporarily keep 500 mg once daily before slow titration, or switch to extended-release (XR) metformin',
      'Discontinue metformin permanently and switch directly to high-dose insulin',
      'Take metformin strictly 1 hour before breakfast on an empty stomach',
      'Co-administer loperamide 4 mg before every metformin dose indefinitely',
    ],
    e: 'Metformin GI intolerance is dose- and peak-related; administering with meals, titrating slowly, or using extended-release formulations resolves symptoms in most patients.',
  },
  {
    q: 'A 56-year-old man on long-term metformin 1000 mg twice daily for 6 years develops progressive macrocytic anemia and stocking-glove paresthesias. Which micronutrient deficiency is classically associated with chronic metformin therapy?',
    o: [
      'Vitamin B12 (cyanocobalamin) deficiency due to calcium-dependent ileal malabsorption',
      'Vitamin K deficiency',
      'Vitamin C deficiency (scurvy)',
      'Zinc excess toxicity',
    ],
    e: 'Long-term metformin interferes with calcium-dependent vitamin B12 intrinsic factor uptake in the terminal ileum; periodic B12 checking is advised in neuropathy or anemia.',
  },
  {
    q: 'A 62-year-old man with type 2 diabetes and stable eGFR 24 mL/min/1.73m2 presents for medication reconciliation. His regimen includes metformin 1000 mg twice daily and glibenclamide 10 mg daily. Which safety change is needed?',
    o: [
      'Both metformin (contraindicated at eGFR <30 due to lactic acidosis risk) and long-acting glibenclamide (severe prolonged hypoglycemia via active renal metabolites) must be stopped/replaced',
      'Double metformin to protect the remaining nephrons',
      'Increase glibenclamide to 20 mg daily because renal clearance is enhanced',
      'Keep both unchanged since neither is cleared by the kidneys',
    ],
    e: 'Metformin is contraindicated below eGFR 30 mL/min/1.73m2, and glibenclamide (glyburide) accumulates renally excreted active metabolites causing prolonged hypoglycemia.',
  },
  {
    q: 'A 37-year-old woman with type 1 diabetes uses basal insulin glargine plus mealtime insulin lispro. When should she inject insulin lispro relative to eating her meal?',
    o: [
      'Within 0–15 minutes immediately before eating (due to rapid ~10–15 min onset)',
      'Ninety minutes before eating to allow slow crystallization',
      'Only at bedtime irrespective of dinner timing',
      'Three hours after finishing the meal',
    ],
    e: 'Rapid-acting insulin analogs (lispro, aspart, glulisine) begin acting in 10–20 minutes and peak at 1–2 hours, matching postprandial carbohydrate absorption when dosed right at mealtime.',
  },
  {
    q: 'A patient with diabetes asks why insulin pens in current daily use do not need refrigeration once opened, whereas unopened spare pens stay refrigerated. Which storage rule is accurate?',
    o: [
      'Store unopened pens at 2–8°C (never frozen); keep the in-use pen at room temperature (<25–30°C away from heat/sun) and discard typically 28 days (up to 4–6 weeks per product) after first use',
      'Store the in-use pen in the freezer compartment between meals',
      'Boil the needle tip daily and reuse the pen for 6 months after opening',
      'Keep unopened insulin in a sunny window so it mixes smoothly',
    ],
    e: 'Cold insulin hurts on injection and freezing denatures insulin peptides irreversibly; in-use pens remain stable at cool ambient room temperature for ~28 days (product-specific).',
  },
  {
    q: 'A 33-year-old pregnant woman at 28 weeks gestation is diagnosed with gestational diabetes inadequately controlled on diet alone. Under Ghana STG/WHO guidance, which pharmacotherapy is preferred?',
    o: [
      'Insulin therapy (or metformin where appropriate per obstetric protocol), avoiding sulfonylureas with placental transfer issues as first choice when insulin is available',
      'Oral glibenclamide 15 mg daily monotherapy as universal first choice before diet',
      'Pioglitazone 30 mg daily',
      'Acarbose 300 mg three times daily only',
    ],
    e: 'Human insulin does not cross the placenta and provides tight fetal glucose safety as gold-standard therapy in gestational diabetes when lifestyle measures do not meet targets.',
  },
  {
    q: 'A 41-year-old woman on levothyroxine 100 mcg every morning starts daily ferrous sulphate and calcium carbonate supplements for postpartum anemia and osteopenia. How should dosing be scheduled?',
    o: [
      'Take levothyroxine on an empty stomach with water 30–60 minutes before breakfast and separate iron/calcium/soy/PPIs by at least 4 hours',
      'Take levothyroxine with milk and iron tablets together at breakfast',
      'Take levothyroxine every evening immediately after calcium supplements',
      'Halve levothyroxine dose whenever iron is swallowed',
    ],
    e: 'Iron, calcium, aluminium antacids, bile acid sequestrants, and sucralfate bind levothyroxine in the gut and reduce absorption; separating by >=4 hours preserves euthyroidism.',
  },
  {
    q: 'A 28-year-old woman recently started carbimazole 30 mg daily for Graves hyperthyroidism presents with fever and a painful sore throat on week 4. What critical adverse reaction must be ruled out immediately?',
    o: [
      'Thionamide-induced agranulocytosis — advise stopping carbimazole temporarily and obtaining an urgent full blood count with white cell differential',
      'Benign hypothyroidism — increase carbimazole to 60 mg daily',
      'Thyroid storm requiring OTC paracetamol lozenges only',
      'Iodine allergy requiring potassium iodide gargles at home',
    ],
    e: 'Carbimazole/methimazole and propylthiouracil carry a rare idiosyncratic risk of agranulocytosis; sudden fever, mouth ulcers, or sore throat requires urgent neutrophil count before continuing.',
  },
  {
    q: 'Why is propylthiouracil (PTU) specifically preferred over carbimazole/methimazole during the FIRST trimester of pregnancy in Graves disease, before switching back in the second trimester?',
    o: [
      'Carbimazole/methimazole carries higher risk of congenital aplasia cutis and embryopathy in organogenesis, whereas PTU has less severe early teratogenicity (though higher maternal hepatotoxicity later)',
      'PTU has zero placental crossing',
      'Carbimazole causes severe maternal hypoglycemia in trimester 1',
      'PTU cures Graves antibodies permanently within 8 weeks',
    ],
    e: 'Trimester-specific thionamide switching minimizes first-trimester methimazole/carbimazole embryopathy while limiting prolonged maternal PTU hepatotoxicity risk in trimesters 2–3.',
  },
  {
    q: 'A 52-year-old man with severe COPD and chronic arthritis has taken oral prednisolone 30 mg daily for 8 weeks and now wants to stop taking it immediately because his knee pain resolved. What risk does abrupt withdrawal carry?',
    o: [
      'Hypothalamic-pituitary-adrenal (HPA) axis suppression leading to acute adrenal crisis (hypotension, hypoglycemia, collapse)',
      'Sudden irreversible Cushing syndrome',
      'Immediate pulmonary fibrosis reversal',
      'Hypercalcemia from excessive PTH surge',
    ],
    e: 'Systemic corticosteroids given >2–3 weeks at supraphysiologic doses suppress endogenous ACTH/cortisol; sudden cessation can trigger life-threatening adrenal insufficiency.',
  },
  {
    q: 'A 30-year-old man with mild persistent asthma uses a budesonide dry-powder inhaler twice daily and asks how to avoid hoarseness and white patches on his tongue. What counseling prevents oral candidiasis?',
    o: [
      'Rinse mouth with water and spit out immediately after every inhaled corticosteroid dose (and brush teeth at regular times)',
      'Swallow the rinse water after every inhalation',
      'Stop using the preventer inhaler whenever wheezing subsides for 2 days',
      'Store the dry-powder inhaler in the refrigerator to kill spores',
    ],
    e: 'Oropharyngeal deposition of inhaled corticosteroids suppresses local mucosal immunity, promoting Candida albicans thrush and dysphonia; rinsing and spitting markedly lowers this ADR.',
  },
  {
    q: 'A 65-year-old man with severe COPD (GOLD group E with recurrent exacerbations and eosinophils 340 cells/uL) is prescribed inhaled tiotropium + formoterol + budesonide. What pharmacological role does tiotropium play?',
    o: [
      'Long-acting muscarinic antagonist (LAMA) producing sustained M3 bronchodilation and reducing COPD exacerbations',
      'Short-acting beta-2 agonist for rescue relief within 2 minutes only',
      'Leukotriene receptor antagonist inhibiting mast cell degranulation',
      'Systemic phosphodiesterase-4 inhibitor requiring therapeutic drug levels',
    ],
    e: 'Tiotropium blocks bronchial M3 muscarinic receptors over 24 hours, decreasing cholinergic bronchomotor tone, hyperinflation, and exacerbation frequency in COPD.',
  },
  {
    q: 'A 58-year-old patient with COPD on oral theophylline sustained-release 300 mg twice daily starts ciprofloxacin 500 mg twice daily and develops nausea, insomnia, tremor, and palpitations. Why did toxicity occur?',
    o: [
      'Ciprofloxacin inhibits CYP1A2 metabolism of theophylline, markedly increasing plasma theophylline concentrations',
      'Ciprofloxacin displaces theophylline from hemoglobin',
      'Theophylline converts ciprofloxacin into neurotoxic metabolites',
      'Ciprofloxacin prevents renal excretion of potassium',
    ],
    e: 'Theophylline has a narrow therapeutic index (10–20 mg/L) and is cleared predominantly by CYP1A2; ciprofloxacin, fluvoxamine, and smoking cessation sharply raise serum theophylline levels.',
  },
  {
    q: 'Which beta-blocker requires extreme caution or avoidance in moderate-to-severe bronchial asthma, and why?',
    o: [
      'Non-selective beta-blockers like propranolol or timolol (including ophthalmic timolol drops) block bronchial beta-2 receptors and can trigger severe bronchospasm',
      'Amlodipine because it blocks alpha-2 receptors in alveoli',
      'Furosemide because it dries bronchial cilia',
      'Losartan because it elevates bradykinin levels',
    ],
    e: 'Beta-2 antagonism opposes airway smooth muscle relaxation and blunts rescue response to salbutamol; even systemic absorption from timolol eye drops can trigger life-threatening bronchospasm.',
  },
  {
    q: 'A 45-year-old man receives standard quadruple eradication therapy for Helicobacter pylori-positive duodenal ulcer. Which combination matches a Ghana STG/standard clarithromycin-based or bismuth-based regimen?',
    o: [
      'Omeprazole (PPI) twice daily + amoxicillin 1 g twice daily + clarithromycin 500 mg twice daily (or metronidazole if penicillin-allergic) for 10–14 days',
      'Omeprazole 20 mg once daily alone for 7 days',
      'Amoxicillin 500 mg single dose + magnesium trisilicate',
      'Ranitidine + loperamide + ciprofloxacin for 3 days',
    ],
    e: 'Effective H. pylori eradication pairs potent acid suppression (twice-daily PPI) with two/three active antimicrobials (e.g., amoxicillin + clarithromycin, or bismuth quadruple therapy) for 10–14 days.',
  },
  {
    q: 'When counseling a patient prescribed omeprazole 20 mg once daily for gastroesophageal reflux disease (GERD), what administration timing produces maximal acid suppression?',
    o: [
      'Take 30–60 minutes before breakfast so peak proton-pump blocker plasma levels match meal-activated gastric parietal H+/K+-ATPase pumps',
      'Take at bedtime with a cup of cold milk',
      'Crush enteric-coated omeprazole pellets and chew them thoroughly',
      'Take only simultaneously with antacid suspension after dinner',
    ],
    e: 'PPIs only inhibit actively secreting proton pumps; dosing 30–60 minutes before the first meal ensures drug absorption coincides with postprandial pump insertion, while intact enteric coating prevents gastric acid degradation.',
  },
  {
    q: 'A 68-year-old woman taking omeprazole 40 mg daily for 4 years asks why her clinician mentioned tapering or stepping down if symptoms are mild. Which long-term risks are associated with prolonged unnecessary PPI exposure?',
    o: [
      'Hypomagnesemia, increased risk of C. difficile infection, vitamin B12 deficiency, and modest fragility fracture risk',
      'Severe hyperkalemia and bradycardia within 48 hours',
      'Rapid tooth enamel fluorosis and hypercalcemia',
      'Immediate systemic lupus within 2 weeks',
    ],
    e: 'Chronic unnecessary high-dose PPI use reduces gastric acid defense and divalent cation/B12 absorption, increasing enteric infections, hypomagnesemia, and fracture risk; tapering prevents rebound acid hypersecretion.',
  },
  {
    q: 'A patient with chemotherapy-induced nausea or severe gastroparesis is prescribed metoclopramide 10 mg three times daily. What neurological adverse effect must patients watch for, especially young adults and prolonged users?',
    o: [
      'Extrapyramidal symptoms (acute dystonic reactions such as oculogyric crisis/torticollis, akathisia, or tardive dyskinesia with >5 days use)',
      'Optic neuritis with loss of red-green vision',
      'Sensorineural ototoxicity in high frequencies',
      'Severe peripheral motor paralysis of the diaphragm',
    ],
    e: 'Metoclopramide crosses the blood-brain barrier and blocks central D2 receptors, causing acute dystonia and tardive dyskinesia; regulatory guidance limits continuous oral use to <=5 days.',
  },
  {
    q: 'A 46-year-old man with ulcerative colitis flare achieves remission on oral prednisolone taper and maintenance mesalazine (5-ASA). Why is oral mesalazine coated or formulated with delayed/pH-dependent release?',
    o: [
      'Topical luminal delivery to the inflamed colonic mucosa is required while preventing premature upper GI absorption and systemic breakdown',
      'Plain mesalazine causes immediate esophageal perforation in stomach acid',
      'Delayed release transforms mesalazine into prednisone in the liver',
      'Colon bacteria degrade mesalazine before it can dissolve anywhere',
    ],
    e: '5-Aminosalicylic acid acts topically on colonic epithelium; azo-prodrugs (sulfasalazine, balsalazide) or pH/time-release coatings ensure delivery to the ileum and colon.',
  },
  {
    q: 'A 52-year-old man with decompensated cirrhosis and overt hepatic encephalopathy (confusion, asterixis) starts oral lactulose syrup 30 mL three times daily. What target bowel frequency guides dose titration?',
    o: [
      'Adjust dose to achieve 2–3 soft stools per day (avoiding excessive watery diarrhoea that causes dehydration and worsens encephalopathy)',
      'Achieve 10–12 profuse watery stools per day',
      'Prevent bowel movements for 72 hours so lactulose stays in the blood',
      'Stop lactulose once serum bilirubin falls by 5%',
    ],
    e: 'Colonic bacteria ferment lactulose to acidic metabolites that trap NH3 as poorly absorbed NH4+ and accelerate gut transit; titrating to 2–3 soft stools daily maximizes ammonia clearance without volume depletion.',
  },
  {
    q: 'Which diuretic combination is the mainstay for treating cirrhotic ascites to maintain normokalemia and target secondary hyperaldosteronism?',
    o: [
      'Spironolactone plus low-dose furosemide (typically starting around a 100 mg : 40 mg ratio)',
      'Hydrochlorothiazide 100 mg monotherapy',
      'Acetazolamide 500 mg daily monotherapy',
      'Mannitol infusion daily',
    ],
    e: 'Hyperaldosteronism drives sodium retention in cirrhosis; pairing an aldosterone antagonist (spironolactone) with furosemide in a 100:40 ratio optimizes natriuresis while balancing serum potassium.',
  },
  {
    q: 'A 39-year-old patient with chronic osteoarthritis requires daily analgesia and has a history of a healed bleeding duodenal ulcer 1 year ago. If an oral NSAID is truly needed alongside gastroprotection, which approach minimizes GI re-bleeding?',
    o: [
      'Consider non-pharmacological/paracetamol or topical NSAIDs first; if systemic therapy is needed, combine a COX-2 selective agent (e.g., celecoxib) with a daily PPI, avoiding non-selective NSAIDs without gastroprotection',
      'Give ketorolac 30 mg orally four times daily with antacid tablets only',
      'Give aspirin 600 mg four times daily before meals',
      'Give diclofenac suppositories because rectal NSAIDs never cause gastric ulcers',
    ],
    e: 'Rectal/parenteral NSAIDs still inhibit systemic COX-1 gastroprotective prostaglandins; prior ulcer bleed warrants maximal GI protection (celecoxib + PPI, or avoiding oral NSAIDs completely if cardiovascularly high-risk).',
  },
  {
    q: 'A patient with acute diabetic ketoacidosis (DKA) presents with blood glucose 26 mmol/L, arterial pH 7.12, serum potassium 3.2 mmol/L, and severe dehydration. Before starting IV regular insulin infusion, what must be addressed?',
    o: [
      'Correct hypokalemia FIRST (ensure K+ >=3.3 mmol/L while hydrating with isotonic saline) because insulin drives potassium intracellularly and can trigger fatal hypokalemic arrest',
      'Administer 50 units of IV insulin glargine bolus immediately',
      'Give IV sodium bicarbonate 200 mEq before measuring fluids',
      'Give oral metformin 1000 mg once awake',
    ],
    e: 'Insulin activates Na+/K+-ATPase and shifts extracellular K+ into cells rapidly; in DKA with initial K+ <3.3 mmol/L, potassium replacement and saline resuscitation precede insulin infusion.',
  },
  {
    q: 'A 44-year-old patient with type 2 diabetes on basal-bolus insulin wakes up consistently at 7:00 AM with capillary blood glucose 11.8 mmol/L, after having a 3:00 AM reading of 2.6 mmol/L with night sweats. What phenomenon explains this?',
    o: [
      'Somogyi effect (rebound early-morning hyperglycemia triggered by counter-regulatory hormones responding to nocturnal hypoglycemia); REDUCE the evening basal insulin dose',
      'Insulin pump crystallization; DOUBLE the bedtime basal insulin dose',
      'Dawn phenomenon purely; add 10 units extra NPH at bedtime',
      'Acute insulin allergy',
    ],
    e: 'Distinguishing Somogyi rebound (3 AM hypoglycemia -> counter-regulatory surge) from the Dawn phenomenon (progressive early-morning rise without nocturnal hypoglycemia) prevents dangerously increasing bedtime insulin.',
  },
  {
    q: 'A 61-year-old woman taking alendronate 70 mg once weekly for postmenopausal osteoporosis asks how to take her tablet properly. Which counseling prevents severe esophageal irritation?',
    o: [
      'Swallow whole first thing in the morning with a full glass of plain tap water on an empty stomach, remain upright (sitting or standing) and fast for at least 30 minutes afterward',
      'Swallow with fresh orange juice at bedtime immediately before sleeping',
      'Chew the tablet alongside her daily calcium + vitamin D tablet',
      'Take every morning after a heavy breakfast',
    ],
    e: 'Oral bisphosphonates have <1% oral bioavailability (destroyed by food/calcium/coffee/mineral water) and are intensely caustic to esophageal mucosa if the patient lies down within 30 minutes.',
  },
  {
    q: 'A patient with severe iron-deficiency anemia asks whether taking vitamin C alongside oral ferrous fumarate improves therapy. What is the physiological explanation?',
    o: [
      'Ascorbic acid reduces ferric (Fe3+) iron to soluble ferrous (Fe2+) iron and forms absorbable chelates in the duodenum, enhancing iron absorption',
      'Vitamin C directly turns into hemoglobin inside enterocytes',
      'Vitamin C prevents stool darkening completely',
      'Vitamin C blocks mucosal ferritin completely causing iron toxicity',
    ],
    e: 'Acidic reducing agents like ascorbic acid maintain iron in the soluble Fe2+ state required for DMT1 mucosal transport.',
  },
  {
    q: 'A 35-year-old woman with irritable bowel syndrome (predominant abdominal cramping) receives hyoscine butylbromide (Buscopan) 10 mg three times daily. What is its mechanism and expected anticholinergic side effect?',
    o: [
      'Quaternary antimuscarinic spasmolytic relaxing GI smooth muscle with poor CNS penetration; can still cause dry mouth, blurred vision, constipation, and urinary hesitancy',
      'Direct mu-opioid agonist causing severe respiratory depression',
      'Serotonin 5-HT3 antagonist causing extrapyramidal tremor',
      'Osmotic laxative causing rapid osmotic diarrhoea',
    ],
    e: 'Hyoscine butylbromide blocks peripheral muscarinic receptors in gut smooth muscle; quaternary ammonium polarity limits central sedation compared with hyoscine hydrobromide, though peripheral anticholinergic effects occur.',
  },
  {
    q: 'A 50-year-old man with chronic constipation starts bulk-forming ispaghula husk (psyllium) sachets. What warning is crucial so the supplement does not worsen obstruction?',
    o: [
      'Mix thoroughly with plenty of water and drink extra fluids throughout the day; avoid taking immediately before bedtime or in esophageal stricture/impaction',
      'Swallow the dry powder straight followed by minimal water',
      'Take simultaneously with all thyroid and cardiac tablets in the same glass',
      'Expect instant evacuation within 30 minutes like IV neostigmine',
    ],
    e: 'Hydrophilic mucilloid fibers swell substantially on contact with fluid and can cause esophageal or intestinal obstruction if swallowed with inadequate liquid.',
  },
  {
    q: 'A patient with severe ulcerative esophagitis uses sucralfate suspension 1 g four times daily. Why must sucralfate NOT be taken simultaneously with omeprazole or oral fluoroquinolones?',
    o: [
      'Sucralfate requires gastric acidity to form its protective viscous gel and binds fluoroquinolones/digoxin/phenytoin, reducing absorption if not separated by >=2 hours',
      'Sucralfate permanently destroys omeprazole capsules in the colon',
      'Sucralfate causes metabolic alkalosis within 15 minutes',
      'Fluoroquinolones dissolve sucralfate aluminum entirely into toxic blood ions',
    ],
    e: 'Sucralfate works best in acidic pH (take on empty stomach, >=30–60 min after/before PPIs) and adsorbs other oral drugs like ciprofloxacin and levothyroxine.',
  },
  {
    q: 'A 43-year-old man with exercise-induced bronchoconstriction asks when to inhale his prescribed salbutamol MDI before football practice. What is the optimal timing?',
    o: [
      '10–15 minutes before exercise (using 2 puffs, preferably with a spacer if needed)',
      'Four hours before exercise only',
      'Immediately after finishing exercise even without symptoms',
      'Daily only when asleep',
    ],
    e: 'Short-acting beta-2 agonists act within 3–5 minutes and protect against exercise-induced bronchospasm for 2–4 hours when inhaled 10–15 minutes prior to exertion.',
  },
  {
    q: 'Which smoking-cessation counseling point specifically applies to psychiatric or chronically medicated patients taking clozapine, olanzapine, or theophylline when they QUIT tobacco smoking?',
    o: [
      'Polycyclic aromatic hydrocarbons in tobacco smoke induce CYP1A2; quitting smoking reverses this induction and can cause clozapine, olanzapine, or theophylline plasma levels to rise markedly',
      'Nicotine patches destroy hepatic CYP1A2 enzymes directly',
      'Quitting smoking accelerates theophylline clearance threefold',
      'Tobacco smoke inhibits all renal tubular secretion',
    ],
    e: 'It is cigarette smoke tar hydrocarbons—not nicotine—that induce CYP1A2; stopping smoking increases concentrations of CYP1A2 substrates (clozapine, olanzapine, theophylline, caffeine), requiring dose review.',
  },
  {
    q: 'A 57-year-old woman with type 2 diabetes starting empagliflozin 10 mg daily asks what urinary and metabolic warning signs she should monitor. Which counseling is essential?',
    o: [
      'Maintain good hydration and genital hygiene (risk of genital mycotic infections and volume depletion), and seek urgent care for nausea/vomiting/abdominal pain even if fingerstick glucose is only mildly elevated (euglycemic DKA)',
      'Expect persistent dark red hematuria as a harmless sign of glucose excretion',
      'Restrict water intake to 500 mL/day while on empagliflozin',
      'Take extra empagliflozin during prolonged fasting before surgery',
    ],
    e: 'SGLT2 inhibitors promote osmotic glucosuria (raising mycotic infection and hypovolemia risk) and can rarely trigger euglycemic diabetic ketoacidosis during illness, fasting, or surgical stress.',
  },
  {
    q: 'A 29-year-old patient using oral montelukast 10 mg once daily for allergic rhinitis and asthma notices vivid nightmares, irritability, and low mood after starting therapy. What action should the pharmacist advise?',
    o: [
      'Refer promptly to the prescriber to evaluate stopping montelukast due to recognized leukotriene-antagonist neuropsychiatric adverse effects',
      'Double montelukast to 20 mg at night to improve sleep depth',
      'Tell the patient montelukast cannot cross into the CNS or alter mood',
      'Switch to aspirin 600 mg nightly',
    ],
    e: 'Montelukast carries regulatory boxed warnings for neuropsychiatric events (agitation, vivid dreams, depression, suicidality); prompt clinician review and discontinuation are advised if these emerge.',
  },
  {
    q: 'A 48-year-old woman taking subcutaneous semaglutide weekly for type 2 diabetes reports severe persistent epigastric pain radiating to her back with intractable vomiting. What serious ADR must be excluded urgently?',
    o: [
      'Acute pancreatitis — stop the GLP-1 receptor agonist immediately and seek urgent medical evaluation',
      'Simple dyspepsia — dispense double-dose peppermint capsules only',
      'Acute hyperthyroidism',
      'Benign bile stasis from dietary fiber',
    ],
    e: 'Severe, persistent abdominal pain radiating to the back with vomiting is a classic red flag for GLP-1 RA-associated acute pancreatitis; discontinue the drug and refer urgently.',
  },
  {
    q: 'A 60-year-old patient presents with persistent watery diarrhoea refractory to ORS while receiving octreotide for secretory carcinoid diarrhoea. How does lactulose differ mechanistically from loperamide?',
    o: [
      'Loperamide stimulates peripheral mu-opioid receptors in the myenteric plexus to slow peristalsis and enhance water absorption, whereas lactulose is a non-absorbable disaccharide osmotic laxative',
      'Loperamide strongly enters the brain to cause euphoria at 2 mg doses',
      'Lactulose paralyzes colonic smooth muscle via nicotinic blockade',
      'Both drugs act identically on serotonin 5-HT4 receptors',
    ],
    e: 'Loperamide is a P-glycoprotein substrate restricted largely to peripheral gut mu-opioid receptors at therapeutic doses, slowing transit; lactulose draws water into the lumen.',
  },
  {
    q: 'A patient with acute exacerbation of moderate COPD receives oral prednisolone 40 mg daily for 5 days alongside nebulized bronchodilators and antibiotics (if purulent sputum). Why is a 5-day systemic steroid burst NOT usually tapered slowly?',
    o: [
      'Short courses (<=7–14 days, such as 5 days for acute asthma/COPD) rarely cause prolonged clinically significant HPA-axis suppression and can stop cleanly once exacerbation resolves',
      'Prednisolone has a 21-day biological half-life in adipose tissue',
      'COPD patients cannot absorb low-dose steroid tablets below 20 mg',
      'Tapering over 5 days causes immediate hypoglycemia',
    ],
    e: 'Short 5–7 day bursts for acute airway exacerbations do not meaningfully suppress the HPA axis long term unless the patient was already on chronic maintenance steroids.',
  },
  {
    q: 'A 35-year-old patient with anaphylaxis after a peanut exposure receives intramuscular epinephrine (adrenaline) 0.5 mg (0.5 mL of 1:1000) into the anterolateral mid-thigh. Why is IM mid-thigh preferred over subcutaneous or IV bolus in community/initial emergency care?',
    o: [
      'IM injection in the vastus lateralis achieves rapid, reliable peak plasma levels within minutes while avoiding fatal arrhythmias associated with rapid undiluted IV bolus',
      'Subcutaneous deltoid injection absorbs five times faster during shock',
      'Intramuscular thigh epinephrine has a 12-hour elimination half-life',
      '1:1000 concentration is formulated exclusively for rapid IV push',
    ],
    e: 'Vastus lateralis IM epinephrine 1:1000 (0.5 mg adult; 0.3 mg child 6–12 yr; 0.15 mg <6 yr) provides fast, safe peak levels even when peripheral cutaneous perfusion drops in anaphylactic shock.',
  },
  {
    q: 'Following emergency epinephrine stabilization of anaphylaxis, which secondary medications may clinicians use, and why do antihistamines and corticosteroids NEVER replace first-line epinephrine?',
    o: [
      'Antihistamines relieve cutaneous itching/urticaria and steroids take hours to act—neither reverses acute upper-airway edema, bronchospasm, or distributive shock quickly enough',
      'Cetirizine reverses laryngeal edema within 90 seconds',
      'IV hydrocortisone raises blood pressure faster than alpha-1 agonism',
      'Oral diphenhydramine eliminates biphasic anaphylaxis completely within 2 minutes',
    ],
    e: 'Only epinephrine rapidly reverses vasodilation, mucosal edema, and mast-cell mediator release via alpha-1 and beta-2 adrenergic action; antihistamines and steroids are secondary adjuncts only.',
  },
  {
    q: 'A 44-year-old man with allergic rhinitis uses oxymetazoline 0.05% nasal spray continuously every 4 hours for 3 weeks and now complains of complete nasal blockage whenever the spray wears off. What condition developed?',
    o: [
      'Rhinitis medicamentosa (rebound nasal congestion from alpha-adrenergic receptor tachyphylaxis); limit topical nasal decongestants to 3–5 days max and transition to intranasal steroid + saline',
      'Nasal fungal granuloma requiring oral amphotericin',
      'Systemic cholinergic hypersensitivity',
      'Permanent nasal septal perforation within 10 days',
    ],
    e: 'Prolonged (>3–5 days) use of topical nasal decongestants (oxymetazoline/xylometazoline) causes rebound hyperemia/congestion; management requires stopping the spray and bridging with saline or intranasal corticosteroid.',
  },
  {
    q: 'A patient with chronic pancreatitis takes pancrelipase (pancreatic enzyme replacement) capsules. When must capsules be taken to effectively digest fats and proteins?',
    o: [
      'Immediately before or evenly spaced throughout every meal and snack (do NOT crush/chew enteric-coated microspheres)',
      'Two hours after dinner at bedtime only',
      'Dissolved in hot tea 1 hour before meals',
      'Once weekly regardless of dietary fat intake',
    ],
    e: 'Pancreatic enzymes must mix directly with ingested chyme during meals/snacks; crushing enteric beads exposes lipase to gastric acid inactivation and irritates oral mucosa.',
  },
  {
    q: 'A 50-year-old man with gastroesophageal reflux and chronic nocturnal coughing takes famotidine 20 mg at bedtime instead of a PPI. How do H2-receptor antagonists differ pharmacodynamically from PPIs?',
    o: [
      'H2 blockers competitively block basolateral histamine H2 receptors (subject to rapid tachyphylaxis over days-weeks), whereas PPIs irreversibly block the final common H+/K+-ATPase proton pump',
      'H2 blockers permanently bind parietal pumps for 72 hours',
      'PPIs block acetylcholine muscarinic M1 receptors only',
      'H2 blockers raise gastric pH above 7.5 for 24 hours without tolerance',
    ],
    e: 'Because gastrin and vagal acetylcholine pathways remain active and histamine tolerance develops with chronic H2RA use, PPIs achieve stronger sustained 24-hour acid inhibition.',
  },
  {
    q: 'A 63-year-old man with type 2 diabetes receives glimepiride 4 mg daily and misses lunch during busy market work, becoming sweaty, shaky, and confused (capillary glucose 2.5 mmol/L), though still alert and swallowing safely. How much fast-acting carbohydrate is advised?',
    o: [
      'Apply the 15–20 g fast-acting carbohydrate rule (e.g., 3–4 glucose tablets, half cup juice/regular soda, or sugar water), recheck glucose in 15 minutes, then give complex food/snack',
      'Inject 10 units of rapid insulin to drive glucose into brain cells',
      'Give a high-fat chocolate bar alone as fastest rescue',
      'Force him to jog for 10 minutes before drinking water',
    ],
    e: 'In conscious hypoglycemia ("Rule of 15"), 15–20 g simple oral carbohydrate raises glucose rapidly without fat delaying gastric emptying, followed by a 15-minute recheck and longer-acting starch/protein.',
  },
  {
    q: 'Which diabetes oral agent slows glucose absorption specifically by inhibiting intestinal brush-border alpha-glucosidases, and what must treat hypoglycemia if it occurs on acarbose + insulin?',
    o: [
      'Acarbose; hypoglycemia MUST be treated with pure glucose/dextrose tablets or milk (not table sugar/sucrose, because acarbose blocks sucrase breakdown)',
      'Pioglitazone; treat with white rice',
      'Sitagliptin; sucrose cannot be absorbed',
      'Metformin; treat exclusively with intramuscular vitamin B12',
    ],
    e: 'Alpha-glucosidase inhibitors (acarbose, miglitol) prevent sucrose cleavage into glucose + fructose, so sucrose fails to rescue acute hypoglycemia—pure glucose/dextrose is required.',
  },
  {
    q: 'A 54-year-old man starting pioglitazone 30 mg daily for insulin resistance complains 2 months later of weight gain (+4 kg), ankle edema, and new exertional dyspnea. Why must pioglitazone be stopped?',
    o: [
      'Thiazolidinediones cause PPAR-gamma-mediated renal sodium and fluid retention that can precipitate or worsen heart failure',
      'Pioglitazone triggers severe lactic acidosis directly in skeletal muscle',
      'Pioglitazone induces acute thyrotoxicosis',
      'Pioglitazone blocks pulmonary surfactant synthesis',
    ],
    e: 'Pioglitazone is contraindicated in NYHA Class III–IV heart failure (and cautioned in any cardiac dysfunction) due to significant fluid retention and plasma volume expansion.',
  },
  {
    q: 'A 25-year-old woman taking oral ciprofloxacin asks why she suddenly developed mild heartburn and nausea. Why is bismuth subsalicylate AVOIDED in children <16–18 years with viral flu-like illness or chickenpox?',
    o: [
      'Salicylate moiety in bismuth subsalicylate carries risk of Reye syndrome (acute encephalopathy + hepatic steatosis) in children/adolescents recovering from viral illness',
      'Bismuth permanently stains deciduous teeth bright green',
      'Subsalicylate induces severe status epilepticus in all toddlers',
      'Bismuth destroys zinc absorption permanently for 1 year',
    ],
    e: 'Pepto-Bismol (bismuth subsalicylate) delivers systemic salicylate; like aspirin, it is avoided in children and teenagers with suspected viral infections due to Reye syndrome.',
  },
  {
    q: 'A patient with acute upper GI bleeding from esophageal varices in portal hypertension receives IV octreotide infusion alongside prophylactic antibiotics. What is octreotide\'s vascular mechanism here?',
    o: [
      'Somatostatin analog inhibits vasodilatory GI hormones (e.g., glucagon), producing splanchnic arteriolar vasoconstriction that lowers portal venous pressure',
      'Octreotide directly cross-links fibrin clots at bleeding sites',
      'Octreotide raises systemic blood pressure by alpha-1 agonism',
      'Octreotide inhibits gastric H+/K+-ATPase irreversibly',
    ],
    e: 'Octreotide decreases splanchnic blood flow and portal venous pressure rapidly, serving as first-line vasoactive therapy before urgent endoscopic variceal band ligation.',
  },
  {
    q: 'A 38-year-old woman with subclinical hypothyroidism starts levothyroxine 50 mcg daily. Why should TSH NOT be rechecked 5 days later to judge steady-state adequacy?',
    o: [
      'Levothyroxine has a ~7-day elimination half-life and the pituitary-thyroid feedback axis requires 4–8 weeks (usually 6 weeks) to reach a new TSH steady state',
      'TSH disappears completely from blood for 90 days after tablet 1',
      'Levothyroxine takes 3 months just to leave the small intestine',
      'TSH labs are invalidated unless levothyroxine is stopped for 72 hours first',
    ],
    e: 'Because T4 half-life is ~6–7 days and hypothalamic-pituitary TSH equilibration lags behind serum T4 changes, repeat TSH monitoring occurs 6–8 weeks after initiation or dose change.',
  },
  {
    q: 'Which inhaled medication provides BOTH rapid bronchodilation within minutes AND anti-inflammatory controller protection in a single inhaler (MART/AIR regimen)?',
    o: [
      'Budesonide-formoterol combination inhaler',
      'Fluticasone-salmeterol (salmeterol has slow onset so unsuitable for quick rescue)',
      'Tiotropium bromide monotherapy',
      'Beclomethasone alone',
    ],
    e: 'Formoterol combines rapid onset (~1–3 minutes, similar to salbutamol) with 12-hour duration; paired with ICS (budesonide), it works for both anti-inflammatory relief and maintenance.',
  },
  {
    q: 'A 45-year-old man with chronic hypercalcemia from primary hyperparathyroidism receives an emergency IV saline infusion while awaiting further workup. Why is loop diuretic (furosemide) ONLY considered AFTER correcting intravascular volume?',
    o: [
      'Giving furosemide before saline resuscitation worsens hypovolemia, decreases GFR, and paradoxically impairs renal calcium clearance',
      'Furosemide causes rapid bone calcium deposition within 5 minutes',
      'Furosemide shifts calcium into erythrocytes only when dehydrated',
      'Normal saline chelates parathyroid hormone directly',
    ],
    e: 'Patients with severe hypercalcemia are markedly volume-depleted due to nephrogenic diabetes insipidus; aggressive isotonic 0.9% saline restores GFR and calciuresis first.',
  },
  {
    q: 'A patient taking oral senna tablets daily for 8 months asks whether chronic stimulant laxatives damage the bowel. How does senna differ from macrogol (polyethylene glycol 3350) for long-term functional constipation?',
    o: [
      'Macrogol is an inert iso-osmotic laxative safe for chronic maintenance without mucosal tolerance, whereas stimulant laxatives (senna/bisacodyl) irritate the myenteric plexus and risk cramping, melanosis coli, and electrolyte loss with overuse',
      'Senna never causes abdominal colic or potassium loss',
      'Macrogol causes severe systemic hypernatremia within 2 doses',
      'Senna is purely an inert bulk fiber',
    ],
    e: 'Osmotic agents like PEG 3350 soften stools gently without tolerance or melanosis coli, making them preferred first-line for chronic functional constipation over habitual stimulant laxatives.',
  },
];

const PAED_CNS_OTC_SPECS: ReadonlyArray<MediumTestQuestionSpec> = [
  {
    q: 'A 28-year-old woman with generalized tonic-clonic epilepsy presents with a new prescription for sodium valproate 500 mg twice daily. Under international and Ghana pharmacy safety standards, what critical warning applies to females of childbearing potential?',
    o: [
      'Valproate carries very high risk of major congenital malformations (neural tube defects ~10%) and neurodevelopmental disorders (30–40%); avoid unless no alternative exists and ensure strict pregnancy prevention + folic acid',
      'Valproate is the safest antiepileptic drug in pregnancy without contraception',
      'Stopping valproate for just 24 hours before conception prevents all risk',
      'Valproate improves fetal IQ when taken in the first trimester',
    ],
    e: 'Valproate is strictly contraindicated in pregnancy for migraine/bipolar and only used in epilepsy when all other options fail or are unsuitable under a strict Pregnancy Prevention Programme.',
  },
  {
    q: 'A 24-year-old man with newly diagnosed tonic-clonic seizures is started on carbamazepine 200 mg twice daily, and 4 weeks later his seizures partly return despite strict adherence. What pharmacokinetic mechanism explains this?',
    o: [
      'Hepatic CYP3A4 auto-induction accelerates carbamazepine\'s own clearance over 2–4 weeks, often requiring gradual upward dose titration',
      'Carbamazepine destroys gastric acid preventing its own dissolution',
      'Carbamazepine induces renal tubular reabsorption of sodium',
      'Carbamazepine binds serum albumin permanently on week 4',
    ],
    e: 'Carbamazepine induces CYP3A4 and epoxide hydrolase, cutting its own half-life from ~35 hours initially down to ~12–17 hours after 3–5 weeks of therapy.',
  },
  {
    q: 'Before initiating carbamazepine (or allopurinol) in patients of certain Asian ancestries, pharmacogenomic HLA screening (HLA-B*1502 for carbamazepine) helps prevent which potentially fatal hypersensitivity syndrome?',
    o: [
      'Stevens-Johnson syndrome / Toxic Epidermal Necrolysis (SJS/TEN)',
      'Malignant hyperthermia during dental anesthesia',
      'Acute interstitial nephritis without rash',
      'Pulmonary arterial hypertension',
    ],
    e: 'HLA-B*1502 strongly predicts carbamazepine-induced SJS/TEN (and HLA-B*5801 predicts allopurinol SJS/DRESS); any painful rash, mucosal blisters, or fever demands immediate drug withdrawal.',
  },
  {
    q: 'A 31-year-old woman with depression taking fluoxetine 20 mg daily asks for OTC dextromethorphan cough syrup and tramadol for back pain. Why must this three-drug combination be flagged?',
    o: [
      'Additive serotonergic stimulation (fluoxetine + tramadol + dextromethorphan) risks life-threatening serotonin syndrome (hyperthermia, clonus, agitation, diaphoresis) plus CYP2D6 inhibition reducing tramadol analgesia',
      'Fluoxetine converts dextromethorphan into aspirin',
      'Tramadol causes immediate renal failure with SSRIs',
      'Dextromethorphan neutralizes fluoxetine completely within 30 minutes',
    ],
    e: 'Fluoxetine potently inhibits CYP2D6 and boosts synaptic serotonin; pairing SSRIs with tramadol, dextromethorphan, linezolid, or triptans/MAOIs markedly increases serotonin toxicity risk.',
  },
  {
    q: 'A 68-year-old man with Parkinson disease is prescribed levodopa/carbidopa 100/25 mg three times daily. What specific pharmacological role does carbidopa perform?',
    o: [
      'Inhibits peripheral aromatic L-amino acid decarboxylase (DOPA decarboxylase) outside the blood-brain barrier, reducing peripheral nausea/hypotension and boosting CNS levodopa delivery',
      'Crosses into the substantia nigra to stimulate D2 receptors directly',
      'Inhibits monoamine oxidase-B selectively in the striatum',
      'Chelated copper from cerebrospinal fluid',
    ],
    e: 'Carbidopa does not cross the blood-brain barrier; by blocking peripheral conversion of levodopa to dopamine, it cuts systemic GI/orthostatic side effects and lowers levodopa dose needs ~75%.',
  },
  {
    q: 'A patient taking levodopa/carbidopa reports sudden loss of symptom control ("wearing-off") whenever he swallows his tablet with a heavy high-protein meat meal. What dietary counseling helps?',
    o: [
      'Large neutral amino acids from dietary protein compete with levodopa transport across gut and blood-brain barrier; take levodopa 30–60 minutes before meals (or redistribute heavy protein to evening)',
      'Eat a high-protein steak alongside every dose to protect the stomach',
      'Add pyridoxine 500 mg daily to double carbidopa speed',
      'Switch to high-dose iron tablets taken simultaneously with levodopa',
    ],
    e: 'L-amino acids compete with levodopa at LAT1 transporters in the intestine and BBB (iron also chelates levodopa); spacing levodopa away from heavy protein improves motor reliability.',
  },
  {
    q: 'A 26-year-old man with bipolar disorder stabilized on lithium carbonate 400 mg twice daily starts OTC ibuprofen 400 mg three times daily for an ankle sprain. Two weeks later he develops coarse tremor, ataxia, and slurred speech. What happened?',
    o: [
      'NSAIDs decrease renal prostaglandin-mediated afferent vasodilation, reducing lithium excretion and precipitating toxic lithium accumulation',
      'Ibuprofen displaces lithium from hemoglobin receptors',
      'Lithium blocks ibuprofen glucuronidation in the brain',
      'Ibuprofen lowers serum sodium below 90 mmol/L in 1 hour',
    ],
    e: 'NSAIDs, thiazide diuretics, ACE inhibitors, ARBs, and dehydration increase proximal tubular reabsorption of lithium, rapidly pushing levels above 1.2–1.5 mmol/L.',
  },
  {
    q: 'A 32-year-old man with severe treatment-resistant schizophrenia starting clozapine requires mandatory baseline and regular monitoring of which blood parameters?',
    o: [
      'Absolute neutrophil count (ANC) and white blood cell count (due to agranulocytosis risk), alongside metabolic weight/glucose/lipids and myocarditis vigilance',
      'Serum uric acid and serum copper weekly',
      'INR and prothrombin time weekly',
      'Peak and trough serum clozapine before tablet 1',
    ],
    e: 'Clozapine carries a ~1% risk of potentially fatal agranulocytosis ("No blood, no drug" monitoring schedule) plus myocarditis early in therapy and marked metabolic syndrome.',
  },
  {
    q: 'A mother brings her 4-month-old infant (6 kg) with mild fever (38.3°C) after routine pentavalent immunization and asks which antipyretic is safest at this age. What should the pharmacist recommend?',
    o: [
      'Weight-based paracetamol suspension (10–15 mg/kg every 4–6 hours; here 60–90 mg per dose, max 4 doses/24h); avoid aspirin and avoid routine ibuprofen under 3–6 months unless prescribed',
      'Aspirin 75 mg crushed in breastmilk',
      'Ibuprofen 200 mg adult tablet split in half',
      'Diclofenac 12.5 mg suppository every 4 hours routinely',
    ],
    e: 'Paracetamol dosed strictly by weight (10–15 mg/kg) is safest for infants >=2–3 months; aspirin risks Reye syndrome, and ibuprofen is avoided in neonates/very young infants (<3–6 months or dehydrated).',
  },
  {
    q: 'A 3-year-old girl weighs 15 kg and is prescribed paracetamol 15 mg/kg per dose every 6 hours for post-extraction dental pain. Using standard 120 mg/5 mL pediatric paracetamol syrup, what volume should be measured per dose?',
    o: [
      '9.4 mL (approx 9.5 mL) per dose using a calibrated oral syringe',
      '5.0 mL per dose',
      '15.0 mL per dose',
      '2.5 mL per dose',
    ],
    e: 'Dose = 15 mg/kg × 15 kg = 225 mg; at 120 mg per 5 mL (24 mg/mL), volume = (225 / 120) × 5 mL = 9.375 mL (~9.4 mL), measured accurately with an oral syringe rather than a household spoon.',
  },
  {
    q: 'A pregnant woman at 14 weeks gestation presents with frequent episodic migraine headaches needing acute safe relief. Which OTC analgesic is first-line during pregnancy, and which acute agent should be avoided later in pregnancy (>20–30 weeks)?',
    o: [
      'Paracetamol is safest across pregnancy; avoid NSAIDs (ibuprofen/naproxen/diclofenac) especially from 20–30+ weeks due to fetal renal oligohydramnios and premature ductus arteriosus closure',
      'Ibuprofen 600 mg daily throughout the third trimester is safest',
      'Ergotamine tartrate tablets are first-line in pregnancy',
      'High-dose aspirin 900 mg four times daily is preferred at 36 weeks',
    ],
    e: 'Paracetamol at the lowest effective dose for shortest duration is first-line in pregnancy; NSAIDs risk fetal renal impairment/oligohydramnios (>20 wk) and ductus arteriosus closure (>28–30 wk), while ergotamines are oxytocic/contraindicated.',
  },
  {
    q: 'A breastfeeding mother diagnosed with community-acquired mastitis asks if she must stop nursing while taking flucloxacillin 500 mg four times daily for 7 days. What advice should the pharmacist provide?',
    o: [
      'Continue breastfeeding regularly (it aids milk drainage and speeds recovery); flucloxacillin transfers minimally into breastmilk and is compatible with breastfeeding',
      'Stop breastfeeding permanently and discard breastmilk for 30 days',
      'Switch to ciprofloxacin 750 mg twice daily and halt feeds',
      'Apply gentamicin cream directly onto the nipple before every feed without wiping',
    ],
    e: 'Effective milk removal is key to treating lactational mastitis; penicillins/cephalosporins like flucloxacillin and cephalexin are compatible with breastfeeding (watch infant only for mild loose stools).',
  },
  {
    q: 'A woman asks for emergency contraception 36 hours after unprotected sexual intercourse. She weighs 62 kg and is NOT taking enzyme-inducing drugs. Which OTC/pharmacy-supplied option under Ghana guidelines is first-line orally?',
    o: [
      'Levonorgestrel 1.5 mg single oral dose taken as soon as possible (or ulipristal acetate 30 mg up to 120 hours)',
      'Ethinylestradiol 500 mcg daily for 14 days',
      'Mifepristone 600 mg routine OTC tablet',
      'Medroxyprogesterone 10 mg single oral tablet',
    ],
    e: 'Levonorgestrel 1.5 mg single dose works primarily by delaying/inhibiting ovulation and is most effective the sooner it is taken within 72 hours (ulipristal works up to 120 hours).',
  },
  {
    q: 'A 25-year-old woman taking carbamazepine 400 mg twice daily requests oral levonorgestrel 1.5 mg emergency contraception 24 hours after condom failure. How does carbamazepine impact levonorgestrel?',
    o: [
      'Carbamazepine induces CYP3A4 metabolism and lowers progestin exposure significantly; offer a copper IUD (most effective, unaffected by enzyme inducers) or double-dose levonorgestrel 3 mg per protocol (do NOT use ulipristal with double levonorgestrel)',
      'Carbamazepine doubles levonorgestrel levels making half a tablet effective',
      'Ulipristal acetate is unaffected by CYP3A4 inducers',
      'Combined contraceptive pills are immune to carbamazepine',
    ],
    e: 'Hepatic CYP3A4 inducers (carbamazepine, phenytoin, rifampicin, efavirenz, St. John\'s wort) reduce levonorgestrel and ulipristal efficacy; copper IUD is ideal, or double-dose levonorgestrel (3 mg) if IUD is declined.',
  },
  {
    q: 'A 12-year-old boy with sickle cell disease is maintained on daily oral hydroxyurea (hydroxycarbamide) and folic acid. What is the clinical mechanism of hydroxyurea in sickle cell disease?',
    o: [
      'Increases fetal hemoglobin (HbF) synthesis, reducing HbS polymerization, painful vaso-occlusive crises, and acute chest syndrome',
      'Directly chelates excess ferric iron in splenic macrophages',
      'Replaces bone marrow stem cells with donor platelets',
      'Dissolves calcium-bilirubinate gallstones within 1 week',
    ],
    e: 'Hydroxyurea boosts protective HbF levels, improves erythrocyte hydration and rheology, lowers leukocyte adhesion, and significantly reduces crises and transfusions in sickle cell anemia.',
  },
  {
    q: 'A 20-year-old patient with G6PD deficiency develops acute febrile malaria and asks about avoiding triggers of oxidative hemolysis. Which antimalarial or antimicrobial agent must be avoided or screened carefully for G6PD hemolytic anemia?',
    o: [
      'Primaquine (and tafenoquine, dapsone, high-dose sulfonamides/co-trimoxazole, nitrofurantoin, and mothball naphthalene exposure)',
      'Paracetamol 500 mg tablet',
      'Artemether-lumefantrine standard course',
      'Oral ORS + zinc',
    ],
    e: 'Primaquine (used for P. vivax/ovale radical cure or transmission-blocking), dapsone, and sulfonamides trigger acute intravascular hemolysis in G6PD-deficient individuals.',
  },
  {
    q: 'A 5-year-old girl presents to the pharmacy with intense perianal itching worse at night. Her mother asks for advice. What parasite and appropriate household treatment should be recommended?',
    o: [
      'Enterobius vermicularis (pinworm/threadworm); dispense single-dose mebendazole 100 mg (or albendazole 400 mg), treat ALL household contacts simultaneously, repeat in 2 weeks, and counsel morning hygiene/laundry washing',
      'Strongyloides stercoralis; treat child alone with topical hydrocortisone 2.5%',
      'Taenia solium; dispense praziquantel to the dog only',
      'Ascaris lumbricoides; advise topical nystatin ointment perianally',
    ],
    e: 'Pinworm eggs contaminate bedding and fingernails rapidly; simultaneous household single-dose mebendazole/albendazole repeated after 14 days breaks reinfection cycles.',
  },
  {
    q: 'A 10-year-old boy develops intensely itchy serpiginous burrows in his finger webs and wrists that itch worse at night; two siblings have similar lesions. What is the diagnosis and correct OTC/topical scabies application rule?',
    o: [
      'Scabies (Sarcoptes scabiei); apply permethrin 5% cream (or benzyl benzoate per Ghana STG age dilution) from neck/jawline down over the ENTIRE body including finger/toe webs and under nails, treat all close household contacts simultaneously, and wash bedding in hot water',
      'Apply permethrin cream only onto visible scratched bumps for 10 minutes',
      'Treat only the symptomatic child and skip asymptomatic siblings',
      'Dispense oral ketoconazole tablets for 14 days',
    ],
    e: 'Scabies mites spread throughout intact skin before rash appears, so full-body application (neck-down in adults/older children; include scalp/face sparing eyes/mouth in infants), synchronous contact treatment, and laundering clothes are essential.',
  },
  {
    q: 'A 36-year-old woman complains of sudden low back pain radiating down one leg accompanied by new numbness around her buttocks/groin ("saddle anesthesia") and difficulty passing urine. What should the community pharmacist do?',
    o: [
      'Recognize Cauda Equina Syndrome (neurosurgical red flag); refuse OTC NSAID masking and arrange IMMEDIATE emergency hospital assessment today',
      'Dispense diclofenac + diazepam muscle relaxant and recheck in 2 weeks',
      'Recommend warm compress plus topical menthol balm for 7 days',
      'Suggest bed rest alone until numbness fades',
    ],
    e: 'Bilateral/unilateral sciatica with saddle anesthesia, bladder retention/incontinence, or progressive leg weakness signals Cauda Equina compression requiring urgent decompression to prevent permanent paralysis.',
  },
  {
    q: 'A 32-year-old adult requests an OTC antihistamine for seasonal allergic rhinitis and needs to drive a commercial minibus all day. Which option minimizes sedative accident risk?',
    o: [
      'Second-generation non-sedating antihistamine (e.g., loratadine 10 mg or fexofenadine 180 mg daily; cetirizine can mildly sedate some users)',
      'Chlorpheniramine 4 mg four times daily',
      'Promethazine 25 mg three times daily',
      'Diphenhydramine 50 mg before driving',
    ],
    e: 'First-generation antihistamines (chlorpheniramine, promethazine, diphenhydramine) cross the blood-brain barrier and cause marked psychomotor impairment; fexofenadine and loratadine are minimally sedating.',
  },
  {
    q: 'A 45-year-old woman with classic migraine headaches takes sumatriptan 50 mg at headache onset. Which comorbid vascular history is an absolute CONTRAINDICATION to triptans?',
    o: [
      'Coronary artery disease, prior myocardial infarction, Prinzmetal angina, uncontrolled hypertension, or stroke/TIA',
      'Mild seasonal allergic rhinitis',
      'Controlled gastroesophageal reflux disease',
      'Iron-deficiency anemia',
    ],
    e: 'Triptans (5-HT1B/1D agonists) constrict cranial and (mildly) coronary/systemic vessels; they are contraindicated in ischemic heart disease, cerebrovascular disease, PVD, and uncontrolled hypertension.',
  },
  {
    q: 'A patient taking amitriptyline 50 mg nightly for neuropathic pain asks why she experiences dry mouth, constipation, and morning grogginess. Which receptor blockades explain these TCA side effects?',
    o: [
      'Muscarinic (anticholinergic: dry mouth, constipation, urinary retention, blurred vision) and Histamine H1 (sedation, weight gain)',
      'Dopamine D2 and beta-1 receptors exclusively',
      'GABA-A chloride channel hyperpolarization',
      'Renal sodium-potassium-2-chloride cotransporter',
    ],
    e: 'Tricyclic antidepressants antagonize muscarinic, H1, and alpha-1 receptors (orthostatic hypotension), requiring gradual evening titration and extra caution in older adults and glaucoma/BPH patients.',
  },
  {
    q: 'An elderly 79-year-old man with mild insomnia asks to buy an OTC "nighttime sleep aid" containing diphenhydramine. Why do Beers Criteria advise strongly against anticholinergic sleep aids in older adults?',
    o: [
      'High risk of acute delirium, confusion, falls, urinary retention, constipation, and cumulative cognitive decline',
      'Diphenhydramine causes rapid hyperthyroidism in older adults',
      'Diphenhydramine loses all sedative effect completely over age 65 and triggers insomnia',
      'Diphenhydramine induces severe hypoglycemia overnight',
    ],
    e: 'Aged brains have reduced cholinergic reserve and slower drug clearance; anticholinergic antihistamines provoke falls, acute confusion, and urinary retention in older adults.',
  },
  {
    q: 'A parent brings an 8-year-old child with sticky yellow crusted sores around the nose and mouth ("honey-colored crusts") without fever or deep cellulitis. What is the working diagnosis and localized pharmacy-appropriate or STG management?',
    o: [
      'Localized non-bullous impetigo; counsel gentle washing/hygiene (separate towels), topical mupirocin/fusidic acid ointment (or oral flucloxacillin/cephalexin per prescriber if extensive)',
      'Varicella zoster; apply potent betamethasone cream',
      'Oral candidiasis; treat with clotrimazole pessary',
      'Tinea capitis; apply salicylic acid 40% ointment',
    ],
    e: 'Impetigo is a contagious superficial bacterial skin infection (Staph/Strep); limited patches respond to topical mupirocin/fusidic acid, while widespread disease warrants oral anti-staphylococcal therapy.',
  },
  {
    q: 'A 17-year-old girl presents with severe primary dysmenorrhea interfering with school attendance each month, with no red flags. What OTC regimen and timing provide greatest prostaglandin suppression?',
    o: [
      'Start an oral NSAID (e.g., ibuprofen 400 mg every 6–8 hours with food, or mefenamic acid/naproxen) right at menses onset or just before cramping peaks, plus local heat',
      'Wait until day 4 of bleeding before taking paracetamol 250 mg once',
      'Take oral amoxicillin 500 mg for 5 days each cycle',
      'Apply topical diclofenac gel to the scalp',
    ],
    e: 'Primary dysmenorrhea is driven by endometrial prostaglandin F2alpha/E2 surge; NSAIDs inhibit cyclooxygenase maximally when started at symptom/menses onset.',
  },
  {
    q: 'A 38-year-old woman taking oral iron asks for an OTC antacid because of mild dyspepsia. What else can she be advised regarding simple lifestyle measures and avoiding mask-effects?',
    o: [
      'Elevate head of bed, avoid late heavy/spicy meals, separate antacids >=2 hours from iron/antibiotics, and seek medical review if >50–55 years with new dyspepsia or alarm symptoms (dysphagia, weight loss, vomiting, melena)',
      'Take antacids every 30 minutes indefinitely even if swallowing food hurts',
      'Lie flat immediately after dinner with a large carbonated beverage',
      'Stop iron and chew 10 aspirin tablets daily',
    ],
    e: 'OTC dyspepsia triage screens out alarm symptoms requiring endoscopy (weight loss, dysphagia, GI bleeding, new onset >=55 yr) and prevents drug-antacid binding.',
  },
  {
    q: 'A child aged 2 years accidentally swallows 8 tablets of his grandfather\'s amlodipine 5 mg while visiting. The grandfather asks the pharmacist if he should induce vomiting with salt water at home. What is the emergency guidance?',
    o: [
      'Do NOT induce vomiting with salt water or ipecac (aspiration & hypernatremia hazard); send the child IMMEDIATELY to the nearest hospital emergency unit bringing the medication bottle',
      'Give warm milk and ipecac syrup and watch at home for 12 hours',
      'Give extra water and wait to see if dizziness develops tomorrow',
      'Administer an OTC laxative at home before going to the clinic',
    ],
    e: 'Calcium channel blocker ingestion in toddlers can cause delayed fatal hypotension and bradycardia; home emesis is dangerous and delays urgent hospital monitoring/decontamination/therapy.',
  },
  {
    q: 'A 55-year-old man who frequently experiences painful gout flares asks why he should NOT start allopurinol ON DAY 1 of an acute gout attack—or why he needs colchicine/NSAID cover when starting urate-lowering therapy later.',
    o: [
      'Sudden shifts in serum uric acid mobilize joint crystals and can worsen or prolong an acute flare; start allopurinol 1–2 weeks after flare resolution with low-dose colchicine/NSAID prophylaxis for 3–6 months (or continue uninterrupted if already taking allopurinol)',
      'Allopurinol directly increases prostaglandin synthesis inside synovial cartilage',
      'Allopurinol binds colchicine in the stomach destroying both',
      'Allopurinol lowers uric acid permanently after a single pill so flares never happen',
    ],
    e: 'Rapid urate fluctuations destabilize tophi/microcrystals; prophylaxis (low-dose colchicine or NSAID) covers the initial months of urate-lowering therapy, while patients already on allopurinol continue it during flares.',
  },
  {
    q: 'A 40-year-old patient taking methotrexate 15 mg ONCE WEEKLY for rheumatoid arthritis presents a new prescription written as "Methotrexate 2.5 mg x 6 tabs DAILY" by an automatic transcription error. What must the pharmacist do?',
    o: [
      'HOLD dispensing immediately and contact the prescriber to verify—oral non-oncology methotrexate must be taken ONCE WEEKLY on a single fixed day, as accidental daily dosing causes fatal myelosuppression and mucositis',
      'Dispense as written because 15 mg daily is safe for rheumatoid arthritis',
      'Tell the patient to take 2.5 mg every morning anyway without calling the doctor',
      'Replace methotrexate unilaterally with ibuprofen 200 mg',
    ],
    e: 'Never-event alert: inadvertent daily dosing of low-dose methotrexate causes catastrophic pancytopenia, hepatotoxicity, and mucosal sloughing; pharmacists must always confirm weekly schedule and folic acid rescue.',
  },
  {
    q: 'A patient taking methotrexate 12.5 mg once weekly for psoriasis asks why folic acid 5 mg is prescribed alongside it (typically on non-methotrexate days). What is its benefit?',
    o: [
      'Replenishes folate stores in healthy tissues to reduce stomatitis, GI nausea, elevated transaminases, and hematologic toxicity without abolishing clinical efficacy',
      'Makes methotrexate absorb 10 times faster in the colon',
      'Turns methotrexate into an antibiotic against Streptococcus',
      'Prevents renal stone formation purely by urine alkalinization',
    ],
    e: 'Folic acid supplementation markedly lowers methotrexate mucosal, GI, and hepatic side effects while preserving anti-inflammatory benefit.',
  },
  {
    q: 'A 6-year-old boy with generalized febrile seizure lasting 8 minutes arrives at the emergency room without IV access yet. Under pediatric status epilepticus guidelines, which non-IV benzodiazepine option acts rapidly?',
    o: [
      'Rectal diazepam (or buccal/intranasal midazolam)',
      'Oral phenytoin syrup mixed in juice',
      'Oral carbamazepine crushed tablet',
      'Intramuscular paracetamol only',
    ],
    e: 'Buccal/intranasal midazolam or rectal diazepam provides rapid transmucosal absorption to terminate prolonged seizures (>=5 minutes) when IV access is delayed.',
  },
  {
    q: 'A 30-year-old breastfeeding woman has mild seasonal rhinitis and wants an oral decongestant containing pseudoephedrine. What effect can systemic pseudoephedrine have on lactation?',
    o: [
      'Pseudoephedrine decreases prolactin secretion and can significantly reduce breastmilk supply (and cause infant irritability); recommend saline nasal spray instead',
      'Pseudoephedrine doubles maternal breastmilk volume within 2 hours',
      'Pseudoephedrine cures neonatal jaundice automatically',
      'Pseudoephedrine has zero systemic absorption into breastmilk',
    ],
    e: 'Oral pseudoephedrine suppresses prolactin and acutely lowers milk production (~24% drop even after a single dose); saline sprays or localized short-term options are safer.',
  },
  {
    q: 'A mother asks why topical hydrocortisone 1% cream should NOT be applied continuously around her baby\'s diaper area or on the eyelids for weeks without diagnosis.',
    o: [
      'Occluded thin skin (diaper area, eyelids, flexures) absorbs topical steroids avidly, risking skin atrophy, striae, HPA-axis suppression, fungal overgrowth, and steroid-induced glaucoma/cataracts near the eyes',
      'Hydrocortisone 1% turns skin permanently blue after 7 days',
      'Diapers neutralize hydrocortisone into zinc oxide',
      'Hydrocortisone promotes rapid bacterial growth only on thick palm skin',
    ],
    e: 'Occlusion by wet diapers amplifies percutaneous corticosteroid absorption dramatically; plain barrier zinc/petrolatum pastes treat irritant diaper rash, and plain topical antifungals treat Candida diaper dermatitis.',
  },
  {
    q: 'A patient uses ear wax softening drops (e.g., olive oil or sodium bicarbonate ear drops) for impacted cerumen. Which symptom is a contraindication to using ANY OTC ear drops without medical exam?',
    o: [
      'Known or suspected perforated tympanic membrane (e.g., history of ear surgery, grommets, or foul-smelling ear discharge/bleeding)',
      'Mild sensation of muffled hearing after swimming once 2 days ago with no pain/discharge',
      'Bilateral dry cerumen visible near outer canal entrance',
      'Occasional itching of the outer pinna',
    ],
    e: 'Instilling drops through a perforated eardrum irritates middle ear mucosa and introduces pathogens; pain, discharge, dizziness, or prior eardrum perforation requires otoscopic assessment.',
  },
  {
    q: 'A 22-year-old athlete asks for strong topical lidocaine patches or excessive methyl salicylate ("wintergreen oil") balm over large body areas before a marathon. What systemic toxicity risk exists with excessive topical methyl salicylate under heat/occlusion?',
    o: [
      'Significant percutaneous salicylate absorption causing systemic salicylate poisoning (tinnitus, hyperventilation, metabolic acidosis), especially with heat pads or occlusive wraps',
      'Severe systemic hyperkalemia within 10 minutes',
      'Acute opioid respiratory arrest',
      'Immediate bone marrow aplasia',
    ],
    e: 'Methyl salicylate is highly concentrated salicylate; applying large amounts over wide areas or under heating pads/wraps causes dangerous systemic salicylism.',
  },
  {
    q: 'A 45-year-old patient with chronic back pain receives oral tramadol 50 mg PRN. Why can tramadol precipitate seizures, and what drug class amplifies that risk?',
    o: [
      'Tramadol inhibits serotonin/norepinephrine reuptake alongside weak mu-opioid agonism, lowering seizure threshold—especially when combined with SSRIs, SNRIs, TCAs, bupropion, or antipsychotics',
      'Tramadol induces hepatic CYP3A4 clearing antiepileptics within 1 hour',
      'Tramadol acts purely as a GABA-A agonist causing withdrawal seizures immediately after 1 tablet',
      'Paracetamol co-administration directly triggers focal seizures',
    ],
    e: 'Tramadol lowers seizure threshold via monoaminergic effects and carries dose-dependent seizure and serotonin toxicity risk in epilepsy or patients on antidepressants.',
  },
  {
    q: 'A 7-year-old boy weighing 24 kg has severe croup (barking cough, inspiratory stridor at rest). Which single oral corticosteroid dose is standard emergency/acute care to shrink subglottic airway edema?',
    o: [
      'Oral dexamethasone 0.15 mg/kg to 0.6 mg/kg as a single dose (with nebulized epinephrine if moderate-to-severe stridor at rest)',
      'Oral salbutamol syrup 2 mg three times daily for 7 days',
      'Oral amoxicillin 500 mg three times daily as monotherapy',
      'Codeine linctus 10 mL at bedtime',
    ],
    e: 'Viral croup responds rapidly to a single dose of oral dexamethasone (suppressing subglottic inflammation within 1–2 hours), while severe stridor at rest requires emergency nebulized adrenaline.',
  },
  {
    q: 'A pregnant woman asks whether she needs folic acid 400 mcg (or 5 mg in high-risk cases such as prior neural tube defect, diabetes, or antiepileptic use) BEFORE conception as well as early pregnancy. Why is pre-conception timing essential?',
    o: [
      'Neural tube closure completes by day 28 post-conception (week 4–6 of gestation), often before a woman even confirms pregnancy',
      'Folate only prevents gestational hypertension in week 38',
      'Folic acid cannot cross the placenta until trimester 2',
      'Pre-conception folate eliminates the need for iron later in pregnancy',
    ],
    e: 'Taking daily folic acid >=1 month prior to conception through at least week 12 drastically lowers spina bifida and anencephaly risk because neural tube fusion happens in weeks 3–4 after fertilization.',
  },
  {
    q: 'A patient with primary open-angle glaucoma is prescribed latanoprost 0.005% eye drops once nightly. What counseling covers both efficacy and cosmetic side effects?',
    o: [
      'Instill 1 drop in affected eye(s) ONCE at night (twice-daily dosing worsens IOP lowering), wipe excess off cheeks, and warn about gradual darker iris pigmentation and longer/thicker eyelashes',
      'Instill 3 drops every 4 hours during daytime for best pressure drop',
      'Store opened bottle permanently in the freezer',
      'Warn that eye color changes occur within 24 hours and signify infection',
    ],
    e: 'Prostaglandin analogs (latanoprost, bimatoprost, travoprost) work optimally once daily in the evening; excess periocular residue promotes eyelash growth/skin darkening, and iris melanogenesis may slowly darken hazel/blue eyes.',
  },
  {
    q: 'When instructing a patient to apply TWO different eye drop medications (e.g., timolol and dorzolamide) in the same eye, what spacing rule prevents washout?',
    o: [
      'Wait at least 5–10 minutes between different eye drops (and apply eye ointments LAST after any liquid drops), gently pressing the inner corner (nasolacrimal punctum) for 1–2 minutes',
      'Instill both drops within 5 seconds so they mix on the cornea',
      'Apply eye ointment first, then immediately instill aqueous drops on top',
      'Shake 4 drops at once so extra fluid stays longer',
    ],
    e: 'The conjunctival cul-de-sac holds <30 uL (~1 drop); spacing drops by 5–10 minutes prevents washout, punctal occlusion cuts systemic side effects, and ointments go last.',
  },
  {
    q: 'A 34-year-old man with obsessive thoughts and depression has been taking paroxetine 30 mg daily for 2 years and runs out of tablets over a long holiday weekend. Within 48 hours he feels electric-shock sensations ("brain zaps"), dizziness, and nausea. What is occurring?',
    o: [
      'SSRI discontinuation syndrome (particularly pronounced with short-half-life paroxetine and venlafaxine); restart usual dose and taper gradually over weeks with prescriber guidance',
      'Acute serotonin syndrome from paroxetine accumulation',
      'Acute cholinergic crisis requiring atropine',
      'Permanent extrapyramidal parkinsonism',
    ],
    e: 'Short-half-life SSRIs/SNRIs (paroxetine, venlafaxine) frequently provoke non-life-threatening but distressing discontinuation symptoms ("FINISH": Flu-like, Insomnia, Nausea, Imbalance, Sensory zaps, Hyperarousal) if stopped abruptly.',
  },
  {
    q: 'A mother asks for an OTC teething gel containing benzocaine or choline salicylate for her 5-month-old infant. Why do pediatric regulators caution strongly against OTC benzocaine and lidocaine viscous gels in infants?',
    o: [
      'Benzocaine can cause life-threatening methemoglobinemia (chocolate-brown blood, cyanosis) and topical lidocaine risks systemic seizures/arrhythmias in infants; recommend chilled teething rings or gentle gum massage instead',
      'Benzocaine dissolves primary infant tooth enamel within 48 hours',
      'Chilled teething rings cause hypothermia in healthy infants',
      'Benzocaine induces rapid permanent deafness',
    ],
    e: 'Topical local anesthetic teething gels carry serious methemoglobinemia (benzocaine) and overdose seizure/cardiotoxicity (lidocaine) hazards in infants and are discouraged in favor of non-drug soothing.',
  },
  {
    q: 'A 19-year-old woman complains of sudden unilateral throbbing headache preceded by zigzag flashing visual lines (aura) lasting 20 minutes. Can she safely use combined estrogen-progestin oral contraceptive pills?',
    o: [
      'Migraine WITH AURA is an absolute contraindication (WHO MEC Category 4) to combined estrogen-containing contraceptives due to significantly elevated ischemic stroke risk; choose progestin-only or non-hormonal contraception',
      'Combined pills cure migraine with aura without stroke risk',
      'Only migraines without aura are contraindicated for estrogen',
      'Doubling ethinylestradiol stabilizes cerebral vasospasm',
    ],
    e: 'Estrogen combined with migraine aura compounds ischemic stroke risk markedly; WHO Medical Eligibility Criteria classify CHCs as Category 4 in migraine with aura.',
  },
  {
    q: 'A 2-year-old child presents with severe itching, periorbital redness, and generalized hives starting 10 minutes after eating cashew nuts, plus hoarse crying and wheezing. What is the immediate priority?',
    o: [
      'Administer weight-appropriate intramuscular adrenaline (0.15 mg / 0.15 mL of 1:1000 for child <6 yr) into the outer thigh immediately and transfer for emergency hospital care',
      'Give oral chlorpheniramine syrup and observe at home for 1 hour',
      'Apply calamine lotion over the hives and wait',
      'Give warm honey tea to soothe the hoarse throat',
    ],
    e: 'Skin hives plus respiratory compromise (hoarseness/wheezing) after allergen exposure is pediatric anaphylaxis requiring immediate IM adrenaline.',
  },
  {
    q: 'A 46-year-old man with chronic alcohol use disorder presents to the emergency ward confused, ataxic, with horizontal nystagmus/ophthalmoplegia (Wernicke encephalopathy). Which vitamin must be administered BEFORE or alongside IV dextrose?',
    o: [
      'Intravenous thiamine (vitamin B1) — giving IV glucose before thiamine rapidly exhausts residual thiamine cofactors and precipitates/worsens fatal Wernicke encephalopathy',
      'Intravenous ascorbic acid (vitamin C) 500 mg first',
      'Intramuscular vitamin D2 first',
      'Oral biotin before any fluids',
    ],
    e: 'Pyruvate dehydrogenase and alpha-ketoglutarate dehydrogenase require thiamine pyrophosphate; administering concentrated glucose before IV thiamine in malnourished/alcoholic patients deepens neuronal energy failure.',
  },
  {
    q: 'A 33-year-old man with acne vulgaris asks why his topical benzoyl peroxide 5% wash bleached his colored pillowcases and irritated his skin when layered simultaneously with tretinoin cream. What counseling resolves both issues?',
    o: [
      'Apply benzoyl peroxide in the morning (warn it bleaches fabric/hair) and retinoid (tretinoin) at night—separating avoids chemical oxidation of tretinoin and minimizes peeling irritation (or use adapalene, which is photostable)',
      'Layer tretinoin and benzoyl peroxide together every morning before sun exposure',
      'Increase benzoyl peroxide to 20% and rub vigorously',
      'Mix both with hydrocortisone 2.5% cream before noon',
    ],
    e: 'Benzoyl peroxide is an oxidizing agent that bleaches fabrics and degrades classic tretinoin if applied simultaneously; morning BP wash + evening retinoid + daily non-comedogenic sunscreen optimizes results.',
  },
  {
    q: 'A 50-year-old woman taking oxybutynin immediate-release 5 mg twice daily for overactive bladder complains of severe dry mouth, blurred vision, and worsening constipation. Which pharmacologic alternative targets M3 or beta-3 receptors with fewer anticholinergic CNS/mouth effects?',
    o: [
      'Mirabegron (beta-3 adrenergic agonist) or a bladder-selective antimuscarinic / extended-release agent (e.g., solifenacin, darifenacin, trospium — with mirabegron avoiding antimuscarinic dry mouth completely)',
      'Immediate-release amitriptyline 100 mg daily',
      'Oral furosemide 40 mg at bedtime',
      'Scopolamine transdermal patch applied daily',
    ],
    e: 'Oxybutynin crosses the blood-brain barrier and blocks salivary M3/M1 receptors strongly; mirabegron (beta-3 agonist, monitor BP) avoids antimuscarinic side effects entirely.',
  },
  {
    q: 'A 28-year-old man using an OTC oral rehydration solution (ORS) sachet asks if he can boil the mixed ORS solution or dissolve it in 300 mL of water instead of 1000 mL so it tastes "stronger". What must the pharmacist explain?',
    o: [
      'Always reconstitute the sachet in the EXACT stated volume of clean boiled-cooled (or safe) drinking water (never concentrate it in less water, which causes hypernatremia, and never boil after mixing; discard unused solution after 24 hours)',
      'Mixing ORS in half the water doubles rehydration speed safely',
      'Boiling reconstituted ORS for 10 minutes improves glucose absorption',
      'Add 4 teaspoons of table salt into the standard packet for better cramps relief',
    ],
    e: 'Incorrectly concentrated ORS delivers dangerously hyperosmolar sodium loads that draw water into the gut and risk pediatric hypernatremic seizures; exact water volume per packet is essential.',
  },
  {
    q: 'A 40-year-old man presents requesting OTC codeine/ibuprofen tablets every week for "tension headaches" over the past 4 months, taking them 4–5 days per week. What risk should the pharmacist counsel him on?',
    o: [
      'Medication-overuse headache (MOH) from frequent analgesic/opioid/triptan use >=10–15 days/month plus codeine dependence and NSAID renal/GI toxicity; refer for preventive migraine/headache evaluation and supervised withdrawal',
      'Permanent tolerance to paracetamol only after 2 doses',
      'Codeine strengthens gastric mucus permanently',
      'Taking ibuprofen 5 days/week prevents all future headaches',
    ],
    e: 'Using combination opioid/analgesic tablets >=10 days/month commonly transforms episodic headaches into refractory medication-overuse headaches while exposing the patient to opioid dependence and GI/renal injury.',
  },
  {
    q: 'A 31-year-old woman with postpartum depression who is breastfeeding asks whether sertraline is compatible with lactation compared with fluoxetine or doxepin. Which SSRI has the most favorable low infant-exposure profile during breastfeeding?',
    o: [
      'Sertraline (minimal milk-to-plasma transfer and typically undetectable infant serum levels; fluoxetine has an active metabolite with long infant half-life, and doxepin risks infant sedation)',
      'Doxepin 150 mg nightly because tricyclics never cross into milk',
      'Lithium carbonate as a harmless OTC mood booster',
      'Fluoxetine 60 mg daily because norfluoxetine clears instantly in neonates',
    ],
    e: 'Sertraline is widely regarded as first-line antidepressant therapy during breastfeeding due to low relative infant dose (~0.4–2%) and minimal infant adverse events.',
  },
];

export function createGeneratedMediumTest3(): AdminPracticeTest {
  return buildMediumUntimedPracticeTest({
    id: MEDIUM_TEST_3_ID,
    sourceFileName: MEDIUM_TEST_3_SOURCE,
    title: 'Practice Mock C — Endocrine, Respiratory & GI Therapeutics (Medium)',
    description:
      '50-question medium-difficulty untimed exam covering diabetes, thyroid, steroid tapering, asthma/COPD inhalers, anaphylaxis, GERD/PUD, and liver disease with instant rationales.',
    specs: ENDO_RESP_GI_SPECS,
    rotationOffset: 3,
  });
}

export function createGeneratedMediumTest4(): AdminPracticeTest {
  return buildMediumUntimedPracticeTest({
    id: MEDIUM_TEST_4_ID,
    sourceFileName: MEDIUM_TEST_4_SOURCE,
    title: 'Practice Mock D — Paediatric, Maternal, CNS & OTC Triage (Medium)',
    description:
      '50-question medium-difficulty untimed exam covering paediatric weight-based dosing, pregnancy/lactation safety, neurology/psychiatry high-alert meds, and community pharmacy OTC triage.',
    specs: PAED_CNS_OTC_SPECS,
    rotationOffset: 0,
  });
}
