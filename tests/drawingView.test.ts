import { expect, it } from "vitest";
import { DrawingView } from "../src/core/canvasTransform";
import { defaultCanvasBounds as frame, type Shape } from "../src/core/blocks";
import { paintedShapeBounds } from "../src/core/drawingGeometry";

const rect: Shape = {
  id: "r",
  kind: "rect",
  width: 2,
  color: "#000",
  points: [
    { x: 6, y: 12 },
    { x: 56, y: 62 },
  ],
};

it("keeps an empty drawing at its original scale", () => {
  const view = new DrawingView(frame, []);
  expect(view.bounds(frame)).toEqual(frame);
  expect(view.minZoom).toBe(50);
  expect(view.maxZoom).toBe(250);
});

it("centers a small drawing and fits its height with equal margins", () => {
  const view = new DrawingView(frame, [rect]);
  const box = view.bounds(frame);
  expect(box.x + box.width / 2).toBeCloseTo(31);
  expect(box.y + box.height / 2).toBeCloseTo(37);
  expect(box.height).toBeCloseTo(60);
  expect(box.width / box.height).toBeCloseTo(frame.width / frame.height);
  expect(view.minZoom).toBeLessThan(50);
});

it("includes remote strokes, arrowheads and text on both sides of a cropped frame", () => {
  const shapes: Shape[] = [
    rect,
    {
      ...rect,
      kind: "arrow",
      width: 8,
      points: [
        { x: -2000, y: 12 },
        { x: 500, y: 82 },
      ],
    },
    { ...rect, kind: "text", points: [{ x: 2400, y: 290 }], text: "abc" },
  ];
  const cropped = { x: 123, y: 45, width: 360, height: 300 };
  const view = new DrawingView(cropped, shapes);
  const bounds = view.bounds(cropped);
  const left = paintedShapeBounds(shapes[1]).x;
  const text = paintedShapeBounds(shapes[2]);
  const right = text.x + text.width;
  expect((left - bounds.x) / bounds.width).toBeCloseTo(0.05);
  expect((bounds.x + bounds.width - right) / bounds.width).toBeCloseTo(0.05);
  expect(view.maxZoom).toBeGreaterThan(250);
});
it("keeps the opening scale when adding shapes or resizing the window", () => {
  const shapes = [rect];
  const view = new DrawingView(frame, shapes);
  const initial = view.bounds(frame);
  shapes.push({ ...rect, points: [{ x: 999, y: 999 }] });
  expect(view.bounds(frame)).toEqual(initial);
  const enlarged = view.bounds({ ...frame, width: frame.width * 2 });
  expect(enlarged.width).toBeCloseTo(initial.width * 2);
  expect(enlarged.x).toBeCloseTo(initial.x);
});
