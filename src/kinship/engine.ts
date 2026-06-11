import { FamilyGraph } from "../domain/family";
import type { FamilyData } from "../domain/types";
import { computeAllBlood, computeBlood, type BloodCoordinate } from "./coordinate";
import type { KinResult } from "./result";
import { resolveEnglishBlood, resolveTamilBlood, term, westernName, type TamilResolution } from "./terms";

/**
 * Top-level kinship engine: what does `ego` call `alter`?
 *
 * Resolution order: self -> spouse -> blood -> affinal (spouse-of-relative, or
 * relative-of-spouse) -> unrelated. Blood relationships are computed exactly;
 * affinal relationships are one marriage hop away and reuse the blood result of
 * the linking person, then map onto the corresponding Dravidian affine slot.
 */
export class KinshipEngine {
  readonly graph: FamilyGraph;

  constructor(data: FamilyData | FamilyGraph) {
    this.graph = data instanceof FamilyGraph ? data : new FamilyGraph(data);
  }

  /**
   * What does ego call alter? Returns the most salient relationship, with any
   * other valid relationships (cross-cousin marriage, double cousins, …)
   * attached as `alternates`, ordered by salience.
   */
  relationship(egoId: string, alterId: string): KinResult {
    const ranked = this.allRelationships(egoId, alterId);
    const primary = ranked[0];
    const rest = ranked.slice(1);
    return rest.length ? { ...primary, alternates: rest } : primary;
  }

