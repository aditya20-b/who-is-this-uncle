import { describe, expect, it } from "vitest";
import { slugId } from "../../domain/ids";
import { FamilyGraph } from "../../domain/family";
import { parseFamily } from "../persistence";
import { useStore } from "../store";
import type { FamilyData } from "../../domain/types";

describe("slugId", () => {
  it("slugifies and dedupes", () => {
    expect(slugId("Asha Kumar", [])).toBe("asha-kumar");
    expect(slugId("Asha", ["asha"])).toBe("asha-2");
    expect(slugId("Asha", ["asha", "asha-2"])).toBe("asha-3");
  });
  it("falls back for punctuation-only, keeps Unicode letters", () => {
    expect(slugId("!!!", [])).toBe("person");
    expect(slugId("லட்சுமி", [])).not.toBe("person"); // Tamil script preserved, not collapsed
  });
});

describe("parseFamily — schema + referential integrity", () => {
  const ok = JSON.stringify({
    rootEgoId: "a",
    persons: [
      { id: "a", name: "A", gender: "M", fatherId: "b" },
      { id: "b", name: "B", gender: "M" },
    ],
  });
  it("accepts valid", () => {
    expect(parseFamily(ok).persons).toHaveLength(2);
  });
  it("rejects bad schema", () => {
    expect(() => parseFamily("not json")).toThrow();
    expect(() => parseFamily(JSON.stringify({ persons: [] }))).toThrow(); // no rootEgoId
    expect(() => parseFamily(JSON.stringify({ rootEgoId: "x", persons: [] }))).toThrow(); // ego missing
  });
  it("rejects dangling parent and spouse references", () => {
    expect(() =>
      parseFamily(JSON.stringify({ rootEgoId: "a", persons: [{ id: "a", name: "A", gender: "M", fatherId: "ghost" }] })),
    ).toThrow(/unknown id/);
    expect(() =>
      parseFamily(JSON.stringify({ rootEgoId: "a", persons: [{ id: "a", name: "A", gender: "M", spouseIds: ["ghost"] }] })),
    ).toThrow(/unknown id/);
  });
  it("rejects duplicate ids", () => {
    expect(() =>
      parseFamily(JSON.stringify({ rootEgoId: "a", persons: [{ id: "a", name: "A", gender: "M" }, { id: "a", name: "A2", gender: "F" }] })),
    ).toThrow(/[Dd]uplicate/);
  });
});

describe("spousesOf is defensive against dangling refs", () => {
  it("drops a spouse id that doesn't resolve to a person", () => {
    const g = new FamilyGraph({
      rootEgoId: "a",
      persons: [{ id: "a", name: "A", gender: "M", spouseIds: ["ghost"] }],
    });
    expect(g.spousesOf("a")).toEqual([]);
  });
});

describe("store addRelative — no orphan on duplicate father/mother", () => {
  const fixture: FamilyData = { rootEgoId: "e", persons: [{ id: "e", name: "Ego", gender: "M" }] };

  it("adding a father twice does not create a second (orphaned) father", () => {
    const s = useStore.getState();
    s.setFamily(fixture);
    const id1 = useStore.getState().addRelative("father", "e", { id: "", name: "Dad One", gender: "M" });
    const id2 = useStore.getState().addRelative("father", "e", { id: "", name: "Dad Two", gender: "M" });
    expect(id2).toBe(id1); // second call returns the existing father, makes no change
    const fam = useStore.getState().family;
    expect(fam.persons.filter((p) => p.id !== "e")).toHaveLength(1); // only one father exists
    expect(useStore.getState().engine.relationship("e", id1).tamil.roman).toBe("Appa");
  });

  it("adding a parent's spouse makes them a co-parent (your dad's wife = your mother)", () => {
    useStore.getState().setFamily({
      rootEgoId: "e",
      persons: [
        { id: "e", name: "Ego", gender: "M", fatherId: "dad" },
        { id: "dad", name: "Dad", gender: "M" },
      ],
    });
    const momId = useStore.getState().addRelative("spouse", "dad", { id: "", name: "Mom", gender: "F" });
    const ego = useStore.getState().family.persons.find((p) => p.id === "e")!;
    expect(ego.motherId).toBe(momId); // ego is now wired to the new mother
    expect(useStore.getState().engine.relationship("e", momId).tamil.roman).toBe("Amma");
  });

  it("adding a second parent marries the two parents", () => {
    useStore.getState().setFamily({
      rootEgoId: "e",
      persons: [
        { id: "e", name: "Ego", gender: "M", fatherId: "dad" },
        { id: "dad", name: "Dad", gender: "M" },
      ],
    });
    const momId = useStore.getState().addRelative("mother", "e", { id: "", name: "Mom", gender: "F" });
    expect(useStore.getState().graph.areSpouses("dad", momId)).toBe(true);
  });

  it("stores spouse links symmetrically on both persons", () => {
    useStore.getState().setFamily({ rootEgoId: "e", persons: [{ id: "e", name: "Ego", gender: "M" }] });
    const wifeId = useStore.getState().addRelative("spouse", "e", { id: "", name: "Wife", gender: "F" });
    const ego = useStore.getState().family.persons.find((p) => p.id === "e")!;
    const wife = useStore.getState().family.persons.find((p) => p.id === wifeId)!;
    expect(ego.spouseIds).toContain(wifeId);
    expect(wife.spouseIds).toContain("e");
  });

  it("wires father / child / sibling correctly", () => {
    const s = useStore.getState();
    s.setFamily(fixture);
    const dad = useStore.getState().addRelative("father", "e", { id: "", name: "Father", gender: "M" });
    const kid = useStore.getState().addRelative("child", "e", { id: "", name: "Kiddo", gender: "F" });
    const eng = useStore.getState().engine;
    expect(eng.relationship("e", dad).tamil.roman).toBe("Appa");
    expect(eng.relationship("e", kid).tamil.roman).toBe("Magal");
  });
});
