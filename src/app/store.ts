import { create } from "zustand";
import { FamilyGraph } from "../domain/family";
import { KinshipEngine } from "../kinship/engine";
import { setDialect as applyDialect, type DialectId } from "../kinship/terms";
import { seedFamily } from "../data/seed";
import type { FamilyData, Person } from "../domain/types";
import { slugId } from "../domain/ids";
import { loadFamily, loadPrefs, saveFamily, savePrefs } from "./persistence";

export type Relation = "father" | "mother" | "spouse" | "child" | "sibling";

const initialFamily = loadFamily() ?? seedFamily;
const prefs = loadPrefs();
applyDialect(prefs.dialect ?? "brahmin");

function build(data: FamilyData) {
  const graph = new FamilyGraph(data);
  return { graph, engine: new KinshipEngine(graph) };
}

interface State {
  family: FamilyData;
  graph: FamilyGraph;
  engine: KinshipEngine;
  egoId: string;
  selectedId: string | null;
  hoverId: string | null;
  dialect: DialectId;
  precise: boolean;
  search: string;
  view: "radial" | "tree" | "spineSplit" | "spineColumn";
  links: boolean;
  density: "focus" | "all";
  editorOpen: boolean;
  editorId: string | null; // person being edited; null = new person
  pendingRelation: { targetId: string; relation: Relation } | null;
  setEgo: (id: string) => void;
  setSelected: (id: string | null) => void;
  setHover: (id: string | null) => void;
  setDialect: (d: DialectId) => void;
  setPrecise: (b: boolean) => void;
  setSearch: (s: string) => void;
  setView: (v: "radial" | "tree" | "spineSplit" | "spineColumn") => void;
  setLinks: (b: boolean) => void;
  setDensity: (d: "focus" | "all") => void;
  openEditor: (id: string | null) => void;
  openAddRelative: (targetId: string, relation: Relation) => void;
  closeEditor: () => void;
  // data mutations (persisted)
  setFamily: (data: FamilyData) => void;
  upsertPerson: (person: Person) => string;
  addRelative: (relation: Relation, targetId: string, person: Person) => string;
  startBlank: (egoName: string) => string;
  removePerson: (id: string) => void;
}

const initial = build(initialFamily);
const validEgo =
  prefs.egoId && initial.graph.has(prefs.egoId) ? prefs.egoId : initialFamily.rootEgoId;

