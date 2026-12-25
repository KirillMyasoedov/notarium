import { describe, expect, it } from "vitest";
import { seedWorkspace as oldSeed } from "../src/core/legacy";
import {
  seedWorkspace,
  validateWorkspace,
  newBlock,
  blockText,
  emptyWorkspace,
  newNote,
  moveNode,
  removeNode,
  descendants,
  uniqueTitle,
} from "../src/core/model";
describe("Project format and migration", () => {
  it("includes the caption and shape labels in searchable drawing text", () => {
    expect(
      blockText({
        id: "fig",
        type: "drawing",
        caption: "Схема",
        shapes: [
          {
            id: "label",
            kind: "text",
            text: "Сила",
            points: [{ x: 1, y: 1 }],
            color: "#000",
            width: 1,
          },
        ],
      }),
    ).toBe("Сила Схема");
  });
  it("round-trips the current format", () => {
    const w = seedWorkspace();
    expect(validateWorkspace(JSON.parse(JSON.stringify(w)))).toEqual(w);
  });
  it("migrates existing text, drawings, formulas and document IDs", () => {
    const old = oldSeed(),
      w = validateWorkspace(old);
    expect(w.version).toBe(2);
    expect(w.notes[0].id).toBe(old.notes[0].id);
    expect(w.notes[0].content).toContain("data-notarium-drawing");
    expect(w.notes[0].content).toContain("data-notarium-math");
    expect(w.notes[0].content).toContain("Когда движение повторяется");
    expect(w.notes[0].parentId).toBe(
      w.folders.find((f) => f.title === "Лекции")!.id,
    );
  });
  it("rejects unknown versions", () =>
    expect(() =>
      validateWorkspace({ ...seedWorkspace(), version: 99 }),
    ).toThrow());
  it("rejects duplicate IDs across files and folders", () => {
    const w = seedWorkspace();
    w.folders[0].id = w.notes[0].id;
    expect(() => validateWorkspace(w)).toThrow();
  });
  it("rejects invalid object coordinates and cells", () => {
    const old = oldSeed();
    old.notes[0].blocks = [
      {
        id: "a",
        type: "drawing",
        shapes: [
          {
            id: "s",
            kind: "pen",
            points: [{ x: NaN, y: 1 }],
            color: "#fff",
            width: 1,
          },
        ],
      },
    ];
    expect(() => validateWorkspace(old)).toThrow();
    old.notes[0].blocks = [
      {
        id: "a",
        type: "math",
        source: "matrix_1,1",
        cells: [[1 as unknown as string]],
      },
    ];
    expect(() => validateWorkspace(old)).toThrow();
  });
  it("repairs dangling tabs", () => {
    const w = seedWorkspace();
    w.tabs.push("gone");
    w.activeId = "gone";
    expect(validateWorkspace(w).tabs).toEqual([w.notes[0].id]);
  });
  it("does not share new block IDs", () =>
    expect(newBlock("text").id).not.toBe(newBlock("text").id));
  it("indexes text without markup", () =>
    expect(
      blockText({ id: "a", type: "text", html: "<p>Механика</p>" }),
    ).toContain("Механика"));
});
describe("Project hierarchy", () => {
  function tree() {
    const w = emptyWorkspace();
    w.folders = [
      { id: "a", title: "A", parentId: null },
      { id: "b", title: "B", parentId: "a" },
    ];
    w.notes = [{ ...newNote("b"), id: "n" }];
    w.activeId = "n";
    w.tabs = ["n"];
    return w;
  }
  it("moves an entire subtree without changing document IDs", () => {
    const w = tree();
    const moved = moveNode(w, "b", null);
    expect(moved.notes[0].parentId).toBe("b");
    expect(moved.folders[1].parentId).toBeNull();
    expect(w.folders[1].parentId).toBe("a");
  });
  it("allows child files and folders under a document", () => {
    const w = tree();
    expect(moveNode(w, "b", null).notes[0].id).toBe("n");
    const withChild = {
      ...w,
      folders: [...w.folders, { id: "c", title: "C", parentId: "n" }],
    };
    expect(validateWorkspace(withChild)).toEqual(withChild);
  });
  it("rejects moves inside a descendant or into itself", () => {
    expect(() => moveNode(tree(), "a", "n")).toThrow();
    expect(() => moveNode(tree(), "a", "a")).toThrow();
  });
  it("removes descendants and closes their tabs", () => {
    const w = removeNode(tree(), "a");
    expect(w.notes).toEqual([]);
    expect(w.folders).toEqual([]);
    expect(w.tabs).toEqual([]);
    expect(w.activeId).toBe("");
  });
  it("rejects cycles and missing parents on import", () => {
    const w = tree();
    w.folders[0].parentId = "n";
    expect(() => validateWorkspace(w)).toThrow();
    w.folders[0].parentId = "missing";
    expect(() => validateWorkspace(w)).toThrow();
  });
  it("names new items independently in each parent", () => {
    const w = tree();
    w.folders.push({ id: "c", title: "Без названия", parentId: null });
    expect(uniqueTitle(w, null)).toBe("Без названия (2)");
    expect(uniqueTitle(w, "a")).toBe("Без названия");
    expect(descendants(w, "a")).toEqual(new Set(["a", "b", "n"]));
  });
});

describe("Migration and portable file names", () => {
  it("preserves duplicate legacy notes using distinct names", () => {
    const old = oldSeed();
    old.notes.push({ ...structuredClone(old.notes[0]), id: "second" });
    const w = validateWorkspace(old);
    expect(w.notes[0].title).not.toBe(w.notes[1].title);
    expect(w.notes[1].id).toBe("second");
  });
  it("rejects moving into a conflicting sibling name", () => {
    const w = emptyWorkspace();
    w.folders = [
      { id: "a", title: "A", parentId: null },
      { id: "b", title: "B", parentId: null },
    ];
    w.notes = [
      { ...newNote("a"), id: "n" },
      { ...newNote("b"), id: "m" },
    ];
    expect(() => moveNode(w, "n", "b")).toThrow("таким именем");
  });
});
