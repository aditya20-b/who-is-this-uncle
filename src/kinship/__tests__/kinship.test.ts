import { afterEach, describe, expect, it } from "vitest";
import { KinshipEngine } from "../engine";
import { setDialect } from "../terms";
import { seedFamily } from "../../data/seed";
import type { FamilyData } from "../../domain/types";

afterEach(() => setDialect("brahmin")); // default; restore after any toggle test

const eng = new KinshipEngine(seedFamily);
const rel = (ego: string, alter: string) => eng.relationship(ego, alter);
const triple = (ego: string, alter: string) => {
  const r = rel(ego, alter);
  return [r.tamil.roman, r.english.generic, r.category] as const;
};

describe("lineal — Shankar's POV", () => {
  it("father (Narayanan) and mother (Gayathri)", () => {
    expect(triple("shankar", "dad")).toEqual(["Appa", "Father", "lineal"]);
    expect(triple("shankar", "mom")).toEqual(["Amma", "Mother", "lineal"]);
  });

  it("grandparents are thaatha/paatti; side appears only in the precise English", () => {
    expect(rel("shankar", "mgf").tamil.roman).toBe("Thaatha");
    expect(rel("shankar", "mgf").english.precise.toLowerCase()).toContain("maternal");
    expect(rel("shankar", "pgf").english.precise.toLowerCase()).toContain("paternal");
    expect(rel("shankar", "mgm").tamil.roman).toBe("Paatti");
  });

  it("maternal great-grandfather uses correct geminated Kollu- script", () => {
    expect(rel("shankar", "m_ggf").tamil.roman).toBe("Kollu-Thaatha");
    expect(rel("shankar", "m_ggf").tamil.script).toBe("கொள்ளுத்தாத்தா");
    expect(rel("shankar", "m_ggf").western).toBe("great-grandfather");
  });
});

describe("uncles & aunts — cross vs parallel + elder/younger", () => {
  it("mother's brother (Sundaram) => Maama (cross)", () => {
    expect(triple("shankar", "mbro")).toEqual(["Maama", "Uncle", "cross"]);
  });
  it("mother's elder sisters (all elder, since mom is youngest) => Periyamma", () => {
    expect(rel("shankar", "msis1").tamil.roman).toBe("Periyamma");
    expect(rel("shankar", "msis4").tamil.roman).toBe("Periyamma");
  });
  it("father's elder brother (Swaminathan) => Periyappa", () => {
    expect(rel("shankar", "peb").tamil.roman).toBe("Periyappa");
  });
  it("father's sister (Vatsala) => Atthai (cross)", () => {
    expect(triple("shankar", "psis")).toEqual(["Atthai", "Aunt", "cross"]);
  });

  // Shankar's sample family has no younger uncle/aunt (mom is youngest; dad has
  // only an elder brother), so the chithappa/chithi branch is covered with a
  // small synthetic fixture rather than fabricating Shankar's relatives.
  it("younger uncle/aunt => Chithappa / Chithi (synthetic)", () => {
    const fam: FamilyData = {
      rootEgoId: "e",
      persons: [
        { id: "pgf", name: "PGF", gender: "M" },
        { id: "pgm", name: "PGM", gender: "F", spouseIds: ["pgf"] },
        { id: "fa", name: "Father", gender: "M", fatherId: "pgf", motherId: "pgm", birthOrder: 1, birthYear: 1970 },
        { id: "faYB", name: "UncleY", gender: "M", fatherId: "pgf", motherId: "pgm", birthOrder: 2, birthYear: 1975 },
        { id: "mgf", name: "MGF", gender: "M" },
        { id: "mgm", name: "MGM", gender: "F", spouseIds: ["mgf"] },
        { id: "mo", name: "Mother", gender: "F", fatherId: "mgf", motherId: "mgm", birthOrder: 1, birthYear: 1972, spouseIds: ["fa"] },
        { id: "moYS", name: "AuntY", gender: "F", fatherId: "mgf", motherId: "mgm", birthOrder: 2, birthYear: 1978 },
        { id: "e", name: "Ego", gender: "M", fatherId: "fa", motherId: "mo", birthYear: 2000 },
      ],
    };
    const e2 = new KinshipEngine(fam);
    expect(e2.relationship("e", "faYB").tamil.roman).toBe("Chithappa");
    expect(e2.relationship("e", "moYS").tamil.roman).toBe("Chithi");
  });
});

