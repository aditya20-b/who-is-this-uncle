# Who Is This Uncle? · யார் இந்த மாமா?

A tool for navigating Tamil kinship. Pick any person as the reference point; it
computes the precise term of address for every other relative — in English and
Tamil (script + romanisation) — and renders the family as an interactive tree you
can re-root on anyone.

## Overview

Tamil kinship is classificatory: a relative's term is fixed by four dimensions —
generation, sex, relative age, and cross vs. parallel descent — not by a coarse
English label such as "cousin". Your mother's sister's children, for instance, are
classified as siblings and are not marriageable, while your mother's brother's
children fall into a separate, traditionally marriageable category. The same
English word maps to opposite relationships.

Because the correct term depends on the structure of the family between two
people, it cannot be produced from a fixed phrasebook. This project models the
system as a deterministic engine and visualises it.

## Features

- **Re-rootable perspective** — select any person to recompute every relationship
  from their point of view.
- **Dual labels** — English (general and precise) alongside Tamil in script,
  romanisation, and a plain-language category.
- **Family editor** — build a tree from scratch, adding relatives outward (parent,
  spouse, child, sibling); each addition is wired into the graph automatically.
- **Two dialect packs** — a default term set and a more common one, switchable at
  runtime.
- **Local-first data** — everything is stored in the browser; import/export plain
  JSON, or load from a URL or gist.
- **Responsive** — desktop-first, fully usable on mobile.

## How it works

The relationship logic is a standalone engine in TypeScript with no UI or
framework dependencies. For any two people it:

1. finds their **lowest common ancestor**;
2. derives a **coordinate** from the two paths — generations apart, relative age,
   and crossness (the parity of opposite-sex links along the way);
3. looks the coordinate up in a **swappable term table** — a dialect is a
   different table, not different logic;
4. resolves marriage separately — spouses, in-laws, and people related in more
   than one way at once (such as cross-cousin marriage).

The visualisation layer — radial and tree layouts, re-root animation, and path
highlighting — is built with D3 and React.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm test         # unit + property tests
```

The app loads with a fictional sample family that exercises every relationship
type. Use **Start fresh** to begin an empty tree, or **Sample** to restore the
demo.

## Data and persistence

The application is client-only; there is no backend. Family data and preferences
are stored in the browser's `localStorage` and can be moved between devices via
JSON export/import or a URL/gist link. When hosted as a static build (e.g. on
Vercel), each visitor's data remains local to their own browser.

## Testing

Correctness is enforced by a Vitest suite covering the engine, dialect packs, and
data layer, alongside property tests that generate randomised family trees and
assert structural invariants — no dangling references, consistent generations, and
total relationship resolution.

## Documentation

- [`docs/DESIGN.md`](docs/DESIGN.md) — architecture and visual design
- [`docs/RESEARCH.md`](docs/RESEARCH.md) — the kinship model and term derivation
- [`docs/VALIDATION.md`](docs/VALIDATION.md) — validation methodology and results

## Tech stack

React · TypeScript · Vite · Tailwind CSS · D3 · Zustand · graphology
