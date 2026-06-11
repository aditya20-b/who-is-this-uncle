# Validation Log

Correctness for this engine is enforced by unit tests **and** independent
sub-agent audits at every major checkpoint. This log records what each audit
found, what was fixed, and what was deferred (with rationale).

## Checkpoint 1 — Core engine (consanguineal + spouse + one-hop affinal)

Three independent sub-agents ran against the engine + seed family, plus a fourth
auditing the tests themselves for bias.

### A. Adversarial engine-breaker — bugs found & status

| # | Severity | Finding | Status |
|---|----------|---------|--------|
| 1–3 | **Critical** | `mapRelativeOfSpouse` had no branch for descendants (g=-1/-2) or for spouse's parallel cousins (g=0 parallel), so a **step-son / wife's nephew resolved to "Maama" (uncle)** via a blind fallback. | **Fixed** — added g=-1 (stepson/daughter → magan/magal), g≤-2 (step-grandchild → peran/pethi), and g=0 parallel branches; fallback no longer inverts generation. |
| 4 | **Major** | `seniority()` compared `birthOrder` across **half-siblings** (different mothers), so an older half-uncle could be mislabelled chithappa instead of periyappa. | **Fixed** — `seniority()` now only trusts `birthOrder` when the two share *both* parents (`areFullSiblings`), else falls back to `birthYear`. |
| 5 | **Major** | `resolveTamilBlood` hardcoded `category="parallel"` for all gen ≥2/≤-2 collaterals, **discarding the real crossness** (a grandfather's sister is cross). | **Fixed** — gen ≥2/≤-2 now pass the actual crossness through. |
| 6 | **Major** | Two siblings with unknown ages both resolve to "Annan" (mutual-elder), a reciprocal impossibility. | **Mitigated** — default-to-senior is retained (culturally safest) but such results are now `confidence: "medium"`. Surfacing reciprocity in the UI is a known limitation (needs birth data). |

Confirmed **correct** by the breaker: cross/parallel parity at 2nd/3rd-cousin
depth, nephew/niece cross-vs-parallel, half-siblings forced parallel, deep Kollu-
ancestors, spouse>blood priority, anni/kozhunthiyaal elder/younger split.

### B. Tamil vocabulary verifier — script/mapping issues & status

| Finding | Status |
|---------|--------|
| `deepen()` concatenated கொள்ளு without gemination → **wrong script** கொள்ளுதாத்தா (should be கொள்ளுத்தாத்தா). | **Fixed** — added explicit `kolluThaatha/Paatti/Peran/Pethi` with correct gemination; deeper generations prepend extra units. |
| `anni` was applied to **husband's sister** in `mapRelativeOfSpouse` — wrong; that is *naathanaar*. | **Fixed** — spouse's sister now uses `maithuni` (male ego) / `naathanaar` (female ego). |
| Missing terms: naathanaar, maithuni, maithunan, machaal, mappillai, kollu-grandchild. | **Added** to `T`. |
| `machini` is dictionary-valid but `machaal` is the more colloquial female cross-cousin term; also ego-gender dependent. | **Deferred** — dialect/product decision (see Open Decisions G8). |
| All 32 core terms otherwise verified correct in script, romanization, and mapping. | ✔ |

### C. Logic-coverage auditor — gaps & status

| # | Gap | Decision |
|---|-----|----------|
| G1 | Co-brother (*sagalai*) and any **two-marriage-hop** affine (spouse's sibling's spouse) → "unrelated". | **Backlog** — add a second affine pass + `sagalai` term. |
| G2 | **Multiple paths** (cross-cousin marriage makes someone related two ways) → engine picks one arbitrarily, no salience, no alternates. | **Needs product decision** — see Open Decisions. |
| G3 | Half-sibling seniority (= breaker #4). | **Fixed.** |
| G4 | **Step-parent** labelled as aunt/uncle. | **Needs product decision** — model step-relations? |
| G5 | relAge default-to-elder not reflected in confidence. | **Fixed** (now medium). |
| G8 | `egoSex` is threaded into the coordinate but **not consumed** by the Tamil term layer (female-ego cross-cousin terms collapse). | **Needs product decision** — dialect choice. |

### D. Test-bias auditor — (running)

An independent agent is deriving the culturally-correct answer for each asserted
pair from first principles (without reading the engine) to catch circular/biased
assertions. Results to be appended here.

## Product/dialect decisions — RESOLVED (user)

- **G2 Multiple relationships → "primary + list the others".** Implemented:
  `KinResult.alternates[]`; `computeAllBlood` finds every distinct
  (up, down, crossness, generation) signature; `allRelationships` ranks
  spouse > closest blood > affinal and de-dupes. Tested with a cross-cousin-
  marriage fixture.
- **G4 Step/adoptive → do NOT model.** Biological + marriage only. (The
  generation-aware in-law fallback still prevents the old "step-son → Maama"
  inversion if such data ever appears.)
- **G8 Term precision → speaker-neutral, keep `machini`.** Female cross-cousin
  stays one neutral term regardless of speaker.
- **NEW — dialect: a regional dialect** where machaan/machini etc. are not used
  (attan, maittunan, …) becomes the DEFAULT term table; the common-Tamil pack is
  retained as
  an option. Research in progress; terms.ts will be refactored into swappable
  packs (no engine logic change — only term VALUES differ).

## Checkpoint 2 — real seed + alternates + invariants

- Seed built as a fictional Tamil family designed to exercise every
  branch of the engine (mother youngest of 6: 4 sisters each with 2 sons, the
  eldest also with 2 daughters; one brother married with no children; a maternal
  grand-uncle with 1 son + 4 daughters; a paternal side with an elder uncle and
  an atthai whose son is a marriageable cross cousin). See `seed.ts`.
- Test suite rewritten to the real ids using the bias-auditor's independently
  derived correct answers (not the engine's output), plus: a reciprocity
  invariant (generation antisymmetry across all consanguineal pairs), self-
  consistency, younger-uncle/in-law/alternates synthetic fixtures. 27/27 green.
- Test-bias audit result: **0 culturally-wrong assertions**; the previously weak
  "never throws" sweep is now backed by semantic invariants.

## Checkpoint 3 — post-refactor re-validation (engine, traversal, dialect, tests)

Two independent sub-agents (49 adversarial probes + a dialect/test-integrity
audit) re-checked everything after the alternates + dialect-pack + ego-gender
refactor.

- **Engine/traversal:** verified correct — multi-path `computeAllBlood` dedup +
  ranking, the default dialect's cross-cousin SIDE distinction (attan vs ammanji, athanga
  vs ammanga via egoFirstStep), ego-gender affines (muthaar/kozhunthan/
  naathanaar for a woman; maithunan/maithuni for a man), and all round-1
  regressions. **One MINOR bug found & fixed:** `relAge === "na"` (classificatory
  uncle via up>=3) defaulted to chithappa instead of the senior periyappa.
- **Dialect/tests:** every default-dialect term verified against scholarship; all packs
  complete; **0 wrong test assertions**. Coverage holes filled with synthetic
  tests for ammanji/ammanga (maternal cross cousins — absent from real seed
  since maama has no children) and maappillai/maattuppenn (child-in-law).
- **Flagged for native confirmation (not changed):** `muthaar` (husband's elder
  brother) may be a regionalism vs broader `moothaar`. `extraKollu`
  for 5+ generations omits recursive sandhi (extremely rare; untested).
- Result: **31/31 tests green, typecheck clean.** Engine considered correct for
  all standard cases. Cleared to build the frontend.

## Standing validation method

Every future checkpoint re-runs: (1) the Vitest suite, (2) an adversarial
breaker, (3) a vocabulary verifier for any new terms, and (4) a test-bias audit
when assertions change. New seed cases must cover the previously-uncovered:
female ego, half-siblings, step-relations, two-way-related pairs, missing-age
fallback.