describe("siblings & cousins — the crux", () => {
  it("HEADLINE: Shruti & Deepa (mom's eldest sister's daughters) => Akka (parallel, not marriageable)", () => {
    for (const id of ["c1_d1", "c1_d2"]) {
      const r = rel("shankar", id);
      expect(r.tamil.roman).toBe("Akka"); // both older than Shankar
      expect(r.category).toBe("parallel");
      expect(r.marriageable).toBe(false);
    }
  });

  it("mother's sister's sons => parallel cousins counted as brothers (annan/thambi by age)", () => {
    expect(rel("shankar", "c1_s1").tamil.roman).toBe("Annan"); // Aravind 1988, elder
    expect(rel("shankar", "c4_s2").tamil.roman).toBe("Thambi"); // Tarun 1999, younger
    expect(rel("shankar", "c1_s1").category).toBe("parallel");
    expect(rel("shankar", "c1_s1").marriageable).toBe(false);
  });

  it("father's elder brother's daughter (Anuradha) => parallel cousin, counted as elder sister", () => {
    const r = rel("shankar", "peb_d");
    expect(r.tamil.roman).toBe("Akka");
    expect(r.category).toBe("parallel");
    expect(r.marriageable).toBe(false);
  });

  it("father's sister's son (cross cousin) => Attan (paternal cross cousin), marriageable", () => {
    const r = rel("shankar", "psis_s");
    expect(r.tamil.roman).toBe("Attan"); // FZ son = attan (not machaan)
    expect(r.category).toBe("cross");
    expect(r.marriageable).toBe(true);
  });
});

describe("dialect packs (default + common)", () => {
  it("father's sister's son: default=Attan, common=Machaan", () => {
    setDialect("brahmin");
    expect(rel("shankar", "psis_s").tamil.roman).toBe("Attan");
    setDialect("common");
    expect(rel("shankar", "psis_s").tamil.roman).toBe("Machaan");
    setDialect("brahmin");
  });
  it("elder brother's wife: default=Manni, common=Anni (via father's brother's wife is parallel; use synthetic)", () => {
    const fam: FamilyData = {
      rootEgoId: "e",
      persons: [
        { id: "f", name: "F", gender: "M" },
        { id: "m", name: "M", gender: "F", spouseIds: ["f"] },
        { id: "e", name: "Ego", gender: "M", fatherId: "f", motherId: "m", birthOrder: 2 },
        { id: "bro", name: "Bro", gender: "M", fatherId: "f", motherId: "m", birthOrder: 1, spouseIds: ["bw"] },
        { id: "bw", name: "BroWife", gender: "F" },
      ],
    };
    const e2 = new KinshipEngine(fam);
    setDialect("brahmin");
    expect(e2.relationship("e", "bw").tamil.roman).toBe("Manni");
    setDialect("common");
    expect(e2.relationship("e", "bw").tamil.roman).toBe("Anni");
    setDialect("brahmin");
  });
});

describe("collateral one generation up via grandfather's brother (classificatory)", () => {
  it("grandfather's brother => Thaatha (granduncle), gen +2", () => {
    const r = rel("shankar", "mgf_bro");
    expect(r.tamil.roman).toBe("Thaatha");
    expect(r.generation).toBe(2);
    expect(r.english.generic.toLowerCase()).toContain("granduncle");
    expect(r.western).toBe("granduncle"); // not "great-granduncle"
  });

  it("grandfather's brother's son's son => grand-nephew direction stays correct", () => {
    // reciprocal sanity: from the granduncle's POV, ego is a grand-nephew (not great-)
    expect(rel("mgf_bro", "shankar").western).toBe("grandnephew");
  });
  it("grandfather's brother's son => classificatory Periyappa (relAge 'na' defaults to senior)", () => {
    const r = rel("shankar", "gb_s");
    expect(r.generation).toBe(1);
    expect(r.category).toBe("parallel");
    expect(r.tamil.roman).toBe("Periyappa"); // not Chithappa — senior default for unknown age
  });
});

describe("parent's spouse handling (contextual-add edge cases)", () => {
  it("your real father reads only as Father — no redundant in-law alternate", () => {
    const r = rel("shankar", "dad");
    expect(r.tamil.roman).toBe("Appa");
    expect(r.alternates).toBeUndefined();
  });

  it("a parent's spouse not wired as your parent reads as a (co-)parent, not 'no relation'", () => {
    const fam: FamilyData = {
      rootEgoId: "e",
      persons: [
        { id: "mom", name: "Mom", gender: "F", spouseIds: ["stepdad"] },
        { id: "stepdad", name: "Stepdad", gender: "M" },
        { id: "e", name: "Ego", gender: "M", motherId: "mom" },
      ],
    };
    const e2 = new KinshipEngine(fam);
    const r = e2.relationship("e", "stepdad");
    expect(r.known).toBe(true);
    expect(r.tamil.roman).toBe("Appa");
    expect(r.english.generic).toBe("Father");
  });
});

