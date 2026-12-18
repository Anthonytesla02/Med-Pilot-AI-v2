import type { AdminPracticeTest } from '../types/medpilot';
import { parsePracticeTestMarkdown } from './practiceTestParser.ts';
import { calculatePracticeTestCreditCost } from './testPricing.ts';

export const Q2_TEST_ID = 'q2-pharmacy-ethics-law-dispensing';
export const Q2_TEST_SOURCE_FILE = 'Q2_aa5fb24a.pdf';

export const R3_TEST_ID = 'r3-customer-service-pharmacology-inventory';
export const R3_TEST_SOURCE_FILE = 'R3_ANS_42fa5e44.pdf';

export const R4_TEST_ID = 'r4-dispensing-calculations-cold-chain';
export const R4_TEST_SOURCE_FILE = 'R4_ANS_164c760b.pdf';

export const R5_TEST_ID = 'r5-clinical-pharmacy-therapeutics-dosing';
export const R5_TEST_SOURCE_FILE = 'R5_ANS_e5ef470f.pdf';

export const OTC2_TEST_ID = 'otc2-pharmacy-practice-inventory-solved';
export const OTC2_TEST_SOURCE_FILE = 'OTC_2_QUESTIONS_SOLVED_aa63ad91.pdf';

export const CALC_001_TEST_ID = 'calc001-pharmacy-dispensing-calculations';
export const CALC_001_TEST_SOURCE_FILE = 'CALCULATION_001_db77f712.pdf';

export const Q2_CONVERTED_MARKDOWN = `# Q2: Pharmacy Ethics, Act 857 & Dispensing Practice

> Practice assessment covering Ghana Pharmacy Council regulations (Act 857), professional ethics, warning labels, ORS preparation, dosage calculations, and community pharmacy standards.

1. The set of ethical rules and principles by a profession to which its members abide by is known as:
A. Professionalism
B. Code of ethics
C. Codes of profession
D. Rules
Answer: B
Explanation: A code of ethics sets out the formal ethical rules and professional standards members of a profession must uphold.

2. Why is it necessary for the Medicine Counter Assistant (MCA) to know the pharmacy code of ethics?
A. Because he or she is almost like a pharmacist.
B. Because he or she works in the pharmacy.
C. In order not to go against what the pharmacist stands for because he/she assists the pharmacist in his duties.
D. Because he or she is not a member of the pharmaceutical care team.
Answer: C
Explanation: MCAs work under the pharmacist's supervision and must align their conduct with pharmacy ethics so they do not compromise professional obligations.

3. The primary obligation of the pharmacy is the service it renders to the public in the following ways EXCEPT:
A. Safeguard the preparation of medicines
B. Compounding medicines
C. Writing of prescriptions
D. Dispensing
Answer: C
Explanation: Prescribing is the role of authorized prescribers (physicians, dentists, veterinary practitioners), whereas pharmacies safeguard, compound, and dispense medicines.

4. The following are causes of conflicts EXCEPT:
A. Poor communication
B. Taking too much alcohol
C. Fear
D. Differences in values
Answer: B
Explanation: Poor communication, fear, and differing values are classic interpersonal conflict drivers; alcohol excess is a substance misuse issue rather than a core communication conflict cause.

5. The responsible provision of drug therapy to achieve definite outcomes intended to improve a patient's quality of life is termed:
A. Rational use of drugs
B. Treatment plan
C. Drug management
D. Pharmaceutical care
Answer: D
Explanation: Hepler and Strand's classic definition of pharmaceutical care is the responsible provision of drug therapy to achieve definite clinical outcomes that improve quality of life.

6. The Ministry of Health is NOT responsible for:
A. Policy formulation
B. Planning
C. Coordination
D. Increasing access to improved health services
Answer: D
Explanation: In Ghana, the Ministry of Health leads policy formulation, planning, and sector coordination, while service delivery and expanding access are executed by agencies such as the Ghana Health Service (GHS).

7. The following are minimum requirements for any prospective pharmacy EXCEPT:
A. It should have a minimum floor area of 12 square meters.
B. The structure shall be geographically and structurally permanent.
C. Adequate ventilation and lighting shall be provided.
D. Well painted/polished shelves, counters and walls with washable floor.
Answer: A
Explanation: Pharmacy Council Ghana requires a minimum retail pharmacy floor area of 36 square meters (e.g., 6m × 6m), not 12 square meters.

8. Which of the following floor area dimensions is suitable to be used as a premise for a retail pharmacy?
A. 5m by 4m
B. 4m by 2m
C. 4m by 4.8m
D. 6m by 6m
Answer: D
Explanation: 6m × 6m equals 36 square meters, meeting the Pharmacy Council minimum space requirement for a licensed retail pharmacy.

9. All the following are duties of the Pharmacy Council EXCEPT:
A. Prescribe standards for professional conduct.
B. Exercise disciplinary power over pharmacists.
C. Uphold and enforce professional standards through disciplinary powers conferred on it.
D. None of the above
Answer: D
Explanation: All three listed statements (setting conduct standards, exercising disciplinary authority, and enforcing professional standards) are statutory duties of the Pharmacy Council under Act 857.

10. Drugs with analgesic properties are used to relieve:
A. Ulcer
B. Diarrhea
C. Pain
D. Malaria
Answer: C
Explanation: Analgesics are pain-relieving medications used to manage mild, moderate, or severe pain.

11. The following are all antihistamines EXCEPT:
A. Chlorpheniramine maleate tablet
B. Piroxicam capsules
C. Cetirizine hydrochloride
D. Promethazine
Answer: B
Explanation: Piroxicam is a non-steroidal anti-inflammatory drug (NSAID), whereas chlorpheniramine, cetirizine, and promethazine are H1 antihistamines.

12. The warning label "Avoid alcoholic drinks" must be used when dispensing:
A. Methyldopa
B. Malafan
C. Metronidazole
D. Metakelfin
Answer: C
Explanation: Alcohol combined with metronidazole can trigger a disulfiram-like reaction with flushing, nausea, vomiting, and abdominal cramps.

13. Which of the warning labels would you apply when dispensing Co-trimoxazole tablet?
A. Suck or chew after meals
B. Chew after meals with plenty of water
C. Swallow whole, not chewed.
D. Dissolve under tongue.
Answer: B
Explanation: Taking co-trimoxazole after meals with plenty of water reduces gastrointestinal irritation and helps prevent sulfonamide crystalluria.

14. The label "Dissolve or mix with water before taking" can be used for:
A. Soluble Aspirin
B. Cod liver oil capsules
C. Co-trimoxazole tablet
D. Metronidazole tablets
Answer: A
Explanation: Soluble/dispersible aspirin tablets are formulated to be dissolved in water prior to administration to speed absorption and reduce gastric mucosal irritation.

15. Which warning label will be suitable for a suppository?
A. To be swallowed whole
B. To be taken with plenty of water
C. To be spread thinly on the affected area
D. To be inserted into the anus
Answer: D
Explanation: Rectal suppositories must carry the clear auxiliary route instruction "For rectal use / to be inserted into the anus" to prevent accidental oral ingestion.

16. The following are all Sexually Transmitted Infections (STIs) EXCEPT:
A. Gonorrhea
B. Syphilis
C. Rhinitis
D. Chancroid
Answer: C
Explanation: Rhinitis is inflammation of the nasal mucosa (allergic or viral), whereas gonorrhea, syphilis, and chancroid are STIs.

17. Paracetamol is thought to improve the analgesic effect of aspirin and:
A. Vitamin C
B. Caffeine
C. Ibuprofen
D. Thalazole
Answer: C
Explanation: Combining paracetamol with an NSAID such as ibuprofen or aspirin yields additive analgesia through complementary central and peripheral mechanisms.

18. What do you find wrong on the label below (assume name and address of pharmacy are included)?
18/06/20 | Syrup Paracetamol | Take 5mg three (3) times daily for five (5) days. | After meals | Patient's name: Rosemary Appiah
A. The dosage form of the drug is not stated
B. The date of dispensing the medicine is not stated
C. The dosage is wrong
D. There is nothing wrong with the label
Answer: C
Explanation: Liquid syrup doses must be stated in volume (mL or teaspoonfuls), and 5 mg is far below any therapeutic paracetamol dose.

19. Which is the right way to prepare Oral Rehydration Salt (ORS)?
A. Boil 600ml of water, cool, dissolve 2 sachets of ORS in it. Stir till it completely dissolves.
B. Boil water, measure 600ml of the water, cool, dissolve 2 sachets of ORS in it. Stir till it completely dissolves.
C. Boil water, measure 600ml of the water, dissolve 1 sachet of ORS in it, stir till it completely dissolves.
D. Boil 600ml of water, cool, dissolve 1 sachet of ORS in it. Stir till it completely dissolves.
Answer: C
Explanation: In Ghana pharmacy training benchmarks, 1 standard ORS sachet is dissolved completely in 600 mL of clean (boiled and cooled) water; boiling first ensures sterility before measuring 600 mL.

20. "ORS p.r.n." implies take:
A. Till the ORS solution gets finished
B. When required
C. Within 24 hours of preparing the ORS
D. None of the above
Answer: C
Explanation: Reconstituted ORS solution must be used within 24 hours of preparation (and discarded thereafter) to prevent bacterial contamination.

21. A retail pharmacy can do all the following EXCEPT:
A. Sell all classes of drugs to clients
B. Sell in bulk quantities to clients
C. Employ the services of a medicine counter assistant
D. Dispense drugs to patients with prescription
Answer: B
Explanation: Retail pharmacies dispense medicines directly to individual patients; wholesale bulk supply requires a wholesale pharmacy licence.

22. Good customer care includes all EXCEPT the following:
A. Listening carefully to the patient's complaints and responding appropriately.
B. Taking into consideration the customer's state of mind when dealing with them.
C. Offering appropriate advice on medications and making sure the client understands.
D. None of the above.
Answer: D
Explanation: Active listening, empathy for the patient's emotional state, and clear medication counselling are all pillars of quality customer care.

23. Which of the following is a communicable disease?
A. Hypertension
B. Diabetes
C. Tuberculosis
D. Asthma
Answer: C
Explanation: Tuberculosis is caused by Mycobacterium tuberculosis and spreads via airborne droplets, whereas hypertension, diabetes, and asthma are non-communicable.

24. Ten (10) drops of water from a medicine dropper is equivalent to 1ml. How many drops of water from this medicine dropper will give you 0.6ml?
A. 10
B. 30
C. 3
D. 6
Answer: D
Explanation: At 10 drops per 1 mL, 0.6 mL × 10 drops/mL = 6 drops.

25. Which of these services should NOT be provided in a retail pharmacy?
A. Body Mass Index
B. Blood Pressure Measurement
C. Pregnancy Testing
D. Injecting Patients
Answer: D
Explanation: Routine parenteral injections are administered in clinics or hospitals rather than retail pharmacy counters, whereas BMI, BP checks, and rapid pregnancy tests are standard screening services.

26. If the dosage for a medicine is 2 tablets every 4 hours, how many tablets can be taken in a week?
A. 12
B. 56
C. 84
D. 8
Answer: C
Explanation: Every 4 hours equals 6 doses per day (24 ÷ 4). At 2 tablets per dose, 2 × 6 × 7 days = 84 tablets.

27. If you receive a prescription which reads "15ml t.i.d X 5/7" and the medicine is packaged as 45ml, 60ml, 100ml and 250ml, which will be the most appropriate to dispense?
A. 45ml
B. 60ml
C. 100ml
D. 250ml
Answer: D
Explanation: 15 mL × 3 times daily × 5 days = 225 mL total needed, so the 250 mL pack is the smallest container that completes the regimen.

28. Which of the following is a communicable disease?
A. Hypertension
B. Cholera
C. Diabetes
D. Cancer
Answer: B
Explanation: Cholera is an acute infectious diarrhoeal illness caused by Vibrio cholerae transmitted through contaminated water or food.

29. One way to reduce gastric acid levels is by the use of:
A. Anti-diarrhoeal agents
B. Analgesics
C. Laxatives
D. Antacids
Answer: D
Explanation: Antacids neutralize excess hydrochloric acid in the stomach to relieve heartburn and dyspepsia.

30. The following are all diseases that are managed for life EXCEPT:
A. Hypertension
B. Diabetes
C. Asthma
D. Malaria
Answer: D
Explanation: Malaria is an acute parasitic infection treated to cure with antimalarial therapy, whereas hypertension, diabetes, and asthma require chronic long-term management.

31. Constipation can be managed by the following measures EXCEPT:
A. Consumption of food with more fiber
B. Undertaking moderate physical exercise
C. Consuming antacids in the morning
D. Drinking more fluids especially in the morning
Answer: C
Explanation: High dietary fibre, hydration, and physical activity relieve constipation, whereas antacids (especially aluminium/calcium products) can worsen it.

32. Rational medicine use implies all EXCEPT:
A. Appropriate indication
B. Appropriate medicine
C. Appropriate patient
D. Appropriate pharmacy
Answer: D
Explanation: WHO rational medicine use requires the right medicine for the appropriate clinical indication and patient at the right dose, duration, and lowest cost.

33. Cholera is usually associated with:
A. Profuse bleeding and mucus secretion
B. Profuse bleeding and vomiting
C. Profuse diarrhea and vomiting
D. Profuse diarrhea and mucus secretion
Answer: C
Explanation: Cholera classically causes sudden, profuse watery ("rice-water") diarrhoea and vomiting that can rapidly lead to severe dehydration.

34. Which of the following is important in ensuring good communication?
A. Body language
B. Written instruction
C. Verbal instruction
D. All of the above
Answer: D
Explanation: Effective pharmacy counselling combines open body language with clear verbal explanation and reinforced written label instructions.

35. PRN on a prescription is interpreted as:
A. When required
B. At one's own convenience
C. Anytime of the day
D. None of the above
Answer: A
Explanation: PRN (pro re nata) directs the patient to take the medication only when needed for symptoms.

36. Which of the following analgesics cannot be given to an asthmatic patient?
A. Acetaminophen
B. Acetyl Salicylic acid
C. Azithromycin
D. Acetazolamide
Answer: B
Explanation: Aspirin (acetylsalicylic acid) inhibits COX-1 and can shift arachidonic acid toward bronchoconstrictive leukotrienes, precipitating aspirin-exacerbated asthma attacks.

37. Which of the following statements is NOT correct?
A. Calamine Lotion is an example of a liquid dosage form.
B. Injections are examples of liquid dosage forms.
C. All solid dosage forms are oral preparations.
D. Powders are solid dosage forms.
Answer: C
Explanation: Suppositories and pessaries are solid dosage forms administered rectally or vaginally rather than orally.

38. Which of the following is NOT the best way of arranging drugs on a shelf in a pharmacy facility?
A. Colour order
B. Mode of application
C. Dosage form
D. Therapeutic effect
Answer: A
Explanation: Arranging medicines by colour creates look-alike/sound-alike picking hazards; shelves should be organized by dosage form, route, therapeutic class, or alphabetical generic order.

39. Which feature on a label enables the customer to trace the facility where his prescription was filled in case there are questions or problems?
A. Name of patient
B. Quantity of tablets
C. Name of drug or medicine
D. Name and address of pharmacy
Answer: D
Explanation: The dispensing pharmacy's name and address allow patients and clinicians to follow up rapidly on queries or adverse events.

40. Which of the following can be used to treat diarrhea?
A. Mist. Mag. Trisilicate
B. Andrews Liver Salt
C. Mist. Senna Co.
D. Oral Rehydration Salt
Answer: D
Explanation: Oral Rehydration Salt (ORS) replaces lost fluids and electrolytes and is the cornerstone therapy for acute diarrhoea, whereas the other options are laxatives or magnesium antacids.

41. You have received a prescription for Wokadine topical ointment. Which label or instruction do you think is right to use?
A. To be taken with water
B. Not to be chewed but swallowed
C. To be inserted deep into the vagina
D. Apply thinly to affected part
Answer: D
Explanation: Topical ointments (such as povidone-iodine/Wokadine) are applied externally in a thin layer to the affected skin area.

42. Which of the following minerals is used in the management of diarrhoea?
A. Selenium
B. Calcium
C. Zinc
D. Iron
Answer: C
Explanation: Zinc supplementation shortens the duration and reduces the severity of acute paediatric diarrhoea when given alongside ORS.

43. Which of the following is an example of irrational use of medicines?
A. Polypharmacy
B. Prescribing in accordance with accepted clinical guidelines
C. Checking the availability of drugs
D. Therapeutic appropriateness
Answer: A
Explanation: Unnecessary polypharmacy increases drug interactions, adverse events, non-adherence, and healthcare costs.

44. Which of the following is NOT a cause of fever?
A. Infection
B. Inflammatory disorders
C. Neoplastic disease
D. Analgesics
Answer: D
Explanation: Infections, inflammatory disorders, and malignancies release pyrogens that trigger fever, whereas analgesics/antipyretics help lower fever.

45. The commonest side effects of opioid analgesics include the following EXCEPT:
A. Vomiting
B. Nausea
C. Confusion
D. Diarrhoea
Answer: D
Explanation: Opioids slow gastrointestinal motility and characteristically cause constipation—not diarrhoea—alongside nausea, vomiting, sedation, and confusion.

46. Opioid analgesics include the following EXCEPT:
A. Tramadol
B. Morphine
C. Codeine
D. Diclofenac
Answer: D
Explanation: Diclofenac is an NSAID analgesic, whereas tramadol, morphine, and codeine act on opioid receptors.

47. All of the following are indications of Ibuprofen EXCEPT:
A. Relieve pain
B. Reduce body temperature
C. Reduce swelling
D. Cause vomiting
Answer: D
Explanation: Ibuprofen is indicated for analgesia, antipyresis, and anti-inflammatory relief of swelling; nausea/vomiting is an adverse effect, not an indication.

48. Which of the following is NOT an obstacle to the provision of pharmaceutical care?
A. Lack of practice skills
B. Lack of resources
C. Negative attitude of the pharmacist
D. None of the above
Answer: D
Explanation: Limited clinical skills, resource constraints, and poor practitioner attitude all hinder effective pharmaceutical care delivery.

49. The Pharmacy Act (Act 857) of the Parliament of the Republic of Ghana deals with key issues such as the following EXCEPT:
A. The registration of pharmacists
B. The establishment and functions of the Pharmacy Council
C. Licensing of premises of pharmacies
D. Registration of medicines
Answer: D
Explanation: Act 857 regulates pharmacy practitioners, the Pharmacy Council, and premises licensing, while medicine registration is governed by the FDA under the Public Health Act (Act 851).

50. All the following are members of the Board of Pharmacy Council EXCEPT:
A. Dean of the Faculty of Pharmacy
B. President of the Pharmaceutical Society of Ghana
C. Registrar of Council
D. President of Association of Medicine Counter Assistants
Answer: D
Explanation: Under Act 857, the Pharmacy Council Governing Board includes the Dean of a Faculty of Pharmacy, PSGH President, and Registrar, not an MCA association president.`;