  /**
   * Every distinct relationship from ego to alter, ranked by salience
   * (spouse > closest blood > affinal), de-duplicated by term + description.
   */
  allRelationships(egoId: string, alterId: string): KinResult[] {
    const g = this.graph;
    const alterSex = g.genderOf(alterId);

    if (egoId === alterId) {
      return [
        {
          egoId,
          alterId,
          known: true,
          category: "self",
          generation: 0,
          english: { generic: "Yourself", precise: "Yourself" },
          tamil: term("self"),
          western: "self",
          marriageable: false,
          confidence: "high",
        },
      ];
    }

    const scored: Array<{ salience: number; result: KinResult }> = [];

    // Direct spouse — most salient.
    if (g.areSpouses(egoId, alterId)) {
      scored.push({
        salience: 0,
        result: {
          egoId,
          alterId,
          known: true,
          category: "spouse",
          generation: 0,
          english: alterSex === "M" ? mirror("Husband") : mirror("Wife"),
          tamil: alterSex === "M" ? term("husband") : term("wife"),
          western: alterSex === "M" ? "husband" : "wife",
          marriageable: false,
          confidence: "high",
        },
      });
    }

    // All blood relationships (closest first).
    const bloods = computeAllBlood(g, egoId, alterId);
    for (const bc of bloods) {
      scored.push({ salience: 10 + bc.up + bc.down, result: this.buildBloodResult(egoId, alterId, bc) });
    }

    // Affinal: alter is the spouse of a blood relative of ego — only when alter
    // has NO blood tie. (A blood relative's spouse who is ALSO blood kin is
    // already covered by the blood reading; this avoids redundant in-law
    // alternates on parents, while still labelling a parent's spouse who isn't
    // wired as your parent as a (co-)parent rather than "no known relation".)
    if (!bloods.length) {
      const viaRelativeSpouse = this.affineSpouseOfRelative(egoId, alterId);
      if (viaRelativeSpouse)
        scored.push({ salience: 100 + Math.abs(viaRelativeSpouse.generation), result: viaRelativeSpouse });
    }

    // Affinal: alter is a blood relative of ego's spouse.
    const viaSpouse = this.affineRelativeOfSpouse(egoId, alterId);
    if (viaSpouse) scored.push({ salience: 100 + Math.abs(viaSpouse.generation), result: viaSpouse });

    if (!scored.length) {
      return [
        {
          egoId,
          alterId,
          known: false,
          category: "unrelated",
          generation: 0,
          english: mirror("No known relation"),
          tamil: { script: "—", roman: "—" },
          western: "no known relation",
          marriageable: false,
          confidence: "low",
        },
      ];
    }

    // Stable sort by salience, then de-duplicate by term + precise description.
    scored.sort((a, b) => a.salience - b.salience);
    const seen = new Set<string>();
    const out: KinResult[] = [];
    for (const { result } of scored) {
      const key = `${result.category}|${result.tamil.roman}|${result.english.precise}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(result);
    }
    return out;
  }

  private buildBloodResult(egoId: string, alterId: string, bc: BloodCoordinate): KinResult {
    const tamil = resolveTamilBlood(bc);
    const english = resolveEnglishBlood(bc);
    return {
      egoId,
      alterId,
      known: true,
      category: tamil.category,
      generation: bc.generation,
      english,
      tamil: tamil.term,
      western: westernName(bc, bc.alterSex),
      marriageable: tamil.marriageable,
      confidence:
        Math.abs(bc.generation) >= 3 || bc.up + bc.down >= 7 || bc.relAge === "unknown"
          ? "medium"
          : "high",
      debug: `up=${bc.up} down=${bc.down} cross=${bc.crossness} relAge=${bc.relAge} side=${bc.egoFirstStep ?? "-"}`,
    };
  }

  /** alter is the spouse of some blood relative B of ego. */
  private affineSpouseOfRelative(egoId: string, alterId: string): KinResult | null {
    const g = this.graph;
    let best: { linkId: string; bc: BloodCoordinate } | null = null;
    for (const linkId of g.spousesOf(alterId)) {
      if (linkId === egoId) continue;
      const bc = computeBlood(g, egoId, linkId);
      if (!bc) continue;
      if (!best || bc.up + bc.down < best.bc.up + best.bc.down) best = { linkId, bc };
    }
    if (!best) return null;

    const alterSex = g.genderOf(alterId);
    const link = resolveTamilBlood(best.bc); // term ego uses for the linking relative
    const m = mapSpouseOfRelative(best.bc, link, g.genderOf(egoId), alterSex);
    return {
      egoId,
      alterId,
      known: true,
      category: "affine",
      generation: best.bc.generation,
      english: { generic: m.generic, precise: m.precise },
      tamil: m.tamil,
      western: m.western,
      marriageable: false,
      confidence: m.confidence,
      debug: `spouse-of relative(${best.linkId}) gen=${best.bc.generation} cross=${best.bc.crossness}`,
    };
  }

  /** alter is a blood relative of ego's spouse. */
  private affineRelativeOfSpouse(egoId: string, alterId: string): KinResult | null {
    const g = this.graph;
    let best: { spouseId: string; bc: BloodCoordinate } | null = null;
    for (const spouseId of g.spousesOf(egoId)) {
      const bc = computeBlood(g, spouseId, alterId);
      if (!bc || bc.relation === "self") continue;
      if (!best || bc.up + bc.down < best.bc.up + best.bc.down) best = { spouseId, bc };
    }
    if (!best) return null;

    const egoSex = g.genderOf(egoId);
    const alterSex = g.genderOf(alterId);
    const m = mapRelativeOfSpouse(best.bc, egoSex, alterSex);
    return {
      egoId,
      alterId,
      known: true,
      category: "affine",
      generation: best.bc.generation,
      english: { generic: m.generic, precise: m.precise },
      tamil: m.tamil,
      western: m.western,
      marriageable: false,
      confidence: m.confidence,
      debug: `relative-of-spouse(${best.spouseId}) gen=${best.bc.generation} cross=${best.bc.crossness}`,
    };
  }
}

function mirror(s: string) {
  return { generic: s, precise: s };
}

interface AffineMap {
  generic: string;
  precise: string;
  tamil: { script: string; roman: string };
  western: string;
  confidence: "high" | "medium" | "low";
}

/** Map "alter = spouse of relative B" to an affine term (dialect-aware). */
function mapSpouseOfRelative(
  bc: BloodCoordinate,
  link: TamilResolution,
  egoSex: "M" | "F",
  alterSex: "M" | "F",
): AffineMap {
  const g = bc.generation;
  const elder = bc.relAge === "elder" || bc.relAge === "unknown";

  // Spouse of a DIRECT ANCESTOR = the corresponding (co-/step-)parent or grandparent
  // (your mother's husband is your father, not a cross relative).
  if (bc.relation === "ancestor") {
    if (g === 1)
      return alterSex === "M"
        ? aff("Father", `Spouse of your ${link.term.roman}`, term("father"), "father", "medium")
        : aff("Mother", `Spouse of your ${link.term.roman}`, term("mother"), "mother", "medium");
    return alterSex === "M"
      ? aff("Grandfather", "Spouse of your grandparent", term("grandfather"), "grandfather", "low")
      : aff("Grandmother", "Spouse of your grandparent", term("grandmother"), "grandmother", "low");
  }

  // Sibling / parallel cousin's spouse.
  if (g === 0 && bc.crossness === "parallel") {
    if (alterSex === "F") {
      // brother's wife
      return aff(
        "Sister-in-law",
        "Brother's wife (sister-in-law)",
        term(elder ? "elderBrotherWife" : "youngerBrotherWife"),
        "sister-in-law",
        "high",
      );
    }
    // sister's husband
    return aff("Brother-in-law", "Sister's husband (brother-in-law)", term("brotherInLawMaleEgo"), "brother-in-law", "high");
  }

  // Uncle/aunt generation spouse.
  if (g === 1) {
    if (bc.crossness === "parallel") {
      if (alterSex === "F")
        return aff("Aunt", "Uncle's wife (aunt)", term(elder ? "periyamma" : "chithi"), "aunt", "high");
      return aff("Uncle", "Aunt's husband (uncle)", term(elder ? "periyappa" : "chithappa"), "uncle", "high");
    }
    // cross: maama's wife => maami ; atthai's husband => athimber (default) / maama (common)
    if (alterSex === "F") return aff("Aunt", "Maternal uncle's wife (aunt)", term("maami"), "aunt", "high");
    return aff("Uncle", "Father's sister's husband (uncle)", term("fzHusband"), "uncle", "high");
  }

  // Child's spouse.
  if (g === -1) {
    if (alterSex === "F")
      return aff("Daughter-in-law", "Son's wife (daughter-in-law)", term("daughterInLaw"), "daughter-in-law", "high");
    return aff("Son-in-law", "Daughter's husband (son-in-law)", term("sonInLaw"), "son-in-law", "high");
  }

  // Cross cousin's spouse — same generation affine.
  if (g === 0 && bc.crossness === "cross") {
    return aff(
      "Cousin-in-law",
      "Cross cousin's spouse",
      term(alterSex === "M" ? "brotherInLawMaleEgo" : "sisterInLawWifeSide"),
      "cousin-in-law",
      "medium",
    );
  }

  // Fallback: "<relative>'s spouse".
  void egoSex;
  return {
    generic: "Relative (by marriage)",
    precise: `Spouse of your ${link.term.roman}`,
    tamil: link.term,
    western: "in-law",
    confidence: "low",
  };

  function aff(
    generic: string,
    precise: string,
    tamil: { script: string; roman: string },
    western: string,
    confidence: "high" | "medium" | "low",
  ): AffineMap {
    return { generic, precise, tamil, western, confidence };
  }
}

/** Map "alter = blood relative of ego's spouse" to an in-law term (ego's POV). */
function mapRelativeOfSpouse(
  bc: BloodCoordinate,
  egoSex: "M" | "F",
  alterSex: "M" | "F",
): AffineMap {
  const g = bc.generation;
  const elder = bc.relAge === "elder" || bc.relAge === "unknown";

  // Spouse's parents.
  if (bc.relation === "ancestor" && g === 1) {
    if (alterSex === "M")
      return aff("Father-in-law", "Spouse's father (father-in-law)", term("fatherInLaw"), "father-in-law", "high");
    return aff("Mother-in-law", "Spouse's mother (mother-in-law)", term("motherInLaw"), "mother-in-law", "high");
  }

  // Spouse's siblings and parallel cousins (classified alike). The term depends
  // on EGO's gender: a man's wife's brother is maithunan; a woman's husband's
  // brother is muthaar/kozhunthan; a woman's husband's sister is naathanaar.
  if (g === 0 && (bc.isSibling || bc.crossness === "parallel")) {
    if (alterSex === "M") {
      if (egoSex === "M")
        return aff("Brother-in-law", "Wife's brother (brother-in-law)", term("brotherInLawMaleEgo"), "brother-in-law", "high");
      return aff(
        "Brother-in-law",
        "Husband's brother (brother-in-law)",
        term(elder ? "husbandElderBrother" : "husbandYoungerBrother"),
        "brother-in-law",
        "high",
      );
    }
    if (egoSex === "M")
      return aff("Sister-in-law", "Wife's sister (sister-in-law)", term("sisterInLawWifeSide"), "sister-in-law", "high");
    return aff("Sister-in-law", "Husband's sister (sister-in-law)", term("sisterInLawHusbandSide"), "sister-in-law", "high");
  }

  // Spouse's cross cousin.
  if (g === 0 && bc.crossness === "cross") {
    return aff(
      "Cousin-in-law",
      "Spouse's cross cousin",
      term(alterSex === "M" ? "brotherInLawMaleEgo" : "sisterInLawWifeSide"),
      "cousin-in-law",
      "medium",
    );
  }

  // Spouse's uncle/aunt.
  if (g === 1) {
    if (alterSex === "M") return aff("Uncle", "Spouse's uncle", term("maama"), "uncle-in-law", "medium");
    return aff("Aunt", "Spouse's aunt", term("atthai"), "aunt-in-law", "medium");
  }

  // Spouse's grandparent (or higher ancestor).
  if (bc.relation === "ancestor" && g >= 2) {
    return aff(
      alterSex === "M" ? "Grandfather-in-law" : "Grandmother-in-law",
      "Spouse's grandparent",
      term(alterSex === "M" ? "grandfather" : "grandmother"),
      "grandparent-in-law",
      "medium",
    );
  }

  // Spouse's child or any descendant: NEVER invert to an "uncle" term — map to
  // child/grandchild terms by generation.
  if (g === -1) {
    return aff(
      alterSex === "M" ? "Stepson" : "Stepdaughter",
      "Spouse's child",
      term(alterSex === "M" ? "son" : "daughter"),
      alterSex === "M" ? "stepson" : "stepdaughter",
      "medium",
    );
  }
  if (g <= -2) {
    return aff(
      alterSex === "M" ? "Step-grandson" : "Step-granddaughter",
      "Spouse's grandchild",
      term(alterSex === "M" ? "grandson" : "granddaughter"),
      "step-grandchild",
      "low",
    );
  }

  return {
    generic: "Relative (by marriage)",
    precise: "Blood relative of your spouse",
    tamil: term(alterSex === "M" ? "maama" : "atthai"),
    western: "in-law",
    confidence: "low",
  };

  function aff(
    generic: string,
    precise: string,
    tamil: { script: string; roman: string },
    western: string,
    confidence: "high" | "medium" | "low",
  ): AffineMap {
    return { generic, precise, tamil, western, confidence };
  }
}