export const useStore = create<State>((set, get) => ({
  family: initialFamily,
  graph: initial.graph,
  engine: initial.engine,
  egoId: validEgo,
  selectedId: null,
  hoverId: null,
  dialect: prefs.dialect ?? "brahmin",
  precise: prefs.precise ?? false,
  search: "",
  view: prefs.view ?? "radial",
  links: prefs.links ?? true,
  density: prefs.density ?? "all",
  editorOpen: false,
  editorId: null,
  pendingRelation: null,

  setEgo: (id) => set({ egoId: id, selectedId: null }),
  setSelected: (id) => set({ selectedId: id }),
  setHover: (id) => set({ hoverId: id }),
  setDialect: (d) => {
    applyDialect(d);
    set({ dialect: d });
  },
  setPrecise: (b) => set({ precise: b }),
  setSearch: (s) => set({ search: s }),
  setView: (v) => set({ view: v }),
  setLinks: (b) => set({ links: b }),
  setDensity: (d) => set({ density: d }),
  openEditor: (id) => set({ editorOpen: true, editorId: id, pendingRelation: null }),
  openAddRelative: (targetId, relation) =>
    set({ editorOpen: true, editorId: null, pendingRelation: { targetId, relation } }),
  closeEditor: () => set({ editorOpen: false, editorId: null, pendingRelation: null }),

  setFamily: (data) => {
    const { graph, engine } = build(data);
    saveFamily(data);
    const egoId = graph.has(get().egoId) ? get().egoId : data.rootEgoId;
    set({ family: data, graph, engine, egoId, selectedId: null });
  },

  upsertPerson: (person) => {
    const cur = get().family;
    const id = person.id || slugId(person.name, cur.persons.map((p) => p.id));
    const next = { ...person, id };
    const exists = cur.persons.some((p) => p.id === id);
    const persons = exists
      ? cur.persons.map((p) => (p.id === id ? next : p))
      : [...cur.persons, next];
    get().setFamily({ ...cur, persons });
    return id;
  },

  // Create a new person already WIRED to `targetId` by the given relationship.
  addRelative: (relation, targetId, person) => {
    const cur = get().family;
    const id = slugId(person.name, cur.persons.map((p) => p.id));
    const target = cur.persons.find((p) => p.id === targetId);
    if (!target) return id;
    // Cardinality guard (defense beyond the UI): never create a SECOND father or
    // mother — that would strand the existing one as an orphan. Return the
    // existing parent's id and make no change.
    if (relation === "father" && target.fatherId) return target.fatherId;
    if (relation === "mother" && target.motherId) return target.motherId;
    const spouseId =
      target.spouseIds?.[0] ?? cur.persons.find((p) => p.spouseIds?.includes(targetId))?.id;
    const newP: Person = { ...person, id };
    let persons = [...cur.persons];
    const patchTarget = (patch: Partial<Person>) =>
      (persons = persons.map((p) => (p.id === targetId ? { ...p, ...patch } : p)));
    // Add a spouse link onto an EXISTING person (keeps spouse storage symmetric).
    const linkSpouse = (pid: string, spouseId: string) =>
      (persons = persons.map((p) =>
        p.id === pid ? { ...p, spouseIds: [...new Set([...(p.spouseIds ?? []), spouseId])] } : p,
      ));
    switch (relation) {
      case "father":
        newP.gender = "M";
        if (target.motherId) {
          newP.spouseIds = [target.motherId]; // marry to the existing mother (both sides)
          linkSpouse(target.motherId, id);
        }
        patchTarget({ fatherId: id });
        break;
      case "mother":
        newP.gender = "F";
        if (target.fatherId) {
          newP.spouseIds = [target.fatherId];
          linkSpouse(target.fatherId, id);
        }
        patchTarget({ motherId: id });
        break;
      case "spouse":
        newP.spouseIds = [targetId];
        linkSpouse(targetId, id); // symmetric
        // Make the new spouse a co-parent of the target's existing children who
        // lack that parent — so adding your dad's wife makes her your mother.
        persons = persons.map((p) => {
          if (p.fatherId !== targetId && p.motherId !== targetId) return p;
          if (newP.gender === "F" && !p.motherId) return { ...p, motherId: id };
          if (newP.gender === "M" && !p.fatherId) return { ...p, fatherId: id };
          return p;
        });
        break;
      case "child":
        if (target.gender === "M") {
          newP.fatherId = targetId;
          if (spouseId) newP.motherId = spouseId;
        } else {
          newP.motherId = targetId;
          if (spouseId) newP.fatherId = spouseId;
        }
        break;
      case "sibling":
        newP.fatherId = target.fatherId;
        newP.motherId = target.motherId;
        break;
    }
    persons.push(newP);
    get().setFamily({ ...cur, persons });
    return id;
  },

  startBlank: (egoName) => {
    const name = egoName.trim() || "Me";
    const id = slugId(name, []);
    get().setFamily({ rootEgoId: id, persons: [{ id, name, gender: "M" }] });
    return id;
  },

  removePerson: (id) => {
    const cur = get().family;
    if (id === cur.rootEgoId) return; // never delete the root ego
    const persons = cur.persons
      .filter((p) => p.id !== id)
      .map((p) => ({
        ...p,
        fatherId: p.fatherId === id ? undefined : p.fatherId,
        motherId: p.motherId === id ? undefined : p.motherId,
        spouseIds: p.spouseIds?.filter((s) => s !== id),
      }));
    get().setFamily({ ...cur, persons });
  },
}));

// Persist UI preferences whenever they change.
useStore.subscribe((s) =>
  savePrefs({
    egoId: s.egoId,
    dialect: s.dialect,
    view: s.view,
    density: s.density,
    links: s.links,
    precise: s.precise,
  }),
);
