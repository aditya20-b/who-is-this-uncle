export interface TamilTerm {
  /** Tamil script — the source of truth. */
  script: string;
  /** Readable romanization. */
  roman: string;
}

export type KinCategory =
  | "self"
  | "spouse"
  | "lineal"
  | "parallel"
  | "cross"
  | "affine"
  | "unrelated";

export interface KinResult {
  egoId: string;
  alterId: string;
  /** False only when no relationship could be computed. */
  known: boolean;
  category: KinCategory;
  /** Alter's generation relative to ego (+ older, - younger). */
  generation: number;
  english: {
    /** Clean label for the card, e.g. "Uncle". */
    generic: string;
    /** Full disambiguation, e.g. "Father's younger brother (paternal uncle)". */
    precise: string;
  };
  tamil: TamilTerm;
  /** Western genealogical name, e.g. "first cousin once removed". */
  western: string;
  /** Cross-cousin / affinal slots that the Dravidian system treats as marriageable. */
  marriageable: boolean;
  /** How sure we are — affinal/deep classificatory cases are lower. */
  confidence: "high" | "medium" | "low";
  /** Human-readable derivation, for debugging/validation. */
  debug?: string;
  /**
   * Other valid ways ego and alter are related (e.g. under cross-cousin
   * marriage someone can be both your cross cousin AND your wife's brother).
   * The most salient relationship is the top-level result; these are the rest,
   * ordered by salience. Never nested (alternates have no alternates).
   */
  alternates?: KinResult[];
}