export const R3_CONVERTED_MARKDOWN = `# R3: Customer Care, Common Conditions & Inventory Control

> Foundational MCA assessment covering customer service communication, complaint handling, common ailments, first aid, brand-generic matching, and pharmacy inventory records.

1. Here are some important tools of customer service EXCEPT:
A. Active listening and action
B. Serving a customer
C. Welcoming
D. Being polite
Answer: B
Explanation: Welcoming, politeness, and active listening are core communication tools used while serving a customer rather than serving itself.

2. The behaviour posed towards a customer during customer service includes the following EXCEPT:
A. Professionalism
B. Understanding
C. Patience
D. Curiosity
Answer: D
Explanation: Professionalism, empathy/understanding, and patience build trust; prying curiosity makes patients uncomfortable in a pharmacy setting.

3. Active listening in communication includes:
A. Researching on phone while listening
B. Seated backwards and comfortable
C. Playing with one's hair
D. Keeping eye contact
Answer: D
Explanation: Maintaining attentive eye contact signals respect and engagement, whereas phone distraction or fidgeting disrupts communication.

4. Conflict management involves:
A. Avoid confrontation
B. Differences in value
C. Memory lane
D. Deciding together
Answer: D
Explanation: Collaborative problem-solving ("deciding together") resolves disagreements constructively while preserving working relationships.

5. Customer complaints:
A. Help a company to go through all levels to better themselves.
B. Make a company employ new employees.
C. Show that all customers are dissatisfied.
D. Prove the products offered by a company are not all that bad.
Answer: A
Explanation: Constructive customer feedback highlights service or stock gaps so the pharmacy can improve quality across operations.

6. Handling customer complaints includes the following EXCEPT:
A. Explanation
B. Listen
C. Apologise
D. Solve
Answer: A
Explanation: Standard service recovery prioritizes listening carefully, apologizing sincerely, and solving the issue promptly rather than giving defensive explanations.

7. When experiencing service recovery (service failure), it should be dealt with in all ways EXCEPT:
A. Swiftly
B. Accurately
C. Ignore complaints
D. Confident way
Answer: C
Explanation: Ignoring complaints escalates dissatisfaction; service failures must be addressed quickly, accurately, and professionally.

8. When calming down a customer, one should do the following EXCEPT:
A. Being defensive
B. Agree on common grounds
C. Listening
D. Show empathy
Answer: A
Explanation: Becoming defensive escalates tension; empathy, active listening, and finding common ground de-escalate conflict.

9. In the psyche of the ill person, recovery and rehabilitation mean:
A. Seeking medical care
B. Socializing
C. Transforming from sick role to normal role obligations
D. Experiencing illness the very first time
Answer: C
Explanation: In medical sociology, recovery represents transitioning out of the dependent sick role back into normal daily responsibilities.

10. People grieve to express the following EXCEPT:
A. Seeking attention
B. Emotional stress
C. Pain
D. Sadness
Answer: A
Explanation: Grief is a natural emotional response to loss reflecting sadness, pain, and distress rather than attention-seeking behaviour.

11. An angry customer always wants to:
A. Get the problem off their chest
B. Voice their opinion
C. Feel they are being listened to
D. Avoid confrontation
Answer: C
Explanation: Before accepting solutions, an upset customer primarily wants acknowledgement that their concern is genuinely heard.

12. The following are all NOT contraceptives EXCEPT:
A. Levothyroxine
B. Levofloxacin
C. Levonorgestrel
Answer: C
Explanation: Levonorgestrel is a progestogen hormonal contraceptive, whereas levothyroxine treats hypothyroidism and levofloxacin is a fluoroquinolone antibiotic.

13. Most Rapid Diagnostic Tests (RDTs) for Plasmodium falciparum malaria are read after:
A. 10 minutes
B. 20 minutes
C. 30 minutes
Answer: B
Explanation: Standard malaria HRP2 RDT cassettes require reading at 15–20 minutes; reading too early or too late can yield false results.

14. The main vector of malaria in Ghana is:
A. Male Anopheles mosquitoes
B. Female Anopheles mosquitoes
C. Plasmodium falciparum
Answer: B
Explanation: Female Anopheles mosquitoes transmit the Plasmodium parasite during blood meals, while Plasmodium falciparum is the causative pathogen itself.

15. The following are minerals EXCEPT:
A. Thiamine
B. Selenium
C. Calcium
Answer: A
Explanation: Thiamine (Vitamin B1) is a water-soluble vitamin, whereas selenium and calcium are dietary minerals.

16. The BMI of a lady is 26.9 kg/m² with a height of 1.68 m; she can be classified as:
A. Underweight
B. Overweight
C. Ideal weight
Answer: B
Explanation: A BMI between 25.0 and 29.9 kg/m² falls into the overweight category (18.5–24.9 is normal/ideal weight).

17. Vitamin C deficiency can cause:
A. Pellagra
B. River blindness
C. Scurvy
Answer: C
Explanation: Vitamin C (ascorbic acid) deficiency impairs collagen synthesis and causes scurvy; niacin deficiency causes pellagra.

18. The following are non-opioids EXCEPT:
A. Diclofenac
B. Tramadol
C. Acetylsalicylic acid
Answer: B
Explanation: Tramadol is a centrally acting opioid analgesic, whereas diclofenac and aspirin are non-opioid NSAIDs.

19. NSAIDs include all the following EXCEPT:
A. Acetaminophen
B. Piroxicam
C. Naproxen
Answer: A
Explanation: Acetaminophen (paracetamol) is an analgesic/antipyretic without clinically significant peripheral anti-inflammatory (NSAID) activity.

20. Anaemia can be caused by:
A. Complicated malaria
B. Diarrhoea
C. Constipation
Answer: A
Explanation: Malaria parasites destroy red blood cells, making severe/complicated malaria a major cause of acute anaemia.

21. Productive coughs are managed with medicines that:
A. Promote cough (expectoration)
B. Stop cough
C. Soothe cough
Answer: A
Explanation: Productive (chesty) coughs are treated with expectorants/mucolytics that help clear mucus rather than suppressive antitussives.

22. A chronic cough may be caused by all EXCEPT:
A. Allergies
B. Tuberculosis
C. HIV/AIDS infection
Answer: A
Explanation: Pulmonary TB and HIV-associated opportunistic lung infections are classic causes of persistent chronic cough, whereas allergic triggers typically cause acute/seasonal cough in this benchmark.

23. The common cold is caused by the following EXCEPT:
A. Diloci virus
B. Rhinovirus
C. Coronavirus
Answer: A
Explanation: Rhinoviruses and coronaviruses are major causes of the common cold; "Diloci virus" is not a recognized cold pathogen.

24. The following are all antibiotics EXCEPT:
A. Secnidazole
B. Mebendazole
C. Metronidazole
Answer: B
Explanation: Mebendazole is an anthelminthic (anti-worm agent), whereas secnidazole and metronidazole are nitroimidazole antimicrobials.

25. Pain caused by swelling on the ankle due to an injury is best managed with:
A. Warm application and rest
B. Warm application, massage, elevation and rest
C. Ice application, rest and elevation
Answer: C
Explanation: Acute soft-tissue sprains follow RICE (Rest, Ice, Compression, Elevation) to minimize swelling and inflammation.

26. The following are natural ways to boost immunity with the exception of:
A. Taking dietary supplements daily with vitamin C
B. Eating fruits and vegetables
C. Having adequate rest
Answer: A
Explanation: Eating fresh fruits/vegetables and getting adequate rest are natural lifestyle supports, whereas manufactured supplements are commercial products.

27. The first thing to do when performing CPR (per source benchmark) is:
A. Call the ambulance service
B. Check for breathing and circulation
C. Check if the victim is responsive
Answer: A
Explanation: Summoning emergency medical services immediately ensures advanced life support is on the way while basic resuscitation proceeds.

28. Which of the following is associated with bone softening (deficient) EXCEPT in B-vitamin metabolism?
A. Niacin
B. Thiamine
C. Calciferol
Answer: C
Explanation: Calciferol (Vitamin D) directly regulates calcium absorption and bone mineralization; its deficiency causes rickets/osteomalacia, unlike niacin or thiamine.

29. An example of a topical decongestant is:
A. Xylometazoline
B. Cetirizine
C. Loratadine
Answer: A
Explanation: Xylometazoline nasal drops/spray constrict nasal mucosal blood vessels locally, whereas cetirizine and loratadine are oral antihistamines.

30. The following are non-sedating antihistamines EXCEPT:
A. Chlorpheniramine
B. Loratadine
C. Cetirizine
Answer: A
Explanation: Chlorpheniramine is a first-generation antihistamine that crosses the blood-brain barrier and commonly causes drowsiness.

31. The first thing to do when a patient faints is:
A. Check their blood pressure
B. Raise their legs
C. Loosen tight clothing
Answer: C
Explanation: Loosening tight collars or belts eases breathing while positioning the patient safely to restore cerebral blood flow.

32. Constipation can cause the following EXCEPT:
A. Intestinal obstruction
B. Headaches
C. Anal bleeding
Answer: A
Explanation: Constipation frequently causes straining-related anal bleeding (fissures/haemorrhoids) and headaches, whereas mechanical intestinal obstruction is treated here as a distinct primary surgical condition.

33. The following are laxatives EXCEPT:
A. Lactulose
B. Bisacodyl
C. Collodion
Answer: C
Explanation: Lactulose (osmotic) and bisacodyl (stimulant) are laxatives; collodion is a topical film-forming vehicle.

34. The laxative of choice in the management of chronic constipation is:
A. Magnesium sulphate
B. Castor oil
C. Ispaghula husk
Answer: C
Explanation: Bulk-forming fibre laxatives such as ispaghula husk mimic physiological bowel stimulation safely for ongoing management.

35. The mineral essential in the management of diarrhoea in children is:
A. Selenium
B. Zinc
C. Sodium bicarbonate
Answer: B
Explanation: WHO and Ghana STG recommend oral zinc alongside ORS to reduce episode severity and recurrence in paediatric diarrhoea.

36. The active ingredients in Efpac tablet are:
A. Aspirin, paracetamol and caffeine
B. Aspirin, paracetamol and codeine
C. Paracetamol, ibuprofen and codeine
Answer: A
Explanation: Efpac combines aspirin and paracetamol with caffeine for analgesic potentiation.

37. Which of the following combinations of analgesics is appropriate?
A. Paracetamol, ibuprofen and diclofenac
B. Tramadol, codeine and paracetamol
C. Aspirin, dihydrocodeine and paracetamol
Answer: C
Explanation: Combining two NSAIDs (ibuprofen + diclofenac) or two weak opioids (tramadol + codeine) duplicates toxicity without extra benefit, unlike balanced multimodal combinations.

38. Children ______ and below are at high risk of dying from malaria:
A. Two years
B. Five years
C. Twelve years
Answer: B
Explanation: Children aged 5 years and under lack full acquired immunity and face the highest risk of severe malaria mortality.

39. Chickenpox is caused by a:
A. Bacteria
B. Parasite
C. Virus
Answer: C
Explanation: Chickenpox (varicella) is caused by the varicella-zoster virus (VZV).

40. Cholera is caused by:
A. Virus cholera
B. Vibrio cholerae
C. Bacteria cholera
Answer: B
Explanation: Cholera is caused by the Gram-negative bacterium Vibrio cholerae.

41. Aspirin can be used for all the following EXCEPT:
A. Gargle
B. Blood thinning
C. Blood clotting
Answer: C
Explanation: Aspirin inhibits platelet aggregation (blood thinning), not blood clotting.

42. The daily sales book in the pharmacy can be used to obtain all the following information EXCEPT:
A. The number of workers in the pharmacy
B. The nature or type of customers coming into the pharmacy
C. The level of stocks to be maintained for various drugs
D. Keeping track of how fast or slow various drugs move in the pharmacy
Answer: A
Explanation: Daily sales logs record product turnover, demand patterns, and reorder needs—staff headcount belongs in HR/payroll records.

43. To prevent shortage or surplus in the pharmacy, MCAs should:
A. Report to work on time
B. Keep the pharmacy clean at all times
C. Ensure that items sold out and cash collected from customers are correctly recorded
D. Record and keep track of all expired drugs
Answer: C
Explanation: Accurate sales and cash reconciliation prevents unexplained financial shortages or inventory discrepancies.

44. An invoice sent by a seller to a buyer in advance of a shipment or delivery of goods is known as a:
A. Receipt
B. Cheque
C. Pro Forma Invoice
D. Bill
Answer: C
Explanation: A pro forma invoice is a preliminary bill stating expected goods, prices, and terms prior to shipment or final payment.

45. All the following are features of a receipt EXCEPT:
A. The age of the customer
B. The name of the customer
C. The cedi amount received from the customer
D. The date of purchase
Answer: A
Explanation: A financial receipt documents customer name, date, items, and amount paid—not the buyer's age.

46. Which of the following is a recognized method of inventory management?
A. Quarterly method
B. Yearly method
C. Visual method
D. Daily method
Answer: C
Explanation: Visual shelf inspection (checking physical stock levels against bin markers) is a classic simple inventory control method.

47. All the following indicate the importance of inventory control EXCEPT:
A. Maintain appropriate stock
B. Check the movement of stocks
C. Preventing stealing
D. Avoid overstocking
Answer: C
Explanation: Inventory control prevents stock-outs and overstocking and tracks product movement; physical security measures deter theft.

48. The reserve level of stock carried to avoid specific "out of stock" problems caused by delay in supply or sudden increase in use is known as:
A. Lead time
B. Quantity purchased
C. Safety stock
D. Maximum stock
Answer: C
Explanation: Safety (buffer) stock protects service continuity during supplier delivery delays or unexpected demand surges.

49. Acetaminophen is also known as:
A. Aspirin
B. Paracetamol
C. Phenergan
D. Brufen
Answer: B
Explanation: Acetaminophen (USAN) and paracetamol (INN) are two names for the same medicine.

50. A common proprietary brand name for Dexamethasone is:
A. Aspirin
B. Paracetamol
C. Phenergan
D. Dexone
Answer: D
Explanation: Dexone is a trade/proprietary name for the corticosteroid dexamethasone.`;