describe("default-dialect maternal-side cross cousins + child-in-law (synthetic — not in sample seed)", () => {
  // Shankar's maama (mbro) has no children, so mother's-brother's children
  // (ammanji/ammanga) and the son/daughter-in-law terms are covered synthetically.
  const fam: FamilyData = {
    rootEgoId: "e",
    persons: [
      { id: "gf", name: "GF", gender: "M" },
      { id: "gm", name: "GM", gender: "F", spouseIds: ["gf"] },
      { id: "mo", name: "Mom", gender: "F", fatherId: "gf", motherId: "gm", birthOrder: 2, spouseIds: ["fa"] },
      { id: "mb", name: "Maama", gender: "M", fatherId: "gf", motherId: "gm", birthOrder: 1, spouseIds: ["mbw"] },
      { id: "mbw", name: "MaamaWife", gender: "F" },
      { id: "fa", name: "Father", gender: "M" },
      { id: "mbs", name: "MBson", gender: "M", fatherId: "mb", motherId: "mbw", birthOrder: 1 },
      { id: "mbd", name: "MBdau", gender: "F", fatherId: "mb", motherId: "mbw", birthOrder: 2 },
      { id: "e", name: "Ego", gender: "M", fatherId: "fa", motherId: "mo", birthYear: 2000 },
      // ego's children + their spouses, to test son/daughter-in-law from ego's POV.
      { id: "eson", name: "ESon", gender: "M", fatherId: "e", spouseIds: ["edil"] },
      { id: "edau", name: "EDau", gender: "F", fatherId: "e", spouseIds: ["esil"] },
      { id: "edil", name: "DilWife", gender: "F" }, // son's wife
      { id: "esil", name: "SilHusb", gender: "M" }, // daughter's husband
    ],
  };
  const e2 = new KinshipEngine(fam);

  it("mother's brother's son => Ammanji; daughter => Ammanga (maternal cross)", () => {
    setDialect("brahmin");
    expect(e2.relationship("e", "mbs").tamil.roman).toBe("Ammanji");
    expect(e2.relationship("e", "mbd").tamil.roman).toBe("Ammanga");
    expect(e2.relationship("e", "mbs").marriageable).toBe(true);
    setDialect("common");
    expect(e2.relationship("e", "mbs").tamil.roman).toBe("Machaan"); // common collapses the side
    setDialect("brahmin");
  });

  it("son's wife => Maattuppenn; daughter's husband => Maappillai", () => {
    expect(e2.relationship("e", "edil").tamil.roman).toBe("Maattuppenn");
    expect(e2.relationship("e", "esil").tamil.roman).toBe("Maappillai");
  });
});

describe("POV switching changes the relationship", () => {
  it("Shankar->mom = Amma; mom->Shankar = Magan", () => {
    expect(rel("shankar", "mom").tamil.roman).toBe("Amma");
    expect(rel("mom", "shankar").tamil.roman).toBe("Magan");
  });
  it("maternal grandfather -> Shankar = Peran (grandson)", () => {
    expect(rel("mgf", "shankar").tamil.roman).toBe("Peran");
    expect(rel("mgf", "shankar").western).toBe("grandson");
  });
  it("parallel cousin reciprocity: Shruti -> Shankar = Thambi (younger brother)", () => {
    expect(rel("c1_d1", "shankar").tamil.roman).toBe("Thambi");
  });
  it("maama's POV: Sundaram -> Shankar = Marumagan (sister's son = cross nephew)", () => {
    const r = rel("mbro", "shankar");
    expect(r.tamil.roman).toBe("Marumagan");
    expect(r.category).toBe("cross");
  });
});

