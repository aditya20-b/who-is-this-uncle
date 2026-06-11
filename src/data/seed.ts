import type { FamilyData, Person } from "../domain/types";

/**
 * A fictional Tamil family — the demo dataset.
 *
 * Every name here is invented. The *shape* is deliberate: it's built to exercise
 * the whole kinship engine in one tree —
 *  - lineal ancestors all the way up to great-grandparents (thaatha → kollu-thaatha),
 *  - a maternal grand-uncle's branch (classificatory grandparents/uncles),
 *  - the mother's four elder sisters + one brother (parallel "periyamma" aunts
 *    vs the cross "maama" uncle),
 *  - both maternal cousin sets (parallel "annan/akka", counted as siblings),
 *  - and a paternal side with an atthai whose son is a marriageable cross cousin.
 *
 * Ego is "Shankar", the youngest in his generation. Swap this out for your own
 * family via the editor, import, or "Start fresh".
 */

const p = (
  id: string,
  name: string,
  gender: "M" | "F",
  extra: Partial<Person> = {},
): Person => ({ id, name, gender, ...extra });

export const seedFamily: FamilyData = {
  rootEgoId: "shankar",
  persons: [
    // ---------------- MATERNAL SIDE ----------------
    // Maternal great-grandparents (so the grandfather and his brother are siblings).
    p("m_ggf", "Venkataraman", "M", { birthYear: 1915 }),
    p("m_ggm", "Alamelu", "F", { birthYear: 1920, spouseIds: ["m_ggf"] }),

    // Maternal grandfather + his brother (children of the great-grandparents).
    p("mgf", "Srinivasan", "M", { fatherId: "m_ggf", motherId: "m_ggm", birthOrder: 1, birthYear: 1940 }),
    p("mgf_bro", "Mahadevan", "M", { fatherId: "m_ggf", motherId: "m_ggm", birthOrder: 2, birthYear: 1943 }),
    p("mgm", "Visalakshi", "F", { birthYear: 1945, spouseIds: ["mgf"] }),
    p("mgf_bro_w", "Kamakshi", "F", { birthYear: 1948, spouseIds: ["mgf_bro"] }),

    // Grand-uncle's children: 1 son + 4 daughters (classificatory cover).
    p("gb_d1", "Janaki", "F", { fatherId: "mgf_bro", motherId: "mgf_bro_w", birthOrder: 1, birthYear: 1966 }),
    p("gb_s", "Ramanathan", "M", { fatherId: "mgf_bro", motherId: "mgf_bro_w", birthOrder: 2, birthYear: 1968 }),
    p("gb_d2", "Rukmini", "F", { fatherId: "mgf_bro", motherId: "mgf_bro_w", birthOrder: 3, birthYear: 1970 }),
    p("gb_d3", "Gomathi", "F", { fatherId: "mgf_bro", motherId: "mgf_bro_w", birthOrder: 4, birthYear: 1972 }),
    p("gb_d4", "Sharada", "F", { fatherId: "mgf_bro", motherId: "mgf_bro_w", birthOrder: 5, birthYear: 1974 }),

    // Mother + her 5 siblings (children of mgf + mgm). Mother is the youngest.
    p("msis1", "Mythili", "F", { fatherId: "mgf", motherId: "mgm", birthOrder: 1, birthYear: 1965, spouseIds: ["msis1_h"] }),
    p("msis2", "Savitri", "F", { fatherId: "mgf", motherId: "mgm", birthOrder: 2, birthYear: 1968, spouseIds: ["msis2_h"] }),
    p("msis3", "Nirmala", "F", { fatherId: "mgf", motherId: "mgm", birthOrder: 3, birthYear: 1970, spouseIds: ["msis3_h"] }),
    p("msis4", "Padma", "F", { fatherId: "mgf", motherId: "mgm", birthOrder: 4, birthYear: 1973, spouseIds: ["msis4_h"] }),
    p("mbro", "Sundaram", "M", { fatherId: "mgf", motherId: "mgm", birthOrder: 5, birthYear: 1974, spouseIds: ["mbro_w"] }),
    p("mom", "Gayathri", "F", { fatherId: "mgf", motherId: "mgm", birthOrder: 6, birthYear: 1976, spouseIds: ["dad"] }),

    // Their spouses.
    p("msis1_h", "Ganapathy", "M", { birthYear: 1962 }),
    p("msis2_h", "Raghunathan", "M", { birthYear: 1965 }),
    p("msis3_h", "Venugopal", "M", { birthYear: 1967 }),
    p("msis4_h", "Krishnan", "M", { birthYear: 1970 }),
    p("mbro_w", "Lalitha", "F", { birthYear: 1976 }), // married, no children

    // Eldest sister's children: 2 sons + 2 daughters.
    p("c1_s1", "Aravind", "M", { fatherId: "msis1_h", motherId: "msis1", birthOrder: 1, birthYear: 1988 }),
    p("c1_d1", "Shruti", "F", { fatherId: "msis1_h", motherId: "msis1", birthOrder: 2, birthYear: 1990 }),
    p("c1_d2", "Deepa", "F", { fatherId: "msis1_h", motherId: "msis1", birthOrder: 3, birthYear: 1992 }),
    p("c1_s2", "Nikhil", "M", { fatherId: "msis1_h", motherId: "msis1", birthOrder: 4, birthYear: 1994 }),

    // The other three sisters: 2 sons each.
    p("c2_s1", "Praveen", "M", { fatherId: "msis2_h", motherId: "msis2", birthOrder: 1, birthYear: 1992 }),
    p("c2_s2", "Sriram", "M", { fatherId: "msis2_h", motherId: "msis2", birthOrder: 2, birthYear: 1995 }),
    p("c3_s1", "Vishnu", "M", { fatherId: "msis3_h", motherId: "msis3", birthOrder: 1, birthYear: 1994 }),
    p("c3_s2", "Gokul", "M", { fatherId: "msis3_h", motherId: "msis3", birthOrder: 2, birthYear: 1997 }),
    p("c4_s1", "Ashwin", "M", { fatherId: "msis4_h", motherId: "msis4", birthOrder: 1, birthYear: 1996 }),
    p("c4_s2", "Tarun", "M", { fatherId: "msis4_h", motherId: "msis4", birthOrder: 2, birthYear: 1999 }),

    // ---------------- PATERNAL SIDE ----------------
    // Paternal grandparents.
    p("pgf", "Ranganathan", "M", { birthYear: 1938 }),
    p("pgm", "Kausalya", "F", { birthYear: 1942, spouseIds: ["pgf"] }),

    // Father + his elder brother + his sister (the atthai).
    p("peb", "Swaminathan", "M", { fatherId: "pgf", motherId: "pgm", birthOrder: 1, birthYear: 1969, spouseIds: ["peb_w"] }),
    p("dad", "Narayanan", "M", { fatherId: "pgf", motherId: "pgm", birthOrder: 2, birthYear: 1972 }),
    p("psis", "Vatsala", "F", { fatherId: "pgf", motherId: "pgm", birthOrder: 3, birthYear: 1975, spouseIds: ["psis_h"] }),
    p("peb_w", "Sushila", "F", { birthYear: 1971 }),
    p("psis_h", "Gopalan", "M", { birthYear: 1972 }),

    // Father's brother's daughter (parallel cousin) + father's sister's son (cross cousin).
    p("peb_d", "Anuradha", "F", { fatherId: "peb", motherId: "peb_w", birthOrder: 1, birthYear: 1995 }),
    p("psis_s", "Madhavan", "M", { fatherId: "psis_h", motherId: "psis", birthOrder: 1, birthYear: 1999 }),

    // ---------------- EGO ----------------
    p("shankar", "Shankar", "M", { fatherId: "dad", motherId: "mom", birthOrder: 1, birthYear: 1998 }),
  ],
};