export const R4_CONVERTED_MARKDOWN = `# R4: Dispensing Calculations, Pediatrics & Latin Abbreviations

> Advanced clinical dispensing mock covering multi-step prescription quantity calculations, liquid dose conversions, pediatrics, malaria dosing, cold-chain storage, and Latin prescription terminology.

1. In receiving drugs from suppliers, MCAs must do all the following EXCEPT:
A. Check each drug/item against the invoice for correctness of the name, strength and expiry of the medicine.
B. Receive drugs/items along with invoice.
C. Check the drugs/items without unpacking them from the big cartons suppliers normally pack drugs in during delivery.
D. Check for any damage, leakage, defaced label, or empty pockets of tablets/capsules.
Answer: C
Explanation: Outer cartons must always be unpacked upon delivery to verify exact quantities, batch integrity, damage, and expiry dates against the invoice.

2. Drugs to be taken before meals most often are taken:
A. At most 30 minutes before you eat
B. At least 15 minutes before you eat
C. At least 30 minutes immediately after meals
D. At least 30 minutes before you eat
Answer: D
Explanation: "Before food" (a.c.) medicines should generally be taken at least 30 minutes prior to eating for optimal gastric absorption.

5. The dose of Zinc to be given to a child of 2 years with diarrhoea is:
A. 10mg
B. 15mg
C. 20mg
D. 30mg
Answer: C
Explanation: Ghana STG and WHO recommend 20 mg of elemental zinc once daily for 10–14 days in children aged 6 months and older (10 mg for infants under 6 months).

6. The virus that causes COVID-19 is called:
A. Severe Acute Respiratory Syndrome Coronavirus 19
B. Severe Acute Respiratory Syndrome Coronavirus 1
C. Severe Acute Respiratory Syndrome Coronavirus 2
Answer: C
Explanation: SARS-CoV-2 (Severe Acute Respiratory Syndrome Coronavirus 2) is the causative agent of COVID-19.

7. The following are macronutrients EXCEPT:
A. Vitamins
B. Proteins
C. Carbohydrates
Answer: A
Explanation: Proteins, carbohydrates, and fats are macronutrients needed in large amounts; vitamins are micronutrients.

8. The BMI of a lady with a weight of 65 kg and height of 1.69 m is:
A. 19.1 kg/m²
B. 24.4 kg/m²
C. 38.5 kg/m²
D. 22.76 kg/m²
Answer: D
Explanation: BMI = weight (kg) ÷ height² (m²) = 65 ÷ (1.69 × 1.69) = 65 ÷ 2.8561 = 22.76 kg/m².

9. The name given to Vitamin B1 deficiency is:
A. Pellagra
B. River blindness
C. Beriberi
Answer: C
Explanation: Thiamine (Vitamin B1) deficiency causes beriberi, whereas niacin (B3) deficiency causes pellagra.

10. The following are opioids EXCEPT:
A. Diclofenac
B. Tramadol
C. Codeine
D. Fentanyl
Answer: A
Explanation: Diclofenac is an NSAID, whereas tramadol, codeine, and fentanyl act via opioid receptors.

11. NSAIDs include all the following EXCEPT:
A. Ibuprofen
B. Piroxicam
C. Loratadine
Answer: C
Explanation: Loratadine is a second-generation H1 antihistamine, not a non-steroidal anti-inflammatory drug.

12. Anaemia can be caused by:
A. Uncomplicated malaria
B. Diarrhoea
C. Hookworm infestation
Answer: C
Explanation: Hookworms attach to the intestinal mucosa and cause chronic occult blood loss, leading to iron-deficiency anaemia.

13. Antitussives are medicines that:
A. Produce phlegm
B. Stop cough
C. Stop bleeding
Answer: B
Explanation: Antitussives (cough suppressants such as dextromethorphan or codeine) act to suppress the cough reflex in dry, non-productive cough.

14. A cough with blood may be caused by all EXCEPT:
A. Worms
B. Tuberculosis
C. Diabetes
Answer: C
Explanation: Pulmonary tuberculosis and migratory helminth larvae (e.g., Ascaris/hookworm Loeffler's syndrome) can cause haemoptysis, whereas diabetes does not directly cause bloody cough.

15. The following are all antimalarials used in Ghana EXCEPT:
A. Chloroquine
B. Sulphadoxine/Pyrimethamine
C. Artesunate and Amodiaquine
Answer: A
Explanation: Chloroquine was withdrawn from Ghana's standard malaria treatment guidelines due to widespread Plasmodium falciparum resistance.

16. The following can boost the immunity of a person with the exception of:
A. Rest
B. Fruits and vegetables
C. Energy drink
Answer: C
Explanation: Adequate rest and micronutrient-rich fruits and vegetables support immune function, unlike high-sugar caffeinated energy drinks.

17. Artemether/Lumefantrine should be taken with a:
A. Heavy meal
B. Fatty meal
C. Empty stomach
Answer: B
Explanation: Dietary fat significantly enhances oral absorption of lipophilic lumefantrine.

18. An example of a topical decongestant is:
A. Ephedrine
B. Cetirizine
C. Loratadine
D. Claritin
Answer: A
Explanation: Ephedrine nasal drops provide local nasal vasoconstriction, while cetirizine and loratadine (Claritin) are oral antihistamines.

19. The following are non-sedating antihistamines EXCEPT:
A. Promethazine
B. Fexofenadine
C. Mizolastine
Answer: A
Explanation: Promethazine is a strongly sedating first-generation phenothiazine antihistamine, whereas fexofenadine and mizolastine are non-sedating.

20. The main symptom of malaria is:
A. Bitter taste in the mouth
B. Headache
C. Fever
D. Chills
Answer: C
Explanation: Acute fever (often cyclical) is the primary hallmark symptom prompting malaria testing under Ghana STG.

21. Constipation can be caused by:
A. Water
B. Lazy bowels
C. Fruits
D. Magnesium hydroxide
Answer: B
Explanation: Reduced colonic motility ("lazy bowels") slows stool transit and causes constipation, whereas water, fibre-rich fruits, and magnesium hydroxide promote bowel movements.

22. The following are classes of laxatives EXCEPT:
A. Stimulant laxatives
B. Diffusion laxatives
C. Emollient laxatives
D. Osmotic laxatives
Answer: B
Explanation: The major laxative classes are bulk-forming, osmotic, stimulant, and emollient (stool softeners); "diffusion laxatives" does not exist.

23. The laxative of choice in the management of constipation is:
A. Osmotic laxatives
B. Bulk-forming laxatives
C. Lubricant laxatives
Answer: B
Explanation: Bulk-forming laxatives increase stool volume naturally with minimal dependence risk, making them first-line when dietary fibre is insufficient.

24. The following people are at high risk of dying from malaria EXCEPT:
A. Expectant mother
B. Children five years and below
C. Lactating mothers
Answer: C
Explanation: Pregnant women (expectant mothers) and children aged 5 years and below have the highest vulnerability to severe fatal malaria.

25. COVID-19 is caused by a:
A. Bacteria
B. Parasite
C. Virus
Answer: C
Explanation: COVID-19 is caused by the SARS-CoV-2 coronavirus.

26. The total number of tablets to dispense for the prescription "Tab Paracetamol 1g tid * 5/7" with strength of 500mg per tablet is:
A. 15
B. 30
C. 60
D. 21
Answer: B
Explanation: 1 g = 1,000 mg = 2 tablets (500 mg each) per dose × 3 times daily × 5 days = 30 tablets.

27. The total number of pessaries to dispense for "Clotrimazole Vaginal Pess. 200mg nocte * 3/7" with strength of 200mg per pessary is:
A. 6
B. 8
C. 10
D. 3
Answer: D
Explanation: One 200 mg pessary at night (nocte) for 3 days equals 3 pessaries.

28. The total number of capsules to dispense for "Cap. Fluconazole 150mg each other week * 6" with strength of 150mg per capsule is:
A. 6
B. 12
C. 28
D. 18
Answer: A
Explanation: 150 mg equals 1 capsule per dose; 6 biweekly doses require 6 capsules in total.

29. The total number of capsules to dispense for "Cap. Boniva 300mg monthly * 8/12" with strength of 150mg per capsule is:
A. 8
B. 12
C. 16
D. 24
Answer: C
Explanation: 300 mg ÷ 150 mg/capsule = 2 capsules per month. Over 8 months (8/12 of a year), 2 × 8 = 16 capsules. (Corrected mathematically from the source key's D/24.)

30. The total number of capsules/tablets to dispense for "Tab. Glibenclamide 10mg mane, 5mg nocte dly * 3/12" with strength of 5mg per unit is:
A. 90
B. 180
C. 270
D. 200
Answer: C
Explanation: Daily dose = 10 mg (morning) + 5 mg (night) = 15 mg/day = 3 units/day. Over 3 months (90 days), 3 × 90 = 270 units.

31. The appropriate calculated number of 120ml bottles for "Syr. Multivite 5ml tid * 2/12" is:
A. 6
B. 7.5
C. 8
D. 9
Answer: B
Explanation: 5 mL × 3 times/day = 15 mL/day × 60 days (2 months) = 900 mL total. 900 mL ÷ 120 mL/bottle = 7.5 bottles mathematically.

32. The following are basic precautions in drug use EXCEPT:
A. Side effect of drug
B. Drug interactions
C. Contraindication
D. Dispensing a low dose
Answer: D
Explanation: Checking contraindications, drug interactions, and potential side effects are essential safety precautions; arbitrarily dispensing a sub-therapeutic low dose risks treatment failure.

33. The minimum information on a dispensing label shall include all EXCEPT:
A. Special instructions
B. Name and signature of prescriber
C. Date of dispensing
D. Duration of use
Answer: B
Explanation: Dispensing labels include patient name, drug/strength, directions, duration, special warnings, dispensing date, and pharmacy details—not the prescriber's signature.

34. The following are causes of irrational drug use EXCEPT:
A. Rational prescribing practices of doctors
B. Irrational dispensing by pharmacists and drug sellers
C. Drug pricing policies and promotional activities of the pharmaceutical industry
D. Lack of information, education and communication on rational drug use to providers and consumers
Answer: A
Explanation: Rational prescribing by doctors promotes appropriate medicine use rather than causing irrational drug use.

35. The first step in the dispensing process is:
A. Interpreting the correct prescription
B. Checking the correct prescription
C. Receiving the correct prescription
D. Documenting the correct prescription
Answer: B
Explanation: Under this training benchmark, validating/checking the prescription for authenticity and completeness initiates safe dispensing prior to preparation and labelling.

36. Which of the following is NOT a dispensing error?
A. No knowledge of proper drug compliance
B. Insufficient knowledge of the disease process
C. Insufficient time to take patients' drugs
D. Inability to communicate to patients about therapy
Answer: C
Explanation: Patient time constraints to take doses relate to patient adherence rather than a pharmacy dispensing error.

37. An expiry date is an important aspect in the life of a product because beyond it:
A. The colour of the drug may change
B. The smell of the drug may be bad
C. The taste of the drug may be bitter
D. The potency of the drug may be reduced
Answer: D
Explanation: After the expiry date, the manufacturer can no longer guarantee at least 90% active potency or chemical stability.

38. Patients should be counselled to ______ before they handle medications:
A. Sit
B. Eat
C. Wash their hands
D. Read the label
Answer: C
Explanation: Hand hygiene prevents transferring moisture, dirt, or microbes onto tablets, eye drops, or topical formulations.

39. Patients should hold a liquid bottle with the label toward the palm of the hand to avoid ______ the label:
A. Covering
B. Misunderstanding
C. Touching
D. Soiling
Answer: D
Explanation: Pouring with the label facing upward against the palm keeps drips from staining or obscuring printed dosing instructions.

40. Which of the following is an example of a semisolid dosage form?
A. Caplets
B. Gels
C. Gel caps
D. Granules
Answer: B
Explanation: Gels, creams, and ointments are semisolid preparations; caplets, soft-gel capsules, and granules are solid dosage forms.

41. The best time to administer a rectal drug intended for a systemic effect is:
A. After food early in morning.
B. After a bowel movement.
C. After dinner.
D. Bedtime after a bath.
Answer: B
Explanation: Emptying the rectum before insertion prevents premature expulsion and improves mucosal contact and systemic absorption.

42. Which of the following is NOT a parenteral administration route?
A. Intravenous
B. Intravaginal
C. Intradermal
Answer: B
Explanation: Parenteral routes bypass the GI tract via injection (IV, IM, SC, ID); intravaginal administration is a local/mucosal route.

43. Which route of administration places a drug between the gums and the cheek?
A. Transdermal
B. Buccal
C. Sublingual
D. Topical
Answer: B
Explanation: Buccal drugs dissolve in the cheek pouch (between gum and inner cheek), whereas sublingual drugs go under the tongue.

44. How many tablet doses will be dispensed for "Tab Paramol ii tid * 1/52"?
A. 21
B. 42
C. 6
D. 2
Answer: B
Explanation: 2 tablets (ii) × 3 times daily (tid) × 7 days (1/52) = 42 tablets.

45. The total number of suppositories needed for "Supp Anusol ii stat, i bid * 5/7" is:
A. 2
B. 10
C. 11
D. 12
Answer: D
Explanation: 2 stat immediately + (1 suppository × 2 daily × 5 days = 10) = 12 suppositories.

46. Demerol syrup 75 mg PO q4h prn pain. At the pharmacy is Demerol syrup 50 mg/5 mL. One dose equals how many mL?
A. 75 mL
B. 7.5 mL
C. 0.75 mL
D. 750 mL
Answer: B
Explanation: (75 mg ÷ 50 mg) × 5 mL = 1.5 × 5 mL = 7.5 mL.

47. The order is for Trilisate liquid 1 g PO tid. On hand is a supply of Trilisate liquid 500 mg/2.5 mL. What is one dose, in mL?
A. 2.57 mL
B. 5 mL
C. 7.5 mL
D. 75 mL
Answer: B
Explanation: 1 g = 1,000 mg. (1,000 mg ÷ 500 mg) × 2.5 mL = 2 × 2.5 mL = 5 mL.

48. Maalox Plus is available in 30 mL containers. The order is for 30 mL PO 30 minutes pc am and hs. How many containers will be needed for a 48-hour period?
A. 1
B. 2
C. 3
D. 4
Answer: D
Explanation: Twice daily (morning + bedtime) over 48 hours (2 days) = 4 doses × 30 mL = 4 containers.

49. The order is for Orinase 250 mg PO bid. On hand is Orinase 0.5 g tablets. How many tablets, which are scored in half, are correct for one dose?
A. ½
B. 1
C. 1 ½
D. 2
Answer: A
Explanation: 0.5 g = 500 mg per tablet, so one 250 mg dose requires 250 ÷ 500 = ½ tablet. (Corrected from source key B, which reflected a full day's two-dose total.)

50. Advise a client to relax for 15–20 minutes after taking sublingual (SL) medication to prevent:
A. Vomiting
B. Dizziness
C. Hypertension
Answer: B
Explanation: Sublingual vasodilators (such as nitroglycerin) rapidly drop blood pressure and can cause orthostatic dizziness or syncope if the patient stands immediately.

51. The topical route of administration of drugs refers to the:
A. Internal application of medication
B. External application of medication
C. Parenteral application of medication
Answer: B
Explanation: Topical agents are applied externally to skin or accessible mucous membranes for local action.

52. A medicine labelled "Take two tablets three times daily" is best spaced at:
A. 6am, 1pm and 8pm
B. 8am, 3pm and 10pm
C. 2pm, 10pm and 6am
D. 8am, 4pm and 11pm
Answer: C
Explanation: 2pm → 10pm → 6am divides the 24-hour day into exact 8-hour intervals (24 ÷ 3 = 8 hours).

53. If a patient vomits ______ after taking an oral medicine, the dose can generally be repeated:
A. 2 hours
B. 1 hour
C. 30 minutes
D. 5 minutes
Answer: D
Explanation: Within ~5 minutes (before gastric emptying or dissolution), the intact dose is usually expelled and can be safely re-administered; after 30–60+ minutes partial absorption may have occurred.

54. The correct 6-dose regimen for taking Artemether and Lumefantrine is:
A. Start, 8 hours, 12 hours, 24 hours, 36 hours and 48 hours
B. Start, 8 hours, 12 hours, 24 hours, 48 hours and 60 hours
C. Start, 8 hours, 24 hours, 36 hours, 48 hours and 60 hours
D. Take every 12 hours (twice daily) for 3 days
Answer: C
Explanation: Under Ghana STG, the 6-dose artemether-lumefantrine schedule is given at 0 h (Start), 8 h, 24 h, 36 h, 48 h, and 60 h.

55. The following are attributes of a dispensing label EXCEPT:
A. Neatness
B. Legibility
C. Clarity
D. Ease of correction
Answer: D
Explanation: Pharmacy labels should be neat, legible, clear, and permanent—never easily altered or corrected with scribbles.

56. The abbreviation "aurist." means:
A. Eye drop
B. Nasal drop
C. Ear drop
Answer: C
Explanation: Auristillae (aurist.) is the Latin pharmaceutical abbreviation for ear drops.

57. The abbreviation "collyr." means:
A. Eye lotion
B. Mouth wash
C. Compound
Answer: A
Explanation: Collyrium (collyr.) denotes an ophthalmic eye wash or eye lotion.

58. The abbreviation "Tsp" means:
A. Three supply pessary
B. Three times period
C. Teaspoon
Answer: C
Explanation: Tsp stands for teaspoonful (standardized as 5 mL).

59. The abbreviation "AS" means:
A. As needed
B. Left ear
C. As supplied
Answer: B
Explanation: AS (auris sinistra) means left ear (AD = right ear, AU = both ears).

60. Eye ointment is applied in a thin ribbon into the:
A. Upper lid pocket
B. On the eyeball
C. Lower lid pocket
Answer: C
Explanation: Pulling the lower eyelid down gently forms a pocket (lower conjunctival sac) to hold the ointment ribbon comfortably without touching the cornea.`;

