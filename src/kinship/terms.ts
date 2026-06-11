import type { Gender } from "../domain/types";
import type { BloodCoordinate } from "./coordinate";
import type { KinCategory, TamilTerm } from "./result";

/**
 * Tamil terms are organised as DIALECT PACKS. The engine's classification logic
 * is dialect-independent; it computes a semantic SLOT (e.g. "father's sister's
 * son", "elder brother's wife") and the active pack supplies the actual term.
 * This is why the default dialect — where machaan/machini are NOT used
 * (attan/ammanji/maithunan instead) — is just a different value table, not a
 * code change. The `brahmin` pack is the default; common/colloquial Tamil is
 * the alternative.
 *
 * Cross-cousin terms differ by SIDE: father's-sister's child (attan/athanga) vs
 * mother's-brother's child (ammanji/ammanga). The engine knows the side from the
 * coordinate's egoFirstStep, so it can pick the right term.
 */

export type Slot =
  | "father" | "mother" | "grandfather" | "grandmother"
  | "kolluGrandfather" | "kolluGrandmother" | "kolluGrandson" | "kolluGranddaughter"
  | "periyappa" | "chithappa" | "periyamma" | "chithi"
  | "maama" | "maami" | "atthai"
  | "elderBrother" | "youngerBrother" | "elderSister" | "youngerSister"
  | "crossCousinMalePaternal" | "crossCousinMaleMaternal"
  | "crossCousinFemalePaternal" | "crossCousinFemaleMaternal"
  | "son" | "daughter" | "crossNephew" | "crossNiece"
  | "grandson" | "granddaughter"
  | "husband" | "wife"
  | "fatherInLaw" | "motherInLaw"
  | "brotherInLawMaleEgo" | "husbandElderBrother" | "husbandYoungerBrother"
  | "sisterInLawWifeSide" | "sisterInLawHusbandSide"
  | "elderBrotherWife" | "youngerBrotherWife"
  | "fzHusband" | "sonInLaw" | "daughterInLaw"
  | "self";

export type DialectId = "brahmin" | "common";

// Slots shared by both dialects (kept in one place to avoid duplication).
const SHARED = {
  father: { script: "அப்பா", roman: "Appa" },
  mother: { script: "அம்மா", roman: "Amma" },
  grandfather: { script: "தாத்தா", roman: "Thaatha" },
  grandmother: { script: "பாட்டி", roman: "Paatti" },
  kolluGrandfather: { script: "கொள்ளுத்தாத்தா", roman: "Kollu-Thaatha" },
  kolluGrandmother: { script: "கொள்ளுப்பாட்டி", roman: "Kollu-Paatti" },
  kolluGrandson: { script: "கொள்ளுப்பேரன்", roman: "Kollu-Peran" },
  kolluGranddaughter: { script: "கொள்ளுப்பேத்தி", roman: "Kollu-Pethi" },
  periyappa: { script: "பெரியப்பா", roman: "Periyappa" },
  chithappa: { script: "சித்தப்பா", roman: "Chithappa" },
  periyamma: { script: "பெரியம்மா", roman: "Periyamma" },
  chithi: { script: "சித்தி", roman: "Chithi" },
  maama: { script: "மாமா", roman: "Maama" },
  maami: { script: "மாமி", roman: "Maami" },
  atthai: { script: "அத்தை", roman: "Atthai" },
  elderBrother: { script: "அண்ணன்", roman: "Annan" },
  youngerBrother: { script: "தம்பி", roman: "Thambi" },
  elderSister: { script: "அக்கா", roman: "Akka" },
  youngerSister: { script: "தங்கை", roman: "Thangai" },
  son: { script: "மகன்", roman: "Magan" },
  daughter: { script: "மகள்", roman: "Magal" },
  crossNephew: { script: "மருமகன்", roman: "Marumagan" },
  crossNiece: { script: "மருமகள்", roman: "Marumagal" },
  grandson: { script: "பேரன்", roman: "Peran" },
  granddaughter: { script: "பேத்தி", roman: "Pethi" },
  husband: { script: "கணவன்", roman: "Kanavan" },
  wife: { script: "மனைவி", roman: "Manaivi" },
  fatherInLaw: { script: "மாமனார்", roman: "Maamanaar" },
  motherInLaw: { script: "மாமியார்", roman: "Maamiyaar" },
  husbandYoungerBrother: { script: "கொழுந்தன்", roman: "Kozhunthan" },
  sisterInLawHusbandSide: { script: "நாத்தனார்", roman: "Naathanaar" },
  youngerBrotherWife: { script: "கொழுந்தியாள்", roman: "Kozhunthiyaal" },
  self: { script: "நான்", roman: "Naan" },
} satisfies Partial<Record<Slot, TamilTerm>>;