describe("affinal (marriage) relations from the sample family", () => {
  it("mother's brother's wife (Lalitha) => Maami", () => {
    expect(rel("shankar", "mbro_w").tamil.roman).toBe("Maami");
  });
  it("mother's elder sister's husband (Ganapathy) => Periyappa", () => {
    expect(rel("shankar", "msis1_h").tamil.roman).toBe("Periyappa");
  });
  it("father's elder brother's wife (Sushila) => Periyamma", () => {
    expect(rel("shankar", "peb_w").tamil.roman).toBe("Periyamma");
  });
  it("father's sister's husband (Gopalan) => Athimber", () => {
    expect(rel("shankar", "psis_h").tamil.roman).toBe("Athimber");
  });

  it("in-laws via spouse => Maamanaar / brother-in-law / Maithuni (synthetic, male ego)", () => {
    const fam: FamilyData = {
      rootEgoId: "e",
      persons: [
        { id: "wf", name: "WF", gender: "M" },
        { id: "wm", name: "WM", gender: "F", spouseIds: ["wf"] },
        { id: "w", name: "Wife", gender: "F", fatherId: "wf", motherId: "wm", birthOrder: 1, spouseIds: ["e"] },
        { id: "wb", name: "WBro", gender: "M", fatherId: "wf", motherId: "wm", birthOrder: 2 },
        { id: "ws", name: "WSis", gender: "F", fatherId: "wf", motherId: "wm", birthOrder: 3 },
        { id: "e", name: "Ego", gender: "M" },
      ],
    };
    const e2 = new KinshipEngine(fam);
    expect(e2.relationship("e", "wf").tamil.roman).toBe("Maamanaar"); // wife's father
    expect(e2.relationship("e", "wb").tamil.roman).toBe("Maithunan"); // wife's brother
    expect(e2.relationship("e", "ws").tamil.roman).toBe("Maithuni"); // wife's sister, male ego
  });
});

describe("alternates — two people related more than one way (G2)", () => {
  // Cross-cousin marriage: ego marries his maternal uncle's daughter, so her
  // brother is BOTH ego's cross cousin (blood) AND ego's wife's brother (affine).
  it("surfaces a second relationship under cross-cousin marriage", () => {
    const fam: FamilyData = {
      rootEgoId: "e",
      persons: [
        { id: "gpf", name: "GPF", gender: "M" },
        { id: "gpm", name: "GPM", gender: "F", spouseIds: ["gpf"] },
        { id: "mo", name: "Mom", gender: "F", fatherId: "gpf", motherId: "gpm", birthOrder: 2, spouseIds: ["fa"] },
        { id: "maama", name: "Maama", gender: "M", fatherId: "gpf", motherId: "gpm", birthOrder: 1, spouseIds: ["maw"] },
        { id: "maw", name: "MaamaWife", gender: "F" },
        { id: "fa", name: "Father", gender: "M" },
        { id: "w", name: "Wife", gender: "F", fatherId: "maama", motherId: "maw", birthOrder: 1, spouseIds: ["e"] },
        { id: "b", name: "WifeBro", gender: "M", fatherId: "maama", motherId: "maw", birthOrder: 2 },
        { id: "e", name: "Ego", gender: "M", fatherId: "fa", motherId: "mo" },
      ],
    };
    const e2 = new KinshipEngine(fam);
    const r = e2.relationship("e", "b");
    // Primary is the blood cross-cousin; the affine wife's-brother reading is an alternate.
    expect(r.category).toBe("cross");
    expect(r.alternates && r.alternates.length).toBeGreaterThanOrEqual(1);
    const allPrecise = [r.english.precise, ...(r.alternates ?? []).map((a) => a.english.precise)].join(" | ");
    expect(allPrecise.toLowerCase()).toContain("cross cousin");
    expect(allPrecise.toLowerCase()).toContain("brother-in-law");
  });
});

describe("robustness & invariants (not circular)", () => {
  const ids = seedFamily.persons.map((x) => x.id);

  it("never throws and always returns a non-empty term for every ordered pair", () => {
    for (const a of ids) {
      for (const b of ids) {
        const r = rel(a, b);
        expect(r.tamil.roman.length).toBeGreaterThan(0);
        expect(r.english.generic.length).toBeGreaterThan(0);
      }
    }
  });

  it("generation is antisymmetric for consanguineal pairs (semantic check)", () => {
    const blood = new Set(["lineal", "parallel", "cross"]);
    for (const a of ids) {
      for (const b of ids) {
        if (a === b) continue;
        const ab = rel(a, b);
        const ba = rel(b, a);
        if (blood.has(ab.category) && blood.has(ba.category)) {
          expect(ab.generation + ba.generation).toBe(0);
        }
      }
    }
  });

  it("self is always Naan", () => {
    for (const a of ids) expect(rel(a, a).tamil.roman).toBe("Naan");
  });
});
