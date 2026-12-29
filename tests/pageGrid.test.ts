import { expect, it } from "vitest";
import { PageGrid, occupied, PageDrag } from "../src/layout/grid";

const rect = { x: 16, y: 16, width: 32, height: 16 };
it("pads graphics at a cell edge and below the quarter-cell threshold", () => {
  expect(occupied(rect, false)).toEqual(rect);
  expect(occupied(rect, true)).toEqual({ x: 8, y: 8, width: 48, height: 32 });
  expect(occupied({ ...rect, x: 17.99 }, true).x).toBe(8);
  expect(occupied({ ...rect, x: 18 }, true).x).toBe(16);
  expect(occupied({ ...rect, x: 14 }, true).width).toBe(40);
  expect(occupied({ ...rect, x: 14.01 }, true).width).toBe(48);
});
it("holds a graphic at contact until the trailing edge and its padding clear the obstacle", () => {
  const grid = new PageGrid(720, [{ x: 80, y: 0, width: 8, height: 80 }]);
  const drag = new PageDrag(grid, [rect], true);
  expect(drag.move({ x: 2.5, y: 1.75 })).toEqual({ x: 2.5, y: 1.75 });
  expect(drag.move({ x: 60, y: 0 }).x).toBe(30);
  expect(drag.move({ x: 73.99, y: 0 }).x).toBe(30);
  expect(drag.move({ x: 74, y: 0 }).x).toBe(74);
  expect(drag.move({ x: 55, y: 0 }).x).toBe(74);
  expect(drag.move({ x: 30, y: 0 }).x).toBe(30);
  expect(drag.move({ x: 160, y: 0 }).x).toBe(160);
});
it("snaps a text block to the grid and leaves the end of the last line free", () => {
  const grid = new PageGrid(720);
  const parts = [
    { ...rect, width: 240 },
    { ...rect, y: 32 },
  ];
  grid.reserve(parts, false);
  expect(grid.conflicts([{ ...rect, x: 64, y: 32 }], false)).toHaveLength(0);
  const move = new PageDrag(new PageGrid(720), parts, false);
  expect(move.move({ x: 19, y: 5 })).toEqual({ x: 16, y: 8 });
});
it("fits new graphics to the gap between existing objects", () => {
  const grid = new PageGrid(720, [
    { x: 280, y: 0, width: 8, height: 160 },
    { x: 0, y: 200, width: 720, height: 80 },
  ]);
  expect(
    grid.space({ x: 8, y: 8 }, { x: 160, y: 100 }, { x: 720, y: 300 }),
  ).toEqual({ width: 270, height: 190 });
});

it("rejects a gap too narrow for the graphic and respects the page edge", () => {
  const wall = { x: 80, y: 0, width: 8, height: 80 };
  const grid = new PageGrid(176, [wall, { ...wall, x: 120 }]);
  const drag = new PageDrag(grid, [rect], true);
  expect(drag.move({ x: 74, y: 0 }).x).toBe(30);
  expect(drag.move({ x: 129, y: 0 }).x).toBe(30);
  expect(drag.move({ x: 128, y: 0 }).x).toBe(128);
  const narrow = new PageDrag(new PageGrid(120, [wall]), [rect], true);
  expect(narrow.move({ x: 100, y: 0 }).x).toBe(30);
});

it("checks all snapped text lines below an obstacle and permits reverse movement", () => {
  const lines = [rect, { ...rect, y: 32, width: 16 }];
  const grid = new PageGrid(720, [
    { x: 0, y: 56, width: 120, height: 24 },
    { x: 16, y: 96, width: 16, height: 8 },
  ]);
  const drag = new PageDrag(grid, lines, false);
  expect(drag.move({ x: 0, y: 64 })).toEqual({ x: 0, y: 8 });
  expect(drag.move({ x: 17, y: 65 })).toEqual({ x: 16, y: 64 });
  expect(drag.move({ x: 16, y: 38 }).y).toBe(64);
  expect(drag.move({ x: 16, y: 0 }).y).toBe(0);
});

it("finds obstacles across row boundaries once, including oversized objects", () => {
  const wall = { ...rect, y: 58, height: 140 };
  const tall = { ...rect, y: -8, height: 40000 };
  const grid = new PageGrid(720, [wall, tall]);
  grid.reserve([{ ...rect, y: 500 }], false);
  const hits = grid.conflicts([{ ...rect, y: 48, height: 160 }], false);
  expect(hits).toHaveLength(2);
  expect(hits).toContain(wall);
  expect(hits).toContain(tall);
  expect(grid.conflicts([{ ...rect, y: 504 }], false)).toHaveLength(2);
});