const brahmin: Record<Slot, TamilTerm> = {
  ...SHARED,
  crossCousinMalePaternal: { script: "அத்தான்", roman: "Attan" }, // father's sister's son
  crossCousinMaleMaternal: { script: "அம்மாஞ்சி", roman: "Ammanji" }, // mother's brother's son
  crossCousinFemalePaternal: { script: "அத்தங்கா", roman: "Athanga" }, // father's sister's daughter
  crossCousinFemaleMaternal: { script: "அம்மங்கா", roman: "Ammanga" }, // mother's brother's daughter
  brotherInLawMaleEgo: { script: "மைத்துனன்", roman: "Maithunan" },
  husbandElderBrother: { script: "முதார்", roman: "Muthaar" },
  sisterInLawWifeSide: { script: "மைத்துனி", roman: "Maithuni" },
  elderBrotherWife: { script: "மண்ணி", roman: "Manni" },
  fzHusband: { script: "அத்திம்பர்", roman: "Athimber" },
  sonInLaw: { script: "மாப்பிள்ளை", roman: "Maappillai" },
  daughterInLaw: { script: "மாட்டுப்பெண்", roman: "Maattuppenn" },
};

const common: Record<Slot, TamilTerm> = {
  ...SHARED,
  crossCousinMalePaternal: { script: "மச்சான்", roman: "Machaan" },
  crossCousinMaleMaternal: { script: "மச்சான்", roman: "Machaan" },
  crossCousinFemalePaternal: { script: "மச்சினி", roman: "Machini" },
  crossCousinFemaleMaternal: { script: "மச்சினி", roman: "Machini" },
  brotherInLawMaleEgo: { script: "மச்சான்", roman: "Machaan" },
  husbandElderBrother: { script: "மூத்தார்", roman: "Moothaar" },
  sisterInLawWifeSide: { script: "மச்சினி", roman: "Machini" },
  elderBrotherWife: { script: "அண்ணி", roman: "Anni" },
  fzHusband: { script: "மாமா", roman: "Maama" },
  sonInLaw: { script: "மருமகன்", roman: "Marumagan" },
  daughterInLaw: { script: "மருமகள்", roman: "Marumagal" },
};

const PACKS: Record<DialectId, Record<Slot, TamilTerm>> = { brahmin, common };

let activeDialect: DialectId = "brahmin";
export const setDialect = (d: DialectId): void => {
  activeDialect = d;
};
export const getDialect = (): DialectId => activeDialect;

/** Term for a semantic slot in the active dialect. */
export const term = (slot: Slot): TamilTerm => PACKS[activeDialect][slot];

/** Prepend additional "Kollu" units for generations beyond great-grand (rare). */
function extraKollu(base: TamilTerm, extra: number): TamilTerm {
  if (extra <= 0) return base;
  return {
    script: "கொள்ளு".repeat(extra) + base.script,
    roman: "Kollu-".repeat(extra) + base.roman,
  };
}

function ancestorTamil(male: boolean, g: number): TamilTerm {
  if (g === 1) return term(male ? "father" : "mother");
  if (g === 2) return term(male ? "grandfather" : "grandmother");
  return extraKollu(term(male ? "kolluGrandfather" : "kolluGrandmother"), g - 3);
}

