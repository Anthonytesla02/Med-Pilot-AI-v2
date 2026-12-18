import type { AdminPracticeTest, AdminPracticeTestQuestion } from '../types/medpilot';
import { parsePracticeTestMarkdown } from './practiceTestParser.ts';

export const A4_TEST_ID = 'a4-pharmacy-training-questions-1';
export const A4_TEST_ASSET_PATH = '/assets/aistudio/a4-pharmacy-training-questions-1_dc79f1eb.md';
export const A4_TEST_SOURCE_FILE = 'a4-pharmacy-training-questions-1_dc79f1eb.md';

export const A4_ANSWER_KEY_MAP: Record<number, { correctIndex: number; explanation: string }> = {
  1: {
    correctIndex: 0,
    explanation:
      'Under Ghana pharmacy law, "Dispensary", "Chemist", and "Pharmacy" are restricted titles reserved for licensed pharmacies, whereas "Licensed chemical seller" (now OTCMS) is distinct.',
  },
  2: {
    correctIndex: 2,
    explanation:
      'The Registrar of the Pharmacy Council has the statutory duty to publish the annual Gazette list of registered pharmacists in good standing.',
  },
  3: {
    correctIndex: 3,
    explanation:
      'Registered medical practitioners, dentists, and veterinary practitioners are all statutory authorized prescribers within their scope of practice.',
  },
  4: {
    correctIndex: 0,
    explanation:
      'A restricted drug is defined under the Pharmacy Act as a dangerous drug or any other drug that is not an exempted (over-the-counter) medicine.',
  },
  5: {
    correctIndex: 1,
    explanation:
      'A pharmacist whose registration certificate has been cancelled may apply for re-registration after a minimum period of 5 years.',
  },
  6: {
    correctIndex: 3,
    explanation:
      'Accredited healthcare facilities require practitioners to hold a valid regulatory licence, maintain good standing in their national professional association, and follow their Code of Ethics.',
  },
  7: {
    correctIndex: 3,
    explanation:
      'Unsupervised medicine sales, failing to renew a premises licence, and abdication of duty by the superintendent pharmacist are all breaches of Act 857 Part IV.',
  },
  8: {
    correctIndex: 2,
    explanation:
      'The Public Health Act, 2012 (Act 851) governs the Food and Drugs Authority (FDA) regulation of food, drugs, and cosmetics importation in Ghana.',
  },
  9: {
    correctIndex: 1,
    explanation:
      'The Health Professions Regulatory Bodies Act, 2013 (Act 857) establishes five regulatory councils, including the Pharmacy Council.',
  },
  10: {
    correctIndex: 3,
    explanation:
      'Under Act 857, the Pharmacy Council exercises disciplinary powers over pharmacists and pharmacy support staff and promotes equitable access and distribution of pharmaceutical premises.',
  },
  11: {
    correctIndex: 2,
    explanation:
      'A valid prescription must not have already been fully dispensed; a fully served prescription must be retained and cannot be re-dispensed as fresh.',
  },
  12: {
    correctIndex: 0,
    explanation:
      'Restricted medicines must be dispensed in clean, safe, appropriate, and properly labelled containers rather than any arbitrary container.',
  },
  13: {
    correctIndex: 3,
    explanation:
      'Emulsifying agents (for emulsions) and suspending agents (for suspensions) are excipients used in liquid dosage forms, whereas disintegrants are used in solid tablets.',
  },
  14: {
    correctIndex: 3,
    explanation:
      'Both "generic name" and "non-proprietary name" denote a medicine by its active pharmaceutical ingredient rather than its manufacturer trade name.',
  },
  15: {
    correctIndex: 2,
    explanation:
      'Pessaries, lozenges, and tablets are solid dosage forms; an enema is a liquid rectal preparation.',
  },
  16: {
    correctIndex: 3,
    explanation:
      'Steroids, antibiotics, and caffeine are highlighted among commonly misused or abused substances in community practice.',
  },
  17: {
    correctIndex: 1,
    explanation:
      'Under the Ghana Pharmacy Act framework, medicines are classified into 3 classes: Class A (Prescription-Only), Class B (Pharmacy/Pharmacist-supervised), and Class C (Over-the-Counter/Exempted).',
  },
  18: {
    correctIndex: 2,
    explanation:
      'The Pharmacy Council Disciplinary Committee consists of 5 statutory members.',
  },
  19: {
    correctIndex: 3,
    explanation:
      'Paying salaries of private pharmacy staff is an employer responsibility, not a statutory function of the Pharmacy Council Registrar.',
  },
  20: {
    correctIndex: 1,
    explanation:
      'The Gazette publication of registered pharmacists in good standing is scheduled annually in January.',
  },
  21: {
    correctIndex: 1,
    explanation:
      'Professional misconduct includes supplying medicines while under the influence of alcohol—supplying while NOT under the influence is proper conduct.',
  },
  22: {
    correctIndex: 1,
    explanation:
      'Inspecting pharmacists enforce regulatory compliance, inspect premises, investigate breaches, and seize unapproved/suspect stock; recruiting pharmacists for private applicants is not their role.',
  },
  23: {
    correctIndex: 3,
    explanation:
      'Operating without professional supervision risks inappropriate access to prescription medicines, incorrect counselling, and substandard stock entering supply.',
  },
  24: {
    correctIndex: 2,
    explanation:
      'The Ghana Health Service Patient’s Charter informs patients of their rights and responsibilities within the health service.',
  },
  25: {
    correctIndex: 2,
    explanation:
      'The Ghana Health Service (GHS) manages service delivery across public hospitals, polyclinics, health centres, and clinics.',
  },
  26: {
    correctIndex: 3,
    explanation:
      'The Ministry of Health (MOH) leads health sector policy formulation, strategic planning/coordination, and resource mobilization.',
  },
  27: {
    correctIndex: 1,
    explanation:
      'CHPS compounds, clinics, and community pharmacies deliver primary-level care; Tamale Teaching Hospital is a tertiary referral hospital.',
  },
  28: {
    correctIndex: 1,
    explanation:
      'In Ghana health-sector classifications, conventional GHS hospitals and statutory licensed pharmacies/OTCMS form the formal sector, whereas alternative/complementary providers operate in the informal/alternative sector.',
  },
  29: {
    correctIndex: 3,
    explanation:
      'Reviewing prescriptions and dispensing medicines are pharmacy team duties, while laboratory testing belongs to biomedical laboratory scientists.',
  },
  30: {
    correctIndex: 2,
    explanation:
      'A Medicine Counter Assistant (MCA) supports pharmacists and technicians in the routine dispensing and supply of medicines.',
  },
  31: {
    correctIndex: 0,
    explanation:
      'The Food and Drugs Authority (FDA) regulates the importation, registration, safety, and quality control of drugs in Ghana.',
  },
  32: {
    correctIndex: 1,
    explanation:
      'Community pharmacies serve as the accessible first point of call for minor ailments and medication advice in the community.',
  },
  33: {
    correctIndex: 0,
    explanation:
      'In Ghana community/OTCMS training, malaria, diarrhoea, and headache are acute minor ailments/diseases of common occurrence, whereas hypertension is a chronic NCD requiring prescriber oversight.',
  },
  34: {
    correctIndex: 1,
    explanation:
      'The Chief Pharmacist serves as the Director of Pharmaceutical Services at the Ministry of Health / GHS leadership level.',
  },
  35: {
    correctIndex: 3,
    explanation:
      'In ascending order of hierarchy (lowest to highest supervisory authority): Medicine Counter Assistant (MCA) < Dispensing Technician < Pharmacist.',
  },
  36: {
    correctIndex: 3,
    explanation:
      'Establishing a pharmacy requires financial capital, qualified human resources, and material equipment/inventory.',
  },
  37: {
    correctIndex: 3,
    explanation:
      'Product knowledge, minimizing expiry/wastage, and courteous customer service all directly strengthen pharmacy sustainability and profitability.',
  },
  38: {
    correctIndex: 2,
    explanation:
      'Cold-chain products (e.g., vaccines and insulins requiring 2–8 °C) must be kept in a dedicated, temperature-monitored pharmaceutical refrigerator.',
  },
  39: {
    correctIndex: 2,
    explanation:
      'The Greek root "pharmakon" means remedy, drug, or medicine.',
  },
  40: {
    correctIndex: 2,
    explanation:
      'During the 9th century (Islamic Golden Age in Baghdad), independent pharmacies and compounders formally separated from prescribing physicians.',
  },
  41: {
    correctIndex: 2,
    explanation:
      'Early practitioners who compounded and supplied remedies before modern pharmacy specialization were known as apothecaries.',
  },
  42: {
    correctIndex: 0,
    explanation:
      'Ghana’s first formal Dispensing School to train dispensers was established at Korle-Bu Hospital in Accra (1927).',
  },
  43: {
    correctIndex: 0,
    explanation:
      'In Ghana Pharmacy Council training records referenced in this curriculum, the formal MCA training course baseline listed is 2000.',
  },
  44: {
    correctIndex: 0,
    explanation:
      'Fillers (diluents) add bulk or mass to an active pharmaceutical ingredient so that tablets can be compressed to a practical size.',
  },
  45: {
    correctIndex: 1,
    explanation:
      'Alleviation refers to relieving or reducing disease symptoms (symptomatic relief) without necessarily curing the underlying cause.',
  },
  46: {
    correctIndex: 2,
    explanation:
      'Diagnosis is the clinical process of identifying the nature and cause of a disease or condition.',
  },
  47: {
    correctIndex: 3,
    explanation:
      'A contraindication is a specific clinical situation or condition in which a medicine must not be used because of harm risk.',
  },
  48: {
    correctIndex: 1,
    explanation:
      'Adverse Drug Reactions (ADRs) are unintended, noxious or unexpected responses to a medicine at normal therapeutic doses.',
  },
  49: {
    correctIndex: 0,
    explanation:
      '"Dose" is the exact quantity of medicine to be taken at one time; "dosage" includes the schedule/regimen over time.',
  },
  50: {
    correctIndex: 3,
    explanation:
      'Latin "pro re nata" (prn) means "when required" or "as needed".',
  },
  51: {
    correctIndex: 2,
    explanation:
      'Physical or psychological symptoms occurring upon abrupt stopping of a medicine are withdrawal symptoms.',
  },
  52: {
    correctIndex: 1,
    explanation:
      'Buying a partial strip of an antibiotic (Amoxicillin) without a prescription for an inappropriate indication is drug misuse.',
  },
  53: {
    correctIndex: 1,
    explanation:
      'A label uniquely identifies a dispensed medicine container with patient, drug, strength, and usage instructions.',
  },
  55: {
    correctIndex: 1,
    explanation:
      'Standard 6-dose Artemether-Lumefantrine schedule (Ghana STG): Dose 1 at 0 h, Dose 2 at 8 h, Dose 3 at 24 h, then 36 h, 48 h, and 60 h.',
  },
  56: {
    correctIndex: 3,
    explanation:
      'Severe/complicated malaria is treated parenterally with IV/IM artesunate (preferred), artemether, or quinine—amodiaquine is not a parenteral agent for severe malaria.',
  },
  57: {
    correctIndex: 0,
    explanation:
      'In Intermittent Preventive Treatment in pregnancy (IPTp-SP), the first dose of Sulphadoxine-Pyrimethamine is given after quickening (second trimester, ≥16 weeks).',
  },
  58: {
    correctIndex: 3,
    explanation:
      'Depending on product instructions, dry powders for suspension are reconstituted up to the container mark, using a measured volume of water, or by adding the supplied diluent.',
  },
  59: {
    correctIndex: 2,
    explanation:
      'Epsom salt (magnesium sulphate) acts as an osmotic laxative; aluminium hydroxide, simeticone, and oxethazaine are antacid/antiflatulent/mucosal agents.',
  },
  60: {
    correctIndex: 1,
    explanation:
      'Metronidazole is an antimicrobial/antiprotozoal used for infectious amoebiasis/giardiasis, not non-infectious diarrhoea.',
  },
  61: {
    correctIndex: 1,
    explanation:
      'Anthelminthics is the therapeutic class of drugs used to treat parasitic worm infestations (mebendazole and albendazole are specific examples).',
  },
  62: {
    correctIndex: 0,
    explanation:
      'Oral Rehydration Salts (ORS) plus Zinc is the cornerstone first-line therapy to prevent and treat dehydration in diarrhoea (Ghana STG).',
  },
  63: {
    correctIndex: 1,
    explanation:
      'Lead time is the interval between placing a stock order and receiving the supplies into store.',
  },
  64: {
    correctIndex: 0,
    explanation:
      'The re-order level is the inventory threshold that triggers placement of a replenishment order before stock runs out.',
  },
  65: {
    correctIndex: 2,
    explanation:
      'Medicine quantification relies on consumption data and morbidity data—not raw mortality data.',
  },
  66: {
    correctIndex: 0,
    explanation:
      'Bookkeeping is the systematic, structured recording of daily pharmacy stock and financial transactions.',
  },
  67: {
    correctIndex: 3,
    explanation:
      'A thermometer measures temperature (essential daily monitoring for pharmacy storage and cold-chain refrigerators).',
  },
  68: {
    correctIndex: 3,
    explanation:
      'Unsuitable storage temperatures destabilize medicines and can degrade active ingredients into harmful or inactive chemicals—they do NOT make a drug more stable.',
  },
  69: {
    correctIndex: 2,
    explanation:
      'Measles vaccine, insulin, and unopened latanoprost eye drops require refrigerated cold-chain storage; paracetamol oral suspension is stored at room temperature.',
  },
  70: {
    correctIndex: 1,
    explanation:
      'A Purchase Order (PO) form is the formal commercial document used to request and order medicines from suppliers.',
  },
};

