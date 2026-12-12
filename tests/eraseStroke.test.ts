import { describe, expect, it } from "vitest";
import { eraseStroke } from "../src/core/eraseStroke";

const p = (x: number, y = 0) => ({ x, y });

describe("point eraser", () => {
  it("cuts the middle of a segment even when no stored point is in the eraser", () => {
    expect(eraseStroke([p(0), p(100)], p(50), p(50), 10)).toEqual([
      [p(0), p(40)],
      [p(60), p(100)],
    ]);
  });

  it("cuts multiple segments during a fast sweep", () => {
    expect(eraseStroke([p(0), p(50), p(100)], p(30), p(70), 10)).toEqual([
      [p(0), p(20)],
      [p(80), p(100)],
    ]);
  });

  it("keeps a distant stroke intact and removes a fully covered stroke", () => {
    const points = [p(0), p(0), p(5)];
    expect(eraseStroke(points, p(2, 20), p(3, 20), 8)[0]).toBe(points);
    expect(eraseStroke(points, p(2), p(3), 8)).toEqual([]);
  });
});