function descendantTamil(male: boolean, g: number): TamilTerm {
  if (g === -1) return term(male ? "son" : "daughter");
  if (g === -2) return term(male ? "grandson" : "granddaughter");
  return extraKollu(term(male ? "kolluGrandson" : "kolluGranddaughter"), -g - 3);
}

export interface TamilResolution {
  term: TamilTerm;
  category: KinCategory;
  marriageable: boolean;
}

/** Map a structural blood coordinate to a Tamil term in the active dialect. */
export function resolveTamilBlood(c: BloodCoordinate): TamilResolution {
  const { generation: g, alterSex, crossness, relAge } = c;
  const male = alterSex === "M";
  // Default to the senior/respectful form when age is elder, unknown, OR not
  // applicable ("na" — e.g. a classificatory uncle reached via up>=3, where the
  // exact birth order along the chain isn't computed). Calling a senior relative
  // by the junior term (chithappa) would be the wrong default.
  const elderDefault = relAge === "elder" || relAge === "unknown" || relAge === "na";
  const paternal = c.egoFirstStep === "father";

  if (c.relation === "self") return { term: term("self"), category: "self", marriageable: false };

  if (c.relation === "ancestor") return cat(ancestorTamil(male, g), "lineal");
  if (c.relation === "descendant") return cat(descendantTamil(male, g), "lineal");

  // Collateral.
  if (g === 0) {
    if (crossness === "parallel") {
      // Siblings and parallel cousins share sibling terms, chosen by age.
      const slot: Slot = male
        ? elderDefault ? "elderBrother" : "youngerBrother"
        : elderDefault ? "elderSister" : "youngerSister";
      return { term: term(slot), category: "parallel", marriageable: false };
    }
    // Cross cousins — marriageable; the default dialect distinguishes the side.
    const slot: Slot = male
      ? paternal ? "crossCousinMalePaternal" : "crossCousinMaleMaternal"
      : paternal ? "crossCousinFemalePaternal" : "crossCousinFemaleMaternal";
    return { term: term(slot), category: "cross", marriageable: true };
  }

  if (g === 1) {
    if (crossness === "parallel") {
      const slot: Slot = male
        ? elderDefault ? "periyappa" : "chithappa"
        : elderDefault ? "periyamma" : "chithi";
      return { term: term(slot), category: "parallel", marriageable: false };
    }
    return { term: term(male ? "maama" : "atthai"), category: "cross", marriageable: false };
  }

  if (g === -1) {
    // Parallel (same-sex sibling's child) is counted as one's own child; cross
    // (opposite-sex sibling's child) is the marumagan/marumagal niece/nephew.
    if (crossness === "parallel")
      return { term: term(male ? "son" : "daughter"), category: "parallel", marriageable: false };
    return { term: term(male ? "crossNephew" : "crossNiece"), category: "cross", marriageable: true };
  }

  // Grandparent-/grandchild-level collaterals: classificatory extension to the
  // lineal terms, preserving the actual crossness in the category.
  const collateralCat: KinCategory = crossness === "cross" ? "cross" : "parallel";
  if (g >= 2) return cat(ancestorTamil(male, g), collateralCat);
  if (g <= -2) return cat(descendantTamil(male, g), collateralCat);
  return cat(term(male ? "grandfather" : "grandmother"), collateralCat);

  function cat(t: TamilTerm, category: KinCategory): TamilResolution {
    return { term: t, category, marriageable: false };
  }
}

// ---------------------------------------------------------------------------
// English: clean generic label + precise disambiguated label. (Dialect-free.)
// ---------------------------------------------------------------------------

function greats(n: number, base: string): string {
  return "great-".repeat(Math.max(0, n)) + base;
}

export interface EnglishResolution {
  generic: string;
  precise: string;
}

