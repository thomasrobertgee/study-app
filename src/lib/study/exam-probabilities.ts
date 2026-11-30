export const HIGH_YIELD_THRESHOLD = 67;
export const DEFAULT_UNTAGGED_EXAM_WEIGHT = 25;
export const PROBABILITY_TIERS = [100, 83, 67, 50, 33, 17] as const;

export type ProbabilityTier = (typeof PROBABILITY_TIERS)[number];

export interface ExamProbabilityTopic {
  topic: string;
  probability: ProbabilityTier;
  isTrending: boolean;
  appearancesInLast6: number;
  keywords: string[];
  description: string;
}

/**
 * Full 99-topic dataset from the Ben Smyrk Question Probability Chart 2024
 * covering SO Course 1, SO Course 2 & 3, SSO Course 3, SO Course 4 & 5 (First FRV),
 * SSO Course 4, and SO Course 6 & 7.
 */
export const SMYRK_PROBABILITY_TOPICS: readonly ExamProbabilityTopic[] = [
  // =========================================================================
  // 100% PROBABILITY (6 / 6 exams — all trending)
  // =========================================================================
  {
    topic: "Section 32B (3c)",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: [
      "section 32b",
      "s32b",
      "s.32b",
      "32b(3)",
      "32b (3)",
      "32b(3)(c)",
      "32b (3c)",
      "sec 32b",
    ],
    description:
      "Fire Rescue Victoria Act 1958 Section 32B powers of officers at fires, shutting off water/gas/electricity, breaking and entering, and pulling down or shoring up structures (subsection 3c).",
  },
  {
    topic: "Section 78A",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: ["section 78a", "s78a", "s.78a", "sec 78a", "78a"],
    description:
      "Fire Rescue Victoria Act 1958 Section 78A false alarm charges, owner/occupier fees, and legislative exemptions for unwanted false alarm callouts.",
  },
  {
    topic: "Sexual Harassment",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: ["sexual harassment", "unwelcome sexual", "sexual advance"],
    description:
      "FRV Workplace Behaviour Policy obligations regarding sexual harassment, unwelcome sexual conduct, officer intervention, reporting, and equal opportunity law.",
  },
  {
    topic: "Discrimination",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: [
      "discrimination",
      "discriminatory",
      "direct discrimination",
      "indirect discrimination",
      "protected attribute",
    ],
    description:
      "Direct and indirect discrimination under FRV Workplace Behaviour Policy and Equal Opportunity Act 2010 based on protected attributes.",
  },
  {
    topic: "Vilification",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: ["vilification", "vilify", "racial and religious tolerance"],
    description:
      "Racial and religious vilification under FRV Workplace Behaviour Policy and officer duties to prevent and report unlawful conduct.",
  },
  {
    topic: "Workplace Behaviour Policy",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: [
      "workplace behaviour policy",
      "workplace behavior policy",
      "victimisation",
      "victimization",
      "workplace behaviour",
      "positive duty",
    ],
    description:
      "FRV Workplace Behaviour Policy covering positive duty, bystander action, victimisation, respectful workplace standards, and Station Officer leadership responsibilities.",
  },
  {
    topic: "Aircraft and Airports",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: [
      "oms 033",
      "working with aircraft",
      "aircraft",
      "airport",
      "airfield",
      "aerodrome",
      "helipad",
      "hls",
      "helicopter landing",
    ],
    description:
      "OMS 033 Working with Aircraft, airport/aerodrome incidents, helicopter landing sites (HLS), exclusion zones, approach paths, and aviation hazards.",
  },
  {
    topic: "Disposition Signals",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: [
      "disposition signal",
      "disposition signals",
      "opp 016",
      "radio disposition",
      "code 1",
      "code 2",
      "code 4",
      "code 5",
      "code 6",
      "code 7",
      "code 8",
      "code 9",
    ],
    description:
      "OPP 016 Radio Disposition Signals used by FRV crews on fireground/incident radio including Code 1 to Code 11 operational status messages.",
  },
  {
    topic: "Rubbish Tip Notifications and Considerations",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: [
      "rubbish tip",
      "landfill",
      "tip fire",
      "epa",
      "refuse site",
      "waste facility",
      "leachate",
    ],
    description:
      "FRV procedures, statutory notifications (EPA, council, site operator, health), runoff/smoke considerations, and tactics for rubbish tip and landfill fires.",
  },
  {
    topic: "Section 32A",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: ["section 32a", "s32a", "s.32a", "sec 32a"],
    description:
      "Fire Rescue Victoria Act 1958 Section 32A duties, direction, and statutory authority of the officer in charge during an emergency response.",
  },
  {
    topic: "Aircraft Bombing Zone (OMS not FERG)",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: [
      "bombing zone",
      "water bombing",
      "retardant",
      "firebombing",
      "air attack",
      "aircraft bombing",
      "gel drop",
    ],
    description:
      "OMS 033 Working with Aircraft exclusion zones and firefighter safety actions during aerial water bombing and retardant drops (not outdated FERG distances).",
  },
  {
    topic: "Drill Site Approval",
    probability: 100,
    isTrending: true,
    appearancesInLast6: 6,
    keywords: [
      "drill site",
      "orp 002",
      "off-station training",
      "acquired structure",
      "site approval",
    ],
    description:
      "ORP 002 Drill Site Approval requirements, risk assessments, approvals, and safety controls before conducting off-station drills or training at external sites.",
  },

  // =========================================================================
  // 83% PROBABILITY (5 / 6 exams)
  // =========================================================================
  {
    topic: "Regulation 12",
    probability: 83,
    isTrending: true,
    appearancesInLast6: 5,
    keywords: [
      "regulation 12",
      "reg 12",
      "reg. 12",
      "frv general regulations",
      "general regulations 2020",
      "regulations 2020",
    ],
    description:
      "Fire Rescue Victoria (General) Regulations 2020 Regulation 12 duties, conduct, uniform/discipline, or command compliance obligations of FRV officers and members.",
  },
  {
    topic: "OHS Incident management",
    probability: 83,
    isTrending: true,
    appearancesInLast6: 5,
    keywords: [
      "ohs incident",
      "whs incident",
      "notifiable incident",
      "incident notification",
      "hazard report",
      "near miss",
    ],
    description:
      "OHS/WHS incident management, near-miss and injury reporting, preservation of incident scenes, and officer notification duties at FRV.",
  },
  {
    topic: "Controlling agency",
    probability: 83,
    isTrending: true,
    appearancesInLast6: 5,
    keywords: [
      "controlling agency",
      "control agency",
      "control agencies",
      "semp",
      "support agency",
    ],
    description:
      "State Emergency Management Plan (SEMP) allocation of Control Agency and Support Agency responsibilities across fire, hazmat, rescue, and Class 1/2 emergencies.",
  },
  {
    topic: "Workcover Responsibilities",
    probability: 83,
    isTrending: true,
    appearancesInLast6: 5,
    keywords: [
      "workcover",
      "worksafe",
      "workers compensation",
      "workplace injury",
      "claim form",
      "workcover certificate",
    ],
    description:
      "FRV WorkCover / WorkSafe responsibilities for Station Officers when a firefighter is injured on duty, notification timelines, claim forms, and injury support.",
  },
  {
    topic: "ORG 109 OHS",
    probability: 83,
    isTrending: true,
    appearancesInLast6: 5,
    keywords: ["org 109", "org109", "whs incident management", "ohs 109"],
    description:
      "ORG 109 WHS Incident Management procedures for reporting workplace injuries, exposures, psychological trauma, and dangerous occurrences.",
  },
  {
    topic: "After Action Review",
    probability: 83,
    isTrending: false,
    appearancesInLast6: 5,
    keywords: [
      "after action review",
      "aar",
      "orp 003",
      "debrief",
      "hot debrief",
      "operational debrief",
    ],
    description:
      "ORP 003 Debriefs and After Action Review (AAR) facilitation, timing, structure, and learning capture conducted by the Officer in Charge.",
  },
  {
    topic: "Docks and Ports",
    probability: 83,
    isTrending: false,
    appearancesInLast6: 5,
    keywords: [
      "dock",
      "docks",
      "port",
      "ports",
      "wharf",
      "wharves",
      "port authority",
      "maritime",
    ],
    description:
      "FRV response considerations at docks, ports, wharves, port authority liaison, access control, water supply, and maritime hazards.",
  },
  {
    topic: "Hybrid Vehicles",
    probability: 83,
    isTrending: false,
    appearancesInLast6: 5,
    keywords: [
      "hybrid",
      "electric vehicle",
      "ev fire",
      "high voltage",
      "lithium-ion",
      "orange cable",
    ],
    description:
      "Hybrid and electric vehicle incident hazards, high-voltage isolation, orange cabling, thermal runaway, immobilisation, and crew safety distances.",
  },
  {
    topic: "LPG, Car LPG, LPG Flare Off, Car Fire LPG",
    probability: 83,
    isTrending: false,
    appearancesInLast6: 5,
    keywords: [
      "lpg",
      "bleve",
      "flare off",
      "flaring off",
      "pressure relief valve",
      "lpg cylinder",
      "autogas",
    ],
    description:
      "LPG cylinder and LPG-fuelled vehicle fires, BLEVE hazards, cooling vs. flare-off tactics, pressure relief valve orientation, and exclusion zones.",
  },
  {
    topic: "AIRMEN",
    probability: 83,
    isTrending: false,
    appearancesInLast6: 5,
    keywords: [
      "airmen",
      "airman",
      "aircraft in distress",
      "emergency landing",
    ],
    description:
      "AIRMEN mnemonic/procedure for aircraft incidents and aviation emergency response coordination on-scene.",
  },

  // =========================================================================
  // 67% PROBABILITY (4 / 6 exams)
  // =========================================================================
  {
    topic: "VicPol MERC",
    probability: 67,
    isTrending: true,
    appearancesInLast6: 4,
    keywords: [
      "merc",
      "municipal emergency response coordinator",
      "vicpol",
      "victoria police",
      "rerc",
    ],
    description:
      "SEMP role of the Victoria Police Municipal Emergency Response Coordinator (MERC) and Regional Emergency Response Coordinator (RERC) supporting the Incident Controller.",
  },
  {
    topic: "Tasking Aircraft",
    probability: 67,
    isTrending: true,
    appearancesInLast6: 4,
    keywords: [
      "tasking aircraft",
      "aircraft request",
      "request aircraft",
      "air desk",
      "aviation desk",
      "aerial support",
    ],
    description:
      "Procedures and required information for requesting and tasking firefighting aircraft or helicopters through State Air Desk / FireCom under OMS 033.",
  },
  {
    topic: "Mayday / Red Red Red",
    probability: 67,
    isTrending: true,
    appearancesInLast6: 4,
    keywords: [
      "mayday",
      "red red red",
      "oms 015",
      "oms 016",
      "priority signal",
      "firefighter in distress",
    ],
    description:
      "OMS 015 Mayday Radio Messages and OMS 016 Red Red Red Priority Signal procedures for trapped/injured firefighters, radio silence, and RIT deployment.",
  },
  {
    topic: "Red Flag Warning",
    probability: 67,
    isTrending: true,
    appearancesInLast6: 4,
    keywords: [
      "red flag warning",
      "red flag",
      "oms 014",
      "imminent hazard",
    ],
    description:
      "OMS 014 Red Flag Warnings issued for sudden life-threatening or significant fireground hazards, crew acknowledgement, and OIC actions.",
  },
  {
    topic: "Ships",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "ship fire",
      "vessel",
      "marine",
      "master of the ship",
      "ship's master",
      "international shore connection",
      "cargo hold",
    ],
    description:
      "Shipboard firefighting command with the ship's Master, stability/free-surface water effect, international shore connection, CO2 systems, and port liaison.",
  },
  {
    topic: "Bullying",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "bullying",
      "workplace bullying",
      "repeated unreasonable behaviour",
    ],
    description:
      "Workplace bullying definition (repeated, unreasonable behaviour creating a risk to health and safety) and FRV management obligations.",
  },
  {
    topic: "Occ Impairment ORG140",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "org 140",
      "org140",
      "impairment",
      "alcohol",
      "drug",
      "fit for duty",
      "fitness for work",
      "fatigue",
    ],
    description:
      "ORG 140 Occupational Impairment / Fitness for Duty procedures covering alcohol, drugs, fatigue, medication, and Station Officer intervention.",
  },
  {
    topic: "Asbestos",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "asbestos",
      "oms 025",
      "opp 027",
      "fibres",
      "fibrous",
      "p2",
      "debris",
      "double bag",
    ],
    description:
      "OMS 025 Particulates - Fibres at Incidents - Asbestos and OPP 027 bagging, decontamination, respiratory protection, and exposure logging.",
  },
  {
    topic: "Evacuation signal",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "evacuation signal",
      "oms 017",
      "emergency evacuation",
      "air horn",
      "three long blasts",
      "abandon structure",
    ],
    description:
      "OMS 017 Emergency Evacuation Signal radio and audible air-horn protocol, immediate withdrawal from hazard area, and PAR accountability.",
  },
  {
    topic: "Staging Area Location and Officer duties",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "staging area",
      "staging officer",
      "level 1 staging",
      "level 2 staging",
      "staging location",
    ],
    description:
      "Selection of Level 1/Level 2 Staging Area location, upwind/safe distance criteria, and Staging Officer duties and resource check-in.",
  },
  {
    topic: "RIT",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "rit",
      "rapid intervention team",
      "rapid intervention",
      "oms 026",
    ],
    description:
      "OMS 026 Rapid Intervention Teams establishment, staffing, equipment staging, standby readiness, and activation on Mayday.",
  },
  {
    topic: "Dangerous Goods Classes",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "dangerous goods",
      "dg class",
      "class 1",
      "class 2",
      "class 3",
      "class 4",
      "class 5",
      "class 6",
      "class 7",
      "class 8",
      "class 9",
      "placard",
      "hazchem",
      "un number",
    ],
    description:
      "ADG Dangerous Goods Classes 1 through 9, placarding, Hazchem Emergency Action Codes, and initial response hazard identification.",
  },
  {
    topic: "Secured Facility Procedure",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "secured facility",
      "prison",
      "correctional",
      "secure facility",
      "detention",
      "locked facility",
      "gaol",
    ],
    description:
      "FRV response procedures at secured facilities such as prisons, correctional centres, or defence sites regarding entry, escort, tool control, and BA security.",
  },
  {
    topic: "Radio Pro Words",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "pro word",
      "pro-word",
      "proword",
      "pro words",
      "radio discipline",
      "wilco",
      "roger",
      "affirmative",
      "say again",
    ],
    description:
      "FRV standard radio pro-words, call signs, clear voice discipline, and radio communications protocol under OMS 040 / OPP 016.",
  },
  {
    topic: "Highrise Procedure",
    probability: 67,
    isTrending: false,
    appearancesInLast6: 4,
    keywords: [
      "high rise",
      "high-rise",
      "highrise",
      "oms 020",
      "oms 022",
      "oms 023",
      "oms 028",
      "bridgehead",
      "fire floor",
      "lift",
      "wet riser",
      "dry riser",
    ],
    description:
      "High-rise firefighting procedures (OMS 020, 022, 023, 028): bridgehead floor two floors below fire, lift use/Phase 1 & 2, stairwells, evacuation, and key functional roles.",
  },

  // =========================================================================
  // 50% PROBABILITY (3 / 6 exams)
  // =========================================================================
  {
    topic: "AIIMS",
    probability: 50,
    isTrending: true,
    appearancesInLast6: 3,
    keywords: [
      "aiims",
      "span of control",
      "unity of command",
      "functional management",
      "management by objectives",
      "flexibility",
    ],
    description:
      "Australasian Inter-Service Incident Management System (AIIMS) principles (unity of command, span of control, functional management, management by objectives, flexibility) and functional sections.",
  },
  {
    topic: "State Emergency Management Priorities",
    probability: 50,
    isTrending: true,
    appearancesInLast6: 3,
    keywords: [
      "state emergency management priorities",
      "emergency management priorities",
      "protection and preservation of life",
      "community warnings",
      "critical infrastructure",
    ],
    description:
      "Victorian State Emergency Management Priorities (SEMP): protection and preservation of life, issuing community information/warnings, protection of critical infrastructure, environment, and recovery.",
  },
  {
    topic: "SPADRA",
    probability: 50,
    isTrending: true,
    appearancesInLast6: 3,
    keywords: [
      "spadra",
      "opp 017",
      "safe person",
      "dynamic risk assessment",
      "risk versus gain",
    ],
    description:
      "OPP 017 Safe Person Approach & Dynamic Risk Assessment (SPADRA), evaluating hazards, control measures, and risk vs. benefit on the fireground.",
  },
  {
    topic: "Reasons for duress",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: ["duress", "duress alarm", "emergency button", "ebs", "evacuation/duress"],
    description:
      "Portable radio duress button activation reasons, emergency priority signalling, and OIC/FireCom response when duress is triggered.",
  },
  {
    topic: "Issue Resolution procedure",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "issue resolution",
      "ohs issue resolution",
      "hsr",
      "provisional improvement notice",
      "pin",
    ],
    description:
      "OHS Issue Resolution procedure involving Station Officers, Health and Safety Representatives (HSRs), escalation steps, and WorkSafe.",
  },
  {
    topic: "Sprinkler Types",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "sprinkler",
      "wet pipe",
      "dry pipe",
      "pre-action",
      "deluge",
      "drencher",
      "booster assembly",
      "sprinkler head",
    ],
    description:
      "Automatic fire sprinkler system types (wet pipe, dry pipe, pre-action, deluge, drenchers), temperature colour codes, and OIC booster/isolation actions.",
  },
  {
    topic: "Section 58",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: ["section 58", "s58", "s.58", "sec 58"],
    description:
      "Fire Rescue Victoria Act 1958 Section 58 provisions and statutory obligations.",
  },
  {
    topic: "Section 54A",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: ["section 54a", "s54a", "s.54a", "sec 54a"],
    description:
      "Fire Rescue Victoria Act 1958 Section 54A provisions regarding fire prevention / statutory notices or powers.",
  },
  {
    topic: "DEBRIS and decon of PPC",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "debris",
      "oms 024",
      "opp 006",
      "opp 040",
      "decontamination",
      "decon",
      "particulate",
      "doffing",
      "gross decon",
    ],
    description:
      "OMS 024 DEBRiS and OPP 006/040 post-firegross and technical decontamination of firefighters and contaminated PPC/equipment.",
  },
  {
    topic: "FIA Response",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "fia",
      "fire indicator panel",
      "fip",
      "fire alarm",
      "ase",
      "alarm signalling equipment",
      "false alarm",
    ],
    description:
      "Fire Indicator Panel / Fire Alarm (FIA) response procedures, investigation before resetting/isolating, ASE verification, and statutory actions.",
  },
  {
    topic: "HAZMAT Exclusion Zone",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "exclusion zone",
      "hot zone",
      "warm zone",
      "cold zone",
      "hazmat",
      "opg 006",
      "oms 068",
      "upwind",
    ],
    description:
      "OMS 068 and OPG 006 HAZMAT hot/warm/cold control zones, exclusion zone distances, upwind/upslope positioning, and cordon control.",
  },
  {
    topic: "PAR",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "par",
      "personnel accountability",
      "oms 013",
      "roll call",
      "tally",
      "eco",
    ],
    description:
      "OMS 013 Personnel Accountability Report (PAR) triggers, Entry Control Officer tracking, radio report format, and missing firefighter protocols.",
  },
  {
    topic: "Section 59",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: ["section 59", "s59", "s.59", "sec 59"],
    description:
      "Fire Rescue Victoria Act 1958 Section 59 statutory powers and fire hazards / owner requirements.",
  },
  {
    topic: "Size up OMS 005",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "oms 005",
      "size up",
      "size-up",
      "360",
      "recco",
      "methane",
      "ethane",
      "word picture",
    ],
    description:
      "OMS 005 Size Up initial and ongoing incident assessment, 360-degree reconnaissance, word picture / ETHANE report, and life safety priorities.",
  },
  {
    topic: "Entry Advice",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "entry advice",
      "forced entry",
      "access point",
      "entry control",
      "search team entry",
    ],
    description:
      "Tactical entry advice, door control, ventilation/flow-path coordination, and BA crew briefing prior to internal structural entry.",
  },
  {
    topic: "BA Stage Procedures",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "ba stage",
      "stage 1",
      "stage 2",
      "breathing apparatus",
      "entry control board",
      "scba",
      "whistle",
    ],
    description:
      "Breathing Apparatus Stage 1 and Stage 2 entry control procedures, board management, cylinder checks, relief crews, and emergency air reserves.",
  },
  {
    topic: "Car Stackers",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "car stacker",
      "car stackers",
      "automated parking",
      "mechanical parking",
    ],
    description:
      "Mechanical car stacker / automated parking system fire hazards, structural collapse risk, electrical isolation, high-expansion foam/access tactics.",
  },
  {
    topic: "Trams",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "tram",
      "trams",
      "yarra trams",
      "overhead wiring",
      "600v dc",
      "pantograph",
      "tramway",
    ],
    description:
      "Melbourne tram and overhead DC traction powerline incident safety, Yarra Trams isolation, pantograph lowering, and approach distances.",
  },
  {
    topic: "Pole fire",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "pole fire",
      "power pole",
      "powerline",
      "overhead power",
      "step and touch",
      "electricity distributor",
    ],
    description:
      "Power pole and energised overhead line fires, safe approach distances, step-and-touch potential, power company isolation, and exclusion cordons.",
  },
  {
    topic: "Car Fire",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "car fire",
      "vehicle fire",
      "motor vehicle fire",
      "gas strut",
      "bumper strut",
    ],
    description:
      "Motor vehicle fire approach (45-degree angle), gas/bumper struts, airbags, fuel/battery hazards, SCBA usage, and traffic protection.",
  },
  {
    topic: "Incident Controller Responsibilities",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "incident controller",
      "oic responsibilities",
      "oms 001",
      "incident action plan",
      "iap",
      "smeac",
      "handover",
    ],
    description:
      "OMS 001 Incident Management responsibilities of the Incident Controller: establishing command, IAP/SMEAC, delegation, span of control, and command handover.",
  },
  {
    topic: "Major Hazard Facility",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "major hazard facility",
      "mhf",
      "schedule 14",
      "site emergency plan",
    ],
    description:
      "Major Hazard Facility (MHF) pre-planning, liaison with site technical specialists, ERP integration, and large-scale hazmat incident control.",
  },
  {
    topic: "Hospitals",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "hospital",
      "hospitals",
      "patient evacuation",
      "defend in place",
      "horizontal evacuation",
      "clinical area",
      "code red",
    ],
    description:
      "Hospital and healthcare facility fire response: defend-in-place, progressive horizontal evacuation, medical gases, and liaison with Chief Warden / ICU.",
  },
  {
    topic: "Incident Sectors",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "incident sector",
      "incident sectors",
      "oms 003",
      "sectorisation",
      "sector commander",
      "alfa",
      "bravo",
      "charlie",
      "delta",
    ],
    description:
      "OMS 003 Incident Sectors naming convention (Alfa/Bravo/Charlie/Delta clockwise, external/internal/exposures), span of control, and Sector Commander duties.",
  },
  {
    topic: "Substation",
    probability: 50,
    isTrending: false,
    appearancesInLast6: 3,
    keywords: [
      "substation",
      "zone substation",
      "transformer",
      "high voltage",
      "switchgear",
      "sf6",
    ],
    description:
      "Electrical substation and transformer fires, waiting for power company isolation and earthing confirmation, non-conductive media, and toxic fumes (SF6/PCB).",
  },

  // =========================================================================
  // 33% PROBABILITY (2 / 6 exams)
  // =========================================================================
  {
    topic: "Section 32AA",
    probability: 33,
    isTrending: true,
    appearancesInLast6: 2,
    keywords: ["section 32aa", "s32aa", "s.32aa", "sec 32aa"],
    description:
      "Fire Rescue Victoria Act 1958 Section 32AA provisions regarding powers or authority at emergencies.",
  },
  {
    topic: "Service area and Tarps",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: ["service area", "salvage", "tarp", "tarps", "tarpaulin", "oms 030"],
    description:
      "OMS 030 Salvage and Overhaul use of salvage tarps/sheets, water chutes, equipment service areas, and property conservation.",
  },
  {
    topic: "Virkon and Bioguard",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: ["virkon", "bioguard", "biohazard", "bloodborne", "disinfectant"],
    description:
      "Use of Virkon and Bioguard disinfectants for biological hazard / bloodborne pathogen decontamination of appliances, tools, and personnel.",
  },
  {
    topic: "LACES",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "laces",
      "oms 049",
      "lookouts",
      "anchor point",
      "escape route",
      "safety zone",
    ],
    description:
      "OMS 049 Wildfire - LACES (Lookouts, Awareness/Anchor Points, Communications, Escape Routes, Safety Zones) firefighter survival system.",
  },
  {
    topic: "MURL",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "murl",
      "melbourne underground rail loop",
      "underground rail",
      "city loop",
      "metro tunnel",
    ],
    description:
      "Melbourne Underground Rail Loop (MURL) firefighting access, ventilation shafts, traction power isolation, communications, and tunnel emergency procedures.",
  },
  {
    topic: "City Link",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "citylink",
      "city link",
      "burnley tunnel",
      "domain tunnel",
      "road tunnel",
    ],
    description:
      "CityLink road tunnel (Burnley/Domain) firefighting procedures, deluge systems, cross-passages, ventilation, and traffic control coordination.",
  },
  {
    topic: "Return to work",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "return to work",
      "rtw",
      "suitable employment",
      "modified duties",
      "rehabilitation",
    ],
    description:
      "FRV Return to Work obligations following workplace injury/illness, modified duties, medical certificates, and officer support responsibilities.",
  },
  {
    topic: "Officers Desk Book",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "officers desk book",
      "officer's desk book",
      "desk book",
      "station diary",
    ],
    description:
      "FRV Station Officer administrative record-keeping, station routines, compliance registers, and Officers Desk Book documentation.",
  },
  {
    topic: "Operations procedure ER007",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: ["er007", "er 007", "operations procedure er007"],
    description:
      "FRV Operations Procedure ER007 operational compliance and response requirements.",
  },
  {
    topic: "Incident Control point",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "incident control point",
      "icp",
      "command post",
      "green flashing beacon",
      "control vehicle",
    ],
    description:
      "Location, establishment, visual identification (flashing green beacon), and management of the Incident Control Point (ICP) under OMS 001.",
  },
  {
    topic: "Section 61",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: ["section 61", "s61", "s.61", "sec 61"],
    description:
      "Fire Rescue Victoria Act 1958 Section 61 statutory provisions and powers.",
  },
  {
    topic: "Community Warnings",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "community warning",
      "community warnings",
      "oms 047",
      "vicemergency",
      "watch and act",
      "emergency warning",
      "advice message",
    ],
    description:
      "OMS 047 Public Information and Warnings levels (Advice, Watch and Act, Emergency Warning) and issuing timely community alerts.",
  },
  {
    topic: "Vicpol Airwing authorisation",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: ["airwing", "vicpol airwing", "air wing", "police helicopter"],
    description:
      "Procedures and authorisation requirements for requesting and operating alongside Victoria Police Air Wing helicopters.",
  },
  {
    topic: "Aerial Appliances",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "aerial appliance",
      "aerial appliances",
      "teleboom",
      "ladder platform",
      "turntable ladder",
      "lp",
      "jacking pad",
      "overhead clearance",
    ],
    description:
      "Positioning, ground stability, jacking clearance, overhead powerlines, and tactical deployment of aerial appliances (LP/TL/TB).",
  },
  {
    topic: "Safe Work at heights",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "working at heights",
      "work at heights",
      "safe work at heights",
      "fall arrest",
      "harness",
      "roof",
      "edge protection",
    ],
    description:
      "Safe work at heights controls, fall restraint/arrest systems, ladder safety, fragile roofs, and hierarchy of controls for elevated work.",
  },
  {
    topic: "GARS",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: ["gars", "gas alert", "personal gas monitor", "4 gas", "four gas"],
    description:
      "Gas detection monitoring (GARS / personal multi-gas detectors), alarm thresholds (LEL, O2, CO, H2S), calibration, and crew actions.",
  },
  {
    topic: "Lift operator",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "lift operator",
      "lift rescue",
      "fireman's switch",
      "firefighters lift",
      "lift key",
      "trapped in lift",
    ],
    description:
      "OMS 023 Use of Lifts During Fire / lift operator duties, lift recall, Firefighter Control (Phase 2), and safe passenger rescue from stalled lifts.",
  },
  {
    topic: "Chem data info comms",
    probability: 33,
    isTrending: false,
    appearancesInLast6: 2,
    keywords: [
      "chemdata",
      "chem data",
      "chemalert",
      "sds",
      "msds",
      "scientific officer",
      "hazmat information",
    ],
    description:
      "Obtaining chemical hazard data via ChemData, SDS/Manifest, FireCom scientific advisory, and communicating hazmat properties on the fireground.",
  },

  // =========================================================================
  // 17% PROBABILITY (1 / 6 exams)
  // =========================================================================
  {
    topic: "Sitrep OMS 012",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "oms 012",
      "sitrep",
      "situation report",
      "word picture",
      "s.m.e.a.c",
    ],
    description:
      "OMS 012 Situation Reports timing, required headings, status updates to FireCom, and concise incident reporting.",
  },
  {
    topic: "Emergency Response Policy POL 003 code 3 response",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "pol 003",
      "code 3",
      "emergency driving",
      "warning devices",
      "red lights and sirens",
    ],
    description:
      "POL 003 Emergency Response Code 3 driving policy, speed limits, intersection clearing, warning devices, and duty of care.",
  },
  {
    topic: "Shipping Container Markings",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "shipping container",
      "container markings",
      "intermodal",
      "csc plate",
      "fumigated container",
    ],
    description:
      "Interpreting shipping container markings, weight plates, fumigation warnings, and confined explosion/hazmat risks during container fires.",
  },
  {
    topic: "Hazmat Actions in City",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "hazmat actions in city",
      "cbd hazmat",
      "city hazmat",
      "stormwater",
      "drainage",
    ],
    description:
      "Urban/CBD HAZMAT response considerations including stormwater protection, HVAC shutdown, multi-storey sheltering, and pedestrian cordons.",
  },
  {
    topic: "PPC type codes",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "ppc",
      "structural ppc",
      "wildfire ppc",
      "splash suit",
      "gas tight",
      "type 1",
      "level a",
    ],
    description:
      "FRV Personal Protective Clothing (PPC) levels and chemical protective suit type codes for structural, wildfire, and hazmat incidents.",
  },
  {
    topic: "UPS",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "uninterruptible power supply",
      "battery room",
      "battery bank",
      "ups room",
      "ups system",
    ],
    description:
      "Uninterruptible Power Supply (UPS) rooms: dual electrical isolation risks, hydrogen/acid hazards, battery thermal runaway, and server room procedures.",
  },
  {
    topic: "Natural Gas SUVE",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "suve",
      "natural gas",
      "methane",
      "gas leak",
      "gas main",
      "shut off valve",
    ],
    description:
      "Natural gas emergency tactics using SUVE (Stop/Shutoff, Understand/Isolate, Ventilate, Evacuate), flammability range, and ignition control.",
  },
  {
    topic: "Section 54",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: ["section 54", "s54", "s.54", "sec 54"],
    description:
      "Fire Rescue Victoria Act 1958 Section 54 statutory inspection and compliance provisions.",
  },
  {
    topic: "Bomb threat",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "bomb threat",
      "suspicious package",
      "ied",
      "explosive",
      "mobile phone radio",
      "blast radius",
    ],
    description:
      "Bomb threat and suspicious package actions: VicPol control, RF/radio exclusion around suspected devices, safe distances, and non-disturbance.",
  },
  {
    topic: "Occurrence Book",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "occurrence book",
      "station occurrence",
      "oms 031",
      "logs and records",
      "contemporaneous notes",
    ],
    description:
      "OMS 031 Maintaining Logs and Records and Occurrence Book entries: accuracy, legal admissibility, contemporaneous notes, and corrections.",
  },
  {
    topic: "Emergency Information Container EIC",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "emergency information container",
      "eic",
      "manifest",
      "003 key",
      "site plan",
    ],
    description:
      "Emergency Information Container (EIC) location near main entrance, 003 key access, hazmat manifests, and site emergency plans.",
  },
  {
    topic: "Mobile Phones",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "mobile phone",
      "mobile phones",
      "personal device",
      "social media",
      "photography",
      "video recording",
    ],
    description:
      "FRV policy on personal mobile phone use on duty, confidentiality, incident scene photography restrictions, and social media conduct.",
  },
  {
    topic: "Full evacuation",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "full evacuation",
      "total evacuation",
      "staged evacuation",
      "assembly area",
    ],
    description:
      "OIC decision criteria and coordination with Chief Warden and VicPol when ordering a full building evacuation vs. staged evacuation.",
  },
  {
    topic: "Selling of Shifts",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "selling of shifts",
      "shift swap",
      "shift exchange",
      "selling shifts",
      "mutual exchange",
    ],
    description:
      "FRV Enterprise Agreement / HR rules regarding shift swaps, mutual exchanges, fatigue limits, and prohibition on selling shifts.",
  },
  {
    topic: "Stairwell Safety Officer",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "stairwell safety officer",
      "fire isolated stairwell",
      "fire stairwell",
      "stairwell control",
    ],
    description:
      "OMS 028 High Rise Key Functional Roles: Stairwell Safety Officer responsibilities for stairwell access, pressurisation/smoke monitoring, and evacuation separation.",
  },
  {
    topic: "Notice Military Leave",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "military leave",
      "defence reserve",
      "adf leave",
      "reserve leave",
    ],
    description:
      "Notice periods, eligibility, and approval procedures for military / ADF reserve leave under FRV HR policies and Enterprise Agreement.",
  },
  {
    topic: "Caught in Wildfire",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "caught in wildfire",
      "burnover",
      "burn-over",
      "crew protection",
      "deluge curtains",
      "entrapment",
    ],
    description:
      "Wildfire burnover / entrapment survival procedures, appliance cabin crew protection systems, radio Mayday, and heat shields.",
  },
  {
    topic: "Boilers actions",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "boiler",
      "boilers",
      "steam boiler",
      "pressure vessel",
      "gas boiler",
    ],
    description:
      "Industrial/commercial boiler room incident hazards: pressure vessel rupture risk, steam leaks, fuel isolation, and cooling precautions.",
  },
  {
    topic: "Cladding Considerations",
    probability: 17,
    isTrending: false,
    appearancesInLast6: 1,
    keywords: [
      "cladding",
      "acp",
      "aluminium composite",
      "external wall fire",
      "vertical fire spread",
    ],
    description:
      "Combustible external cladding (ACP) fire behaviour: rapid vertical/lateral spread, falling flaming debris, early escalation, and exterior/interior tactics.",
  },
] as const;

export const HIGH_YIELD_TOPICS = SMYRK_PROBABILITY_TOPICS.filter(
  (item) => item.probability >= HIGH_YIELD_THRESHOLD,
);