export const R5_CONVERTED_MARKDOWN = `# R5: Clinical Therapeutics, Dosing Calculations & Prescription Review

> Clinical pharmacy mock covering generic/brand substitution, pediatric dosing, Roman-numeral multi-statement questions, steroid tapers, storage temperatures, and prescription abbreviations.

1. Eye drops and parenteral preparations are required by law to be sterile. What does this statement mean?
A. They should be free from bacteria and other microorganisms
B. They should be free from particles
C. They should be transparent
D. They should have a maximum shelf life of 2 years
Answer: A
Explanation: Sterility specifically means complete freedom from viable bacteria, fungi, and other microorganisms.

2. You are filling prescriptions at a retail pharmacy. A prescription is presented for Nurofen 200mg TID X 3/7. Your pharmacy is currently out of Nurofen. Which of the following may the MCA substitute in its place to fill the order?
A. Naklofen duo
B. Enafen
C. Panadol
D. Permoxyl
Answer: B
Explanation: Nurofen and Enafen both contain ibuprofen 200 mg, whereas Naklofen is diclofenac, Panadol is paracetamol, and Permoxyl is amoxicillin.

3. Auntie Mary Gripe Water is a preparation indicated for minor stomach upsets and flatulence in babies. Which of the following is the active ingredient in the preparation?
A. Calcium carbonate
B. Sodium bicarbonate
C. Aluminium hydroxide
D. Simeticone
Answer: B
Explanation: Traditional gripe water formulations rely on sodium bicarbonate to neutralize mild gastric acidity alongside carminative dill oil.

4. Which of these is a common cause of diarrhea?
A. Contaminated food or water
B. Viral infection
C. Intolerance to milk
D. All of the above
Answer: D
Explanation: Bacterial/parasitic foodborne contamination, viral gastroenteritis (e.g., rotavirus), and lactose intolerance are all common causes of diarrhoea.

5. Which of the following statement(s) is/are true concerning Aspirin?
I. It has the ability to prevent blood clotting
II. It is appropriate for individuals above 12 years
III. It is used in migraine management
A. I & II
B. I & III
C. II & III
D. I, II & III
Answer: B
Explanation: Aspirin provides antiplatelet protection (I) and acute migraine relief (III), whereas under 16 years it is avoided due to Reye's syndrome risk.

6. Which of the following statement(s) is/are true concerning fluconazole?
I. It is used in managing ringworm infections
II. It is administered as a single or once-daily dose
III. It is indicated in managing bacterial skin infections
A. I & II
B. II & III
C. I only
D. I, II & III
Answer: A
Explanation: Fluconazole is an azole antifungal effective against dermatophyte/fungal infections (I) and given once daily or as a single dose (II), not for bacterial infections.

7. A mother requests a preparation for her 5-year-old son for a productive cough. Which of the following products is the most appropriate?
A. Viscof D
B. Benylin Paediatric
C. Benylin Chesty
D. Diphex Antitussive
Answer: C
Explanation: Benylin Chesty contains expectorant/mucolytic ingredients appropriate for loosening mucus in a productive cough rather than suppressing it.

8. A chronic condition characterized by persistent hyperglycaemia is termed as:
A. Gonorrhea
B. Diabetes
C. Piles
D. Diarrhea
Answer: B
Explanation: Diabetes mellitus is defined by chronic elevated blood glucose (hyperglycaemia) resulting from insulin deficiency or resistance.

9. A patient with a BMI value of 15 kg/m² is considered to be:
A. Overweight
B. Ideal weight
C. Underweight
D. Obese
Answer: C
Explanation: A BMI below 18.5 kg/m² is classified as underweight.

10. Which of the following is NOT true concerning rectal suppositories?
A. They may exert both systemic and local effects.
B. They can be stored at temperatures below 30°C.
C. Absorption of active ingredient is fast.
D. They should be stored strictly refrigerated.
Answer: B
Explanation: Suppository bases soften near body temperature and in warm climates; high ambient temperatures (<30°C without cool storage) can melt them, so cool/refrigerated storage is commonly required.

11. The usual dose of co-trimoxazole for managing bacterial diarrhoea in adults is:
A. 480mg QID for 7 days
B. 960mg BD for 7 days
C. 800mg TID for 7 days
D. 400mg TID for 3 days
Answer: B
Explanation: Standard adult co-trimoxazole dosing is 960 mg (two 480 mg tablets) twice daily (BD) for 7 days.

12. What is the appropriate dose of Artemether-Lumefantrine for a 10-year-old child?
A. 20/120mg
B. 40/240mg
C. 60/360mg
D. 80/480mg
Answer: C
Explanation: Under Ghana STG weight/age bands (25–34 kg, ~9–14 years), the dose per administration is 3 tablets of 20/120 mg = 60/360 mg.

13. If a drug order for 500 mg QID × 3/7 paracetamol elixir is received and the stock bottle contains 125 mg of paracetamol in 5 ml solution, how many milliliters should the patient receive?
A. 120ml
B. 240ml
C. 60ml
D. 300ml
Answer: B
Explanation: 500 mg ÷ 125 mg × 5 mL = 20 mL per dose × 4 times/day × 3 days = 240 mL.

14. Which of the following routes of administration will ensure minimal systemic drug effect?
A. Topical route
B. Rectal route
C. Intravenous route
Answer: A
Explanation: Topical application targets local skin/mucosa with minimal systemic absorption compared with rectal or IV routes.

15. The shelf life of a reconstituted cefuroxime powder for suspension is:
A. 14 days
B. 21 days
C. 7 days
D. 3 days
Answer: C
Explanation: Reconstituted oral cefuroxime suspension generally retains potency for 7 days (when stored as directed).

16. You have received a prescription that reads "2gtt a.u. TID". What will the label placed on the patient's packaging read?
A. Two drops in both eyes three times daily
B. Two drops in both ears three times daily
C. Two drops in right ear three times daily
D. Two drops in right eye three times daily
Answer: B
Explanation: "gtt" = drops, "a.u." (auris uterque) = both ears, "TID" = three times daily.

17. What does the prescription acronym q.h.s. stand for?
A. Every bedtime
B. Rectally
C. As needed
D. After food
Answer: A
Explanation: q.h.s. (quaque hora somni) means "every night at bedtime".

18. The package label for a drug specifies that patients should not take more than 60mg per day. If each tablet contains 5mg of drug, what is the maximum number of tablets a patient can take in 1 day?
A. 300
B. 20
C. 12
D. 60
Answer: C
Explanation: 60 mg ÷ 5 mg/tablet = 12 tablets maximum per day.

19. Anaemia is mainly due to a deficiency of:
A. Calcium
B. Iron
C. Sodium
D. Magnesium
Answer: B
Explanation: Iron is essential for haemoglobin synthesis, making iron deficiency the most common cause of anaemia worldwide.

20. Ringworm in humans is caused by:
A. Fungi
B. Worms
C. Viruses
D. Bacteria
Answer: A
Explanation: Despite its name, ringworm (tinea) is a superficial fungal dermatophyte infection, not caused by worms.

21. An example of an expectorant is:
A. Pseudoephedrine
B. Dextromethorphan
C. Guaifenesin
D. Salbutamol
Answer: C
Explanation: Guaifenesin thins and loosens respiratory mucus to help clear productive coughs; dextromethorphan is an antitussive and pseudoephedrine is a decongestant.

22. Which of the following is a sexually transmitted bacterial infection?
A. AIDS
B. Syphilis
C. Herpes
D. Hepatitis
Answer: B
Explanation: Syphilis is caused by the spirochaete bacterium Treponema pallidum; AIDS (HIV), herpes (HSV), and viral hepatitis are viral.

23. For the prescription "Glucophage 500mg ii BID × 90/7", how many tablets are dispensed?
A. 90
B. 180
C. 360
D. Not enough information is given to fill the prescription
Answer: C
Explanation: 2 tablets (ii) × 2 times daily (BID) × 90 days = 360 tablets.

24. While administering ophthalmic drops, why is instilling two drops at a time NOT recommended?
A. The eye only holds about 10 microliters
B. The second drop will be lost due to spillage
C. The average drop size is 50 microliters
D. The second drop will cause corneal abrasion
Answer: B
Explanation: The conjunctival sac can retain only ~10–30 µL, so a second immediate drop overflows onto the cheek and is wasted.

25. A medication order reads "Ciprofloxacin 500mg BID × 7". What essential information is missing from this order?
A. Duration
B. Dosage form
C. Strength
D. Dose
Answer: B
Explanation: Strength (500 mg), frequency (BID), and duration (7 days) are given, while the dosage form (e.g., tablet vs suspension) is omitted.

26. How many doses of amoxicillin 500mg can be drawn up from a 250ml bottle of amoxicillin 250mg/5ml oral suspension?
A. 10
B. 50
C. 25
D. 20
Answer: C
Explanation: Each 500 mg dose requires 10 mL (2 × 5 mL). 250 mL ÷ 10 mL/dose = 25 doses.

27. All the following are examples of PPEs EXCEPT:
A. Overall (Gown)
B. Face mask
C. Oxygen mask
D. Gloves
Answer: C
Explanation: Gowns, face masks, and gloves are Personal Protective Equipment (PPE); an oxygen mask is a respiratory medical delivery device.

28. The number of Prednisolone 5mg tablets to be dispensed for "Tab Prednisolone 50mg qd × 2/7, 40mg qd × 2/7, 30mg qd × 2/7, 20mg qd × 2/7, 10mg qd × 2/7, then stop" is:
A. 15
B. 30
C. 45
D. 60
Answer: D
Explanation: Total mg = (50 + 40 + 30 + 20 + 10) × 2 days = 150 × 2 = 300 mg. 300 mg ÷ 5 mg/tablet = 60 tablets.

29. Most drugs are kept at room temperature between:
A. 59–86°C
B. 33–45°C
C. 20–25°C
D. 2–8°C
Answer: C
Explanation: Controlled USP/pharmacopoeial room temperature is 20–25°C (excursions typically up to 15–30°C).

30. The temperature of a refrigerator in a pharmacy should generally be:
A. 59–86°C
B. 33–45°C
C. 20–25°C
D. 2–8°C
Answer: D
Explanation: Cold-chain pharmacy refrigerators must be monitored daily and maintained strictly between 2°C and 8°C.

31. A physician orders co-trimoxazole 480mg PO BID × 1/52. You have on the shelf Septrin 240mg/5ml (Volume: 100ml). How many ml is required for ONE dose?
A. 2.5ml
B. 5ml
C. 10ml
D. 15ml
Answer: C
Explanation: (480 mg ÷ 240 mg) × 5 mL = 2 × 5 mL = 10 mL per dose.

32. For the order co-trimoxazole 480mg PO BID × 1/52 using Septrin 240mg/5ml, how many ml is required to completely fill the prescription?
A. 35ml
B. 70ml
C. 140ml
D. 210ml
Answer: C
Explanation: 10 mL per dose × 2 doses daily (BID) × 7 days (1/52) = 140 mL total.

33. How many tablets should be dispensed if a prescription is written as "Tab Metronidazole ii t.i.d × 5/7"?
A. 10 tablets
B. 15 tablets
C. 30 tablets
D. 45 tablets
Answer: C
Explanation: 2 tablets (ii) × 3 times daily (t.i.d.) × 5 days = 30 tablets.

34. How many ml of medication is needed to last 8 days if the dose is one and a half teaspoons four times daily?
A. 240ml
B. 60ml
C. 80ml
D. 120ml
Answer: A
Explanation: 1.5 tsp = 7.5 mL per dose. 7.5 mL × 4 doses/day × 8 days = 240 mL.

35. Good interpersonal skills include:
A. Making eye contact
B. Calling the customer by name
C. Listening carefully
D. All of the above
Answer: D
Explanation: Respectful eye contact, personalization, and attentive listening all strengthen therapeutic communication with patients.

36. Good hygiene is important for medicine counter assistants because of interaction with other persons and the expectation of performing in ______ conditions:
A. Warm
B. Cold
C. Infection-free
D. Sunny
Answer: C
Explanation: Dispensaries must maintain hygienic, infection-free conditions to protect patients and prevent medication contamination.

37. The amount of medication to be dispensed for "Rx Susp. i tsp tid × 10/7" with strength 250mg/5ml is:
A. 100ml
B. 150ml
C. 250ml
D. The amount to be dispensed is not indicated
Answer: B
Explanation: 1 teaspoonful (5 mL) × 3 times daily × 10 days = 150 mL.

38. The most appropriate advice to give when dispensing Mist Magnesium Trisilicate is:
A. Take when you have heartburn
B. Do not use one week after opening
C. Do not take with milk or other dairy products
D. Shake well before each use
Answer: D
Explanation: Magnesium trisilicate mixture is an oral suspension whose solid particles settle on standing; shaking ensures uniform dosing.

39. A doctor would prescribe the liquid form of ibuprofen for a 6-year-old because:
A. Drugs given in liquid form are less irritating to the stomach
B. A 6-year-old may have problems swallowing a pill
C. Liquid forms eliminate first-pass metabolism
D. Liquid ibuprofen does not have to be dosed as often as tablets
Answer: B
Explanation: Oral suspensions/syrups ease administration and allow accurate weight-based titration in young children who struggle to swallow solid tablets.

40. A teaspoon is equivalent to:
A. 5ml
B. 7.5ml
C. 10ml
D. 15ml
Answer: A
Explanation: One standard metric pharmacy teaspoon equals 5 mL (while one tablespoon equals 15 mL).

41. What is the meaning of "mane" as seen on a prescription?
A. Morning
B. Evening
C. Shake
D. Up to
Answer: A
Explanation: Mane is Latin for "in the morning" (nocte = at night).

42. Aspirin is contraindicated in which of the following conditions?
A. Asthma
B. Duodenal ulcer
C. (a) and (b)
D. None of the above
Answer: C
Explanation: Aspirin can precipitate bronchospasm in aspirin-sensitive asthma and worsen GI bleeding/erosion in peptic or duodenal ulcers.

43. Which auxiliary label should always be placed on a prescription for an oral suspension?
A. "Discard after seven days"
B. "Store in a refrigerator"
C. "Shake well before use"
D. "Avoid intake with alcohol"
Answer: C
Explanation: Every suspension requires "Shake well before use" so dispersed active particles are distributed evenly before each dose.

44. Paracetamol toxicity mainly affects which organ?
A. Kidney
B. Brain
C. Heart
D. Liver
Answer: D
Explanation: Excess NAPQI metabolite depletes hepatic glutathione in paracetamol overdose, causing severe hepatotoxicity (liver necrosis).

45. Which of the following dosage forms contains alcohol?
A. Elixir
B. Suspension
C. Syrup
D. Pills
Answer: A
Explanation: Elixirs are clear, sweetened hydroalcoholic solutions containing ethanol as a co-solvent.

46. Otic preparations are applied to the:
A. Eye
B. Ear
C. Nostril
D. Tongue
Answer: B
Explanation: Otic/aural preparations are formulated for the ear; ophthalmic/optic preparations are for the eye.

47. Which of the following is a brand or proprietary name?
A. Paracetamol syrup
B. Magnesium trisilicate suspension
C. Diclofenac injection
D. Lumetrust Suspension
Answer: D
Explanation: Lumetrust Suspension is a manufacturer trade name, whereas the others are generic non-proprietary descriptions.

48. Features of a valid prescription include all the following EXCEPT:
A. Is in indelible writing signed and dated by an approved prescriber
B. States the name and address of the person to whom treatment is being given
C. Has been already fully dispensed
D. States the name, address and qualification of the person signing it
Answer: C
Explanation: A prescription that has already been fully dispensed is spent and cannot be legally re-dispensed as active.

49. Two tablespoons is equal to:
A. 10ml
B. 15ml
C. 20ml
D. 30ml
Answer: D
Explanation: One tablespoon = 15 mL, so two tablespoons = 30 mL.

50. Which of the following is a generic name?
A. Trustzole 400
B. Coartem 80/480
C. Ibuprofen 400mg
D. Lumetrust DS
Answer: C
Explanation: Ibuprofen 400 mg uses the generic active ingredient name, whereas Trustzole, Coartem, and Lumetrust DS are proprietary brand names.

51. 1g is equivalent to:
A. 10mg
B. 100mg
C. 1000mg
D. 10000mg
Answer: C
Explanation: 1 gram equals 1,000 milligrams.

52. What is the meaning of "prn" on a prescription?
A. As needed
B. Now
C. In the morning
D. At bedtime
Answer: A
Explanation: prn (pro re nata) means "as needed / when required".

53. Which of the following correctly explains "cc" on a prescription?
A. Before meals
B. After meals
C. With food
D. In the evening
Answer: C
Explanation: c.c. (cum cibos) means "with food / with meals" (a.c. = before meals, p.c. = after meals).

54. Which of the following correctly explains "hs" on a prescription?
A. As needed
B. Now
C. In the morning
D. At bedtime
Answer: D
Explanation: h.s. (hora somni) means "at bedtime".

55. Which of the following correctly explains "collut" on a prescription?
A. Mouth wash
B. Eye wash
C. Ear wash
D. A glassful
Answer: A
Explanation: Collutorium (collut.) is the Latin pharmaceutical term for a mouthwash.

56. What medicine is used for intermittent preventive treatment of malaria in pregnancy?
A. Sulphadoxine-pyrimethamine
B. Quinine
C. Doxycycline
D. Artemether/lumefantrine
Answer: A
Explanation: Sulphadoxine-pyrimethamine (IPTp-SP) is given after quickening (second trimester onward) to prevent placental malaria in pregnancy.

57. Aluminium-containing antacids are known to cause:
A. Constipation
B. Diarrhoea
C. Headache
D. Nausea
Answer: A
Explanation: Aluminium hydroxide slows intestinal smooth muscle motility and commonly causes constipation (whereas magnesium salts cause diarrhoea).

58. Reactions or consequences of medicines that are additional to the desired therapeutic effect when taken at the normal dose are:
A. Side effects
B. Contraindication
C. Adverse drug reactions
D. Toxic effects
Answer: A
Explanation: Side effects are predictable secondary pharmacological effects occurring alongside the intended effect at standard therapeutic doses.

59. The following drugs are ideal drugs that can be taken during pregnancy EXCEPT:
A. Folic acid
B. Multivitamin
C. Chloramphenicol
D. Vitamin B-complex
Answer: C
Explanation: Chloramphenicol poses serious neonatal risks (including grey baby syndrome near term) and is avoided during pregnancy.

60. Starwin's Milk of Magnesia:
I. Is used in managing hyperacidity
II. Is used as a laxative
III. Can be used in managing diarrhea
A. I only
B. II & III
C. I & II
D. I, II & III
Answer: C
Explanation: Milk of magnesia (magnesium hydroxide) acts as an antacid for hyperacidity (I) and an osmotic laxative (II), so it must NOT be used for diarrhoea.`;