export function resolveEnglishBlood(c: BloodCoordinate): EnglishResolution {
  const { generation: g, alterSex, crossness, relAge } = c;
  const male = alterSex === "M";
  const side = c.egoFirstStep === "father" ? "paternal" : c.egoFirstStep === "mother" ? "maternal" : "";
  const age = relAge === "elder" ? "elder" : relAge === "younger" ? "younger" : "";

  if (c.relation === "self") return { generic: "Yourself", precise: "Yourself" };

  if (c.relation === "ancestor") {
    if (g === 1) return mirror(male ? "Father" : "Mother");
    const base = male ? "Grandfather" : "Grandmother";
    const label = g === 2 ? base : greats(g - 2, base);
    return { generic: label, precise: side ? `${cap(side)} ${label.toLowerCase()}` : label };
  }

  if (c.relation === "descendant") {
    if (g === -1) return mirror(male ? "Son" : "Daughter");
    const base = male ? "Grandson" : "Granddaughter";
    const label = g === -2 ? base : greats(-g - 2, base);
    return mirror(label);
  }

  // Collateral.
  if (g === 0) {
    if (crossness === "parallel") {
      if (c.isSibling) {
        const b = male ? "Brother" : "Sister";
        return { generic: b, precise: age ? `${cap(age)} ${b.toLowerCase()}` : b };
      }
      const b = male ? "Cousin-brother" : "Cousin-sister";
      return { generic: "Cousin", precise: `Parallel cousin (${age || "same generation"}), counted as ${b.toLowerCase()}` };
    }
    return { generic: "Cousin", precise: `Cross cousin${side ? ` (${side} side)` : ""} — marriageable in Dravidian custom` };
  }

  if (g === 1) {
    const base = male ? "Uncle" : "Aunt";
    if (crossness === "parallel") {
      const desc = male
        ? `Father's/mother's ${age || ""} brother`.replace("  ", " ")
        : `Mother's/father's ${age || ""} sister`.replace("  ", " ");
      const precise = side
        ? `${cap(side)} ${base.toLowerCase()}${age ? ` (${age})` : ""} — ${desc.trim()}`
        : base;
      return { generic: base, precise };
    }
    const precise = male
      ? "Maternal uncle / father's sister's husband (cross)"
      : "Father's sister / maternal uncle's wife (cross)";
    return { generic: base, precise };
  }

  if (g === -1) {
    const base = male ? "Nephew" : "Niece";
    const kind = crossness === "parallel" ? "parallel (counted as own child)" : "cross";
    return { generic: base, precise: `${base} — ${kind}` };
  }

  if (g >= 2) {
    const base = male ? "Granduncle" : "Grandaunt";
    const label = g === 2 ? base : greats(g - 2, base);
    return mirror(label);
  }
  if (g <= -2) {
    const base = male ? "Grandnephew" : "Grandniece";
    const label = g === -2 ? base : greats(-g - 2, base);
    return mirror(label);
  }

  return mirror("Relative");

  function mirror(s: string): EnglishResolution {
    return { generic: s, precise: s };
  }
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// Western genealogical naming (cousin degree + removal). (Dialect-free.)
// ---------------------------------------------------------------------------

const ORD = ["zeroth", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];
function ordinal(n: number): string {
  return ORD[n] ?? `${n}th`;
}

export function westernName(c: BloodCoordinate, alterSex: Gender): string {
  const male = alterSex === "M";
  if (c.relation === "self") return "self";
  if (c.relation === "ancestor") {
    if (c.up === 1) return male ? "father" : "mother";
    return greats(c.up - 2, male ? "grandfather" : "grandmother");
  }
  if (c.relation === "descendant") {
    if (c.down === 1) return male ? "son" : "daughter";
    return greats(c.down - 2, male ? "grandson" : "granddaughter");
  }
  const { up, down } = c;
  if (up === 1 && down === 1) return male ? "brother" : "sister";
  if (up === 1) {
    if (down === 2) return male ? "nephew" : "niece";
    return greats(down - 3, male ? "grandnephew" : "grandniece");
  }
  if (down === 1) {
    if (up === 2) return male ? "uncle" : "aunt";
    return greats(up - 3, male ? "granduncle" : "grandaunt");
  }
  const degree = Math.min(up, down) - 1;
  const removal = Math.abs(up - down);
  let s = `${ordinal(degree)} cousin`;
  if (removal === 1) s += " once removed";
  else if (removal === 2) s += " twice removed";
  else if (removal >= 3) s += ` ${removal} times removed`;
  return s;
}
