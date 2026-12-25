import type { Point, Shape } from "./model";
import { shapeBounds } from "./drawingGeometry";

export type ResizeHandle =
  { x: -1 | 0 | 1; y: -1 | 0 | 1 } | { endpoint: 0 | 1 };

export function resizeShape(
  shape: Shape,
  handle: ResizeHandle,
  delta: Point,
): Shape {
  let points: Point[];
  let matrix: [number, number, number, number];
  if ("endpoint" in handle) {
    const a = shape.points[0],
      b = shape.points.at(-1)!;
    points = [a, b].map((p, index) =>
      index === handle.endpoint ? { x: p.x + delta.x, y: p.y + delta.y } : p,
    );
    const x = b.x - a.x,
      y = b.y - a.y;
    const nx = points[1].x - points[0].x,
      ny = points[1].y - points[0].y;
    const lengthSq = x * x + y * y;
    const cosine = lengthSq ? (x * nx + y * ny) / lengthSq : 1;
    const sine = lengthSq ? (x * ny - y * nx) / lengthSq : 0;
    matrix = [cosine, sine, -sine, cosine];
  } else {
    const bounds = shapeBounds(shape);
    const axis = (
      start: number,
      size: number,
      side: number,
      amount: number,
    ) => {
      const min = Math.min(size, 4);
      const length = Math.max(min, size + side * amount);
      return {
        origin: side < 0 ? start + size - length : start,
        ratio: length / size,
      };
    };
    const x = axis(bounds.x, bounds.width, handle.x, delta.x);
    const y = axis(bounds.y, bounds.height, handle.y, delta.y);
    const source =
      shape.kind === "text" && shape.points.length === 1
        ? [
            { x: bounds.x, y: bounds.y },
            { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
          ]
        : shape.points;
    points = source.map((p) => ({
      x: x.origin + (p.x - bounds.x) * x.ratio,
      y: y.origin + (p.y - bounds.y) * y.ratio,
    }));
    matrix = [x.ratio, 0, 0, y.ratio];
  }
  const [a, b, c, d] = matrix;
  const erasures = shape.erasures?.map((cut) => {
    const [e, f, g, h] = cut.transform ?? [1, 0, 0, 1];
    // Single-point legacy text uses its baseline as the original mask anchor.
    const offsetY =
      shape.kind === "text" && shape.points.length === 1
        ? (shape.fontSize ?? 20)
        : 0;
    const tx = cut.transform?.[4] ?? 0,
      ty = (cut.transform?.[5] ?? 0) + offsetY;
    return {
      ...cut,
      transform: [
        a * e + c * f,
        b * e + d * f,
        a * g + c * h,
        b * g + d * h,
        a * tx + c * ty,
        b * tx + d * ty,
      ] as NonNullable<typeof cut.transform>,
    };
  });
  return { ...shape, points, erasures };
}
