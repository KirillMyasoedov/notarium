import { EraserGesture } from "../src/core/eraserGesture";
import { formulaView } from "../src/core/math";
import { it, expect } from "vitest";
import { History } from "../src/core/history";
import { ProjectIndex } from "../src/core/projectTree";
import {
  emptyWorkspace,
  newNote,
  renameNode,
  uniqueTitle,
  portableTitle,
  validateObject,
} from "../src/core/model";
import { linksTo, noteHref } from "../src/core/documentLinks";

it("keeps matched documents and their ancestors without unrelated siblings", () => {
  const w = emptyWorkspace();
  w.folders = [{ id: "a", title: "A", parentId: null }];
  w.notes = [
    { ...newNote("b"), id: "c" },
    { ...newNote("a"), id: "b", title: "B" },
    { ...newNote("a"), id: "d" },
  ];
  const tree = new ProjectIndex(w);
  expect(tree.matchingBranches((n) => n.id === "c")).toEqual(
    new Set(["a", "b", "c"]),
  );
  expect(tree.subtree("a")).toEqual(new Set(["a", "b", "c", "d"]));
  expect(tree.breadcrumb("c")).toBe("A / B / Без названия");
});
it.each(["😀".repeat(50), "Я".repeat(100), "a".repeat(100)])(
  "reserves space for suffixes even at the filename limit %s",
  (base) => {
    const w = emptyWorkspace();
    w.notes = [{ ...newNote(), title: base }];
    const title = uniqueTitle(w, null, base);
    expect(title.endsWith(" (2)")).toBe(true);
    expect(portableTitle(title)).toBe(title);
  },
);
it("detects normalized collisions on rename without mutating notes", () => {
  const w = emptyWorkspace();
  w.notes = [
    { ...newNote(), title: "One." },
    { ...newNote(), title: "Two" },
  ];
  expect(() => renameNode(w, w.notes[1].id, "one")).toThrow("таким именем");
  expect(renameNode(w, w.notes[1].id, "Three").notes[1].title).toBe("Three");
  expect(w.notes[1].title).toBe("Two");
});
it("does not merge edits across navigation and clears redo after branching", () => {
  const history = new History<string>();
  history.record("a", true, 0);
  history.record("ab", true, 50);
  history.breakGroup();
  history.record("x", true, 70);
  expect(history.step("xy")).toBe("x");
  expect(history.step("x")).toBe("a");
  expect(history.step("a", true)).toBe("x");
  history.record("x", false);
  expect(history.canRedo).toBe(false);
});
it("uses exact link targets, ignoring plain text and shared prefixes", () => {
  const content = {
    content: [
      {
        text: "notarium:ab",
        marks: [{ type: "link", attrs: { href: noteHref("abc") } }],
      },
    ],
  };
  expect(linksTo(content, "ab")).toBe(false);
  expect(linksTo(content, "abc")).toBe(true);
  expect(linksTo('<a href="notarium:abc">A</a>', "abc")).toBe(true);
});
it("validates object data independently of the project version", () => {
  expect(() =>
    validateObject({ id: "d", type: "drawing", shapes: [null] }),
  ).toThrow("блока");
});

it("keeps a single relative mask per eraser gesture and does not change prior snapshots", () => {
  const stroke = new EraserGesture(
    [
      {
        id: "a",
        kind: "rect",
        color: "#000",
        width: 2,
        points: [
          { x: 10, y: 15 },
          { x: 30, y: 50 },
        ],
      },
    ],
    8,
  );
  expect(stroke.advance({ x: 0, y: 0 })).toBe(false);
  expect(stroke.advance({ x: 10, y: 15 })).toBe(true);
  const preview = stroke.shapes;
  expect(stroke.advance({ x: 10, y: 20 })).toBe(true);
  expect(stroke.advance({ x: 10, y: 20 })).toBe(false);
  expect(preview[0].erasures?.[0].points).toHaveLength(2);
  expect(stroke.shapes[0].erasures).toEqual([
    {
      size: 8,
      points: [
        { x: -10, y: -15 },
        { x: 0, y: 0 },
        { x: 0, y: 5 },
      ],
    },
  ]);
});
it("uses the same matrix layout and respects a visual formula override", () => {
  const matrix = { source: "matrix_1,2", cells: [["a"]] };
  expect(formulaView(matrix).cells).toEqual([["a", ""]]);
  expect(formulaView({ ...matrix, latex: "x" }).latex).toBe("x");
});