function buildConvertedTest(config: {
  id: string;
  title: string;
  description: string;
  sourceFileName: string;
  markdown: string;
  difficulty: 'easy' | 'medium' | 'hard';
  isPaid: boolean;
  isTimed?: boolean;
  timeLimitMinutes?: number | null;
  createdAt: string;
}): AdminPracticeTest {
  const parsed = parsePracticeTestMarkdown(config.markdown, {
    fileName: config.sourceFileName,
    titleOverride: config.title,
    descriptionOverride: config.description,
  });

  const creditCost = config.isPaid
    ? calculatePracticeTestCreditCost(parsed.questions.length, config.difficulty)
    : 0;

  return {
    id: config.id,
    title: config.title,
    description: config.description,
    sourceFileName: config.sourceFileName,
    difficulty: config.difficulty,
    isPaid: config.isPaid,
    creditCost,
    isTimed: Boolean(config.isTimed),
    timeLimitMinutes: config.isTimed ? config.timeLimitMinutes ?? 60 : null,
    isPublished: true,
    questionCount: parsed.questions.length,
    createdAt: config.createdAt,
    updatedAt: config.createdAt,
    isSeeded: true,
    questions: parsed.questions,
  };
}

export function createSeededQ2PracticeTest(): AdminPracticeTest {
  return buildConvertedTest({
    id: Q2_TEST_ID,
    title: 'Q2: Pharmacy Ethics, Act 857 & Dispensing Practice',
    description:
      '50 MCQs covering Pharmacy Council Act 857, professional ethics, auxiliary warning labels, ORS preparation, and community dispensing calculations.',
    sourceFileName: Q2_TEST_SOURCE_FILE,
    markdown: Q2_CONVERTED_MARKDOWN,
    difficulty: 'medium',
    isPaid: true,
    isTimed: false,
    createdAt: '2026-11-24T08:00:00.000Z',
  });
}