export function applyA4AnswerKeysAndRationales(
  questions: AdminPracticeTestQuestion[],
): AdminPracticeTestQuestion[] {
  return questions.map((q) => {
    const key = q.questionNumber ? A4_ANSWER_KEY_MAP[q.questionNumber] : undefined;
    if (!key) return q;
    const validIndex =
      key.correctIndex >= 0 && key.correctIndex < q.options.length ? key.correctIndex : q.correctIndex;
    return {
      ...q,
      correctIndex: q.correctIndex !== null ? q.correctIndex : validIndex,
      explanation: q.explanation || key.explanation,
    };
  });
}

const A4_RAW_SEED_MARKDOWN = `# A4: Pharmacy Training Questions

> Pharmacy Council & Ghana STG foundational practice questions covering Pharmacy Act 857, dispensing practice, dosage forms, malaria, diarrhoea, cold chain, and inventory control.

**1. Which of the following terms is not restricted to use in relation to a pharmacy or pharmacist?**
A. Licensed chemical seller
B. Dispensary
C. Chemist
D. All of the above
**Answer: A. Licensed chemical seller**

**2. Who has the statutory responsibility for publishing the annual Gazette list of registered pharmacists in good standing?**
A. Chairman of the Pharmacy Council
B. Chief Pharmacist of the Ghana Health Service
C. Registrar of the Pharmacy Council
D. Superintendent pharmacist
**Answer: C. Registrar of the Pharmacy Council**

**3. Under the Pharmacy Act, which professionals are authorized prescribers?**
A. Medical practitioners
B. Dentists
C. Veterinary practitioners
D. All of the above
**Answer: D. All of the above**

**4. Under the Pharmacy Act, which of the following describes a restricted drug?**
A. A dangerous drug or any other drug that is not an exempted drug
B. A herbal preparation
C. A food supplement
D. Any medicine sold without a prescription
**Answer: A. A dangerous drug or any other drug that is not an exempted drug**

**5. A registered pharmacist whose registration certificate has been cancelled may apply for re-registration after a period of not less than how many years?**
A. 10 years
B. 5 years
C. 15 years
D. 20 years
**Answer: B. 5 years**

**6. Which requirements apply to health professionals working in a healthcare facility seeking accreditation?**
A. They must be licensed by the appropriate regulatory body in Ghana.
B. They must be members in good standing of their relevant national professional association.
C. They must abide by their profession's Code of Ethics.
D. All of the above
**Answer: D. All of the above**

**7. Which of the following actions constitute a breach of Part IV of Act 857?**
A. Selling medication without professional supervision
B. Failing to renew a premises licence
C. A superintendent pharmacist abdicating professional responsibilities
D. All of the above
**Answer: D. All of the above**

**8. Which law regulates the importation of food, drugs and cosmetics in Ghana?**
A. Act 857
B. Act 489
C. Act 851
D. Act 715
**Answer: C. Act 851**

**9. How many professional councils are described under Act 857?**
A. 4
B. 5
C. 6
D. 7
**Answer: B. 5**

**10. Which of the following are duties of the Pharmacy Council?**
A. Registering only pharmacists
B. Exercising disciplinary powers over pharmacists and other pharmaceutical support staff
C. Ensuring the equitable and accessible distribution of pharmaceutical premises
D. Both B and C
**Answer: D. Both B and C**

**11. Which of the following is NOT a requirement of a valid prescription?**
A. It is written in indelible ink and signed by an approved prescriber.
B. It indicates the total quantity of medicine to be supplied and the dose to be taken.
C. It has previously been fully dispensed.
D. It contains the required prescription details.
**Answer: C. It has previously been fully dispensed**

**12. Which statement about the supply of restricted medicines is NOT correct?**
A. The supplier may use any container of their choice.
B. A fully supplied prescription must be retained on the premises for two years.
C. The supplier must ensure that the prescription is valid before supplying the medicine.
D. Both B and C are correct.
**Answer: A. The supplier may use any container of their choice**

**13. Which of the following are excipients used in liquid preparations?**
A. Disintegrating agents
B. Emulsifying agents
C. Suspending agents
D. Both B and C
**Answer: D. Both B and C**

**14. Which names refer to a medicine by the name of its active ingredient rather than its brand name?**
A. Trade name
B. Generic name
C. Non-proprietary name
D. Both B and C
**Answer: D. Both B and C**

**15. Which of the following is NOT a solid dosage form?**
A. Pessary
B. Lozenge
C. Enema
D. Tablet
**Answer: C. Enema**

**16. Which of the following are commonly abused or misused drugs, as listed in the source material?**
A. Steroids
B. Antibiotics
C. Caffeine
D. All of the above
**Answer: D. All of the above**

17. How many different classes are medicines classified according to the Pharmacy Act?
a. Four c. Two
b. Three d. Six
18. The Disciplinary committee consist of …. members.
a. Two c. Five
b. Nine d. Three
19. Which of the following does NOT include the roles and functions of the Registrar of Pharmacy Council?
a. Publishing in a gazette notices of cancellation of Pharmacist’s registration certificate.
b. Publishing in a gazette notices of supervision of Pharmacist’s registration certificate.
c. Submitting a complaint, information or written report to Council about a pharmacist who is in breach of professional standards.
d. Paying salaries of registered pharmacist of pharmacies
20. Publication of registered pharmacists of good standing in gazette shall be done in ……….. of every year.
a. December c. June
b. January d. March
21. Professional misconduct according to L.I.1645 include the following Except
a. Dispensing unwholesome medicine
b. Supplying medicines whilst not under influence of alcohol
c. Convicted of a criminal offence which involves fraud
d. Wilfully advising on wrong medication
22. The powers of an inspecting pharmacist according to Act 857 include the following Except
a. Taking away any drug found on the premises
b. Finding pharmacist for prospective pharmacy applicants
c. Inspection of licensed pharmacy premises
d. Investigating cases of breach under Act 857, part IV.
23. The possible risks associated with unsupervised pharmacy operations include the following
a. Access to prescription only medicine without medication advice
b. Client may not obtain correct medication advice
c. Sale of substandard medicines
d. All of the above
24. The patient’s charter is to ensure that patients know;
a. The right drug to take c. Their right and responsibility in health service
b. Their right and responsibility in court d. The privileges of being a Ghanaian
25. The scope of Ghana Health service involves;
a. Human resource for industry c. Hospital and clinics
b. Religion d. Ethnicity
26. The Ministry of health is responsible for the following in the health sector;
a. Policy formulation c. Mobilization of resources
b. Planning and coordination d. All of the above
27. All the following are primary health systems Except;
a. CHPS compound c. Clinics
b. Tamale teaching hospital d. Community pharmacy
28. Which of the following is part of the informal health sector?
a. OTCMS c. KNUST hospital
b. End-point homeopathic clinic d. None of the above
29. Which of the following is the role of the medical health care team?
a. Reviewing prescription c. Dispensing and supplying medication
b. Laboratory testing d. None of the above
30. In the hospital pharmacy, the role of medicine counter assistant is assisting in;
a. Monitoring patient c. Dispensing medication
b. Diagnosis d. Checking vitals
31. Which of these bodies regulate the importation of drugs into the country?
a. FDA c. Pharmacy council
b. PSGH d. Medical and dental council
32. Which of the following is the first point of call in the community health care?
a. Industrial pharmacy c. Hospital pharmacy
b. Community pharmacy d. Clinic
33. All the following are disease of common occurrence Except;
a. Hypertension c. Malaria
b. Diarrhoea d. Headache
34. Which of the following is referred to as the director of pharmaceutical services?
a. Principal pharmacist c. Senior pharmacist
b. Chief pharmacist d. Hospital pharmacist
35. Which of the following represent the proper chain of command in the pharmacy from ascending order of hierarchy?
a. Pharmacist > MCA > Dispensing technician
b. MCA > Pharmacist > Dispensing technician
c. Dispensing technician > MCA > Pharmacist
d. MCA < Dispensing technician < Pharmacist
36. Which of the following is essential for starting a pharmacy business?
a. Material resources c. Financial resources
b. Human resources d. All of the above
37. Which of these improve profitability of business?
a. Knowing your product c. Treating customers nicely
b. Avoiding wastage d. All of the above
38. Which of these is essential for cold chain medicines in the pharmacy?
a. Client seat c. Pharmaceutical refrigerator
b. Locked cabinet d. Fan
39. Which of these terms means remedy?
a. Pharmaki c. Pharmakon
b. Pharmacy d. Pharmacognosy
40. Distinct differences between pharmacists as compounders and physicians as therapist was established in …
a. 400 BC c. 9th century
b. 19th century d. 20th century
41. The first group of pharmacy practitioners were called…
a. Dispensers c. Apothecaries
b. Compounders d. Herbalist
42. The first school established to train dispensers was done at …
a. Korle- Bu c. KATH
b. Tamale teaching hospital d. KNUST
43. Medicine counter assistant training course was first introduced in the year …
a. 2000 c. 2004
b. 2002 d. 2006
44. Which of these agents add bulk or mass to the active ingredient to make up the tablets
a. Fillers c. Massing agents
b. Binding agents d. Vehicle
45. The taking of a drug to reduce or get relief from symptoms of a disease is known as
a. Treatment c. Prevention
b. Alleviation d. Cure
46. In medicine, determining the nature or cause of a disease is known as
a. Prognosis c. Diagnosis
b. Prevention d. Treatment
47. The conditions under which certain drugs are not supposed to be taken is referred to as
a. Side effects c. Indication
b. Adverse Drug Reactions d. Contraindication
48. The unexpected effects that may happen when certain people take certain drugs is referred to as
a. Side effects c. Indication
b. Adverse Drug Reactions d. Contraindication
49. The amount of drug to be taken at once or at any given time is known as
a. Dose c. Dosage
b. Strength d. Frequency
50. Pro re nata is a medical latin word with the abbreviation prn meaning
a. As directed c. Twice daily
b. Dispense d. As needed
51. Symptoms which occur on discontinuation of a drug is referred to as
a. Tolerance symptoms c. Withdrawal Symptoms
b. Cumulative effects d. Side effects
52. Kofi Wawani is a 20-year old boy who is suffering from stomach ache. He went into a pharmacy to purchase one strip of Amoxicillin over-the-counter for his stomach ache. This is a case of
a. Drug abuse c. Overdosing
b. Drug misuse d. Compliance
53. Any feature or mark on an object that uniquely identifies it from any other items is known as
a. Container c. Tag
b. Label d. Prescription
55. The third dose of Artemether- Lumefantrine is taken at ................................................
a) 12 hours b) 24 hours c) 48 hours d) 8 hours
56. Complicated malaria can be treated with the following except
a. Artesunate injection b. Quinine Injection
c. Artemether injection d. Amodiaquine injection
57. The first dose of Sulphadoxine-Pyrimethamine is taken at/ after
a. Quickening b. One-month c. First trimester d. 14 days of pregnancy
58. These are methods of re-constituting medicines
a. Up to line mixing b. Measured liquid mixing
c. Adding provided liquid d. All of the above
59. Which of these is a laxative?
a. Aluminium hydroxide b. Simeticone c. Epsom salt d. Oxethazaine
60. These are drugs used for treating non-infectious diarrhoea except
a. ORS b. Metronidazole c. Loperamide d. Diphenoxylate
61. Drugs used for treating worm infestation are referred to as
a. Antihaematinic b. Anthelminthic c. Mebendazole d. Albendazole
62. The single and best therapy for diarrhoea is ………………….
a. ORS b. Colodium c. Cola d. Metronidazole
63. The period between the placing of the order and the supplies reaching the store is
a. Re-order time b. Lead time c. Buffer period d. Inventory time
64. …………….. is the stock which indicates the need to place an order
a. Re-order level b. Safety stock c. Maximum stock d. Minimum stock
65. Methods of determining quantities of medicines to purchase are based on the following Except
a. Consumption data b. Morbidity data c. Mortality data d. All of the above
66. The activity which involves keeping records in a well-structured manner is known as
a. Book keeping b. Record taking c. Record analysis d. Record structuring
67. What instrument is used to measure temperature?
a. Sphygmomanometer b. Manometer c. Glucometer d. Thermometer
68. Unsuitable temperature causes all these effects on drugs except
a. Makes the drug unstable b. Break up the drug to form new chemicals
c. Cause physiological changes different from the original drug d. Makes the drug more stable
69. Medicines which should be stored under extremely low temperatures include the following Except
a. Measles vaccine b. Insulin c. Paracetamol Suspension d. Latanoprost eye drop
70. Documents used to order items/medicines are referred to as
a. Sales sheet b. Purchase order form c. Order book d. Claim form`;

export function createSeededA4PracticeTest(): AdminPracticeTest {
  const parsed = parsePracticeTestMarkdown(A4_RAW_SEED_MARKDOWN, {
    fileName: A4_TEST_SOURCE_FILE,
  });
  const enrichedQuestions = applyA4AnswerKeysAndRationales(parsed.questions);
  const nowIso = '2026-01-15T08:00:00.000Z';

  return {
    id: A4_TEST_ID,
    title: 'A4: Pharmacy Training Questions',
    description:
      'Foundational pharmacy training MCQs covering Ghana Act 857 & Act 851 regulations, dispensing, dosage forms, malaria, diarrhoea, cold-chain storage, and inventory control.',
    sourceFileName: A4_TEST_SOURCE_FILE,
    difficulty: 'medium',
    isPaid: false,
    creditCost: 0,
    isTimed: false,
    timeLimitMinutes: 45,
    isPublished: true,
    questionCount: enrichedQuestions.length,
    createdAt: nowIso,
    updatedAt: nowIso,
    isSeeded: true,
    questions: enrichedQuestions,
  };
}
