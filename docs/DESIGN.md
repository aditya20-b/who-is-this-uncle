# Design & Decisions — "Who Is This Uncle"

A living record of architecture decisions and the reasoning behind them. Update
this whenever a non-obvious choice is made.

## 1. Goal

Given a family, pick any person as the **ego** (point of view) and compute what
ego should call any other person, in **English** (a clean generic label + a
precise disambiguated one) and **Tamil** (script + romanization), then visualize
it. The hard, differentiated part is the **Tamil/Dravidian naming engine**.

## 2. Why a hand-rolled engine (not a library)

Due diligence (see `docs/RESEARCH.md`) confirmed **no library anywhere** maps a
relationship to Tamil/Dravidian kin terms with cross/parallel + elder/younger
correctness. The two closest candidates were rejected:

- **Gramps** (mature, GPL'd genealogy app): its relationship engine is
  **GPLv2+** — a web app ships JS to every browser, which is "distribution" and
  would virally relicense our whole product. Worse, its path representation
  **discards birth order**, so it structurally cannot tell elder from younger
  (its one language needing this, Hungarian, has the code sitting dead). Tamil
  needs elder/younger everywhere (periyappa vs chithappa).
- **kinship-explorer-app**: an abandoned 2018 GPL Unity toy with no graph, no
  traversal, no classifier.

Algorithms are not copyrightable, so we **borrow Gramps' proven design** (two
ancestor maps → common-ancestor intersection → per-link path codes → a pluggable
term layer) and reimplement clean-room in TypeScript, **adding** the birth-order
threading Gramps lacks.

## 3. Stack

TypeScript + React + Vite (web, desktop-first, mobile-friendly), local-first
(JSON + browser storage; cloud later). Visualization (Phase 2): radial
ego-centric SVG with D3 for layout math. All dependencies are added via CLI; no
hand-edited config files.

## 4. Data model (`src/domain`)

Person carries `fatherId`/`motherId` (direct parent links — simpler than a
union/family node and still handles half-siblings and single parents), optional
`spouseIds`, and crucially **`gender` + `birthOrder`** (and/or `birthYear`).
These last two are mandatory for Dravidian terms and are exactly what Western
tools omit. `FamilyGraph` builds child/spouse indexes and exposes traversal
(`ancestors`, `siblingsOf`, `seniority`).

## 5. The kinship engine (`src/kinship`) — the pipeline

1. **`computeBlood`** (`coordinate.ts`): walk ancestor maps from ego and alter,
   find the lowest common ancestor (apex). Produce a language-independent
   **`BloodCoordinate`**: `up`/`down` generations, `generation = up - down`,
   `alterSex`, `egoSex`, `crossness`, `relAge` (elder/younger), and the
   paternal/maternal side.
2. **Crossness** is the Dravidian crux and reduces to one comparison: the two
   "apex children" (the linking siblings, c1 on ego's branch, c2 on alter's) —
   **same sex ⇒ parallel** (your own lineage: sibling/parent terms,
   unmarriageable), **opposite sex ⇒ cross** (maama/atthai side, marriageable).
   Special case: ego's *own* siblings are forced parallel (a brother/sister pair
   is opposite-sex but is not "cross" — it's just siblings).
3. **`relAge`**: for uncles/aunts compare the uncle/aunt against ego's parent
   (birth order); for siblings/cousins compare ages. Drives periyappa vs
   chithappa, annan vs thambi.
4. **Term resolution** (`terms.ts`): a pure function from `BloodCoordinate` to a
   term, via **data-only tables**. English yields a clean `generic` ("Uncle")
   and a `precise` ("Father's younger brother (paternal uncle)"). Tamil yields
   script + romanization and **never carries maternal/paternal** (Tamil simply
   doesn't — it's *chithappa* regardless of side).
5. **Classificatory extension**: the system never dead-ends. Any arbitrarily
   long path collapses to one of ~20 core terms; distant grandparent-level
   relatives extend to thaatha/paatti, deeper ones get a "Kollu-" prefix. When
   birth order is unknown we fall back to age, then to the senior/respectful
   default.

## 6. Consanguineal vs **Affinal** — and what "affine" means here

Two kinds of kin:

- **Consanguineal** = related by **blood** (parents, siblings, cousins,
  uncles…). Computed exactly by the pipeline above.
- **Affinal** = related by **marriage** (in-laws, spouse's relatives, relatives'
  spouses). In the code this is the `AffineMap` / `affine*` logic in
  `engine.ts`.

> ⚠️ **Terminology note:** "affine/affinal" here is the **anthropology** term for
> *marriage-based kin* — the standard counterpart to *consanguineal*. It is **not**
> an *affine transformation* (the linear-algebra / geometry sense: `y = Ax + b`,
> matrices, rotations). There are no matrices and no coordinate transforms in the
> kinship engine. We chose the word because it is the precise, conventional
> kinship term and it keeps our model aligned with the scholarship (Trautmann,
> Dumont) we validate against.

**Why a *lookup map* for affines rather than an algebra/transformation?** The
Dravidian system has a beautiful regularity — *affines occupy the same structural
slots as cross-kin* (your mother's brother is also your father-in-law; both are
*maama*). So we don't need a separate algebra: we resolve the affine by

1. finding the **one marriage hop** that connects ego and alter (alter is the
   spouse of a blood relative B, **or** alter is a blood relative of ego's
   spouse),
2. computing the **blood** coordinate of the linking person (reusing the exact
   same consanguineal engine), and
3. **mapping** that blood relation + the sexes onto the corresponding affine term
   (brother's wife ⇒ *anni*; maama's wife ⇒ *maami*; wife's father ⇒ *maamanaar*).

This keeps one source of truth (the blood engine) and expresses affinity as a
thin, auditable mapping table rather than a parallel rule system. Affine results
carry a `confidence` flag (high for the common cases, lower for exotic ones) so
the UI and validators can flag uncertain mappings. A future, more formal option
is a full **kin-term algebra** (KAES-style term products); we deliberately defer
that — the lookup map covers the real cases at a fraction of the complexity.

## 7. Validation strategy

This problem is easy to get subtly wrong, so correctness is enforced two ways,
**at every major checkpoint**:

- **Unit tests** (`src/kinship/__tests__`): assert exact terms for every
  relationship in the seed family, both directions (POV switches), plus a
  "never throws / always returns a term" sweep over all ordered pairs.
- **Adversarial sub-agents**: independent agents that (a) try to *break* the
  engine with pathological inputs, (b) audit logic coverage for missing cases,
  and (c) verify every hardcoded Tamil term (script, romanization, and
  relationship mapping) against dictionaries/scholarship. Findings are recorded
  in `docs/VALIDATION.md`.

## 8. Known limitations / open questions

- Parallel-cousin elder/younger is computed from **actual age**; strict custom
  sometimes derives it from the *parent's* seniority. Flagged for review.
- Female-ego cross-cousin terms and some co-sibling-in-law terms
  (sagalai/orupadi) are best-effort; pending vocabulary verification.
- Term table is currently one Tamil dialect; structured for swappable
  regional dialect packs later.