export function createSeededR3PracticeTest(): AdminPracticeTest {
  return buildConvertedTest({
    id: R3_TEST_ID,
    title: 'R3: Customer Care, Common Conditions & Inventory Control',
    description:
      '50 foundational MCQs on pharmacy customer service, complaint recovery, common conditions, first aid, and stock/invoice bookkeeping.',
    sourceFileName: R3_TEST_SOURCE_FILE,
    markdown: R3_CONVERTED_MARKDOWN,
    difficulty: 'easy',
    isPaid: false,
    isTimed: false,
    createdAt: '2026-11-24T08:05:00.000Z',
  });
}

export function createSeededR4PracticeTest(): AdminPracticeTest {
  return buildConvertedTest({
    id: R4_TEST_ID,
    title: 'R4: Dispensing Calculations, Pediatrics & Latin Abbreviations',
    description:
      '58 advanced MCQs featuring multi-step dose & prescription quantity math, liquid conversions, cold-chain rules, and Latin prescription terms.',
    sourceFileName: R4_TEST_SOURCE_FILE,
    markdown: R4_CONVERTED_MARKDOWN,
    difficulty: 'hard',
    isPaid: true,
    isTimed: false,
    createdAt: '2026-11-24T08:10:00.000Z',
  });
}

export function createSeededR5PracticeTest(): AdminPracticeTest {
  return buildConvertedTest({
    id: R5_TEST_ID,
    title: 'R5: Clinical Therapeutics, Dosing Calculations & Prescription Review',
    description:
      '60 MCQs covering therapeutic substitution, paediatric malaria dosing, steroid tapers, multi-statement drug checks, and pharmacy storage.',
    sourceFileName: R5_TEST_SOURCE_FILE,
    markdown: R5_CONVERTED_MARKDOWN,
    difficulty: 'medium',
    isPaid: true,
    isTimed: false,
    createdAt: '2026-11-24T08:15:00.000Z',
  });
}

