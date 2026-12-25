import { expect, it } from "vitest";
import { CanvasTransform } from "../src/core/canvasTransform";
import { FrameMove, FrameResize } from "../src/core/frameGesture";
import { ShapeGesture } from "../src/core/shapeGesture";
import type { Shape } from "../src/core/blocks";

const origin = { x: 0, y: 0 };
const rect: Shape = {
  id: "a",
  kind: "rect",
  width: 2,
  color: "#000",
  points: [
    { x: 10, y: 15 },
    { x: 60, y: 35 },
  ],
};

it("computes document coordinates at a shifted zoom with a centered viewBox", () => {
  const view = new CanvasTransform(
    { x: -10, y: 20, width: 200, height: 100 },
    { left: 10, top: 15, width: 400, height: 240 },
  );
  expect(view.point({ clientX: 210, clientY: 135 })).toEqual({ x: 90, y: 70 });
});
it("clamps frame movement before converting screen pixels to document units", () => {
  const move = new FrameMove(
    1,
    { x: 10, y: 10 },
    { x: 25, y: 40 },
    2,
    { x: -20, y: -10 },
    { x: 80, y: 60 },
  );
  expect(move.at({ x: -100, y: 110 })).toEqual({ x: 15, y: 70 });
  expect(move.at({ x: 12, y: 14 })).toEqual({ x: 26, y: 42 });
});
it("keeps opposite edges fixed while resizing from the top left", () => {
  const start = { x: 0, y: 0, width: 720, height: 300 };
  const resize = new FrameResize(2, origin, start, 2);
  expect(resize.at("top-left", { x: 100, y: 40 })).toEqual({
    x: 50,
    y: 20,
    width: 670,
    height: 280,
  });
  expect(resize.at("top-left", { x: 2000, y: 2000 })).toEqual({
    x: 560,
    y: 200,
    width: 160,
    height: 100,
  });
  expect(start.width).toBe(720);
});
it("applies the same displacement once to each selected object", () => {
  const second = { ...rect, id: "b" };
  const untouched = { ...rect, id: "c" };
  const move = new ShapeGesture(rect, origin, {
    kind: "move",
    group: new Set(["a", "b"]),
  });
  expect(move.advance({ x: 1, y: 0 })).toBe(false);
  move.advance({ x: 4, y: 3 });
  move.advance({ x: 8, y: 5 });
  expect(move.apply(rect)).toBe(move.current);
  expect(move.apply(second).points).toEqual([
    { x: 18, y: 20 },
    { x: 68, y: 40 },
  ]);
  expect(move.apply(untouched)).toBe(untouched);
  expect(rect.points[0]).toEqual({ x: 10, y: 15 });
});
it("a resize only changes the object under the selected handle", () => {
  const other = { ...rect, id: "b" };
  const resize = new ShapeGesture(rect, origin, {
    kind: "resize",
    handle: { x: 1, y: 1 },
    textEditing: false,
  });
  resize.advance({ x: 10, y: 8 });
  expect(resize.apply(rect).points[1]).toEqual({ x: 70, y: 43 });
  expect(resize.apply(other)).toBe(other);
});
