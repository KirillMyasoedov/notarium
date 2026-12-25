import { describe, expect, it } from "vitest";
import type { Shape } from "../src/core/model";
import { resizeShape } from "../src/core/resizeShape";

describe("drawing resize handles", () => {
  const shape: Shape = {
    id: "shape",
    kind: "rect",
    color: "#000000",
    width: 2,
    points: [
      { x: 10, y: 20 },
      { x: 110, y: 70 },
    ],
    erasures: [{ size: 14, points: [{ x: 20, y: 0 }] }],
  };

  it("keeps the opposite edge fixed and transforms the erasure with the contour", () => {
    const resized = resizeShape(shape, { x: -1, y: 0 }, { x: -100, y: 0 });
    expect(resized.points).toEqual([
      { x: -90, y: 20 },
      { x: 110, y: 70 },
    ]);
    expect(resized.erasures?.[0].transform).toEqual([2, 0, 0, 1, 0, 0]);
  });

  it("lets a horizontal line change direction from its endpoint", () => {
    const line: Shape = {
      ...shape,
      kind: "line",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
    };
    const rotated = resizeShape(line, { endpoint: 1 }, { x: -10, y: 20 });
    expect(rotated.points).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 20 },
    ]);
    expect(rotated.erasures?.[0].transform).toEqual([0, 2, -2, 0, 0, 0]);
  });
});