export const OTC2_CONVERTED_MARKDOWN = `# OTC 2: Over-the-Counter Practice, Regulatory Law & Inventory
> 48 foundational MCQs covering drug classes, Ghana FDA & Pharmacy Council regulations, OTCMs licensing, shared drug matching, and pharmacy stock control.

1. All the following are antipyretics EXCEPT:
A. Tramadol
B. Diclofenac
C. Acetaminophen
D. Aspirin
Answer: A
Explanation: Tramadol is a centrally acting opioid analgesic without antipyretic activity, whereas diclofenac, acetaminophen (paracetamol), and aspirin reduce fever.

2. ______ is an example of an antifungal drug.
A. Co-trimoxazole
B. Metronidazole
C. Fluconazole
D. Amoxicillin
Answer: C
Explanation: Fluconazole is a triazole antifungal; co-trimoxazole and amoxicillin are antibacterials, and metronidazole treats anaerobic/protozoal infections.

3. An example of an anthelmintic drug is:
A. Diflucan
B. Praziquantel
C. Zithromax
Answer: B
Explanation: Praziquantel is an anthelmintic (used for schistosomiasis and tapeworms); Diflucan (fluconazole) is an antifungal and Zithromax (azithromycin) is an antibacterial.

4. An example of a laxative is:
A. Liquid Paraffin
B. Aluminium hydroxide
C. Zentel
D. Flagyl
Answer: A
Explanation: Liquid paraffin is a lubricant/stool-softening laxative; aluminium hydroxide is an antacid, Zentel is an anthelmintic, and Flagyl is metronidazole.

5. The generic name for Lumetrust is:
A. Dihydroartemisinin/piperaquine phosphate
B. Coartem
C. Artesunate/Amodiaquine
D. Artemether/Lumefantrine
Answer: D
Explanation: Lumetrust is a commercial brand containing the artemisinin-based combination Artemether/Lumefantrine (Coartem is another brand name).

6. Which of the following statements is false?
A. Otic products can never be used in the eye
B. Ophthalmic products can never be used in the ear
C. The most common conditions treated with otic products are associated with accumulation of ear wax and infections of the ear.
D. The technique for administering ear drops is different for children under three years than for children older than three years old.
Answer: D
Explanation: Keyed as D in the supplied solved paper (in clinical practice, sterile ophthalmic solutions may also occasionally be used in the ear, and ear drop technique pulls the pinna down-and-back under age 3 versus up-and-back over age 3).

7. An example of an expectorant is:
A. Pseudoephedrine
B. Dextromethorphan
C. Guaifenesin
D. Salbutamol
Answer: C
Explanation: Guaifenesin thins and loosens respiratory mucus in productive coughs; dextromethorphan is an antitussive, pseudoephedrine is a decongestant, and salbutamol is a bronchodilator.

8. Name the 4 major parenteral routes of administration:
A. Oral, rectal, buccal, sublingual
B. Intravenous, intradermal, intramuscular, subcutaneous
C. Intradermal, dermal, subcutaneous, ophthalmic
D. Ophthalmic, intranasal, dermal, vaginal
Answer: B
Explanation: Parenteral routes bypass the GI tract via injection: intravenous (IV), intradermal (ID), intramuscular (IM), and subcutaneous (SC).

9. If a physician directs a patient to take a prescription q.d., how often should it be taken?
A. Twice daily
B. Four times a day
C. Once every day
D. Three times a day
Answer: C
Explanation: q.d. (quaque die) means once daily.

10. Why should you keep current in your skills and knowledge of pharmacy?
A. The pharmacy profession is ever evolving
B. Keep current with continuing education needs
C. New medications come out often
D. All of the above
Answer: D
Explanation: Ongoing professional development is required because pharmacy practice, guidelines, and newly approved therapies continuously evolve.

11. Iodine deficiency causes ______ disease.
A. Goiter
B. Kwashiorkor
C. Scurvy
D. Anaemia
Answer: A
Explanation: Insufficient dietary iodine impairs thyroid hormone synthesis, leading to compensatory thyroid enlargement (goiter).

12. COVID-19 spreads through:
A. Respiratory droplets
B. Contact of hand to mouth after touching a coronavirus-contaminated surface
C. Contact of hand to eye after touching a coronavirus-contaminated surface
D. All of the above
Answer: D
Explanation: SARS-CoV-2 transmits primarily via respiratory droplets/aerosols as well as mucosal transfer (mouth, nose, eyes) from contaminated hands.

13. COVID-19, a condition that infects lung alveoli, is caused by:
A. SARS-CoV-1 virus
B. SARS-CoV-2 virus
C. Coronaviruses
D. Severe acute respiratory syndrome
Answer: B
Explanation: COVID-19 is specifically caused by Severe Acute Respiratory Syndrome Coronavirus 2 (SARS-CoV-2).

14. Ringworm in humans is caused by:
A. Fungi
B. Nematodes
C. Viruses
D. Bacteria
Answer: A
Explanation: Ringworm (tinea) is a superficial fungal skin infection caused by dermatophytes, not worms.

15. Drug interactions occur:
A. When a drug interferes with another drug
B. When a drug interferes with a food or drink
C. When a drug interferes with a vitamin or supplement
D. All of the above
Answer: D
Explanation: Drug interactions include drug–drug, drug–food/beverage, and drug–supplement interactions affecting absorption, metabolism, or pharmacodynamics.

16. Which of the following regulatory authorities is responsible for issuing marketing authorization for the importation and distribution of pharmaceutical products in Ghana?
A. Pharmacy Council
B. Ghana Standards Authority
C. Food and Drugs Authority
D. Pharmaceutical Society of Ghana
Answer: C
Explanation: The Ghana Food and Drugs Authority (FDA) registers medicines and issues marketing authorization for importation and distribution.

17. The role of the pharmacy regulator (Pharmacy Council) is:
A. To protect, promote and maintain the health, safety and wellbeing of members of the public in order to uphold standards and public trust in pharmacy.
B. To protect the interest of its members
C. To regulate the classification of medicine
D. To regulate the importation and distribution of medicine.
Answer: A
Explanation: Under Act 857, the Pharmacy Council's statutory mandate is public protection through regulation of pharmacy premises and practitioner standards.

18. What is the role of the Medicine Counter Assistant in the healthcare team?
I. Dispensing Prescription Only Medication.
II. Dispensing OTCs and managing diseases of common occurrence using OTCs.
III. Assisting in dispensing.
A. I & II
B. II & III
C. I only
D. I, II & III
Answer: B
Explanation: MCAs dispense OTC medicines, advise on common minor ailments, and assist the pharmacist during dispensing, but do not independently dispense POMs.

19. A radiologist is a healthcare professional whose responsibility is:
A. Obtaining and interpreting hematology reports
B. Writing requests for X-rays and MRIs
C. Counselling patients on which scans to perform
D. Obtaining and interpreting medical images using X-rays, radioactive substances or magnets
Answer: D
Explanation: Radiologists specialize in medical imaging modalities (X-ray, CT, MRI, ultrasound, nuclear medicine) and diagnostic image interpretation.

20. A teaching hospital refers to:
A. A hospital that delivers both primary and secondary care
B. A hospital that can admit a large number of people at a time
C. A hospital that provides attachment opportunities for pharmacy technicians and MCAs
D. A hospital that is affiliated to a medical school, in which medical students receive practical training.
Answer: D
Explanation: Teaching hospitals are tertiary clinical institutions affiliated with university medical schools for undergraduate and postgraduate clinical training.

21. The type of care offered at a community pharmacy is:
A. Quaternary care
B. Primary care
C. Tertiary care
D. Secondary care
Answer: B
Explanation: Community pharmacies serve as accessible first-contact primary healthcare providers for minor ailments, counseling, and medicine supply.

22. Assisting in the confirmation of diagnosis involves mainly which members of the healthcare team?
A. Doctor
B. Laboratory technologist/technician
C. Pharmacist
D. Nurse
Answer: B
Explanation: Medical laboratory technologists and technicians perform haematology, microbiology, and biochemistry assays that confirm clinical diagnoses.

23. Which of the following is true with regards to the Over-the-Counter Medicine Seller's (OTCMS) license? The license allows for:
A. The wholesale of OTCs
B. The transfer of the facility to a different location
C. The transfer of license to a different person
D. The retail of OTCs only
Answer: D
Explanation: An OTCMS license strictly permits retail sale of approved OTC (Class C) medicines at the specified licensed premises and is non-transferable.

24. The Over-the-Counter Medicine Seller's license is subject to:
A. A yearly renewal
B. A quarterly renewal
C. A monthly renewal
D. A biannual renewal
Answer: A
Explanation: Pharmacy Council operating licenses for retail pharmacies and OTCMS facilities require annual (yearly) renewal.

25. In the administration of ciprofloxacin, which of the following should be avoided?
A. Antibiotics
B. Carbohydrate foods
C. Iron-containing supplements
D. Anti-emetics
Answer: C
Explanation: Polyvalent cations such as iron, calcium, magnesium, and zinc chelate ciprofloxacin in the gut and sharply reduce its oral absorption.

26. Which of the following correctly matches generic/brand names?
A. Cefuroxime/Enafen
B. Vermox/Albendazole
C. Ibuprofen/Tylenol
D. Miconazole/Daktarin
Answer: D
Explanation: Daktarin is the brand name for miconazole (Vermox is mebendazole, Tylenol is paracetamol, and Enafen is ibuprofen).

27. The drug Miconazole comes in all of these dosage forms EXCEPT:
A. Pessaries
B. Oral gel
C. Solution for injection
D. Topical cream
Answer: C
Explanation: Miconazole is routinely supplied as topical creams, oral gel, and vaginal pessaries, not routine solution for injection in OTC/community settings.

28. Which of the following preparations is a solution?
A. Candid cream
B. Calpol suspension
C. Cetapol syrup
D. Benzyl Benzoate emulsion
Answer: C
Explanation: Syrups (such as Cetapol paracetamol syrup) are clear oral aqueous solutions, whereas creams, suspensions, and emulsions are biphasic or semisolid systems.

29. The shelf life of a reconstituted cefuroxime powder for suspension is:
A. 14 days
B. 21 days
C. 7 days
D. 3 days
Answer: C
Explanation: Once reconstituted with water, oral cefuroxime suspension typically remains potent for 7 days under recommended storage.

30. Which of the following groups of medication is mostly considered in the management of diarrhoea which presents with blood and mucus in stool?
A. Analgesics
B. Antifungals
C. Antivirals
D. Antibiotics
Answer: D
Explanation: Dysentery (blood and mucus in stool) indicates invasive bacterial or amoebic infection requiring targeted antimicrobial/antibiotic therapy plus rehydration.

31. Simeticone found in most antacids helps with:
A. Flatulence
B. Heartburn
C. Hyperacidity
D. Throat itch
Answer: A
Explanation: Simeticone is an anti-foaming agent that coalesces gas bubbles in the GI tract to relieve bloating and flatulence.

32. Folic acid deficiency during pregnancy is associated with which of the following conditions?
A. Neural tube defect
B. Mental disorder
C. Asthma
D. Hole in heart
Answer: A
Explanation: Inadequate maternal folate during early neural tube closure increases the risk of neural tube defects (e.g., spina bifida, anencephaly).

33. A patient with a BMI value of 6.5 kg/m² is considered to be:
A. Overweight
B. Normal weight
C. Underweight
D. Obese
Answer: C
Explanation: Any adult BMI below 18.5 kg/m² is classified as underweight.

34. Bonjela teething gel contains two active ingredients, lidocaine hydrochloride and cetalkonium chloride. The role of lidocaine is to act as:
A. Antibacterial agent
B. A soothing agent
C. An anti-inflammatory agent
D. A numbing agent to reduce the pain
Answer: D
Explanation: Lidocaine is a topical local anaesthetic that numbs oral mucosa to relieve teething pain, while cetalkonium chloride acts as a mild antiseptic.

35. From the drug list below, which one is indicated in urinary tract infection?
A. Lactulose
B. Pepto-Bismol
C. Gyno-Mycolex
D. Ciprofloxacin
E. Diflucan
Answer: D
Explanation: Ciprofloxacin is a fluoroquinolone antibacterial indicated for urinary tract infections.

36. From the drug list below, which one is used in managing heartburn and diarrhoea?
A. Lactulose
B. Pepto-Bismol
C. Gyno-Mycolex
D. Ciprofloxacin
E. Diflucan
Answer: B
Explanation: Pepto-Bismol (bismuth subsalicylate) coats gastric mucosa and has antisecretory/antimicrobial activity for heartburn, indigestion, and diarrhoea.

37. From the drug list below, which one is an oral preparation for managing vaginal thrush?
A. Lactulose
B. Pepto-Bismol
C. Gyno-Mycolex
D. Ciprofloxacin
E. Diflucan
Answer: E
Explanation: Diflucan (oral fluconazole 150 mg capsule) treats vaginal candidiasis systemically in a single oral dose.

38. From the drug list below, which one is a pessary for managing vaginal thrush?
A. Lactulose
B. Pepto-Bismol
C. Gyno-Mycolex
D. Ciprofloxacin
E. Diflucan
Answer: C
Explanation: Gyno-Mycolex is an intravaginal clotrimazole pessary/cream used locally for vulvovaginal candidiasis.

39. From the drug list below, which one is appropriate for managing constipation in children below the age of 2 years?
A. Lactulose
B. Pepto-Bismol
C. Gyno-Mycolex
D. Ciprofloxacin
E. Diflucan
Answer: A
Explanation: Lactulose is a gentle osmotic laxative safe for treating constipation in infants and toddlers under 2 years when properly dosed.

40. Drugs that could be used in nausea and vomiting include:
I. Promethazine
II. Domperidone
III. Metoclopramide
A. I & II
B. II & III
C. I only
D. I, II & III
Answer: D
Explanation: Promethazine (H1 antihistamine), domperidone (peripheral D2 antagonist), and metoclopramide (D2 antagonist/prokinetic) all have antiemetic activity.

41. The following drugs were arranged on the same shelf in a pharmacy: Enacef powder for suspension, Zinnat powder for suspension, Enafix powder for suspension, Cefunate tablets. This type of arrangement is most likely arranged by:
A. Order of use
B. Dosage forms
C. Manufacturer
D. Drugs most likely purchased
Answer: A
Explanation: All four products contain cefuroxime across multiple manufacturers and dosage forms (suspensions and tablets), indicating grouping by therapeutic/clinical use.

42. All the following factors are considered when making orders for new medications into a pharmacy EXCEPT:
A. Lead time
B. Maximum stock
C. Expiry date
D. None of the above
Answer: D
Explanation: Lead time, maximum stock ceiling, and remaining shelf life/expiry date are all essential procurement checks when ordering stock.

43. The amount of stock that should not be exceeded at any given time is the:
A. Maximum stock
B. Buffer stock
C. Reorder point
D. Minimum stock
Answer: A
Explanation: Maximum stock is the upper inventory ceiling set to avoid overstocking, tied-up capital, and expiry waste.

44. The shelf life of a product refers to:
A. When the product will expire
B. How long it can be kept in a pharmacy irrespective of storage conditions
C. The duration in which the product is safe for use
D. The date the drug was placed on the shelf
Answer: C
Explanation: Shelf life is the period during which a product maintains its identity, potency, quality, and safety under specified storage conditions.

45. Which of the following record books is needed to track the number of orders placed for medication in a particular month?
A. Invoice record
B. Daily sales record
C. Sales receipt record
D. Suppliers record
Answer: A
Explanation: Purchase invoices document incoming orders received from suppliers, letting the pharmacy track order volume and costs per month.

46. Asking open-ended questions when speaking to a customer in a pharmacy:
A. Creates a friendly relationship
B. Allows customers to freely express themselves in order to give adequate information
C. Is vital in preventing drug abuse
D. Helps to prolong conversation
Answer: B
Explanation: Open-ended questions encourage patients to describe symptoms, duration, and history fully rather than giving restricted yes/no replies.

47. How long it takes for an order to get to you after requesting it refers to the:
A. Reorder point
B. Lead time
C. Buffer stock
D. Minimum stock
Answer: B
Explanation: Lead time is the interval between placing a replenishment order and receiving the stock into inventory.

48. In handling expired drugs, which regulatory body is responsible for ensuring safe disposal?
A. Pharmacy Council
B. PSGH
C. FDA Ghana
D. Ghana Standards Authority
Answer: C
Explanation: In Ghana, the Food and Drugs Authority (FDA) supervises quarantine, documentation, and safe destruction of expired or unwholesome medicines.`;

export const CALC_001_CONVERTED_MARKDOWN = `# Calculation 001: Pharmacy Dispensing & Clinical Dosing Math
> 43 calculation-focused MCQs covering prescription quantity math, split-dose chronic fills, partial dispensing, paediatric weight-based dosing, syringe sizing, mark-up pricing, BMI targets, steroid tapers, and IV infusion volumes.

1. How many tablets will be given if 30 have been served already for Tab ASA i pc qd × 3/12?
A. 30
B. 60
C. 90
D. 120
Answer: B
Explanation: 1 tablet once daily for 3 months (90 days) = 90 tablets total. Subtracting the 30 already served leaves 90 − 30 = 60 tablets.

2. What is the number of tablets to fill Tab Metformin 1gm mane, 500mg nocte for 6/52 with a strength of 500mg?
A. 42
B. 84
C. 126
D. 160
Answer: C
Explanation: Daily dose = 1,000 mg (2 tablets) morning + 500 mg (1 tablet) night = 3 tablets/day. Over 6 weeks (6 × 7 = 42 days), 3 × 42 = 126 tablets.

3. If 5ml of Zithromax suspension is equivalent to 200mg, then 300mg will be:
A. 2.5ml
B. 10ml
C. 7.5ml
D. 30ml
Answer: C
Explanation: Volume = (300 mg ÷ 200 mg) × 5 mL = 1.5 × 5 mL = 7.5 mL.

4. Which measuring syringe will be appropriate to dispense a dose of Susp Flucloxacillin 62.5mg qid × 1/52 with a strength of 250mg/5ml?
A. 2cc syringe
B. 5cc syringe
C. 10cc syringe
D. 20cc syringe
Answer: A
Explanation: Dose volume = (62.5 mg ÷ 250 mg) × 5 mL = 1.25 mL per dose; a 2 cc (2 mL) oral syringe is the smallest accurate syringe size for 1.25 mL.

5. How many doses of a 200ml medicine did a patient take if a 5ml dose was administered until it finished?
A. 1000ml
B. 1000
C. 40ml
D. 40
Answer: D
Explanation: 200 mL ÷ 5 mL per dose = 40 doses (count of doses has no volume unit).

6. If 10mg of a medicine is needed for every 1kg body weight, what dose will be needed for 55kg weight?
A. 25mg
B. 55mg
C. 500mg
D. None of the above
Answer: D
Explanation: 10 mg/kg × 55 kg = 550 mg, which is not listed among options A–C, making D (None of the above) correct.

7. What will be the sales price for a medicine with a cost price of GHC45.23 if a 40% mark-up is used?
A. GHC 50.234
B. GHC 63.302
C. GHC 63.40
D. None of the above
Answer: D
Explanation: 45.23 + (0.40 × 45.23) = 45.23 × 1.40 = GHC 63.322 (GHC 63.32), so none of options A–C matches the exact mark-up price.

8. One drop of Gtt Chloramphenicol is 0.1ml. How many drops will be needed for 5ml?
A. 1
B. 5
C. 10
D. 50
Answer: D
Explanation: 5 mL ÷ 0.1 mL/drop = 50 drops.

9. If a drug order for 500 mg QID × 3/7 paracetamol elixir is received and the stock bottle contains 125 mg of paracetamol in 5 ml solution, how many milliliters should the patient receive?
A. 120ml
B. 240ml
C. 60ml
D. 300ml
Answer: B
Explanation: (500 mg ÷ 125 mg) × 5 mL = 20 mL per dose × 4 times/day × 3 days = 240 mL.

10. The package label for a drug specifies that patients should not take more than 60mg per day. If each tablet contains 5mg of drug, what is the maximum number of tablets a patient can take in 1 day?
A. 300
B. 20
C. 12
D. 60
Answer: C
Explanation: 60 mg ÷ 5 mg/tablet = 12 tablets maximum per day.

11. For the prescription "Glucophage 500mg ii BID × 90/7", how many tablets are dispensed?
A. 90
B. 180
C. 360
Answer: C
Explanation: 2 tablets × 2 times/day × 90 days = 360 tablets.

12. How many doses of amoxicillin 500mg can be drawn up from a 250ml bottle of amoxicillin 250mg/5ml oral suspension?
A. 10
B. 50
C. 25
D. 20
Answer: C
Explanation: Each 500 mg dose requires (500 ÷ 250) × 5 mL = 10 mL. Across a 250 mL bottle, 250 ÷ 10 = 25 doses.

13. The number of Prednisolone 5mg tablets to be dispensed for the prescription "Tab Prednisolone 50mg qd × 2/7, 40mg qd × 2/7, 30mg qd × 2/7, 20mg qd × 2/7, 10mg qd × 2/7, then stop" is:
A. 15
B. 30
C. 45
D. 60
Answer: D
Explanation: Total mg = (50 + 40 + 30 + 20 + 10) × 2 = 300 mg; 300 mg ÷ 5 mg/tablet = 60 tablets.

14. A physician orders co-trimoxazole 480mg po bid × 1/52. You have on the shelf Septrin 240mg/5ml (Volume: 100ml). How many ml is required for one dose?
A. 2.5ml
B. 5ml
C. 10ml
D. 15ml
Answer: C
Explanation: (480 mg ÷ 240 mg) × 5 mL = 10 mL per single dose.

15. A physician orders co-trimoxazole 480mg po bid × 1/52. You have on the shelf Septrin 240mg/5ml (Volume: 100ml). How many ml is required to completely fill the prescription?
A. 35ml
B. 70ml
C. 140ml
D. 210ml
Answer: C
Explanation: 10 mL per dose × 2 doses/day × 7 days (1 week) = 140 mL total (requiring two 100 mL bottles).

16. How many tablets should be dispensed if a prescription is written as: "Tab Metronidazole ii t.i.d × 5/7"?
A. 10 tablets
B. 15 tablets
C. 30 tablets
D. 45 tablets
Answer: C
Explanation: 2 tablets × 3 times daily × 5 days = 30 tablets.

17. How many ml of medication is needed to last 8 days if the dose of medication is one and a half tsp four times daily?
A. 240ml
B. 60ml
C. 80ml
D. 120ml
Answer: A
Explanation: 1.5 tsp = 7.5 mL per dose; 7.5 mL × 4 doses/day × 8 days = 240 mL.

18. The amount of medication to be dispensed for "Rx Susp. i tsp tid × 10/7" with a strength of 250mg/5ml is:
A. 100ml
B. 150ml
C. 250ml
Answer: B
Explanation: 1 teaspoonful (5 mL) × 3 times/day × 10 days = 150 mL.

19. A teaspoon is equivalent to:
A. 5ml
B. 7.5ml
C. 10ml
D. 15ml
Answer: A
Explanation: A standard metric pharmacy teaspoon equals 5 mL.

20. Two tablespoons is equal to:
A. 10ml
B. 15ml
C. 20ml
D. 30ml
Answer: D
Explanation: One tablespoon equals 15 mL, so two tablespoons equal 30 mL.

21. The BMI of a lady with weight of 65kg and height of 1.69m is:
A. 19.1kg/m²
B. 24.4kg/m²
C. 38.5kg/m²
D. 22.76kg/m²
Answer: D
Explanation: BMI = 65 ÷ (1.69²) = 65 ÷ 2.8561 = 22.76 kg/m².

22. For a client with height 1.69m, calculate the maximum and minimum healthy weights using a normal BMI range of 18.5–24.9 kg/m²:
A. 81.1kg, 62.8kg
B. 71.1kg, 52.8kg
C. 61.1kg, 51.1kg
D. 65kg, 52.8kg
Answer: B
Explanation: Height² = 1.69² = 2.8561 m². Max healthy weight = 24.9 × 2.8561 = 71.1 kg; min healthy weight = 18.5 × 2.8561 = 52.8 kg.

23. The total number of tablets to dispense for the prescription "Tab Paracetamol 1g tid × 5/7" with strength of 500mg per tablet is:
A. 15
B. 30
C. 60
D. 21
Answer: B
Explanation: 1 g ÷ 500 mg/tablet = 2 tablets per dose; 2 × 3/day × 5 days = 30 tablets.

24. The total number of pessaries to dispense for the prescription "Clotrimazole Vaginal Pess. 200mg nocte × 3/7" with strength of 200mg per pessary is:
A. 6
B. 8
C. 10
D. 3
Answer: D
Explanation: One 200 mg pessary at night for 3 nights = 3 pessaries.

25. The total number of capsules to dispense for the prescription "Cap. Fluconazole 150mg each other week × 6" with strength of 150mg per capsule is:
A. 6
B. 12
C. 28
D. 18
Answer: A
Explanation: 150 mg equals 1 capsule per dose; 6 biweekly doses require 6 capsules in total.

26. The total number of capsules to dispense for the prescription "Cap. Bonviva 300mg monthly × 8/12" with strength of 150mg per capsule is:
A. 8
B. 12
C. 16
D. 24
Answer: C
Explanation: 300 mg ÷ 150 mg/capsule = 2 capsules monthly × 8 months = 16 capsules.

27. The total number of capsules to dispense for the prescription "Tab. Glibenclamide 10mg mane, 5mg nocte dly × 3/12" with strength of 5mg per capsule is:
A. 90
B. 180
C. 270
D. 200
Answer: C
Explanation: Daily dose = 10 mg (2 units) morning + 5 mg (1 unit) night = 3 units/day × 90 days (3 months) = 270 units.

28. The appropriate calculated number of 120ml bottles to dispense for the prescription "Syr. Multivite 5ml tid × 2/12" is:
A. 6
B. 7.5
C. 8
D. 9
Answer: B
Explanation: Total volume = 5 mL × 3/day × 60 days = 900 mL; 900 mL ÷ 120 mL/bottle = 7.5 bottles mathematically.

29. The number of doses needed for "Supp Anusol ii stat, i bid × 5/7" is:
A. 2
B. 10
C. 11
D. 12
Answer: D
Explanation: 2 stat immediately + (1 × 2/day × 5 days = 10) = 12 suppositories/doses.

30. Demerol syrup 75 mg PO q4h prn pain. At the pharmacy is Demerol syrup 50 mg/5 mL. One dose equals how many mL?
A. 75 mL
B. 7.5 mL
C. 0.75 mL
D. 750 mL
Answer: B
Explanation: (75 mg ÷ 50 mg) × 5 mL = 1.5 × 5 mL = 7.5 mL.

31. The order is for Trilisate liquid 1gm PO tid. On hand is a supply of Trilisate liquid 500 mg/2.5 mL. What is one dose, in mL?
A. 2.57 mL
B. 5 mL
C. 7.5 mL
D. 75 mL
Answer: B
Explanation: 1 g = 1,000 mg; (1,000 mg ÷ 500 mg) × 2.5 mL = 5 mL.

32. Maalox Plus is available in 30 mL containers. The order is for 30 mL PO 30 minutes pc am and hs. How many containers will be needed for a 48-hour period?
A. 1
B. 2
C. 3
D. 4
Answer: D
Explanation: Morning (am) and bedtime (hs) = 2 doses/day × 2 days (48 h) = 4 containers of 30 mL.

33. The order is for Orinase 250 mg PO bid. On hand is Orinase 0.5 g tablets. How many tablets, which are scored in half, are correct for one dose?
A. ½
B. 1
C. 1 ½
D. 2
Answer: A
Explanation: 0.5 g = 500 mg per tablet; one 250 mg dose requires 250 ÷ 500 = ½ tablet.

34. If the dosage for a medicine is 2 tablets every 4 hours, how many tablets can be taken in a week?
A. 12
B. 56
C. 84
D. 8
Answer: C
Explanation: 24 hours ÷ 4 hours = 6 doses/day × 2 tablets = 12 tablets/day; 12 × 7 days = 84 tablets per week.

35. If you receive a prescription which reads "15ml t.i.d × 5/7" and the medicine is packaged as 45ml, 60ml, 100ml and 250ml, which size will be the most appropriate to dispense?
A. 45ml
B. 60ml
C. 100ml
D. 250ml
Answer: D
Explanation: Total required volume = 15 mL × 3/day × 5 days = 225 mL, so the 250 mL pack is the smallest single bottle that covers the full course.

36. Sally has been prescribed 500mg of Amoxicillin three times a day. Sally cannot swallow tablets so has been prescribed Amoxicillin suspension 125mg/5mls. How many milliliters of the Amoxicillin suspension do you need to give to Sally for each dose?
A. 10mls three times a day
B. 20mls three times a day
C. 15mls three times a day
D. 5mls three times a day
Answer: B
Explanation: (500 mg ÷ 125 mg) × 5 mL = 4 × 5 mL = 20 mL per dose (given three times daily).

37. Convert 360 micrograms to milligrams:
A. 0.036mg
B. 0.36mg
C. 3.6mg
D. 360000mg
Answer: B
Explanation: 1 mg = 1,000 micrograms, so 360 ÷ 1,000 = 0.36 mg.

38. 300mg aminophylline injection is prescribed. 250mg in 10ml ampoules are available. What is the volume of injection required?
A. 15ml
B. 12ml
C. 10.5ml
D. 12.5ml
Answer: B
Explanation: (300 mg ÷ 250 mg) × 10 mL = 1.2 × 10 mL = 12 mL.

39. An injectable drug is prescribed for a 54kg child for 5 days after cancer treatment at a dose of 1 microgram/kg/day (supplied as 120 micrograms/0.2ml in a pre-filled syringe). Calculate the dose per day:
A. 2.2 micrograms
B. 27 micrograms
C. 54 micrograms
Answer: C
Explanation: Daily dose = 1 microgram/kg/day × 54 kg = 54 micrograms/day. (Case scenario attached cleanly to Q39 from source layout.)

40. A prescription calls for 2000mg of amoxicillin for one dose. If the pharmacy only carries 250mg capsules of amoxicillin, how many capsules will you need to fill this dose?
A. 4caps
B. 6caps
C. 8caps
D. 10caps
Answer: C
Explanation: 2,000 mg ÷ 250 mg/capsule = 8 capsules.

41. Tab Co-trimoxazole 480mg tid × 3/12 was prescribed for Mr ED. The strength available at the pharmacy is 240mg/tab. Calculate the total number of tablets you will dispense:
A. 270tabs
B. 360tabs
C. 18tabs
D. 630tabs
E. 540tabs
Answer: E
Explanation: 480 mg ÷ 240 mg/tab = 2 tablets/dose × 3 times/day × 90 days (3 months) = 540 tablets.

42. Tab Aspirin 600mg BD × 5/52 with strength available = 75mg/tab. Calculate the total tablets you will give out:
A. 112tabs
B. 280tabs
C. 560tabs
D. 40tabs
Answer: C
Explanation: 600 mg ÷ 75 mg/tablet = 8 tablets/dose × 2 doses/day (BD) × 35 days (5 weeks) = 560 tablets.

43. An order is written for 375mg of ampicillin to be given IV qqh for 24 hours. Ampicillin is available in a 125mg/50ml concentration (an ampoule is 100ml). Calculate the total volume in milliliters needed for the prescription:
A. 750mls
B. 900mls
C. 3600mls
D. 950mls
Answer: B
Explanation: Per dose = (375 mg ÷ 125 mg) × 50 mL = 150 mL. Given every 4 hours (qqh) for 24 hours = 6 doses; 150 mL × 6 = 900 mL.`;

export function createSeededOtc2PracticeTest(): AdminPracticeTest {
  return buildConvertedTest({
    id: OTC2_TEST_ID,
    title: 'OTC 2: Over-the-Counter Practice, Regulatory Law & Inventory',
    description:
      '48 foundational MCQs covering drug classifications, Ghana FDA & Pharmacy Council roles, OTCMS licensing, shared-bank drug matching, and stock management.',
    sourceFileName: OTC2_TEST_SOURCE_FILE,
    markdown: OTC2_CONVERTED_MARKDOWN,
    difficulty: 'easy',
    isPaid: false,
    isTimed: false,
    createdAt: '2026-11-24T09:00:00.000Z',
  });
}

export function createSeededCalc001PracticeTest(): AdminPracticeTest {
  return buildConvertedTest({
    id: CALC_001_TEST_ID,
    title: 'Calculation 001: Pharmacy Dispensing & Clinical Dosing Math',
    description:
      '43 advanced MCQs covering prescription quantity calculations, partial fills, paediatric weight-based dosing, syringe selection, mark-up pricing, BMI targets, tapers, and IV volumes.',
    sourceFileName: CALC_001_TEST_SOURCE_FILE,
    markdown: CALC_001_CONVERTED_MARKDOWN,
    difficulty: 'hard',
    isPaid: true,
    isTimed: false,
    createdAt: '2026-11-24T09:05:00.000Z',
  });
}
